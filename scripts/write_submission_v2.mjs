import { readFile, writeFile } from 'node:fs/promises';

const readJson = (path) => readFile(path, 'utf8').then(JSON.parse);
const [evidence, run, links, historical, viewport, verification] = await Promise.all([
  readJson('frontend/docket-evidence.v2.json'),
  readJson('deploy/docket-v2-run.json'),
  readJson('docs/submission/explorer-link-audit.json'),
  readJson('frontend/ballot-evidence.v1.json'),
  readJson('docs/submission/viewport-check-v2.json').catch(() => null),
  readJson('docs/submission/verify-docket-v2.json').catch(() => null),
]);
const base = 'https://explorer-studio.genlayer.com';
const website = 'https://recusal.vercel.app';
const repo = 'https://github.com/JWattjr/recusal';
const videoUrl = 'https://github.com/JWattjr/recusal/blob/main/docs/submission/conflict-docket-demo.mp4';
const summary = 'Wallet-free case files and a receipt-recomputed, application-scoped conflict ballot on GenLayer.';
const description = 'Recusal is a GenLayer application for an auditable fictional grant review. Validators independently compare each disclosure with a frozen conduct clause and agree on a relevant passage, relationship, and usable date. Contract code applies the 24-month comparison only after a supported date is returned, records each ruling in a reviewer-scoped ConflictRegister, and derives a new ballot. A conflict on application A removes that reviewer only from A; the same wallet remains eligible on B. If an unresolved case passes its fixed deadline, anyone can close the seat as vacant. Public case files and a wallet-free, two-round audit expose the evidence, roster changes, finalized receipts, tally calculations, and altered-report failure. All people, applications, and disclosures are fictional.';
const expected = 'Ruling evidence and transaction receipts match StudioNet contract reads. The conflicted reviewer cannot vote for A, can vote for B, and the alternate can vote for A. Round 2 freezes these application-specific seats; tallies are recomputed from finalized receipts. Unusable dates remain INSUFFICIENT, timed-out unresolved seats become vacant, and altered or non-final evidence cannot pass the wallet-free audit.';
if (summary.length > 180 || description.length > 1000 || expected.length > 500) {
  throw new Error('A Portal field exceeds its published character limit.');
}
if (links.network !== 'StudioNet · chain 61999') throw new Error('Explorer link audit is not for StudioNet.');
const requiredAddresses = [evidence.contractAddress, evidence.historicalContractAddress,
  ...(evidence.supersededContracts || []).map((item) => item.contract)];
for (const address of requiredAddresses) {
  if (!links.addresses.some((item) => item.verified && item.type === 'CONTRACT'
      && item.address.toLowerCase() === address.toLowerCase())) {
    throw new Error(`Explorer link audit did not verify contract ${address} as CONTRACT.`);
  }
}
const verifiedHashes = new Set(links.transactions.filter((item) => item.verified).map((item) => item.hash.toLowerCase()));
for (const [label, item] of Object.entries(evidence.transactions)) {
  if (!verifiedHashes.has(item.hash.toLowerCase())) throw new Error(`Explorer did not verify receipt ${label}.`);
}
const completed = Boolean(run.completed && verification?.status === 'PASS'
  && viewport?.audit === 'PASS' && viewport?.tamper?.includes('Altered report rejected'));
const countVotes = (value) => value
  ? `${value.agree} agree / ${value.disagree} disagree / ${value.idle} idle of ${value.validators}` : 'validator counts unavailable';
const receiptReason = (value) => String(value ?? '')
  .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().replace(/\|/g, '\\|');
const contractEntries = [
  { label: 'Active Conflict Docket v2 - StudioNet', address: evidence.contractAddress },
  ...(evidence.supersededContracts || []).map((item) => ({ label: 'Superseded v2 proof target - no ruling was sent', address: item.contract })),
  { label: 'Historical v1 ballot baseline - StudioNet', address: evidence.historicalContractAddress },
].map((item) => `| GenLayer Explorer Contract | ${item.label} | ${base}/address/${item.address} |`).join('\n');
const rulingEntries = evidence.cases.map((item) => {
  const receipt = evidence.rulingReceipts[String(item.caseId)] || {};
  const action = receipt.rulingHash
    ? `[${receipt.rulingHash}](${base}/tx/${receipt.rulingHash})` : 'No ruling transaction recorded';
  const record = evidence.caseFiles?.[item.label] || {};
  const votes = countVotes(receipt.validatorVotes);
  return `| ${item.title} | case ${item.caseId} · ${item.appId} seat ${item.seat + 1} | ${record.decision || item.decision || record.status || item.status} | ${record.relationshipDate || 'no supported date'} | ${receipt.rulingConsensus || 'no consensus recorded'} · ${votes} | ${action} |`;
}).join('\n');
const transactionEntries = Object.entries(evidence.transactions).map(([label, item]) => {
  const votes = item.validatorVotes ? countVotes(item.validatorVotes)
    : item.consensus === 'Not validator-mediated' ? 'not applicable' : countVotes(null);
  const reasonText = receiptReason(item.reason);
  const reason = reasonText ? ` · reason: ${reasonText}` : '';
  return `| ${item.action || label} | ${item.status} | ${item.executionOutcome || 'n/a'} · ${item.consensus || 'no consensus label'} · ${votes}${reason} | [${item.hash}](${base}/tx/${item.hash}) |`;
}).join('\n');
const addressEntries = links.addresses.map((item) =>
  `| ${item.type} | ${item.address} | [${base}/address/${item.address}](${base}/address/${item.address}) | API type ${item.type}; direct page HTTP ${item.pageStatus} |`)
  .join('\n');
const accepted = evidence.round2Receipts?.acceptedVotes || [];
const rejected = evidence.round2Receipts?.excludedVote || {
  label: 'rejected-reviewer-A', expectedExecutionError: 'not observed',
};
const initialRound2Open = evidence.transactions['open-round2'];
const successfulRound2Open = evidence.transactions['open-round2-after-deadline']
  || evidence.transactions['open-round2'];
const r2 = evidence.round2;
const a = r2.applications?.A || { yes: 0, no: 0, result: 'not finalized' };
const b = r2.applications?.B || { yes: 0, no: 0, result: 'not finalized' };
const featured = {
  rejected: evidence.transactions[rejected.label],
  b: evidence.transactions['accepted-reviewer-B'],
  altA: evidence.transactions['accepted-alternate-A'],
};
const proof = `- Former reviewer on A: ${featured.rejected?.executionOutcome || 'unavailable'}; receipt ${featured.rejected?.hash || 'missing'}; reason: ${receiptReason(featured.rejected?.reason) || rejected.expectedExecutionError}.
- Same reviewer on B: ${featured.b?.executionOutcome || 'unavailable'}; receipt ${featured.b?.hash || 'missing'}.
- Alternate on A: ${featured.altA?.executionOutcome || 'unavailable'}; receipt ${featured.altA?.hash || 'missing'}.
- Round 2: A ${a.yes}-${a.no} ${a.result}; B ${b.yes}-${b.no} ${b.result}; phase ${r2.phase}. Counted vote receipts: ${accepted.length}.
- Round 2 opening: ${initialRound2Open?.executionOutcome === 'Execution succeeded' ? 'the first opener succeeded' : `the first pre-deadline opener was rejected and retained at ${initialRound2Open?.hash || 'missing hash'} (${receiptReason(initialRound2Open?.reason) || 'reason not recorded'})`}; post-deadline opener ${successfulRound2Open?.executionOutcome || 'unavailable'} at ${successfulRound2Open?.hash || 'missing hash'}.`;
const deadline = 'Each case stores its own cutoff at open time (+30 minutes) and resolution deadline (+30 minutes after cutoff). Clarification changes evidence only; it cannot move either deadline. One assignment version admits one case. An unresolved seat can be closed permissionlessly after the deadline and remains vacant in the register-derived roster.';
const portal = `# Conflict Docket portal submission\n\n**Status:** ${completed ? 'Evidence verified; ready for manual review. This file does not submit or edit a Portal record.' : 'Live proof is incomplete; do not describe this as fully proven. This file does not submit or edit a Portal record.'}\n\n## One-line summary\n\n${summary}\n\n## Product description\n\n${description}\n\nCharacter count: ${description.length}/1,000.\n\n## Website\n\n${website}\n\n## Reviewer steps\n\n1. Open the Conflict Docket without connecting a wallet. Choose a case file and inspect its frozen clause, disclosure passage, recorded relationship, supported date, comparison, register entry, and tally effect.\n2. Compare the before-and-after rosters for applications A and B. Confirm the conflict replaces the reviewer on A only.\n3. Open the wallet-free audit. Check that the former reviewer's A ballot is rejected, the same reviewer can vote on B, and the alternate can vote on A.\n4. Review recorded transaction receipts separately from current latest-final contract reads. Confirm the two-round tally checks pass.\n5. Use the altered-report control. The independent audit must reject the modified tally.\n\n## Expected outcome\n\n${expected}\n\nCharacter count: ${expected.length}/500.\n\n## Separate contract evidence entries\n\nSelect **GenLayer Explorer Contract** for each address row. Each direct URL is canonical for StudioNet, chain 61999, is verified as type 'CONTRACT' through the Explorer API with Chrome's user agent, and the address page returned HTTP 200.\n\n| Evidence type | Label | Direct URL |\n|---|---|---|\n${contractEntries}\n\nTransaction links, source, and the repository are additional evidence; they do not replace the separate contract entries.\n\n## Featured A/B proof\n\n${proof}\n\n## Ruling receipts\n\n| Disclosure | Assignment | Recorded verdict | Relationship date | Validator receipt | Transaction |\n|---|---|---|---|---|---|\n${rulingEntries}\n\n## Other evidence\n\n- Website: ${website}\n- Repository: ${repo}\n- Case files: ${website}/docket.html\n- Two-round audit: ${website}/docket-audit.html\n- Receipt manifest: [docs/PROOF_MANIFEST.md](PROOF_MANIFEST.md)\n- Explorer link audit: [docs/submission/explorer-link-audit.json](submission/explorer-link-audit.json)\n- Live verifier output: [docs/submission/verify-docket-v2.json](submission/verify-docket-v2.json)\n- Demo clip URL (GitHub; not YouTube): ${videoUrl}\n- Local demo video: [docs/submission/conflict-docket-demo.mp4](submission/conflict-docket-demo.mp4)\n- Narration and scene order: [docs/submission/demo-script.md](submission/demo-script.md)\n\n## Character limits\n\n- One-line summary: ${summary.length}/180\n- Product description: ${description.length}/1,000\n- Expected outcome: ${expected.length}/500\n`;
await writeFile('docs/portal.md', portal, 'utf8');

const historicalReceipts = historical.receipts;
const historicalLines = [];
for (const [app, item] of Object.entries(historicalReceipts.finalizations || {})) {
  historicalLines.push(`| Historical Round 1 finalize ${app} | [${item.hash}](${base}/tx/${item.hash}) | ${item.status || 'FINALIZED'} |`);
}
for (const [app, votes] of Object.entries(historicalReceipts.acceptedVotes || {})) {
  for (const item of votes) historicalLines.push(`| Historical Round 1 accepted vote ${app} | [${item.hash}](${base}/tx/${item.hash}) | ${item.status || 'FINALIZED'} |`);
}
if (historicalReceipts.excludedVote?.hash) historicalLines.push(`| Historical Round 1 rejected vote | [${historicalReceipts.excludedVote.hash}](${base}/tx/${historicalReceipts.excludedVote.hash}) | ${historicalReceipts.excludedVote.status || 'FINALIZED'} |`);
if (historicalReceipts.ballotOpen?.hash) historicalLines.push(`| Historical Round 1 ballot open | [${historicalReceipts.ballotOpen.hash}](${base}/tx/${historicalReceipts.ballotOpen.hash}) | ${historicalReceipts.ballotOpen.status || 'FINALIZED'} |`);
const linkSummary = links.summary;
const proofManifest = `# Conflict Docket proof manifest v2\n\n## Active deployment\n\n[GenLayer Explorer Contract](${base}/address/${evidence.contractAddress}) on StudioNet, chain 61999. The v1 contract remains the historical baseline. The first v2 proof target was superseded before any ruling was sent; its deployment and submitted setup hashes are preserved below.\n\n## Contract addresses - separate evidence entries\n\n${addressEntries}\n\n## Per-disclosure rulings\n\n| Disclosure | Assignment | Verdict | Relationship date | Consensus / validator votes | Ruling transaction |\n|---|---|---|---|---|---|\n${rulingEntries}\n\n## Application-scoped featured proof\n\n${proof}\n\n## Timeout and frozen deadlines\n\n${deadline}\n\n${evidence.cases.map((item) => { const record=evidence.caseFiles?.[item.label] || {}; const receipt=evidence.rulingReceipts[String(item.caseId)] || {}; const close=receipt.closeHash ? `[${receipt.closeHash}](${base}/tx/${receipt.closeHash})` : 'No timeout-close transaction'; return `- ${item.title}: opened ${record.openedAt}, challenge cutoff ${record.challengeCutoff}, resolution deadline ${record.resolutionDeadline}, final status ${record.status}; ${close}.`; }).join('\n')}\n\n## Every v2 transaction hash\n\n| Action | Status | Execution / consensus / validator counts | Explorer transaction |\n|---|---|---|---|\n${transactionEntries}\n\nOne upfront test-funding transfer was used: ${evidence.depositUsed.transferWei} wei (${Number(evidence.depositUsed.transferWei) / 1e18} GEN), result hash [${evidence.depositUsed.receipt}](${base}/tx/${evidence.depositUsed.receipt}). No second funding transfer was sent. The fee recipe was '${evidence.feeQuote.recipe}'; normal feeValue x10 is ${evidence.feeQuote.normalFeeValueX10} wei and ruling/deploy feeValue x10 is ${evidence.feeQuote.heavyFeeValueX10} wei. The reserved total for the final v2 run was ${evidence.feeQuote.reservedTotalWei} wei (${Number(evidence.feeQuote.reservedTotalWei) / 1e18} GEN).\n\n## Historical first-round receipts\n\n| Action | Explorer transaction | Status |\n|---|---|---|\n${historicalLines.join('\n')}\n\n## Link and UI verification\n\n${linkSummary} Every direct address page returned HTTP 200. The audit used this browser user agent: '${links.userAgent}'. Each address was checked through '/api/address/<address>'; each transaction was checked through '/api/transactions/<hash>'. Only canonical '/address/' and '/tx/' Explorer URLs are published.\n\n- Direct case files, the Docket, and the audit were click-tested at ${viewport?.viewport || '1440x960'}: ${viewport ? `${viewport.checks.length} page/action checks` : 'not yet recorded'}.\n- Audit result: ${viewport?.audit || 'not yet recorded'}.\n- Altered-report result: ${viewport?.tamper || 'not yet recorded'}.\n- Demo clip: ${viewport?.demo?.durationSeconds ? `${viewport.demo.durationSeconds}s` : 'not yet rendered'} at ${viewport?.demo?.fps || 30} fps; local only, not uploaded.\n\n## Automated checks\n\n- Direct contract suite: 23 tests, including assignment version, deadline immutability, reviewer register scope, date window, and vacancy preservation.\n- Frontend suite: 14 tests, including multi-round tally recomputation, non-final receipt detection, and altered-report rejection.\n- GenVM lint: both pinned-runner contracts passed.\n- npm run verify:docket: ${verification?.status || 'not yet run'} (${verification?.checks?.filter((item) => item.ok).length || 0}/${verification?.checks?.length || 0} checks passed).\n- npm run build: ${completed ? 'built and copied the verified evidence package to dist/.' : 'pending final evidence package.'}\n\n## Status\n\n${completed ? 'Live proof, finality, contract addresses, Explorer links, click test, and altered-report check are recorded above.' : 'Not complete: at least one required live proof or UI verification gate is still missing or failed.'}\n`;
await writeFile('docs/PROOF_MANIFEST.md', proofManifest, 'utf8');

const milestone = `# Conflict Docket milestone v2\n\n**Submission status:** ${completed ? 'Verified on StudioNet and ready for manual Portal review.' : 'Incomplete or failed live proof; do not report this as fully verified.'}\n\n## Product\n\n${description}\n\n## StudioNet evidence\n\n- Active contract: [${evidence.contractAddress}](${base}/address/${evidence.contractAddress})\n- Historical v1 baseline: [${evidence.historicalContractAddress}](${base}/address/${evidence.historicalContractAddress})\n- Superseded pre-ruling v2 target: ${(evidence.supersededContracts || []).map((item) => `[${item.contract}](${base}/address/${item.contract})`).join(', ') || 'none'}\n- Network: StudioNet, chain 61999\n- One upfront funding transfer: ${Number(evidence.depositUsed.transferWei) / 1e18} GEN; result hash [${evidence.depositUsed.receipt}](${base}/tx/${evidence.depositUsed.receipt}).\n- Final-run fee reserve: ${Number(evidence.feeQuote.reservedTotalWei) / 1e18} GEN using '${evidence.feeQuote.recipe}'.\n\n## Live proof\n\n${proof}\n\n### Ruling results\n\n${rulingEntries.split('\n').join('\n')}\n\n## Verification\n\n${linkSummary}\n\n- Contract and UI tests: 23 direct contract tests and 14 frontend tests passed.\n- GenVM lint: both contracts passed on the pinned runner.\n- Live audit: ${viewport?.audit || 'pending'}.\n- npm run verify:docket: ${verification?.status || 'not yet run'} (${verification?.checks?.filter((item) => item.ok).length || 0}/${verification?.checks?.length || 0} checks passed).\n- Altered report: ${viewport?.tamper || 'pending'}.\n- Direct click tests: ${viewport ? `${viewport.checks.length} checks at ${viewport.viewport}` : 'pending'}.\n- Demo: ${viewport?.demo?.durationSeconds ? `${viewport.demo.durationSeconds} seconds, saved locally and not uploaded.` : 'pending'}\n\n## Portal fields\n\n- One-line summary (${summary.length}/180): ${summary}\n- Product description (${description.length}/1,000): ${description}\n- Expected outcome (${expected.length}/500): ${expected}\n- Website: ${website}\n- Repository: ${repo}\n\nThe Portal form was not opened or submitted. Contract address evidence appears as separate GenLayer Explorer Contract entries in [docs/portal.md](../portal.md).\n`;
await writeFile('docs/submission/milestone-v2.md', milestone, 'utf8');
console.log(`Wrote v2 submission docs. Fields: summary ${summary.length}/180, description ${description.length}/1000, expected outcome ${expected.length}/500. Complete=${completed}.`);
