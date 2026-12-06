# Recusal · Portal submission fields

## One-line summary

Wallet-free audit of an application-scoped GenLayer recusal, frozen ballots, and on-chain receipts.

## Description

Recusal is a public demonstration of application-scoped conflict rulings and ballot enforcement on GenLayer StudioNet. In a fictional grants round, GenLayer validators independently check whether disclosed conduct satisfies a frozen policy and identify the relevant passage; contract code applies the 24-month comparison once a usable relationship date is supported. A conflict replaces the reviewer only on the challenged application. The wallet-free audit reads the latest-final round, fetches and decodes ballot-open, vote, and finalization receipts, verifies contract destination, sender, application, seat, choice, finality, and execution, rejects duplicate receipts and votes for vacancies, and recomputes each tally against the contract result. A separately checked execution rollback shows the former reviewer rejected on A while remaining eligible on B. Exported versioned JSON can be rechecked with the read-only CLI. All people and disclosures are fictional.

## Website

https://recusal.vercel.app/

Direct audit page: https://recusal.vercel.app/audit.html

## Reviewer steps

1. Open the audit page without a wallet. Read the frozen policy clause, cited disclosure passage, relationship finding, and supported date.
2. Compare the before-and-after rosters. Confirm the former reviewer is replaced on A and remains on B.
3. Switch between A and B. Open a counted vote receipt, then inspect the separately labeled A execution rollback.
4. Compare the receipt links with each latest-final contract read and recomputed tally.
5. Download the versioned JSON report. Recheck it in a terminal with `npm run verify:ballot -- <file>`.

## Expected outcome

Latest-final StudioNet state and fetched receipts match the exported report. Application A finalizes YES at 2–1; B finalizes YES at 2–0 with one vacant seat. The former reviewer's A vote is rejected during execution; the same wallet's B vote and the alternate's A vote are counted. Missing or altered evidence fails, and unavailable RPC never passes.

## Evidence entries

Add each deployed contract address as its own **GenLayer Explorer Contract** entry. These direct URLs were checked on the StudioNet Explorer; the API returned the same address and type `CONTRACT` for each.

| Portal evidence type | Label | Direct URL |
|---|---|---|
| GenLayer Explorer Contract | Active Recusal contract · StudioNet | https://explorer-studio.genlayer.com/address/0xDe204F44c38E935674a98C2D1Ee91d42f4a89C4B |
| GenLayer Explorer Contract | App write-path verification round · StudioNet | https://explorer-studio.genlayer.com/address/0xa0077De3727EfF57C1CA39bb7823Fc396f52e829 |
| GenLayer Explorer Contract | Retired prior Recusal deployment · historical only | https://explorer-studio.genlayer.com/address/0x1B18Bf76D50352C174aEeBAf1BeD9815CE3A43a3 |
| URL | Wallet-free independent ballot audit | https://recusal.vercel.app/audit.html |
| GitHub Repository | Source repository | https://github.com/JWattjr/recusal |
| URL | Changes since accepted baseline | https://github.com/JWattjr/recusal/compare/9e4ecab9aa8f3cc3ec2fbc0a8606c4423640fd74...main |
| URL | Receipt manifest | https://github.com/JWattjr/recusal/blob/main/docs/PROOF_MANIFEST.md |
| Transaction | Rejected former-reviewer vote on A · execution rollback | https://explorer-studio.genlayer.com/tx/0xb4c50e57309807ca898fd3bb52b41f503a6eee707549d2469d8131d4eb65b065 |
| Transaction | Same reviewer accepted on B | https://explorer-studio.genlayer.com/tx/0x90adf8216d8876330e4b6008dd2f36b9350a0e9224f24d5b99d72e72040f17a3 |
| Transaction | Alternate accepted on A | https://explorer-studio.genlayer.com/tx/0x04524c52612e433a02e998b66e353956466dacb7510e58aac986081546419143 |
| Transaction | Finalize application A | https://explorer-studio.genlayer.com/tx/0x29d62a522f4c5ebeb68f43dfac333d81a4c7b0d810478ada62d6a6eedf989678 |
| Transaction | Finalize application B | https://explorer-studio.genlayer.com/tx/0x196458119dbd7c1b7ae8a2d57947bc4c561a16765b35336740e253e115a6e9be |

### Demo video field

The updated 45–60 second clip is ready at [`docs/submission/recusal-ballot-audit-demo.mp4`](submission/recusal-ballot-audit-demo.mp4). Upload this clip to the existing YouTube channel, then paste the resulting public URL in the Portal's **Demo video URL** field. The previous video link (`https://youtu.be/kssoLo0jmxc`) is an earlier cut and does not show the new independent audit; replace it after uploading this update.

## Field lengths

The Portal fields are kept under the requested limits: one-line summary 99/180 characters, description 969/1,000 characters, and expected outcome 350/500 characters. Exact counts are recorded in [`docs/submission/milestone-v1.md`](submission/milestone-v1.md).
