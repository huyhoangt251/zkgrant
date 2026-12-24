// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title ZKGrantEscrow
 * @notice Fixed-reward USDC grant escrow using a TRUSTED-VERIFIER model.
 * @dev Primus zkTLS attestations and DVC proofs are verified OFF-CHAIN, not on-chain.
 * Organizers choose their own verifier. The contract checks EIP-712 vouchers from
 * that verifier (EOA or ERC-1271), not the underlying evidence or its truth.
 * A compromised or malicious verifier can authorize reward-sized payments to
 * addresses it chooses, up to the campaign budget and recipient limit, subject
 * to the campaign's deadline, pause, recipient and nullifier checks. It cannot
 * otherwise withdraw escrow funds. Only the organizer can receive refunds.
 * There is no owner, platform administrator, fee or upgrade mechanism.
 * Amounts are raw token units: USDC uses 6 decimals. On Arc Testnet, pass
 * 0x3600000000000000000000000000000000000000 as the constructor token.
 * This contract assumes the supplied token is standard, non-rebasing USDC.
 */
contract ZKGrantEscrow is EIP712, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Stored campaign configuration and cumulative accounting.
    struct Campaign {
        address organizer; // Campaign creator; controls campaign administration and refunds.
        address verifier; // Current trusted EOA or ERC-1271 voucher signer.
        uint96 reward; // Fixed payout in raw USDC units.
        uint32 maxRecipients; // Maximum number of successful claims.
        uint32 claimedCount; // Number of successful claims.
        uint64 deadline; // Inclusive last claim timestamp.
        bool paused; // Organizer-controlled claim suspension.
        bool cancelled; // Irreversible cancellation flag.
        uint128 funded; // Cumulative accepted deposits.
        uint128 paid; // Cumulative claim payments.
        uint128 refunded; // Cumulative organizer refunds.
        bytes32 policyHash; // Immutable commitment to the off-chain verification policy.
    }

    /// @notice Campaign states, evaluated in the precedence documented by status().
    enum Status { AwaitingFunding, Active, Paused, Completed, Expired, Cancelled }

    /// @notice The constructor-supplied USDC token; amounts use its raw units.
    IERC20 public immutable usdc;

    /// @dev EIP-712 voucher schema; policyHash binds each voucher to its policy.
    bytes32 private constant _CLAIM_TYPEHASH = keccak256(
        "Claim(uint256 campaignId,address recipient,bytes32 nullifier,bytes32 proofId,bytes32 policyHash,uint64 expiry)"
    );
    /// @dev Maximum emitted metadata size in bytes; metadata is never stored.
    uint256 private constant _MAX_METADATA_BYTES = 8192;
    /// @dev Number of created campaigns; IDs start at one.
    uint256 private _campaignCount;
    /// @dev Campaign storage indexed by campaign ID.
    mapping(uint256 => Campaign) private _campaigns;
    /// @dev Subject/nullifier commitments are scoped to an individual campaign.
    mapping(uint256 => mapping(bytes32 => bool)) private _nullifierUsed;
    /// @dev Each recipient may claim at most once per campaign.
    mapping(uint256 => mapping(address => bool)) private _recipientClaimed;

    /// @notice An address that must be nonzero was zero.
    error ZeroAddress();
    /// @notice The campaign ID does not exist.
    error CampaignNotFound(uint256 id);
    /// @notice The caller is not the campaign organizer.
    error UnauthorizedOrganizer(uint256 id, address caller);
    /// @notice The fixed reward must be positive.
    error InvalidReward();
    /// @notice The recipient limit must be positive.
    error InvalidMaxRecipients();
    /// @notice A new campaign deadline must be in the future.
    error InvalidDeadline();
    /// @notice Metadata exceeds the byte limit.
    error MetadataTooLong(uint256 length);
    /// @notice The deposit amount must be positive.
    error InvalidAmount();
    /// @notice Cumulative funding would exceed the fixed campaign budget.
    error FundingExceedsBudget();
    /// @notice The actual token balance increase did not equal the deposit.
    error UnexpectedBalanceDelta();
    /// @notice The campaign has been irreversibly cancelled.
    error CampaignCancelled(uint256 id);
    /// @notice The campaign is paused.
    error CampaignPaused(uint256 id);
    /// @notice The campaign is not paused.
    error CampaignNotPaused(uint256 id);
    /// @notice The campaign deadline has passed.
    error CampaignExpired(uint256 id);
    /// @notice The voucher expiry has passed.
    error VoucherExpired();
    /// @notice The campaign has reached its recipient limit.
    error CampaignCompleted(uint256 id);
    /// @notice The campaign has insufficient remaining escrow for one reward.
    error InsufficientEscrow();
    /// @notice The subject commitment has already been used in this campaign.
    error NullifierAlreadyUsed();
    /// @notice The recipient has already claimed this campaign.
    error RecipientAlreadyClaimed();
    /// @notice The current verifier did not authorize this voucher.
    error InvalidSignature();
    /// @notice Refunds require cancellation, expiry or completion.
    error RefundNotAvailable();
    /// @notice The campaign has no remaining escrow to refund.
    error NothingToRefund();

    /// @notice A campaign was created; metadata is supplied JSON, emitted only and not parsed.
    event CampaignCreated(
        uint256 indexed id,
        address indexed organizer,
        address verifier,
        uint96 reward,
        uint32 maxRecipients,
        uint64 deadline,
        bytes32 policyHash,
        string metadata
    );
    /// @notice An exact deposit was accepted into the campaign.
    event Funded(uint256 indexed id, address indexed funder, uint256 amount, uint256 totalFunded);
    /// @notice A voucher was redeemed and the fixed reward paid.
    event Claimed(
        uint256 indexed id,
        address indexed recipient,
        bytes32 indexed nullifier,
        bytes32 proofId,
        uint256 amount
    );
    /// @notice The organizer suspended claims.
    event Paused(uint256 indexed id);
    /// @notice The organizer resumed claims.
    event Unpaused(uint256 indexed id);
    /// @notice The organizer irreversibly cancelled a campaign.
    event Cancelled(uint256 indexed id);
    /// @notice The organizer replaced the trusted voucher verifier.
    event VerifierUpdated(uint256 indexed id, address oldVerifier, address newVerifier);
    /// @notice Remaining campaign escrow was returned to its organizer.
    event Refunded(uint256 indexed id, address indexed organizer, uint256 amount);

    /// @notice Configure the immutable USDC token and EIP-712 name/version.
    /// @param usdc_ Nonzero USDC token address (6 decimals); no decimal conversion is performed.
    constructor(IERC20 usdc_) EIP712("ZKGrantEscrow", "1") {
        if (address(usdc_) == address(0)) revert ZeroAddress();
        usdc = usdc_;
    }

    /// @notice Create a fixed-reward campaign and choose its trusted off-chain verifier.
    /// @dev Metadata should be JSON; only its byte length is checked. It is emitted, not stored.
    /// @param verifier EOA or ERC-1271 contract trusted to verify Primus/DVC evidence off-chain.
    /// @param reward Reward per successful recipient, in raw USDC units.
    /// @param maxRecipients Maximum successful recipients.
    /// @param deadline Inclusive last timestamp for claims; must be in the future.
    /// @param policyHash Commitment to the off-chain verification policy.
    /// @param metadata JSON metadata of at most 8192 bytes.
    /// @return id Newly allocated campaign ID, starting at one.
    function createCampaign(
        address verifier,
        uint96 reward,
        uint32 maxRecipients,
        uint64 deadline,
        bytes32 policyHash,
        string calldata metadata
    ) external nonReentrant returns (uint256 id) {
        if (verifier == address(0)) revert ZeroAddress();
        if (reward == 0) revert InvalidReward();
        if (maxRecipients == 0) revert InvalidMaxRecipients();
        if (deadline <= block.timestamp) revert InvalidDeadline();
        if (bytes(metadata).length > _MAX_METADATA_BYTES) revert MetadataTooLong(bytes(metadata).length);

        id = ++_campaignCount;
        Campaign storage c = _campaigns[id];
        c.organizer = msg.sender;
        c.verifier = verifier;
        c.reward = reward;
        c.maxRecipients = maxRecipients;
        c.deadline = deadline;
        c.policyHash = policyHash;
        emit CampaignCreated(id, msg.sender, verifier, reward, maxRecipients, deadline, policyHash, metadata);
    }

    /// @notice Deposit USDC into one's campaign, up to its lifetime reward budget.
    /// @dev Requires prior token allowance. Rejects transfer fees and inexact receipts.
    /// Funding need not reach the entire budget before claims begin. Refunds do not
    /// restore the lifetime funding allowance. Paused/expired campaigns may be funded.
    /// @param id Existing campaign ID.
    /// @param amount Positive amount in raw USDC units.
    function fund(uint256 id, uint256 amount) external nonReentrant {
        Campaign storage c = _organizerCampaign(id);
        if (c.cancelled) revert CampaignCancelled(id);
        if (amount == 0) revert InvalidAmount();
        uint256 budget = uint256(c.reward) * uint256(c.maxRecipients);
        if (amount > budget - uint256(c.funded)) revert FundingExceedsBudget();

        uint256 beforeBalance = usdc.balanceOf(address(this));
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        uint256 afterBalance = usdc.balanceOf(address(this));
        if (afterBalance < beforeBalance || afterBalance - beforeBalance != amount) {
            revert UnexpectedBalanceDelta();
        }
        // reward (96 bits) times maxRecipients (32 bits) fits into uint128.
        c.funded += uint128(amount);
        emit Funded(id, msg.sender, amount, c.funded);
    }

    /// @notice Redeem a current trusted-verifier voucher, paying only msg.sender.
    /// @dev Does NOT verify Primus/DVC proofs on-chain. The signer attests to the
    /// off-chain policy decision. EIP-712 binds the voucher to this chain, contract,
    /// campaign, recipient, nullifier, proof ID, immutable policy and expiry.
    /// All payment effects precede the external token transfer.
    /// @param id Existing campaign ID.
    /// @param nullifier Campaign-scoped subject commitment; may only be used once.
    /// @param proofId Off-chain evidence identifier included in the signed voucher.
    /// @param expiry Inclusive last timestamp for voucher redemption.
    /// @param signature EOA signature or ERC-1271 signature accepted by the verifier.
    function claim(
        uint256 id,
        bytes32 nullifier,
        bytes32 proofId,
        uint64 expiry,
        bytes calldata signature
    ) external nonReentrant {
        Campaign storage c = _campaign(id);
        if (c.cancelled) revert CampaignCancelled(id);
        if (c.paused) revert CampaignPaused(id);
        if (block.timestamp > c.deadline) revert CampaignExpired(id);
        if (block.timestamp > expiry) revert VoucherExpired();
        if (c.claimedCount == c.maxRecipients) revert CampaignCompleted(id);
        if (_remaining(c) < c.reward) revert InsufficientEscrow();
        if (_nullifierUsed[id][nullifier]) revert NullifierAlreadyUsed();
        if (_recipientClaimed[id][msg.sender]) revert RecipientAlreadyClaimed();

        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(
            _CLAIM_TYPEHASH, id, msg.sender, nullifier, proofId, c.policyHash, expiry
        )));
        if (!SignatureChecker.isValidSignatureNow(c.verifier, digest, signature)) revert InvalidSignature();

        _nullifierUsed[id][nullifier] = true;
        _recipientClaimed[id][msg.sender] = true;
        c.claimedCount += 1;
        c.paid += c.reward;
        usdc.safeTransfer(msg.sender, c.reward);
        emit Claimed(id, msg.sender, nullifier, proofId, c.reward);
    }

    /// @notice Suspend claims for an organizer-owned, noncancelled campaign.
    /// @param id Existing campaign ID.
    function pause(uint256 id) external nonReentrant {
        Campaign storage c = _organizerCampaign(id);
        if (c.cancelled) revert CampaignCancelled(id);
        if (c.paused) revert CampaignPaused(id);
        c.paused = true;
        emit Paused(id);
    }

    /// @notice Resume claims, subject to all other campaign conditions.
    /// @param id Existing campaign ID.
    function unpause(uint256 id) external nonReentrant {
        Campaign storage c = _organizerCampaign(id);
        if (c.cancelled) revert CampaignCancelled(id);
        if (!c.paused) revert CampaignNotPaused(id);
        c.paused = false;
        emit Unpaused(id);
    }

    /// @notice Irreversibly cancel one's campaign, enabling a separate refund.
    /// @param id Existing campaign ID.
    function cancel(uint256 id) external nonReentrant {
        Campaign storage c = _organizerCampaign(id);
        if (c.cancelled) revert CampaignCancelled(id);
        c.cancelled = true;
        emit Cancelled(id);
    }

    /// @notice Replace the campaign's trusted off-chain verifier.
    /// @dev Only the current verifier is consulted. Vouchers accepted only by the
    /// previous verifier cease to work. Reinstalling an old verifier can re-enable
    /// its unexpired, unused vouchers; the specified Claim schema has no epoch.
    /// ERC-1271 signature validity may also change with the verifier's own state.
    /// @param id Existing campaign ID.
    /// @param newVerifier Nonzero replacement EOA or ERC-1271 verifier.
    function setVerifier(uint256 id, address newVerifier) external nonReentrant {
        Campaign storage c = _organizerCampaign(id);
        if (c.cancelled) revert CampaignCancelled(id);
        if (newVerifier == address(0)) revert ZeroAddress();
        address oldVerifier = c.verifier;
        c.verifier = newVerifier;
        emit VerifierUpdated(id, oldVerifier, newVerifier);
    }

    /// @notice Return all remaining escrow to its organizer after cancellation, expiry or completion.
    /// @dev Accounting is updated before the external token transfer.
    /// @param id Existing campaign ID.
    function refund(uint256 id) external nonReentrant {
        Campaign storage c = _organizerCampaign(id);
        if (!c.cancelled && block.timestamp <= c.deadline && c.claimedCount != c.maxRecipients) {
            revert RefundNotAvailable();
        }
        uint256 amount = _remaining(c);
        if (amount == 0) revert NothingToRefund();
        c.refunded += uint128(amount);
        usdc.safeTransfer(c.organizer, amount);
        emit Refunded(id, c.organizer, amount);
    }

    /// @notice Return the number of campaigns created; valid IDs are 1 through this value.
    function campaignCount() external view returns (uint256) {
        return _campaignCount;
    }

    /// @notice Return campaign configuration and cumulative accounting; reverts for unknown IDs.
    /// @param id Existing campaign ID.
    function getCampaign(uint256 id) external view returns (Campaign memory) {
        return _campaign(id);
    }

    /// @notice Return the campaign's unspent, unrefunded accounted escrow.
    /// @dev Direct token transfers do not increase any campaign's accounted balance.
    /// @param id Existing campaign ID.
    function remaining(uint256 id) external view returns (uint256) {
        return _remaining(_campaign(id));
    }

    /// @notice Return status with precedence: Cancelled, Completed, Expired, Paused,
    /// AwaitingFunding (less than one reward remaining), then Active.
    /// @param id Existing campaign ID.
    function status(uint256 id) external view returns (Status) {
        Campaign storage c = _campaign(id);
        if (c.cancelled) return Status.Cancelled;
        if (c.claimedCount == c.maxRecipients) return Status.Completed;
        if (block.timestamp > c.deadline) return Status.Expired;
        if (c.paused) return Status.Paused;
        if (_remaining(c) < c.reward) return Status.AwaitingFunding;
        return Status.Active;
    }

    /// @notice Return whether a subject commitment has been redeemed in this campaign.
    /// @param id Existing campaign ID.
    /// @param nullifier Campaign-scoped subject commitment.
    function isNullifierUsed(uint256 id, bytes32 nullifier) external view returns (bool) {
        _campaign(id);
        return _nullifierUsed[id][nullifier];
    }

    /// @notice Return whether an address has already received this campaign's reward.
    /// @param id Existing campaign ID.
    /// @param recipient Address to check.
    function hasClaimed(uint256 id, address recipient) external view returns (bool) {
        _campaign(id);
        return _recipientClaimed[id][recipient];
    }

    /// @notice Return the exact EIP-712 Claim struct type hash used for vouchers.
    function claimTypehash() external pure returns (bytes32) {
        return _CLAIM_TYPEHASH;
    }

    /// @notice Return the EIP-712 domain separator for this contract and current chain ID.
    function DOMAIN_SEPARATOR() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    /// @dev Resolve an existing campaign or revert with CampaignNotFound.
    /// @param id Campaign ID to resolve.
    function _campaign(uint256 id) private view returns (Campaign storage c) {
        c = _campaigns[id];
        if (c.organizer == address(0)) revert CampaignNotFound(id);
    }

    /// @dev Resolve an existing campaign and require its organizer as caller.
    /// @param id Campaign ID to resolve.
    function _organizerCampaign(uint256 id) private view returns (Campaign storage c) {
        c = _campaign(id);
        if (c.organizer != msg.sender) revert UnauthorizedOrganizer(id, msg.sender);
    }

    /// @dev Compute remaining escrow from cumulative deposit, payout and refund accounting.
    /// @param c Campaign whose accounting is queried.
    function _remaining(Campaign storage c) private view returns (uint256) {
        return uint256(c.funded) - uint256(c.paid) - uint256(c.refunded);
    }
}
