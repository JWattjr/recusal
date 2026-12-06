# Proof manifest

## Corrected Recusal deployment

[GenLayer Explorer Contract](https://explorer-studio.genlayer.com/address/0xDe204F44c38E935674a98C2D1Ee91d42f4a89C4B) on StudioNet, chain 61999.

The live app controls and GenLayer SDK submitted this round using an injected EIP-1193 provider and gitignored test keys. A submitted date claim differed from the cited relationship date. The ruling used the cited date. An unrelated filing date and a date after the frozen reference date both produced `INSUFFICIENT` on B, which expired into a vacant seat. Before all occupied seats voted, StudioNet rejected `finalize('A')`. A and B then both finalized YES after every occupied seat voted.

| Action | Transaction | Status | Execution outcome |
|---|---|---|---|
| Deploy wallet path verification contract | [0x6175a1af64b09c1534e19546fa6ef71ab7f698ffa57e5e95b9f1f7537cb1529e](https://explorer-studio.genlayer.com/tx/0x6175a1af64b09c1534e19546fa6ef71ab7f698ffa57e5e95b9f1f7537cb1529e) | FINALIZED | Execution succeeded |
| Freeze wallet map | [0x723df1cc17dab591e1bcf0d14aff4a07db74515d249db9f0daf9189931476120](https://explorer-studio.genlayer.com/tx/0x723df1cc17dab591e1bcf0d14aff4a07db74515d249db9f0daf9189931476120) | FINALIZED | Execution succeeded |
| Open assignments | [0xfe4c0021ddffc081fd07b0cf8e85cbc7b54da2d456db452388ff46c6e75f4299](https://explorer-studio.genlayer.com/tx/0xfe4c0021ddffc081fd07b0cf8e85cbc7b54da2d456db452388ff46c6e75f4299) | FINALIZED | Execution succeeded |
| Open A disclosure | [0xa98fe2e7e798c9911efd38a08c0dafecf1b1b1b0544a35a3cabd9dcbd405a3c0](https://explorer-studio.genlayer.com/tx/0xa98fe2e7e798c9911efd38a08c0dafecf1b1b1b0544a35a3cabd9dcbd405a3c0) | FINALIZED | Execution succeeded |
| Open unresolved B disclosure | [0xb177eb93941903e9a1b6c8ac3f23336594a248a36a0fd12efe67ca7d7a0c7d8a](https://explorer-studio.genlayer.com/tx/0xb177eb93941903e9a1b6c8ac3f23336594a248a36a0fd12efe67ca7d7a0c7d8a) | FINALIZED | Execution succeeded |
| Record A conflict ruling | [0xac3f4398c6abf56b8610557dea49cf329bfb7b7b06dc9463902f477bc2139cb6](https://explorer-studio.genlayer.com/tx/0xac3f4398c6abf56b8610557dea49cf329bfb7b7b06dc9463902f477bc2139cb6) | FINALIZED | Execution succeeded |
| Record INSUFFICIENT for an unsupported date claim | [0x511675c0f8400338832de94cba8563f0527e3d8e1a3d2d023458447b48b27ac9](https://explorer-studio.genlayer.com/tx/0x511675c0f8400338832de94cba8563f0527e3d8e1a3d2d023458447b48b27ac9) | FINALIZED | Execution succeeded |
| Clarify B with a date after the frozen reference date | [0x631a929ff20a92bcdc6ebafb9f2de2ac10fc4d64ee0c11beacee33f56b85e1e2](https://explorer-studio.genlayer.com/tx/0x631a929ff20a92bcdc6ebafb9f2de2ac10fc4d64ee0c11beacee33f56b85e1e2) | FINALIZED | Execution succeeded |
| Record INSUFFICIENT for the future date | [0xeaab7dac4eab7da3b1aeebcce88949a47aec26a80b770205f7e46782d6310011](https://explorer-studio.genlayer.com/tx/0xeaab7dac4eab7da3b1aeebcce88949a47aec26a80b770205f7e46782d6310011) | FINALIZED | Execution succeeded |
| Close expired B seat as a vacancy | [0x2c913a8ccd058878a9c1e30fd5c3def6624365ddcb728577df72367680b41cba](https://explorer-studio.genlayer.com/tx/0x2c913a8ccd058878a9c1e30fd5c3def6624365ddcb728577df72367680b41cba) | FINALIZED | Execution succeeded |
| Freeze the ballot | [0xff8c5b3c120130b9d21278e596ce6ad29a2e356ecc3724bae29381878e88f2a8](https://explorer-studio.genlayer.com/tx/0xff8c5b3c120130b9d21278e596ce6ad29a2e356ecc3724bae29381878e88f2a8) | FINALIZED | Execution succeeded |
| Former reviewer vote on A | [0xb4c50e57309807ca898fd3bb52b41f503a6eee707549d2469d8131d4eb65b065](https://explorer-studio.genlayer.com/tx/0xb4c50e57309807ca898fd3bb52b41f503a6eee707549d2469d8131d4eb65b065) | FINALIZED | Execution rejected: wallet is not eligible for this frozen seat |
| Shared reviewer vote on B | [0x90adf8216d8876330e4b6008dd2f36b9350a0e9224f24d5b99d72e72040f17a3](https://explorer-studio.genlayer.com/tx/0x90adf8216d8876330e4b6008dd2f36b9350a0e9224f24d5b99d72e72040f17a3) | FINALIZED | Execution succeeded |
| Alternate vote on A | [0x04524c52612e433a02e998b66e353956466dacb7510e58aac986081546419143](https://explorer-studio.genlayer.com/tx/0x04524c52612e433a02e998b66e353956466dacb7510e58aac986081546419143) | FINALIZED | Execution succeeded |
| Reject premature finalization of A | [0xc63f2d5c18740b42fda473d7fe7fa5c00ce8bb97523213c07f46d130eb0ea6c6](https://explorer-studio.genlayer.com/tx/0xc63f2d5c18740b42fda473d7fe7fa5c00ce8bb97523213c07f46d130eb0ea6c6) | FINALIZED | Execution rejected: all occupied seats must vote before finalization |
| Reviewer two vote on A | [0x752f494b6d3de0aea6324abed919c5096ad534330998479918da60e4bd68d068](https://explorer-studio.genlayer.com/tx/0x752f494b6d3de0aea6324abed919c5096ad534330998479918da60e4bd68d068) | FINALIZED | Execution succeeded |
| Reviewer three vote on A | [0x7081c6e6e4b0d9e6d2a86f23fbfa30733a81bb3208e5bae26a43d4e73aa62472](https://explorer-studio.genlayer.com/tx/0x7081c6e6e4b0d9e6d2a86f23fbfa30733a81bb3208e5bae26a43d4e73aa62472) | FINALIZED | Execution succeeded |
| Reviewer two vote on B | [0x89f98c212c7868a2e11c37161447970ecf4f31b0f8fb8f400315854d1d60a42c](https://explorer-studio.genlayer.com/tx/0x89f98c212c7868a2e11c37161447970ecf4f31b0f8fb8f400315854d1d60a42c) | FINALIZED | Execution succeeded |
| Finalize A | [0x29d62a522f4c5ebeb68f43dfac333d81a4c7b0d810478ada62d6a6eedf989678](https://explorer-studio.genlayer.com/tx/0x29d62a522f4c5ebeb68f43dfac333d81a4c7b0d810478ada62d6a6eedf989678) | FINALIZED | Execution succeeded |
| Finalize B | [0x196458119dbd7c1b7ae8a2d57947bc4c561a16765b35336740e253e115a6e9be](https://explorer-studio.genlayer.com/tx/0x196458119dbd7c1b7ae8a2d57947bc4c561a16765b35336740e253e115a6e9be) | FINALIZED | Execution succeeded |

[Direct regression checks](../tests/direct/test_recusal.py) · [StudioNet app-path checks](../scripts/verify-wallet-path.mjs)

## Independent ballot audit v1

The wallet-free [audit page](https://recusal.vercel.app/audit.html) checks `get_round` at latest-final and retrieves the ballot-open, accepted-vote, finalization, and separately rejected-vote transactions listed above. Its versioned JSON export is independently rechecked by the same validation module used in the page:

```powershell
npm run verify:ballot -- <evidence-package.json>
```

The verifier decodes GenLayer calldata, checks sender/destination/finality/execution, validates each occupied seat exactly once, rejects vacancy votes, recomputes the application tallies, and verifies the rejected vote's execution rollback. The release adds no chain transactions and does not change the deployed contract.

## Original submission evidence

**Status: live on StudioNet (chain 61999). Every case below ran through consensus; nothing here is simulated.** Recorded by `scripts/live_run.py` (state in `deploy/live.json`), signed by gitignored test keys, never by a person's wallet.

## Contract

- GenLayer Explorer Contract: <https://explorer-studio.genlayer.com/address/0x1B18Bf76D50352C174aEeBAf1BeD9815CE3A43a3>
- Runner: `py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6`
- The previous deployment (`0x59554770929B857bb3DED3AD971979505eEE8138`) is retired: it hardcoded a 2027-01-15 challenge cutoff, so no ballot could open for seven weeks. This deployment gives every case its own windows: challenge cutoff 30 minutes after opening, resolution deadline 30 minutes later.

## Featured proof: one reviewer, two applications

| Claim | Evidence |
|---|---|
| The former reviewer (Rowan Hale) is replaced on A only | Case 1 ruled `CONFLICT`; A seat 1 now holds alternate 1 (assignment version 2); B seat 1 still holds the same wallet (version 1). |
| That wallet cannot vote on A, even bypassing the app | Its vote transaction finalized with an execution error: `wallet is not eligible for this frozen seat` ([receipt](https://explorer-studio.genlayer.com/tx/0xb63168eb29e055bac7e95b577705861d013a0674501cf427c97d614458c79091)). The rejection occurred during **execution** on StudioNet, after submission. |
| The same wallet can vote on B; the alternate can vote on A | Both votes accepted ([B](https://explorer-studio.genlayer.com/tx/0x2cba91ef0bb500b450b7e84445b0779fb25cb4b99f764e7547a8e18d18f55aa8), [A](https://explorer-studio.genlayer.com/tx/0x71b04de4efb660c9bb60978d5884c4359a5304f7cfeb249360edbb6926ccada5)). |
| Retained, clarified and vacated seats behave as specified | Case 2 `NO_CONFLICT` (kept). Case 3 `INSUFFICIENT`, then one clarification, then `NO_CONFLICT` (kept). Case 4 `INSUFFICIENT`, never clarified, expired: seat vacant, and the reviewer's vote on it was rejected on-chain ([receipt](https://explorer-studio.genlayer.com/tx/0x9a92d62d1766131ae4dbf889b481beee72a78a9b167896c16f4bd41ee813333f)). |
| Outcome | A `YES` (votes 1, 1, 0 across seats 1 to 3), B `YES` (1, 1, vacancy). Round phase `FINALIZED`. |

## Transactions

| Action | Receipt |
|---|---|
| Deploy Recusal contract | [0x3502ea96…](https://explorer-studio.genlayer.com/tx/0x3502ea96b34393b967e4184f38460f18b157a7b536a2b947cad49d4e731567b7) |
| Freeze demonstration wallet map | [0x33f4b785…](https://explorer-studio.genlayer.com/tx/0x33f4b78535e2b1ff944f0d547e8996955f1d5bf756b98f7d1e0a6c10601dd347) |
| Open assignment roster | [0xe82e114f…](https://explorer-studio.genlayer.com/tx/0xe82e114f0a48bf5b82900e3e6400f71761eacffd8de6a05d6eed4d3ef02858be) |
| Open A case 1 (goals, approvals, assessment) | [0xaaa1e567…](https://explorer-studio.genlayer.com/tx/0xaaa1e56770138159742b81ef49722a4d2425d73de0f1fa0e7a77fb7e4c01a6f3) |
| Open A case 2 (same public panel) | [0xb47f64be…](https://explorer-studio.genlayer.com/tx/0xb47f64be1d822cfde245636b21a5be6dd3364cd523ae8bfd91fb3c2da1739b66) |
| Open A case 3 ("we worked together") | [0xd9087454…](https://explorer-studio.genlayer.com/tx/0xd908745456644c6e7871a8f531a9ea7c10da56fbe3deebea1548a0befab6d9b9) |
| Open B case 4 ("we worked together") | [0x9af01ee9…](https://explorer-studio.genlayer.com/tx/0x9af01ee9e2bfb10323239ed846320d2aea05dee00ee73a5d5d9031c0d2e56665) |
| Rule case 1: CONFLICT, seat replaced by alternate 1 | [0xe242811d…](https://explorer-studio.genlayer.com/tx/0xe242811d7c42b6e6ef09cb196baf50097fb6f92c6f702b610dc84c757b6ae8ae) |
| Rule case 2: NO_CONFLICT, seat kept | [0x955ce2dd…](https://explorer-studio.genlayer.com/tx/0x955ce2ddfed580a5c695b27717e55557f3b8531a7fee0a30ffebd01b58a247f3) |
| Rule case 3: INSUFFICIENT, seat on hold | [0xd34a00a2…](https://explorer-studio.genlayer.com/tx/0xd34a00a2f2065b9bb19e05d3a48c356e7a83b46076d64ca60f34bb20d572ffd5) |
| Rule case 4, attempt 1: malformed model answer, MAJORITY_DISAGREE, no state change | [0xc3473de8…](https://explorer-studio.genlayer.com/tx/0xc3473de8c38ce727722f1ae865f56fef7bbaddbf73a35537d328457f6e5609ef) |
| Rule case 4, attempt 2: INSUFFICIENT, seat on hold | [0xf390f0f7…](https://explorer-studio.genlayer.com/tx/0xf390f0f78971fc434d574b5f537222d701f10cd29ff6d4188927daa73165b639) |
| Clarify case 3 (the single clarification) | [0x91c956ea…](https://explorer-studio.genlayer.com/tx/0x91c956ea0c0ee9a094841004f5ec68c9f0d9fc940ed5aa53b2735340a51e13ce) |
| Re-rule case 3: NO_CONFLICT, seat kept | [0xe9b9d190…](https://explorer-studio.genlayer.com/tx/0xe9b9d190c635773621c1448a3b491199f37709c8ea75409ee85cefd9e3a2242d) |
| Close expired case 4: seat vacant | [0xef85dd3c…](https://explorer-studio.genlayer.com/tx/0xef85dd3c9fec526cde62749726724dda8a96aa9a4743e09294d3fd78067951e2) |
| Open ballot (eligible seats frozen) | [0x852f4faa…](https://explorer-studio.genlayer.com/tx/0x852f4faa1db5bf45827b680e9d4ed5f8af271ba052a89000bd58aca7c4b24997) |
| Former reviewer votes on A: REJECTED ON-CHAIN | [0xb63168eb…](https://explorer-studio.genlayer.com/tx/0xb63168eb29e055bac7e95b577705861d013a0674501cf427c97d614458c79091) |
| Alternate votes on A: accepted | [0x71b04de4…](https://explorer-studio.genlayer.com/tx/0x71b04de4efb660c9bb60978d5884c4359a5304f7cfeb249360edbb6926ccada5) |
| Reviewer two votes on A: accepted | [0xdb65c4db…](https://explorer-studio.genlayer.com/tx/0xdb65c4db485bd88ae996219c86853561d25fc1f9bd1def31f04694536cf588a6) |
| Reviewer three votes on A: accepted | [0x1a753a32…](https://explorer-studio.genlayer.com/tx/0x1a753a32afbf1ef5e88abd2639ec1b2de1d43e9b930cd36d0ce1fb93912f69b4) |
| Same former reviewer votes on B: accepted | [0x2cba91ef…](https://explorer-studio.genlayer.com/tx/0x2cba91ef0bb500b450b7e84445b0779fb25cb4b99f764e7547a8e18d18f55aa8) |
| Reviewer two votes on B: accepted | [0xe17f5028…](https://explorer-studio.genlayer.com/tx/0xe17f5028fc0adf6e404d0fa69a09a139a82e9ba107add2c8bd00823a61d67843) |
| Reviewer three votes on B vacant seat: REJECTED ON-CHAIN | [0x9a92d62d…](https://explorer-studio.genlayer.com/tx/0x9a92d62d1766131ae4dbf889b481beee72a78a9b167896c16f4bd41ee813333f) |
| Finalize A: YES (2 yes, 1 no) | [0x5ee9980b…](https://explorer-studio.genlayer.com/tx/0x5ee9980b5e75500517d17daa1dd020cac1ef82711aa9fa3d021f2b55f377941d) |
| Finalize B: YES (2 yes, vacancy casts no vote) | [0x3e6d5073…](https://explorer-studio.genlayer.com/tx/0x3e6d5073a9e3c3c2b4b2068207d99543baa20b31fa45b789517ef78f1b0b9080) |

Two receipts are expected failures by design (the rejected votes). One (case 4, attempt 1) is a consensus disagreement caused by a malformed model answer; it changed no state and was resubmitted.

## App wallet path

[GenLayer Explorer Contract for the verification round](https://explorer-studio.genlayer.com/address/0xa0077De3727EfF57C1CA39bb7823Fc396f52e829) on StudioNet, chain 61999.

The verification harness executes the app's JavaScript controls and GenLayer SDK with an injected EIP-1193 provider. The provider signs the SDK's StudioNet transaction envelopes with the project's ignored test keys. The verification round uses the same contract source as the completed public demo. The app's receipt tracker observed each submitted action reach finality and distinguished execution success from rejection.

| Action | Receipt | Final result |
|---|---|---|
| Deploy wallet path verification contract | [0x021b3831ac7b9b1d4ff49c7c3ab7923c1c9f1340dd51a62944beca97ab47e807](https://explorer-studio.genlayer.com/tx/0x021b3831ac7b9b1d4ff49c7c3ab7923c1c9f1340dd51a62944beca97ab47e807) | FINALIZED / Execution succeeded |
| Freeze wallet map | [0xcd594f1557b7453b5a0f82474c16cb2db814c92bbfb8360607e5a30cbe7eaa2d](https://explorer-studio.genlayer.com/tx/0xcd594f1557b7453b5a0f82474c16cb2db814c92bbfb8360607e5a30cbe7eaa2d) | FINALIZED / Execution succeeded |
| Open assignments | [0xcae43c62fbbc7fe9277e680bc4b0a264974d1a34a2bb5319fc3f3fb5ffe0d0f4](https://explorer-studio.genlayer.com/tx/0xcae43c62fbbc7fe9277e680bc4b0a264974d1a34a2bb5319fc3f3fb5ffe0d0f4) | FINALIZED / Execution succeeded |
| Open A disclosure | [0xa0429275f4bdf27ae86261c56d022c8c1aa5640702cd51f6d40b7535de30ec78](https://explorer-studio.genlayer.com/tx/0xa0429275f4bdf27ae86261c56d022c8c1aa5640702cd51f6d40b7535de30ec78) | FINALIZED / Execution succeeded |
| Open unresolved B disclosure | [0x8acb1a99564d1c34017145d83b48884d46bbd818094b8ea2058763080c3353cc](https://explorer-studio.genlayer.com/tx/0x8acb1a99564d1c34017145d83b48884d46bbd818094b8ea2058763080c3353cc) | FINALIZED / Execution succeeded |
| Record A conflict ruling | [0xbc81ab25008e7fcd9639de6bf7cebf3f77802575746cf7c231b8e13713fd8cab](https://explorer-studio.genlayer.com/tx/0xbc81ab25008e7fcd9639de6bf7cebf3f77802575746cf7c231b8e13713fd8cab) | FINALIZED / Execution succeeded |
| Close expired B seat as a vacancy | [0x7b37b1936759f7a2773af7e279039d0edea07a6d34965e71039a82634a798d6c](https://explorer-studio.genlayer.com/tx/0x7b37b1936759f7a2773af7e279039d0edea07a6d34965e71039a82634a798d6c) | FINALIZED / Execution succeeded |
| Freeze the ballot | [0x5378739dd1160ef3113d97066eff4ff1ac32e4e11cef69c177870bf1796bd00c](https://explorer-studio.genlayer.com/tx/0x5378739dd1160ef3113d97066eff4ff1ac32e4e11cef69c177870bf1796bd00c) | FINALIZED / Execution succeeded |
| Reject the former reviewer’s A vote | [0xe32ee6770fc0bb3f4ae479ef2766efce2fb84db40a5e108854cadc2e84af7d00](https://explorer-studio.genlayer.com/tx/0xe32ee6770fc0bb3f4ae479ef2766efce2fb84db40a5e108854cadc2e84af7d00) | FINALIZED / Execution rejected: wallet is not eligible for this frozen seat |
| Accept the same reviewer’s B vote | [0x9294f04e2b00d6871f1c8b85c6b2b0f04d6e3bb5aaca5e56d9c84ee8108fd5c7](https://explorer-studio.genlayer.com/tx/0x9294f04e2b00d6871f1c8b85c6b2b0f04d6e3bb5aaca5e56d9c84ee8108fd5c7) | FINALIZED / Execution succeeded |
| Accept the alternate’s A vote | [0x6756667aa6765cf35edbafc0ff4d225bed4fed97662b43e2ea5fd76b3d5f8492](https://explorer-studio.genlayer.com/tx/0x6756667aa6765cf35edbafc0ff4d225bed4fed97662b43e2ea5fd76b3d5f8492) | FINALIZED / Execution succeeded |
| Finalize A | [0x5e8c058aea2e0485c1fcf3a0b1650a8e30eff764bc3bac85d1e7e41aafe03aab](https://explorer-studio.genlayer.com/tx/0x5e8c058aea2e0485c1fcf3a0b1650a8e30eff764bc3bac85d1e7e41aafe03aab) | FINALIZED / Execution succeeded |
| Finalize B | [0xbf7c1b85b62d8178b41901a2cd0cc33257f4fdab8b00634ba7475638c049b1c9](https://explorer-studio.genlayer.com/tx/0xbf7c1b85b62d8178b41901a2cd0cc33257f4fdab8b00634ba7475638c049b1c9) | FINALIZED / Execution succeeded |

The same signer submitted both the rejected A vote and accepted B vote. The alternate signed the successful A vote. After the case deadline, a wallet other than the steward closed the vacant B seat and opened the ballot. Final public reads showed A and B at YES and B's expired seat empty in the frozen ballot.

## Test wallets (public addresses, fictional roles)

- steward: `0xAFfd6CcE80BB44406CcaC874241F913CcD0Ffae3`
- reviewer: `0x92c62D01102ED3c866720dC0a92004426402f27d`
- reviewer_two: `0xA0210946c7Cb12fed65ffcC06189Ed6425909e70`
- reviewer_three: `0xdC672271ab77c56d826289535A213d824d37B098`
- alternate_one: `0xC5ae7f0de1C462827401Cf25714AcB0558ED992b`
- alternate_two: `0xFA64C0Fb5899E9955020B5CAB33E36751f8c1Bc8`
- applicant_a: `0xb9515e3ed3AAD5A634bBb5cEC0ec274a73D9Cfd4`
- applicant_b: `0xE6077631278b00a55F56ecb7dCa71E269c2d1716`

## Limits

- StudioNet now enforces a fee policy; the scripts deposit ten times the quoted fee and the unused part is refunded.
- Mocked-LLM direct tests prove contract transitions; the live run proves validator agreement on these four disclosures only.
- One operator controls all demo wallets.
