# ZKGrant

ZKGrant is a verifiable grant platform. Organizers publish campaigns with eligibility policies, applicants prove they qualify using authenticated data, and approved applicants claim USDC from an escrow on Arc Testnet. It is an independent ecosystem project and is not endorsed by Primus, Arc or Circle.

Built with [Arc Studio](https://studio.arc.io)

## Tech stack

- React 18, Vite, TypeScript, Tailwind CSS, React Router
- wagmi, viem, ConnectKit
- Solidity 0.8.28 and Foundry (escrow contract in `contracts/ZKGrantEscrow.sol`)
- USDC on Arc Testnet

## Modes

- **Demo Mode** (default): synthetic data and a simulated workflow. No real attestations, proofs or transactions.
- **Live Mode**: reads the real escrow on Arc Testnet and lets organizers create, fund, pause, cancel and refund campaigns, and lets applicants claim with a verifier-signed voucher. In the Verification Center it requests a real Primus zkTLS attestation for GitHub (needs the Primus Extension, a Primus app and template, and the verifier function), verifies it server-side, reads public GitHub facts for the attested username and evaluates the policy. The result is labeled as a verified attestation plus locally evaluated eligibility. DVC proofs are not integrated, so applications cannot be submitted for settlement yet. The Wallet page lists what is available and what is not.

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://book.getfoundry.sh).

```bash
bun install
bun run dev
```

Other scripts: `bun run server` (local verifier on port 3001, proxied by Vite at `/api`), `bun run check` (lint and typecheck), `bun run contracts:build`, `bun run contracts:test`.

### Environment variables

| Name | Purpose |
| --- | --- |
| `VITE_ZKGRANT_ESCROW_ADDRESS` | Escrow contract address on Arc Testnet |
| `VITE_ZKGRANT_DEPLOY_BLOCK` | Block the escrow was deployed at, to bound the event scan |
| `VITE_PRIMUS_APP_ID` | Primus app ID (optional, needed for Live attestations) |
| `VITE_PRIMUS_TEMPLATE_ID` | Primus attestation template ID (optional, needed for Live attestations) |
| `PRIMUS_APP_SECRET` (or `PRIMUS_BACKEND_APP_SECRET`) | Primus app secret. Server only, used by the verifier function |
| `PRIMUS_GITHUB_USERNAME_KEY` | Attested field holding the GitHub username (default `currentUserLogin`) |
| `PRIMUS_ALLOWED_HOSTS` | Allowed attested hosts (default `api.github.com,github.com`) |
| `PRIMUS_MAX_ATTESTATION_AGE_SECONDS` | Attestation freshness window (default 600) |
| `GITHUB_TOKEN` | Optional, raises the public GitHub API rate limit |
| `ZKGRANT_ESCROW_ADDRESS`, `PRIMUS_APP_ID`, `PRIMUS_TEMPLATE_ID` | Optional server-side overrides of the `VITE_` values |
| `RPC_PROXY_BASE_URL`, `RPC_PROXY_TOKEN`, `RPC_PROXY_CHAINS` | Provisioned by Arc Studio. Optional elsewhere |

The Primus app secret is read only by the verifier function (`netlify/functions/zkgrant.mts`), never by the browser. Deploying the function needs a Git or CLI deploy to Netlify with these variables set.

## Trust model

Settlement uses a trusted verifier chosen per campaign. Proofs are verified off-chain and the escrow checks the verifier's signature. This is not trustless. See the Docs page for details and known limitations.
