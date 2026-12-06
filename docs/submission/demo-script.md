# Recusal v1 · Independent Ballot Audit Demo

**Runtime:** approximately 47 seconds

**Voice:** Kokoro, `af_heart`

**Capture:** isolated Chrome session on the public production audit page; no wallet provider was present.

| Time | On screen | Narration |
|---|---|---|
| 0:00–0:05 | Production audit page and passing status | “Recusal checks finalized StudioNet receipts without a connected wallet.” |
| 0:05–0:15 | Frozen policy clause, disclosure passage, relationship finding, and supported date | “Validators assess conduct against the frozen clause, cite the disclosure, and establish the relationship. Code applies the twenty-four-month rule once a date is supported.” |
| 0:15–0:23 | Before-and-after seats for applications A and B | “The same reviewer held seats on A and B. The conflict replaces the reviewer on A while preserving the unrelated assignment on B.” |
| 0:23–0:33 | A tally and separate rejected ballot receipt | “The former reviewer’s A ballot finalized as a transaction, but execution rejected the vote for frozen-seat eligibility. This rejection is on-chain.” |
| 0:33–0:40 | B counted reviewer receipt, then A alternate receipt | “The reviewer’s B vote and alternate’s A vote count. The audit checks each receipt and recomputes both results.” |
| 0:40–0:47 | Downloaded evidence report, altered vote report rejected by the page | “Download the evidence package and recheck it with the read-only command. Changing a vote makes verification fail.” |

The final frame is the production audit showing **Required evidence did not match** for the altered package. The submitted contract, receipts, and frozen round are never modified by the demo.
