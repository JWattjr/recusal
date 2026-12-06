# Recusal

A grants panel that shows its work: when a reviewer's disclosed relationship is challenged, GenLayer validators rule on the conduct, contract code replaces the seat for that application only, and the recused wallet cannot vote even by calling the contract directly.

Live app: [recusal.vercel.app](https://recusal.vercel.app) (no wallet needed to inspect).
Independent ballot audit: [recusal.vercel.app/audit.html](https://recusal.vercel.app/audit.html) (reads latest-final state and verifies public receipts without a wallet).
Contract: [`0xDe204F44c38E935674a98C2D1Ee91d42f4a89C4B`](https://explorer-studio.genlayer.com/address/0xDe204F44c38E935674a98C2D1Ee91d42f4a89C4B) on GenLayer StudioNet (chain 61999).
Proof: [docs/PROOF_MANIFEST.md](docs/PROOF_MANIFEST.md), every transaction linked.

Open [Inspect this ruling](https://recusal.vercel.app/audit.html) to compare the disclosure, policy clause and before-and-after roster. The audit fetches and decodes ballot-open, accepted vote, rejected vote, and finalization receipts, recomputes both tallies, and clearly separates recorded receipts from the latest-final contract read. Download the v1 JSON evidence package and recheck it with the read-only CLI. The steward desk tracks submitted wallet writes until StudioNet records finality and displays the execution outcome.

All names, applications and disclosures are fictional. The policy is a demo policy, not an official grant or conference policy.

## What it does

- A fictional round has two applications, three voting seats each, and two ordered alternates. One reviewer sits on both applications.
- A named participant can open one case per assignment version. Validators independently check the conduct and its date against the frozen clause and cite the relevant disclosure. Code uses the explicit `YYYY-MM-DD` date tied to the conduct. A separate date claim is kept for the audit record. Missing, unsupported, and future dates leave otherwise disqualifying conduct `INSUFFICIENT`.
- `CONFLICT` removes the reviewer from that application only and promotes the first eligible alternate. `INSUFFICIENT` allows exactly one clarification. An unresolved case expires into a vacancy at its fixed deadline; a stalled judgment never locks the round.
- Opening the ballot freezes the eligible seats. Each occupied seat can vote once through its frozen wallet. Every occupied seat must vote before its application can finalize. Vacancies do not count toward the tally.

## Review the live proof

1. Open [Inspect this ruling](https://recusal.vercel.app/#featured-ruling) without a wallet. Read the clause, disclosure and relationship finding alongside the before and after roster.
2. Check that Rowan is replaced on A and remains on B. Open the [A rejection](https://explorer-studio.genlayer.com/tx/0xb4c50e57309807ca898fd3bb52b41f503a6eee707549d2469d8131d4eb65b065), [B acceptance](https://explorer-studio.genlayer.com/tx/0x90adf8216d8876330e4b6008dd2f36b9350a0e9224f24d5b99d72e72040f17a3) and [alternate A acceptance](https://explorer-studio.genlayer.com/tx/0x04524c52612e433a02e998b66e353956466dacb7510e58aac986081546419143) receipts.
3. Open the [evidence ledger](https://recusal.vercel.app/#records) and inspect the unsupported-date ruling, future-date ruling, vacancy, and premature-finalization rejection.
4. Download the JSON report and independently recheck it with `npm run verify:ballot -- <file>`.

**Expected outcome.** The cited date controls the conflict ruling on A despite a different date claim. StudioNet rejects Rowan’s A vote and accepts Rowan’s B vote and the alternate’s A vote. The unrelated filing date and the future date both yield `INSUFFICIENT`, and the challenged B seat expires into a vacancy. StudioNet rejects early finalization. A and B finalize YES once all occupied seats vote.

## Run it

Requirements: Node 20+, Python 3.12+.

```powershell
npm install
python -m pip install -r requirements-dev.txt
npm run bundle        # vendors genlayer-js into frontend/vendor
npm run build         # copies the static app to dist/
npm run dev           # serves frontend/ at http://localhost:4173
npm run test:contracts
npm run test:frontend
npm run verify:ballot -- evidence.json
npm run lint:contract
```

To rerun the live proof you need your own StudioNet test keys:

```powershell
python scripts/test_wallets.py     # writes ignored .test-wallets.json
python scripts/live_run.py         # funds from the Studio faucet, deploys, runs every case, resumable
python scripts/make_config.py      # writes frontend/config.json from deploy/live.json
python scripts/make_docs.py        # regenerates the proof manifest and Portal fields
```

The live run takes about 75 minutes. A case reaches its resolution deadline 60 minutes after opening, and the final votes take additional time to finalize.

To verify the app's write path on an isolated StudioNet round, use the project's local funded test wallets and run:

```powershell
python scripts/live_run.py --prepare-wallet-path
node scripts/verify-wallet-path.mjs
python scripts/record-wallet-proof.py
python scripts/make_config.py
python scripts/make_docs.py
npm run build
```

The app harness runs the existing controls and SDK with an injected EIP-1193 test provider. The local journal resumes from submitted hashes and is excluded from Git. The published evidence contains the contract address and verified receipt fields.

## Files to inspect first

- `contracts/recusal.py`: `adjudicate`, `close_expired`, `open_ballot` and `vote` hold the invariants. Check that a stale or recused wallet cannot enter the tally: `vote` requires `app['ballot'][seat] == sender`, and the ballot is frozen from the roster at the phase change.
- `tests/direct/`: authorization, deadline boundaries, duplicate challenges, alternate exhaustion, one vote per seat, premature finalization, and date overrides.
- `scripts/live_run.py`: the resumable live proof.

## Limits

- The corrected round demonstrates validator agreement on its fictional disclosures. Each ruling records its public citation.
- StudioNet enforces a fee policy; the app and scripts deposit ten times the quoted fee and the unused part is refunded.
- One operator controls all demo wallets.

See [architecture](docs/ARCHITECTURE.md) and [Portal fields](docs/portal.md).
