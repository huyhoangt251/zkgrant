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
- **Live Mode**: reads the real escrow on Arc Testnet and lets organizers create, fund, pause, cancel and refund campaigns, and lets applicants claim with a verifier-signed voucher. Applications, attestations and proofs stay unavailable until a Primus configuration and a verifier service exist. The Wallet page lists exactly what is unavailable and why.

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://book.getfoundry.sh).

```bash
bun install
bun run dev
```

Other scripts: `bun run check` (lint and typecheck), `bun run contracts:build`, `bun run contracts:test`.

### Environment variables

| Name | Purpose |
| --- | --- |
| `VITE_ZKGRANT_ESCROW_ADDRESS` | Escrow contract address on Arc Testnet |
| `VITE_ZKGRANT_DEPLOY_BLOCK` | Block the escrow was deployed at, to bound the event scan |
| `VITE_PRIMUS_APP_ID` | Primus app ID (optional, needed for Live attestations) |
| `VITE_PRIMUS_TEMPLATE_ID` | Primus attestation template ID (optional, needed for Live attestations) |
| `RPC_PROXY_BASE_URL`, `RPC_PROXY_TOKEN`, `RPC_PROXY_CHAINS` | Provisioned by Arc Studio. Optional elsewhere |

A Primus app secret must live on a server and is never read by this app.

## Trust model

Settlement uses a trusted verifier chosen per campaign. Proofs are verified off-chain and the escrow checks the verifier's signature. This is not trustless. See the Docs page for details and known limitations.
