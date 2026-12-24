# ZKGrant

> Built with Arc Studio - money-powered apps in minutes

This is the **project memory** - what Arc Studio remembers about building this app. It helps future agents (or humans) understand and extend the project.

---

## What This App Does

ZKGrant: verifiable grant management. Organizers create campaigns with eligibility policies; applicants prove eligibility with Primus zkTLS attestations and DVC proofs; approved applicants claim USDC from `ZKGrantEscrow` on Arc Testnet. Independent project, never imply endorsement by Primus, Arc or Circle.

### Modes (strictly separated)
- Demo: synthetic data in `src/lib/demo-data.ts`, state in localStorage (`src/lib/store.ts`). Never sends transactions, never labels local computation as DVC-proven.
- Live: reads onchain via `src/lib/chain.ts`, capability checklist in `src/lib/hooks.ts` (`useCapabilities`). Never falls back to Demo. Real Primus zkTLS attestation wired (`src/lib/primus.ts`, `src/components/LiveFlow.tsx`, official `@primuslabs/zktls-js-sdk`). Verifier = `server/zkgrant-core.ts` (Netlify Function `netlify/functions/zkgrant.mts`, local `bun run server`, Vite proxies `/api`): signs requests with the app secret, verifies attestation, reads public GitHub API, evaluates policy deterministically. DVC and claim vouchers/submission are NOT integrated; never label local evaluation as DVC-proven.

### Deployed contracts
- ZKGrantEscrow (Arc Testnet): 0x866f948b2f276b4b502e940ea7bbb7a212f8d289, tx 0x32eb345ca5c0ce7b7bf44dd7c086d1c84a5aef3ba29d44b69c51bf0dda1f6f13, block 78962369. Address and block are in `.env` as `VITE_ZKGRANT_ESCROW_ADDRESS` and `VITE_ZKGRANT_DEPLOY_BLOCK`. ABI in `src/lib/escrow-abi.ts` (regenerate from `contracts/out` after contract changes).
- Trust model: per-campaign trusted verifier signs EIP-712 Claim vouchers; the contract does not verify Primus/DVC proofs. No owner/admin.

### Decisions
- Routing: react-router-dom v6 (path routes, share-safe).
- Policy hash: keccak256 of canonical policy encoding (`policyHash` in `src/lib/policy.ts`), stored onchain and bound in vouchers.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS
- Web3: wagmi v2, viem v2, ConnectKit
- Contracts: Solidity 0.8.28 + Foundry. Sources in `contracts/`, unit tests in `contracts/test/*.t.sol`. Build with `bun run contracts:build` (`forge build`), test with `bun run contracts:test` (`forge test`).
- Wallet: injected (MetaMask, etc.)
- Chain: Arc Testnet (Chain ID: 5042002, imported from `viem/chains`)
- Token: USDC (6 decimals) (Address: 0x3600000000000000000000000000000000000000, Chain: Arc Testnet)
- Toasts: Sonner

## Key Files

- `src/App.tsx` - Main application logic
- `src/components/` - UI components
- `src/config.ts` - wagmi config (chains, connectors, transports)

## Share links

- Starter apps already ship `getShareBase`, `buildShareLink` and `installShareSync` in `src/lib/share.ts`; import them instead of rewriting them.
- Keep shareable state in the URL path or query, not in the `#fragment`.
- Never put a secret (private key, claim secret, seed phrase, session token, API key) in the URL path or query, encoded or not: every in-app path and query is mirrored to the visitor's studio.arc.io address bar and browser history and reaches servers. A bearer claim secret goes only in the `#fragment` appended to the share link (`` `${await buildShareLink('/claim')}#${secret}` ``) and is read from `location.hash` on load. A link to the app's own share URL shown inside the app must be copy-only or open in a new tab with `target="_blank" rel="noopener noreferrer"`.
- Build every link a user copies or sends with `buildShareLink()` from `src/lib/share.ts`.
- Keep the `installShareSync()` call in `src/main.tsx` when editing it; it keeps the Studio address bar in step with in-app navigation.
- Navigate inside the app with relative links.

## To Run

```bash
bun install
bun run dev
```
