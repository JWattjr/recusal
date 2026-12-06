# Architecture · Conflict Docket

The application preserves the prior v1 deployment as a historical first-round baseline and adds a v2 GenLayer contract for explainable rulings, reviewer registration, and a register-derived second ballot. The static site reads both contracts without a wallet. The write controls continue to use GenLayer’s SDK and an EIP-1193 provider when an authorized operator chooses to write.

## Responsibilities

- **`contracts/conflict_docket.py`:** freezes the policy, reference date, assignments, and per-case deadlines; runs the existing conflict ruling flow; validates the cited passage; applies supported date boundaries; writes each finalized decision to `conflict_register`; exposes reviewer-specific register reads and application eligibility; opens a Round 2 roster from the register; and enforces frozen-seat votes and tally finalization.
- **`contracts/recusal.py`:** remains the deployed Round 1 baseline. Its source includes the same tolerant model-JSON parsing behavior, while the historical on-chain address remains unchanged.
- **Validators:** reuse the existing `RECUSAL_POLICY_ADJUDICATION` prompt. They independently compare the described conduct, cited passage, decision, and supported date. They do not fetch web evidence, calculate the 24-month boundary, or choose replacement seats.
- **`frontend/docket.html` and `frontend/case.html`:** read the current register, case files, historical roster, Round 2 assignments, and vote state without a wallet. Case routes are directly loadable using `case.html?id=<id>`.
- **`frontend/docket-audit.html`:** reuses the six first-round audit checks, then validates the Round 2 contract and every published receipt. It recomputes each tally from successful finalized vote receipts, separately verifies the rejected A vote, and rejects altered report data.
- **`scripts/run_docket_live.mjs`:** deploys once, makes a single bounded test-funding transfer, and runs the contract’s writes through the shipped app controls with a local injected EIP-1193 test signer. The local journal stores submitted hashes before receipt polling and resumes without resubmitting a saved action.

## Ruling record

The frozen clause is: “A reviewer may not assess an applicant whose project work they directly supervised during the previous 24 months. Speaking at the same public event, without evidence of supervision, does not disqualify a reviewer.” The frozen reference date is 2026-11-23; the inclusive lower boundary is 2024-11-23.

`judge_case` uses the established prompt string. `_parse_model_object` strips a JSON code fence, parses the first object, ignores unknown keys, converts integer-like strings, and maps null values to zero. Semantic checks follow parsing and remain fail-closed: the decision must be a known enum, the quote must be a nonempty exact substring, and relationship and explanation must be usable strings. `adjudicate` uses `run_nondet_unsafe` so the validator evaluates the relationship independently. After consensus, code checks the supported date against the frozen window.

Each register entry contains the application id, verdict, supported relationship date, and SHA-256 of the consensus-recorded passage. `_conflicted` requires an exact application match. `get_eligible` starts with `baseSeats`; when a reviewer is conflicted, the first alternate who remains eligible and is not already seated fills that seat. That computation preserves a shared reviewer’s unaffected assignment.

## Deadlines and ballot enforcement

`open_case` stores `openedAt`, a cutoff 30 minutes later, and a resolution deadline 30 minutes after that. `clarify` does not recalculate them. `opened_versions` prevents duplicate cases for an assignment version. `close_expired` lets any caller vacate a seat after the resolution deadline. `open_round2` requires all cases resolved or closed and all challenge cutoffs passed; once the latest resolution deadline has passed, any caller can advance the round.

Round 2 copies the register-derived seats into a frozen roster. `vote_round2` checks that the sender matches the wallet frozen at that seat and that the application ballot is still open. `finalize_round2` counts only stored yes and no votes from occupied seats and waits until every occupied seat has voted. The final result and receipt audit use the same slot-by-slot tally rule.

## Evidence and boundaries

The historical contract, v2 contract, and each transaction use direct GenLayer Explorer `/address/` or `/tx/` links. `docs/submission/milestone-v2.md` records which links were checked against the Explorer API. Transaction receipts are immutable historical evidence; current contract reads are fetched separately at latest-final. The independent audit fails closed when the RPC is unavailable, a receipt is missing or non-finalized, a call decodes to different arguments, a wallet differs from the frozen roster, or a recomputed tally differs from the contract.

All people and disclosures are fictional. Test keys are local and gitignored. No identity verification or additional identity contract is required for this demonstration.
