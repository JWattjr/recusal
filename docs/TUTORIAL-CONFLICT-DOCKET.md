# Tutorial: Conflict Docket

This tutorial follows the actual v2 source in `contracts/conflict_docket.py` and the public pages in `frontend/`. The application is a fictional grants review. Its example people, projects, dates, and disclosures are made up; the useful part is the workflow that freezes evidence, records an explainable ruling, scopes a reviewer change, and verifies each ballot from public receipts.

## 1. Freeze the assignment and evidence

The contract constructor creates the round, the policy clause, and a frozen reference date of `2026-11-23`. The reviewer seats and alternate order are stored per application. `configure_wallets` can replace the demonstration addresses before assignments open. Once `open_assignments` changes the phase to `CHALLENGES`, the wallet map is frozen.

`open_case(app_id, seat, passage, relationship_date)` stores a specific application, seat, and assignment version with the cited disclosure. It also stores `openedAt`, `challengeCutoff`, and `resolutionDeadline` on that case. The cutoff is thirty minutes after the open time; the resolution deadline is thirty minutes after the cutoff. Those timestamps are written once. A clarification can replace the passage once, but it retains the original deadlines. `opened_versions` prevents the same disclosure from reopening the same assignment version. A new version is possible only after the assignment changes.

The main A/B ballots represent the cross-application example. Calibration cases use isolated fictional applications C and D. They exercise panel-only evidence, 23- and 25-month boundary dates, a relationship with no usable date, paraphrased work authority, and a decoy use of the word “supervisor.” C and D never enter the A/B ballots; their outcomes therefore cannot silently change the featured reviewer’s A/B assignment.

## 2. Reuse the ruling prompt and validate its output

`judge_case` keeps the established `RECUSAL_POLICY_ADJUDICATION` prompt. It asks the validators to judge the substance of the described conduct, quote a verbatim passage, identify the relationship, and return a relationship date only when that date is explicit in the quote. It explicitly says that the title “supervisor” is neither necessary nor sufficient. The contract does not fetch web evidence and the v2 source does not add another model prompt.

Before interpreting the answer, `_parse_model_object` removes a surrounding Markdown code fence, parses the first JSON object, ignores keys outside the five expected fields, converts `null` to `0`, and converts integer-like strings to integers. This makes formatting variations less brittle. It does not make a weak answer acceptable: `judge_case` then checks the decision enum, requires the quote to be a nonempty substring of the disclosure, and requires a concrete relationship and explanation. A missing or wrongly typed value is rejected by those checks rather than treated as favorable evidence.

The leader proposes a ruling inside `adjudicate`. Each validator independently calls the same `judge_case` function and compares its decision and supported date with the proposal. If the passage differs from the validator’s own quote, the validator evaluates that proposed citation against the full disclosure. This is how the application checks the conduct independently while keeping the policy interpretation in the established prompt.

Only after the semantic check does code compare a supported date with the frozen reference. The frozen cutoff is `2024-11-23`. A supported date on or after that cutoff and no later than `2026-11-23` is inside the 24-month window. An earlier date becomes `NO_CONFLICT`; a date after the reference becomes `INSUFFICIENT`. If a validator finds conduct that would meet the clause but its passage contains no usable date, the resulting ruling is `INSUFFICIENT`. The contract does not accept the submitter’s separate date claim in place of the date tied to the cited evidence.

## 3. Record the ruling in ConflictRegister

For each adjudication, the contract computes SHA-256 over the quoted passage and appends a compact entry to `conflict_register` under the reviewer address. Each entry stores the application, verdict, relationship date, and quote hash. The case also stores the full clause, passage, relationship description, explanation, supported date, and ruling history. That gives the register a compact index while keeping the case file independently inspectable.

`get_conflict_register(reviewer)` returns that reviewer’s recorded entries. `_conflicted(application, reviewer)` only treats an entry as disqualifying when both the application matches and the verdict is `CONFLICT`. An A conflict is therefore not a global ban: it leaves the same reviewer eligible on B.

`get_eligible(application)` starts from the frozen base seats. For a conflicted seat, it selects the first alternate who is not already seated and has no conflict on that application. If no alternate is eligible, the seat is vacant. `open_round2` copies those computed assignments into a new frozen ballot. `vote_round2` accepts a vote only from the wallet occupying that exact seat; the former reviewer cannot bypass the changed A roster by calling the contract directly.

## 4. Close unresolved cases without moving deadlines

An unresolved case cannot remain open forever. After its frozen resolution deadline, `close_expired` is callable by anyone and changes the seat to `EXPIRED_VACANT`. It does not change the original cutoff or create a replacement case for the same assignment version. `open_round2` requires all recorded cases to be resolved or closed and every challenge cutoff to have passed. The steward may open in the timely path; after the latest resolution deadline, any caller can advance. This keeps a missed steward action from holding the round indefinitely.

The ballot itself is immutable after it opens. Each occupied seat must submit exactly one vote. A vacancy cannot vote, and a result cannot be finalized until all occupied seats have voted. The contract computes yes/no counts from stored vote slots and changes the round to `FINALIZED` after A and B have both finalized.

## 5. Inspect a case and verify both rounds

`frontend/case.html?id=<case-id>` is a public route. It reads the case, reviewer register, Round 2, and historical Round 1 without asking for a wallet. It presents the frozen clause, the exact consensus-recorded quote, relationship, date, date-window comparison, quote hash, relevant receipts, and A/B before-and-after tallies. C/D case pages also show the A/B totals and state that calibration cases do not change those ballots.

The independent audit combines two deployed contracts. The v1 StudioNet address remains the historical first-round baseline. The v2 contract provides the register-derived second round. `conflict-docket-audit.js` reuses the original six ballot checks for Round 1, then checks Round 2’s final state, register scope, eligible roster, receipt destinations and senders, each decoded call, finality, the separate rejected A vote, and all seven ruling receipts. It recomputes both Round 2 tallies by matching every occupied seat to exactly one finalized successful vote receipt. A missing, changed, duplicated, or non-final receipt cannot be reported as a pass.

The audit page also changes a copy of the A tally and runs the same validator again. That altered report must fail against the live read and receipts. The download button remains available only after the unchanged report passes. The site labels transaction receipts as recorded actions and contract reads as current state so a static receipt is never confused with a fresh read.
