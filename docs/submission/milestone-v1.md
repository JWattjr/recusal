# Recusal v1 · Independent Ballot Audit

## Portal-ready text

**One-line summary**

Wallet-free audit of an application-scoped GenLayer recusal, frozen ballots, and on-chain receipts.

**Description**

Recusal is a public demonstration of application-scoped conflict rulings and ballot enforcement on GenLayer StudioNet. In a fictional grants round, GenLayer validators independently check whether disclosed conduct satisfies a frozen policy and identify the relevant passage; contract code applies the 24-month comparison once a usable relationship date is supported. A conflict replaces the reviewer only on the challenged application. The wallet-free audit reads the latest-final round, fetches and decodes ballot-open, vote, and finalization receipts, verifies contract destination, sender, application, seat, choice, finality, and execution, rejects duplicate receipts and votes for vacancies, and recomputes each tally against the contract result. A separately checked execution rollback shows the former reviewer rejected on A while remaining eligible on B. Exported versioned JSON can be rechecked with the read-only CLI. All people and disclosures are fictional.

**Expected outcome**

Latest-final StudioNet state and fetched receipts match the exported report. Application A finalizes YES at 2–1; B finalizes YES at 2–0 with one vacant seat. The former reviewer's A vote is rejected during execution; the same wallet's B vote and the alternate's A vote are counted. Missing or altered evidence fails, and unavailable RPC never passes.

**Website**

https://recusal.vercel.app/

**Demo video URL field**

Upload [`recusal-ballot-audit-demo.mp4`](recusal-ballot-audit-demo.mp4) to the existing YouTube channel, then paste its public URL in the GenLayer Portal's **Demo video URL** field. Do not reuse the earlier cut link as the v1 audit demo.

## Character counts

Counts include spaces and punctuation, excluding Markdown labels:

| Portal field | Count | Limit |
|---|---:|---:|
| One-line summary | 99 | 180 |
| Description | 969 | 1,000 |
| Expected outcome | 350 | 500 |

## Before and after

**Before:** The accepted baseline displayed the ruling, roster change, and linked receipts, but a reviewer had to trust the application's summary and manually inspect transaction pages. It did not independently decode the calls, compare every occupied seat to the finalized tally, or provide a portable report.

**After:** A wallet-free audit page fetches `get_round` at latest-final and every required public receipt. Shared browser/CLI logic checks receipt finality, execution outcome, contract, sender, decoded method/application/seat/choice, exact receipt set, frozen seats, vacancies, and recomputed YES/NO/TIE tallies. The rejected A execution rollback is checked separately. A versioned JSON export can be rechecked with `npm run verify:ballot -- <file>`. An unavailable RPC yields INCOMPLETE and never a pass.

## Reviewer steps

1. Open https://recusal.vercel.app/audit.html without connecting a wallet.
2. Read the frozen clause, cited disclosure passage, established relationship, and supported date.
3. Compare the before-and-after roster for A and B; switch between both applications.
4. Open one accepted vote receipt. Inspect the separate rejected A receipt and its execution rollback reason.
5. Compare recorded receipts with the latest-final contract read and tally.
6. Download the v1 JSON package and independently recheck it with `npm run verify:ballot -- <file>`.

## GitHub and production

- Repository: https://github.com/JWattjr/recusal
- Accepted baseline: `9e4ecab9aa8f3cc3ec2fbc0a8606c4423640fd74`
- Comparison: https://github.com/JWattjr/recusal/compare/9e4ecab9aa8f3cc3ec2fbc0a8606c4423640fd74...main
- Production website: https://recusal.vercel.app/
- Direct audit page: https://recusal.vercel.app/audit.html
- Release commit: see the final handoff; the comparison link above is anchored to the accepted baseline.

## Contract Explorer evidence · separate entries

Each address below was checked through the StudioNet Explorer address API. The returned address matched and type was `CONTRACT`.

| Status | Portal evidence type | Direct URL |
|---|---|---|
| Active Recusal | GenLayer Explorer Contract | https://explorer-studio.genlayer.com/address/0xDe204F44c38E935674a98C2D1Ee91d42f4a89C4B |
| App write-path verification round | GenLayer Explorer Contract | https://explorer-studio.genlayer.com/address/0xa0077De3727EfF57C1CA39bb7823Fc396f52e829 |
| Retired deployment · historical only | GenLayer Explorer Contract | https://explorer-studio.genlayer.com/address/0x1B18Bf76D50352C174aEeBAf1BeD9815CE3A43a3 |

## Featured transaction evidence

- Rejected former-reviewer A vote (finalized lifecycle, execution rollback): https://explorer-studio.genlayer.com/tx/0xb4c50e57309807ca898fd3bb52b41f503a6eee707549d2469d8131d4eb65b065
- Same reviewer accepted on B: https://explorer-studio.genlayer.com/tx/0x90adf8216d8876330e4b6008dd2f36b9350a0e9224f24d5b99d72e72040f17a3
- Alternate accepted on A: https://explorer-studio.genlayer.com/tx/0x04524c52612e433a02e998b66e353956466dacb7510e58aac986081546419143
- Ballot opened: https://explorer-studio.genlayer.com/tx/0xff8c5b3c120130b9d21278e596ce6ad29a2e356ecc3724bae29381878e88f2a8
- Application A finalized: https://explorer-studio.genlayer.com/tx/0x29d62a522f4c5ebeb68f43dfac333d81a4c7b0d810478ada62d6a6eedf989678
- Application B finalized: https://explorer-studio.genlayer.com/tx/0x196458119dbd7c1b7ae8a2d57947bc4c561a16765b35336740e253e115a6e9be

## Verification record

- Frontend tests: 10 passed, including genuine evidence, altered vote, wrong-application receipt, missing receipt, and unavailable RPC.
- Direct contract regressions: 14 passed.
- GenVM lint/validation: passed (3 lint checks; 12 methods validated). Local tool noted a newer runner is available; deployed contract remains unchanged by this read-only milestone.
- Read-only CLI against live StudioNet: PASS for current finalized round and all required receipts.
- Production deployment: READY and aliased to https://recusal.vercel.app/ (deployment `dpl_61TZfjdh97qjykSAc8SCAnkqoVeZ`).
- Read-only production page check: StudioNet audit passed with no wallet; the latest-final read, A/B switch, and rejection reason were verified on the public URL.
- Production proof-manifest route: https://recusal.vercel.app/docs/PROOF_MANIFEST.md returned HTTP 200 after the release build.
- Release behavior: this milestone made no contract changes and sent zero chain transactions or GEN.

## Remaining owner action

Upload [`recusal-ballot-audit-demo.mp4`](recusal-ballot-audit-demo.mp4) to the existing YouTube channel and paste its public URL in the Portal's **Demo video URL** field. Review this packet and submit the Portal form yourself; no form was submitted by this work.
