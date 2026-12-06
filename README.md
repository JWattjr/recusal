# Recusal · Conflict Docket

Recusal is a public GenLayer application for reviewing fictional conflicts of interest. Validators independently compare disclosed conduct with a frozen policy clause and record the passage that supports the relationship. Contract code checks a supported relationship date against the policy’s 24-month window, writes the result to an application-scoped `ConflictRegister`, and rebuilds eligible seats for Round 2. A reviewer can be recused on application A and remain eligible on application B.

**Website:** [recusal.vercel.app](https://recusal.vercel.app)

**Conflict Docket:** [wallet-free case files](https://recusal.vercel.app/docket.html)

**Independent audit:** [both rounds and their receipts](https://recusal.vercel.app/docket-audit.html)

**StudioNet contract:** [0x37E09ddd52699822695cB991870d64bDff83741e](https://explorer-studio.genlayer.com/address/0x37E09ddd52699822695cB991870d64bDff83741e)

**Superseded v2 deployment (before any ruling):** [0xF23eD4C14C8172Be399d6Cd42eB68CBfA0dc1b0c](https://explorer-studio.genlayer.com/address/0xF23eD4C14C8172Be399d6Cd42eB68CBfA0dc1b0c)

**Historical Round 1 contract:** [0xDe204F44c38E935674a98C2D1Ee91d42f4a89C4B](https://explorer-studio.genlayer.com/address/0xDe204F44c38E935674a98C2D1Ee91d42f4a89C4B)

The disclosures, applications, reviewers, and decisions are fictional teaching examples. The application does not verify identity and does not represent a real grant policy.

## How the docket works

1. The steward freezes a shared reviewer roster, ordered alternates, policy clause, and reference date.
2. A participant opens one evidence case for a particular assignment version. Each case stores its challenge cutoff and resolution deadline when opened. A single clarification may update evidence without moving either deadline.
3. Validators judge conduct from the cited disclosure using the established ruling prompt. They must independently agree on the conduct decision and supported date. Contract code applies the 24-month comparison once the date is supported.
4. Final rulings are indexed by reviewer, application, verdict, relationship date, and SHA-256 quote hash. A conflict on A removes that reviewer from A’s eligible roster only.
5. The steward opens Round 2 from the register. Each occupied seat has one wallet and one vote. A vacancy has no vote. Final results are recomputed from stored votes and checked against finalized receipts.

See [the source-based tutorial](docs/TUTORIAL-CONFLICT-DOCKET.md), [architecture notes](docs/ARCHITECTURE.md), and [live proof manifest](docs/PROOF_MANIFEST.md).

## Local checks

Requirements: Node 20+ and Python 3.12+.

```powershell
npm install
python -m pip install -r requirements-dev.txt
npm run test:contracts
npm run test:frontend
npm run lint:contract
npm run build
npm run verify:docket
```

`verify:docket` reads public StudioNet state and receipts; it does not send transactions. The resumable `scripts/run_docket_live.mjs` uses only `.test-wallets.json`, which is gitignored. It uses one bounded test-funding transfer, estimates fees before writes, applies the existing 10× quoted-fee recipe, and saves each submitted hash before receipt polling. It signs through the app’s own write controls with an injected EIP-1193 bridge, so no interactive wallet is needed.

## Source map

- `contracts/recusal.py` is the preserved first-round baseline.
- `contracts/conflict_docket.py` adds the ruling register and register-derived second-round ballot.
- `frontend/docket.html`, `case.html`, and `docket-audit.html` provide wallet-free public views.
- `frontend/conflict-docket-audit.js` validates both rounds, receipt finality, application scope, and recomputed tallies.
- `scripts/run_docket_live.mjs` is the resumable StudioNet proof runner; `scripts/build_docket_evidence.mjs` writes the public evidence package.
- `tests/direct/` covers contract invariants; `tests/frontend/` covers receipt tracking and audit tamper checks.
