import { readFile, writeFile } from 'node:fs/promises';
import { createClient } from 'genlayer-js';
import { studionet } from 'genlayer-js/chains';

const root = process.cwd();
const run = JSON.parse(await readFile(`${root}/deploy/docket-v2-run.json`, 'utf8'));
const supersededRun = JSON.parse(await readFile(`${root}/deploy/receipts/docket-v2/superseded-v2-run.json`, 'utf8'));
if (!run.contract || run.chainId !== 61999) throw new Error('A StudioNet v2 deployment is required before evidence can be built.');
const oldManifest = JSON.parse(await readFile(`${root}/frontend/ballot-evidence.v1.json`, 'utf8'));
const config = JSON.parse(await readFile(`${root}/frontend/config.json`, 'utf8'));
const client = createClient({ chain: studionet });
const decode = (value) => typeof value === 'string' ? JSON.parse(value) : value;
const read = async (method, args = []) => decode(await client.readContract({
  address: run.contract, functionName: method, args, transactionHashVariant: 'latest-final',
}));
const caseLabels = {
  'clear-conflict': 'Clear conflict · direct work authority',
  'clear-no-conflict': 'Clear no-conflict · same public panel',
  'boundary-23-months': 'Boundary · 23 months',
  'boundary-25-months': 'Boundary · 25 months',
  'unusable-date': 'Unusable relationship date',
  'paraphrased-relationship': 'Paraphrased relationship · milestones and review',
  'decoy-title': 'Decoy · supervisor label without authority',
  'timeout-vacancy-proof': 'Timeout · unresolved seat closed vacant',
};
const voteSpecs = {
  'rejected-reviewer-A': { application: 'A', seatIndex: 0, choice: 1, role: 'reviewer', excluded: true },
  'accepted-alternate-A': { application: 'A', seatIndex: 0, choice: 1, role: 'alternate_one' },
  'accepted-reviewer-two-A': { application: 'A', seatIndex: 1, choice: 1, role: 'reviewer_two' },
  'accepted-reviewer-three-A': { application: 'A', seatIndex: 2, choice: 0, role: 'reviewer_three' },
  'accepted-reviewer-B': { application: 'B', seatIndex: 0, choice: 1, role: 'reviewer' },
  'accepted-reviewer-two-B': { application: 'B', seatIndex: 1, choice: 1, role: 'reviewer_two' },
  'accepted-reviewer-three-B': { application: 'B', seatIndex: 2, choice: 0, role: 'reviewer_three' },
};
const timeoutLabel = (caseLabel) => {
  if (caseLabel === 'timeout-vacancy-proof') return 'close-timeout-vacancy-proof';
  const exact = caseLabel === 'unusable-date' ? 'timeout-vacancy' : `timeout-vacancy-${caseLabel}`;
  return run.transactions[exact] ? exact : '';
};
const transactions = {};
const calls = {};
const actionTitle = (label) => label.replaceAll('-', ' ').replace(/\b\w/g, (char) => char.toUpperCase());
const addTransaction = (label, hash, spec = null, targetAddress = run.contract, receiptOverride = null) => {
  if (!hash) return;
  const receipt = receiptOverride || run.receipts[label] || {};
  transactions[label] = {
    hash, action: actionTitle(label), status: receipt.status || run.outcomes[label]?.status || 'UNKNOWN',
    executionOutcome: run.outcomes[label]?.executionOutcome || receipt.executionOutcome || '',
    consensus: receipt.consensus || run.outcomes[label]?.consensus || '',
    validatorVotes: receipt.validatorVotes || run.outcomes[label]?.validatorVotes || null,
    validatorOutput: receipt.validatorOutput || [], reason: receipt.reason || run.outcomes[label]?.reason || '',
    targetAddress,
  };
  if (spec) calls[label] = { ...spec, to: targetAddress };
};
const wallets = run.walletAddresses;
addTransaction('deploy', run.deploymentHash, { method: 'deploy', args: [], from: wallets.steward, expectedExecution: 'SUCCESS' });
addTransaction('configure-wallets', run.transactions['configure-wallets'], {
  method: 'configure_wallets', args: [wallets.reviewer, wallets.reviewer_two, wallets.reviewer_three,
    wallets.alternate_one, wallets.alternate_two, wallets.applicant_a, wallets.applicant_b],
  from: run.submitters?.['configure-wallets'] || wallets.steward, expectedExecution: 'SUCCESS',
});
addTransaction('open-assignments', run.transactions['open-assignments'], {
  method: 'open_assignments', args: [], from: run.submitters?.['open-assignments'] || wallets.steward, expectedExecution: 'SUCCESS',
});
if (run.funding?.result) {
  transactions['funding-transfer'] = {
    hash: run.funding.result, action: 'Single upfront test funding transfer',
    status: 'FINALIZED', executionOutcome: 'Finalized funding transfer',
    consensus: 'Not validator-mediated', validatorVotes: null, validatorOutput: [], reason: '',
    targetAddress: run.funding.recipient, amountWei: run.funding.amountWei,
  };
}

const caseData = {};
for (const label of Object.keys(caseLabels)) {
  const id = String(run.caseIds?.[label] || '');
  if (!id) continue;
  const record = await read('get_case', [id]);
  caseData[label] = record;
  const openLabel = `open-${label}`;
  const ruleLabel = `rule-${label}`;
  const expireLabel = timeoutLabel(label);
  addTransaction(openLabel, run.transactions[openLabel], {
    method: 'open_case', args: [record.appId, Number(record.seat), record.passage, record.claimedRelationshipDate || ''],
    from: run.submitters?.[openLabel] || wallets.steward, expectedExecution: 'SUCCESS',
  });
  addTransaction(ruleLabel, run.transactions[ruleLabel], {
    method: 'adjudicate', args: [id], from: run.submitters?.[ruleLabel] || wallets.steward,
    expectedExecution: 'SUCCESS',
  });
  if (expireLabel) addTransaction(expireLabel, run.transactions[expireLabel], {
    method: 'close_expired', args: [id], from: run.submitters?.[expireLabel] || wallets.reviewer_three,
    expectedExecution: 'SUCCESS',
  });
}
addTransaction('open-round2', run.transactions['open-round2'], {
  method: 'open_round2', args: [], from: run.submitters?.['open-round2'] || wallets.reviewer_three,
  expectedExecution: run.outcomes?.['open-round2']?.executionOutcome === 'Execution succeeded' ? 'SUCCESS' : 'ERROR',
});
addTransaction('open-round2-after-deadline', run.transactions['open-round2-after-deadline'], {
  method: 'open_round2', args: [], from: run.submitters?.['open-round2-after-deadline'] || wallets.reviewer_three,
  expectedExecution: 'SUCCESS',
});
const acceptedVotes = [];
for (const [label, spec] of Object.entries(voteSpecs)) {
  const hash = run.transactions[label];
  const call = { method: 'vote_round2', args: [spec.application, spec.seatIndex, spec.choice],
    from: run.submitters?.[label] || wallets[spec.role],
    expectedExecution: spec.excluded ? 'ERROR' : 'SUCCESS' };
  addTransaction(label, hash, call);
  if (!hash || spec.excluded) continue;
  acceptedVotes.push({ ...spec, wallet: call.from, hash, label });
}
for (const app of ['A', 'B']) {
  const label = `finalize-round2-${app}`;
  addTransaction(label, run.transactions[label], {
    method: 'finalize_round2', args: [app], from: run.submitters?.[label] || wallets.steward,
    expectedExecution: 'SUCCESS',
  });
}

const supersededAddress = supersededRun.contract;
addTransaction('superseded-v2-deploy', supersededRun.deploymentHash, null, supersededAddress,
  supersededRun.receipts?.deploy);
addTransaction('superseded-v2-configure-wallets', supersededRun.transactions['configure-wallets'], {
  method: 'configure_wallets', args: [wallets.reviewer, wallets.reviewer_two, wallets.reviewer_three,
    wallets.alternate_one, wallets.alternate_two, wallets.applicant_a, wallets.applicant_b],
  from: supersededRun.submitters?.['configure-wallets'] || wallets.steward, expectedExecution: 'SUCCESS',
}, supersededAddress, supersededRun.receipts?.['configure-wallets']);
addTransaction('superseded-v2-open-assignments', supersededRun.transactions['open-assignments'], {
  method: 'open_assignments', args: [],
  from: supersededRun.submitters?.['open-assignments'] || wallets.steward, expectedExecution: 'SUCCESS',
}, supersededAddress, supersededRun.receipts?.['open-assignments']);
const supersededCaseFiles = {};
for (const [label, caseId] of Object.entries(supersededRun.caseIds || {})) {
  const recordValue = await client.readContract({ address: supersededAddress,
    functionName: 'get_case', args: [String(caseId)], transactionHashVariant: 'latest-final' });
  const record = decode(recordValue);
  supersededCaseFiles[label] = record;
  addTransaction(`superseded-v2-open-${label}`, supersededRun.transactions[`open-${label}`], {
    method: 'open_case', args: [record.appId, Number(record.seat), record.passage, record.claimedRelationshipDate || ''],
    from: supersededRun.submitters?.[`open-${label}`] || wallets.steward, expectedExecution: 'SUCCESS',
  }, supersededAddress, supersededRun.receipts?.[`open-${label}`]);
}

const rulingReceipts = {};
const cases = [];
for (const [label, title] of Object.entries(caseLabels)) {
  const id = String(run.caseIds?.[label] || '');
  if (!id) continue;
  const openLabel = `open-${label}`;
  const ruleLabel = `rule-${label}`;
  const closeLabel = timeoutLabel(label);
  const openReceipt = transactions[openLabel];
  const ruleReceipt = transactions[ruleLabel];
  const closeReceipt = transactions[closeLabel];
  const record = caseData[label];
  rulingReceipts[id] = {
    caseId: id, openHash: openReceipt?.hash || '', openStatus: openReceipt?.status || '',
    rulingHash: ruleReceipt?.hash || '', rulingStatus: ruleReceipt?.status || '',
    rulingConsensus: ruleReceipt?.consensus || '', validatorVotes: ruleReceipt?.validatorVotes || null,
    validatorOutput: ruleReceipt?.validatorOutput || [], closeHash: closeReceipt?.hash || '', closeStatus: closeReceipt?.status || '',
  };
  cases.push({ label, title, caseId: id, openLabel, ruleLabel, closeLabel,
    appId: record.appId, seat: Number(record.seat), decision: record.decision, status: record.status,
    expectRuling: label !== 'timeout-vacancy-proof', timeoutVacancy: record.status === 'EXPIRED_VACANT' });
}
const round2Receipts = {
  open: transactions['open-round2-after-deadline']?.hash || transactions['open-round2']?.hash || '',
  initialOpenAttempt: transactions['open-round2']?.hash || '',
  finalizations: { A: transactions['finalize-round2-A']?.hash || '', B: transactions['finalize-round2-B']?.hash || '' },
  acceptedVotes,
  excludedVote: (() => {
    const item = transactions['rejected-reviewer-A'];
    return { application: 'A', seatIndex: 0, wallet: wallets.reviewer, choice: 1,
      expectedExecutionError: 'wallet is not eligible for this frozen seat', hash: item?.hash || '', label: 'rejected-reviewer-A' };
  })(),
};
const runRound2 = run.finalRound2 || await read('get_round2');
const reviewerRegister = await read('get_conflict_register', [wallets.reviewer]);
const historicalRound = decode(await client.readContract({ address: oldManifest.contractAddress,
  functionName: 'get_round', transactionHashVariant: 'latest-final' }));
const evidence = {
  schema: 'org.genlayer.recusal.conflict-docket-evidence', version: 2,
  network: oldManifest.network,
  historicalContractAddress: oldManifest.contractAddress,
  contractAddress: run.contract,
  contractExplorerUrl: `https://explorer-studio.genlayer.com/address/${run.contract}`,
  historicalContractExplorerUrl: `https://explorer-studio.genlayer.com/address/${oldManifest.contractAddress}`,
  supersededContracts: (run.supersededContracts || []).map((item) => ({ ...item,
    directUrl: `https://explorer-studio.genlayer.com/address/${item.contract}` })),
  supersededCaseFiles,
  featuredReviewer: wallets.reviewer, featuredAlternate: wallets.alternate_one,
  walletNames: config.walletNames,
  caseTitles: caseLabels,
  caseIds: run.caseIds,
  cases, caseFiles: caseData, rulingReceipts,
  transactions, calls,
  round2: runRound2,
  historicalRound,
  round2Receipts,
  conflictRegister: reviewerRegister,
  preRound2Roster: run.eligibleBeforeRound2,
  feeQuote: run.feeQuote,
  funding: run.funding,
  depositUsed: { capWei: run.feeQuote.depositCapWei, transferWei: run.funding?.amountWei,
    receipt: run.funding?.result, aggregateQuotedFeeReserveWei: run.feeQuote.reservedTotalWei,
    roleReserveWei: run.feeQuote.roleReserveWei },
  oldFirstRoundResults: { A: oldManifest.receipts.finalizations.A, B: oldManifest.receipts.finalizations.B },
};
await writeFile(`${root}/frontend/docket-evidence.v2.json`, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');

const publicReceipts = Object.entries(transactions).map(([id, item]) => ({
  id, action: item.action, hash: item.hash, status: item.status,
  executionOutcome: item.executionOutcome, consensus: item.consensus,
  validatorVotes: item.validatorVotes, reason: item.reason, amountWei: item.amountWei || '',
  targetAddress: item.targetAddress, fee: '',
}));
config.contractAddress = run.contract;
config.explorerUrl = evidence.contractExplorerUrl;
config.explorerTxBase = 'https://explorer-studio.genlayer.com/tx/';
config.pinPublishedContract = true;
config.recordedReceipts = publicReceipts;
config.walletPathProof = null;
config.historicalContractAddress = oldManifest.contractAddress;
await writeFile(`${root}/frontend/config.json`, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
console.log(`Wrote v2 evidence for ${cases.length} rulings, ${publicReceipts.length} transaction references, and ${run.contract}.`);
