# Recusal Portal revision

## Description

Recusal gives a grants panel a public record of an application-specific conflict ruling. GenLayer validators independently check the conduct and its explicit date against a frozen policy, citing the disclosure. Code applies the 24-month date window and keeps unsupported or future dates INSUFFICIENT. A confirmed conflict promotes an alternate only on the challenged application. The frozen ballot rejects the former reviewer on A while permitting the same wallet to vote on B. Unresolved seats can expire into a vacancy. Every occupied seat must vote before finalization. All people and disclosures are fictional.

## Website and demo

- [Inspect this ruling](https://recusal.vercel.app/#featured-ruling)
- [Original demo video](https://www.youtube.com/watch?v=kssoLo0jmxc)

## Reviewer steps

1. Open the live ruling without a wallet. Compare the quoted disclosure and policy with the before-and-after roster on A.
2. Open the three featured vote receipts. The former reviewer is rejected on A and votes on B. The alternate votes on A.
3. Open the evidence ledger and check the unsupported-date ruling, future-date ruling, and premature-finalization rejection. Compare them with the final A and B results.

## Expected outcome

The disclosed date controls the A ruling despite a different date claim. The former reviewer is rejected on A and votes on B. The alternate votes on A. An unsupported date and a future date both leave B’s challenged seat INSUFFICIENT until it expires into a vacancy. Early finalization of A is rejected. After every occupied seat votes, A and B finalize YES.

## Evidence entries

Use the direct address as a separate **GenLayer Explorer Contract** entry on the corrected submission.

| Type | Label | Link |
|---|---|---|
| GenLayer Explorer Contract | Corrected Recusal on StudioNet | [Contract](https://explorer-studio.genlayer.com/address/0xDe204F44c38E935674a98C2D1Ee91d42f4a89C4B) |
| GitHub Repository | Source | [JWattjr/recusal](https://github.com/JWattjr/recusal) |
| URL | Regression checks | [Direct tests](https://github.com/JWattjr/recusal/blob/main/tests/direct/test_recusal.py) |
| Transaction | Premature finalization rejected | [Receipt](https://explorer-studio.genlayer.com/tx/0xc63f2d5c18740b42fda473d7fe7fa5c00ce8bb97523213c07f46d130eb0ea6c6) |
| Transaction | Date claim overridden by the cited date | [Receipt](https://explorer-studio.genlayer.com/tx/0xac3f4398c6abf56b8610557dea49cf329bfb7b7b06dc9463902f477bc2139cb6) |
| Transaction | Unrelated date treated as insufficient | [Receipt](https://explorer-studio.genlayer.com/tx/0x511675c0f8400338832de94cba8563f0527e3d8e1a3d2d023458447b48b27ac9) |
| Transaction | Future date treated as insufficient | [Receipt](https://explorer-studio.genlayer.com/tx/0xeaab7dac4eab7da3b1aeebcce88949a47aec26a80b770205f7e46782d6310011) |
| URL | Complete transaction ledger | [Proof manifest](https://github.com/JWattjr/recusal/blob/main/docs/PROOF_MANIFEST.md) |
