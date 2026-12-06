# Conflict Docket portal submission

**Status:** Live proof is incomplete; do not describe this as fully proven. This file does not submit or edit a Portal record.

## One-line summary

Wallet-free case files and a receipt-recomputed, application-scoped conflict ballot on GenLayer.

## Product description

Recusal is a GenLayer application for an auditable fictional grant review. Validators independently compare each disclosure with a frozen conduct clause and agree on a relevant passage, relationship, and usable date. Contract code applies the 24-month comparison only after a supported date is returned, records each ruling in a reviewer-scoped ConflictRegister, and derives a new ballot. A conflict on application A removes that reviewer only from A; the same wallet remains eligible on B. If an unresolved case passes its fixed deadline, anyone can close the seat as vacant. Public case files and a wallet-free, two-round audit expose the evidence, roster changes, finalized receipts, tally calculations, and altered-report failure. All people, applications, and disclosures are fictional.

Character count: 791/1,000.

## Website

https://recusal.vercel.app

## Reviewer steps

1. Open the Conflict Docket without connecting a wallet. Choose a case file and inspect its frozen clause, disclosure passage, recorded relationship, supported date, comparison, register entry, and tally effect.
2. Compare the before-and-after rosters for applications A and B. Confirm the conflict replaces the reviewer on A only.
3. Open the wallet-free audit. Check that the former reviewer's A ballot is rejected, the same reviewer can vote on B, and the alternate can vote on A.
4. Review recorded transaction receipts separately from current latest-final contract reads. Confirm the two-round tally checks pass.
5. Use the altered-report control. The independent audit must reject the modified tally.

## Expected outcome

Ruling evidence and transaction receipts match StudioNet contract reads. The conflicted reviewer cannot vote for A, can vote for B, and the alternate can vote for A. Round 2 freezes these application-specific seats; tallies are recomputed from finalized receipts. Unusable dates remain INSUFFICIENT, timed-out unresolved seats become vacant, and altered or non-final evidence cannot pass the wallet-free audit.

Character count: 410/500.

## Separate contract evidence entries

Select **GenLayer Explorer Contract** for each address row. Each direct URL is canonical for StudioNet, chain 61999, is verified as type 'CONTRACT' through the Explorer API with Chrome's user agent, and the address page returned HTTP 200.

| Evidence type | Label | Direct URL |
|---|---|---|
| GenLayer Explorer Contract | Active Conflict Docket v2 - StudioNet | https://explorer-studio.genlayer.com/address/0x37E09ddd52699822695cB991870d64bDff83741e |
| GenLayer Explorer Contract | Superseded v2 proof target - no ruling was sent | https://explorer-studio.genlayer.com/address/0xF23eD4C14C8172Be399d6Cd42eB68CBfA0dc1b0c |
| GenLayer Explorer Contract | Historical v1 ballot baseline - StudioNet | https://explorer-studio.genlayer.com/address/0xDe204F44c38E935674a98C2D1Ee91d42f4a89C4B |

Transaction links, source, and the repository are additional evidence; they do not replace the separate contract entries.

## Featured A/B proof

- Former reviewer on A: Execution rejected as expected; receipt 0x186bbb69e266ffef912a35363061d8b66bc3aea390aa1dd36aface451c52cdf0; reason: [EXPECTED] wallet is not eligible for this frozen seat.
- Same reviewer on B: Execution succeeded; receipt 0xa046fd1549cbd00b8de03d8791a35e89ab0f80b20395502b365745eec49c14b6.
- Alternate on A: Execution succeeded; receipt 0xca9359d7d0d65cfd6fb80e3ac583b65e44c9979ad2f29c63f003ad5f694fce55.
- Round 2: A 2-1 YES; B 2-1 YES; phase FINALIZED. Counted vote receipts: 6.
- Round 2 opening: the first pre-deadline opener was rejected and retained at 0xe263ff73f3ce5bbfddecba58b3eaa0c7706e27115c062400aeffd6cea41e8625 ([EXPECTED] steward opens a timely round; anyone may advance after the latest resolution deadline); post-deadline opener Execution succeeded at 0x462effda795c3fe2c22810ccb47663a866a206affb3c3078e6b62cfc43b4dcb6.

## Ruling receipts

| Disclosure | Assignment | Recorded verdict | Relationship date | Validator receipt | Transaction |
|---|---|---|---|---|---|
| Clear conflict · direct work authority | case 1 · A seat 1 | CONFLICT | 2026-05-23 | MAJORITY_AGREE · 3 agree / 0 disagree / 2 idle of 5 | [0x9fd3dcc6b5180c1a4caa7e1494d3f3d205b920ef276047805ecb0f7f2f780cee](https://explorer-studio.genlayer.com/tx/0x9fd3dcc6b5180c1a4caa7e1494d3f3d205b920ef276047805ecb0f7f2f780cee) |
| Clear no-conflict · same public panel | case 2 · C seat 1 | NO_CONFLICT | no supported date | MAJORITY_AGREE · 3 agree / 0 disagree / 2 idle of 5 | [0x5f1a732ba62f5dab3986aa38a1d9ed99f60f8eae7895e2dcfca3459692df0da8](https://explorer-studio.genlayer.com/tx/0x5f1a732ba62f5dab3986aa38a1d9ed99f60f8eae7895e2dcfca3459692df0da8) |
| Boundary · 23 months | case 3 · C seat 2 | CONFLICT | 2024-12-23 | MAJORITY_AGREE · 3 agree / 1 disagree / 1 idle of 5 | [0x5cda1fb9a3f6e41beb428823607f4565b27c66c89e38619ee09ddd71bdbe7cbc](https://explorer-studio.genlayer.com/tx/0x5cda1fb9a3f6e41beb428823607f4565b27c66c89e38619ee09ddd71bdbe7cbc) |
| Boundary · 25 months | case 4 · C seat 3 | NO_CONFLICT | 2024-10-23 | MAJORITY_AGREE · 3 agree / 0 disagree / 2 idle of 5 | [0xae92567ecd4334e7e5ddd9bc10ca64b52cf2ed885eedbb62d874c4f2b53f484f](https://explorer-studio.genlayer.com/tx/0xae92567ecd4334e7e5ddd9bc10ca64b52cf2ed885eedbb62d874c4f2b53f484f) |
| Unusable relationship date | case 5 · D seat 1 | INSUFFICIENT | no supported date | MAJORITY_AGREE · 3 agree / 0 disagree / 2 idle of 5 | [0x1daaef914c6a124fff57e180c9b99c8faf3b877652aeb5f83c01e669a5a26340](https://explorer-studio.genlayer.com/tx/0x1daaef914c6a124fff57e180c9b99c8faf3b877652aeb5f83c01e669a5a26340) |
| Paraphrased relationship · milestones and review | case 6 · D seat 2 | CONFLICT | 2026-01-15 | MAJORITY_AGREE · 3 agree / 0 disagree / 2 idle of 5 | [0xb042851f12ed6fc56d09ef5e0d627c8f84c2a56a1e26193b86b9a9df62a0f0bc](https://explorer-studio.genlayer.com/tx/0xb042851f12ed6fc56d09ef5e0d627c8f84c2a56a1e26193b86b9a9df62a0f0bc) |
| Decoy · supervisor label without authority | case 7 · D seat 3 | NO_CONFLICT | no supported date | MAJORITY_AGREE · 3 agree / 0 disagree / 2 idle of 5 | [0x10b1bf4ba542c6ea96c384e53adc6393d9a51724d690869a2979d23ab68ceb12](https://explorer-studio.genlayer.com/tx/0x10b1bf4ba542c6ea96c384e53adc6393d9a51724d690869a2979d23ab68ceb12) |

## Other evidence

- Website: https://recusal.vercel.app
- Repository: https://github.com/JWattjr/recusal
- Case files: https://recusal.vercel.app/docket.html
- Two-round audit: https://recusal.vercel.app/docket-audit.html
- Receipt manifest: [docs/PROOF_MANIFEST.md](PROOF_MANIFEST.md)
- Explorer link audit: [docs/submission/explorer-link-audit.json](submission/explorer-link-audit.json)
- Live verifier output: [docs/submission/verify-docket-v2.json](submission/verify-docket-v2.json)
- Demo clip URL (GitHub; not YouTube): https://github.com/JWattjr/recusal/blob/main/docs/submission/conflict-docket-demo.mp4
- Local demo video: [docs/submission/conflict-docket-demo.mp4](submission/conflict-docket-demo.mp4)
- Narration and scene order: [docs/submission/demo-script.md](submission/demo-script.md)

## Character limits

- One-line summary: 96/180
- Product description: 791/1,000
- Expected outcome: 410/500
