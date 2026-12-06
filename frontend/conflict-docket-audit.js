import { decodeGenLayerCall } from './ballot-audit.js';

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const address = (value) => typeof value === 'string' && /^0x[0-9a-f]{40}$/i.test(value) ? value.toLowerCase() : value;
function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalize(item)]));
  return address(value);
}
function hashOf(tx) { return tx?.hash ?? tx?.tx_id ?? tx?.txId ?? ''; }
function txStatus(tx) { return String(tx?.statusName ?? tx?.status_name ?? tx?.status ?? '').toUpperCase(); }
function execution(tx) {
  const explicit = String(tx?.txExecutionResultName ?? '').toUpperCase();
  if (explicit === 'FINISHED_WITH_RETURN') return 'SUCCESS';
  if (explicit === 'FINISHED_WITH_ERROR') return 'ERROR';
  const leader = tx?.consensus_data?.leader_receipt;
  const item = Array.isArray(leader) ? leader[0] : leader;
  return String(item?.execution_result ?? '').toUpperCase();
}
function callOf(tx) {
  const leader = tx?.consensus_data?.leader_receipt;
  const item = Array.isArray(leader) ? leader.find((receipt) => receipt?.mode === 'leader') ?? leader[0] : leader;
  return decodeGenLayerCall(item?.calldata?.raw ?? tx?.data?.calldata?.raw);
}
function tally(app, appId, votes, receipts, errors) {
  let yes = 0;
  let no = 0;
  for (let seat = 0; seat < (app.ballot || []).length; seat++) {
    const wallet = app.ballot[seat];
    const occupied = Boolean(wallet) && !app.vacancies?.[seat];
    const matching = votes.filter((vote) => vote.application === appId && vote.seatIndex === seat);
    if (!occupied) {
      if (matching.length) errors.push(`Round 2 ${appId} vacant seat ${seat + 1} has a vote receipt.`);
      continue;
    }
    if (matching.length !== 1) {
      errors.push(`Round 2 ${appId} seat ${seat + 1} must have exactly one accepted receipt.`);
      continue;
    }
    const vote = matching[0];
    if (address(vote.wallet) !== address(wallet)) errors.push(`Round 2 ${appId} seat ${seat + 1} receipt wallet differs from the frozen roster.`);
    const receipt = receipts.get(String(vote.hash).toLowerCase());
    if (!receipt) errors.push(`Round 2 accepted vote ${vote.hash} is missing.`);
    else if (execution(receipt) !== 'SUCCESS') errors.push(`Round 2 accepted vote ${vote.hash} did not execute successfully.`);
    if (String(app.votes?.[seat]) !== String(vote.choice)) errors.push(`Round 2 ${appId} seat ${seat + 1} receipt choice differs from the live vote slot.`);
    if (String(vote.choice) === '1') yes++;
    else if (String(vote.choice) === '0') no++;
    else errors.push(`Round 2 ${appId} seat ${seat + 1} has an invalid choice.`);
  }
  return { yes, no, result: yes === no ? 'TIE' : yes > no ? 'YES' : 'NO' };
}

export function buildDocketReport(manifest, firstRound, secondRound, live) {
  return {
    schema: 'org.genlayer.recusal.conflict-docket-audit', version: 2,
    network: { name: manifest.network.name, chainId: manifest.network.chainId },
    historicalContractAddress: manifest.historicalContractAddress,
    contractAddress: manifest.contractAddress,
    firstRound: structuredClone(firstRound),
    round2: structuredClone(secondRound),
    eligibility: structuredClone(live.eligibility),
    conflictRegister: structuredClone(live.conflictRegister),
    cases: structuredClone(live.cases),
    receipts: structuredClone(manifest.transactions),
  };
}

export function validateDocketReport(report, manifest, chainId, firstRoundResult, live) {
  const errors = [];
  const checks = [];
  const add = (label, ok, detail) => {
    checks.push({ label, ok: Boolean(ok), detail });
    if (!ok) errors.push(detail);
  };
  const knownTransactions = Object.values(manifest.transactions || {});
  const fetched = live.receipts;
  const allFinal = knownTransactions.length > 0 && knownTransactions.every((item) => {
    const receipt = fetched.get(String(item.hash).toLowerCase());
    return receipt && txStatus(receipt) === 'FINALIZED';
  });
  add('Every published receipt is FINALIZED', allFinal,
    allFinal ? `${knownTransactions.length} published receipts reached FINALIZED.` : 'At least one published receipt is missing or is not FINALIZED.');

  const firstRoundChecks = firstRoundResult?.checks ?? [];
  add('Historical Round 1 audit keeps its six independent checks', firstRoundResult?.status === 'PASS' && firstRoundChecks.length >= 6,
    firstRoundResult?.status === 'PASS' ? `Round 1 passed ${firstRoundChecks.length} receipt and tally checks.` : 'The historical Round 1 ballot audit did not pass.');
  add('Historical Round 1 report matches its verified package', same(report?.firstRound?.package, firstRoundResult?.package)
    && report?.firstRound?.status === firstRoundResult?.status,
  'The Round 1 report differs from the verified historical ballot package.');
  add('Both contract addresses are on StudioNet chain 61999', Number(chainId) === 61999
    && address(report?.historicalContractAddress) === address(manifest.historicalContractAddress)
    && address(report?.contractAddress) === address(manifest.contractAddress),
  'Network id or one of the historical/current contract addresses differs from the evidence manifest.');

  const liveRound = live.round2;
  add('Round 2 is FINALIZED and matches the current read', liveRound?.phase === 'FINALIZED' && same(report?.round2, liveRound),
    'Round 2 report differs from latest-final contract state or is not FINALIZED.');
  add('Ruling cases match current public contract reads', same(report?.cases, live.cases),
    'One or more case records differ from current contract reads.');
  add('Register and eligibility reports match current reads', same(report?.eligibility, live.eligibility)
    && same(report?.conflictRegister, live.conflictRegister),
  'The reported register or eligible reviewer list differs from current contract reads.');
  add('Published transaction references match the evidence manifest', same(report?.receipts, manifest.transactions),
    'A transaction reference was altered, omitted, or replaced in the report.');

  const calls = Object.entries(manifest.calls || {});
  let allCallsMatch = calls.length > 0;
  for (const [label, spec] of calls) {
    const item = manifest.transactions[label];
    const tx = item && fetched.get(String(item.hash).toLowerCase());
    if (!tx || txStatus(tx) !== 'FINALIZED') { allCallsMatch = false; continue; }
    if (label === 'deploy') continue;
    try {
      const decoded = callOf(tx);
      if (!same(normalize(decoded), normalize({ method: spec.method, args: spec.args }))) allCallsMatch = false;
      if (address(tx.to_address ?? tx.to) !== address(spec.to || manifest.contractAddress)) allCallsMatch = false;
      if (address(tx.from_address ?? tx.sender) !== address(spec.from)) allCallsMatch = false;
      const expected = spec.expectedExecution || 'SUCCESS';
      if (execution(tx) !== expected) allCallsMatch = false;
    } catch {
      allCallsMatch = false;
    }
  }
  add('Destinations, signers, calls, and execution results match receipts', allCallsMatch,
    allCallsMatch ? `${calls.length} decoded StudioNet calls match their recorded submitter and arguments.` : 'A receipt call, signer, destination, execution result, or published reference does not match.');

  const reviewer = manifest.featuredReviewer;
  const alternate = manifest.featuredAlternate;
  const conflictEntries = live.conflictRegister?.reviewer ?? [];
  const hasAConflict = conflictEntries.some((entry) => entry.application === 'A' && entry.verdict === 'CONFLICT');
  const hasBConflict = conflictEntries.some((entry) => entry.application === 'B' && entry.verdict === 'CONFLICT');
  const rosterScoped = address(live.eligibility?.A?.eligibleSeats?.[0]) === address(alternate)
    && address(live.eligibility?.B?.eligibleSeats?.[0]) === address(reviewer)
    && address(liveRound?.applications?.A?.ballot?.[0]) === address(alternate)
    && address(liveRound?.applications?.B?.ballot?.[0]) === address(reviewer)
    && hasAConflict && !hasBConflict;
  add('ConflictRegister recusal is scoped to application A', rosterScoped,
    rosterScoped ? 'The conflicted reviewer is replaced on A and remains eligible on B.' : 'The register or frozen Round 2 roster does not prove application-only recusal.');

  const acceptedVotes = (manifest.round2Receipts?.acceptedVotes ?? manifest.round2?.acceptedVotes ?? [])
    .map((item) => ({ ...item }));
  let tallyErrors = [];
  const tallies = {};
  for (const appId of ['A', 'B']) {
    const app = liveRound?.applications?.[appId];
    if (!app) { tallyErrors.push(`Round 2 application ${appId} is missing.`); continue; }
    const computed = tally(app, appId, acceptedVotes, fetched, tallyErrors);
    tallies[appId] = computed;
    if (computed.yes !== Number(app.yes) || computed.no !== Number(app.no) || computed.result !== app.result) {
      tallyErrors.push(`Round 2 ${appId} tally does not match occupied vote receipts.`);
    }
  }
  const excluded = manifest.round2Receipts?.excludedVote ?? manifest.round2?.excludedVote;
  const excludedTx = excluded && fetched.get(String(excluded.hash).toLowerCase());
  const rejectedCorrectly = Boolean(excludedTx) && txStatus(excludedTx) === 'FINALIZED'
    && execution(excludedTx) === 'ERROR' && String(excludedTx.txExecutionResultName).toUpperCase() === 'FINISHED_WITH_ERROR';
  if (!rejectedCorrectly) tallyErrors.push('The former reviewer’s A vote is not separately verified as a finalized execution rejection.');
  add('Round 2 tallies recompute from counted and rejected receipts', tallyErrors.length === 0,
    tallyErrors.length ? tallyErrors.join(' ') : `A ${tallies.A.yes}–${tallies.A.no}; B ${tallies.B.yes}–${tallies.B.no}. The former reviewer’s A receipt is excluded after execution rejection.`);

  const rulingReceiptErrors = [];
  const timeoutCases = (manifest.cases || []).filter((caseInfo) => caseInfo.timeoutVacancy);
  let timeoutVacancyValid = timeoutCases.length > 0;
  for (const caseInfo of manifest.cases || []) {
    const chainCase = live.cases.find((item) => String(item.id) === String(caseInfo.caseId));
    if (caseInfo.expectRuling === false) {
      const close = manifest.transactions[caseInfo.closeLabel];
      const closeTx = close && fetched.get(String(close.hash).toLowerCase());
      const expiredWithoutRuling = chainCase?.status === 'EXPIRED_VACANT'
        && !(chainCase?.rulings || []).length
        && String(chainCase?.appId) === 'B' && Number(chainCase?.seat) === 2
        && closeTx && txStatus(closeTx) === 'FINALIZED' && execution(closeTx) === 'SUCCESS';
      if (!expiredWithoutRuling) rulingReceiptErrors.push(`Timeout case ${caseInfo.caseId} lacks a finalized B seat 3 vacancy receipt.`);
      continue;
    }
    const rule = manifest.transactions[caseInfo.ruleLabel];
    const tx = rule && fetched.get(String(rule.hash).toLowerCase());
    if (!tx || txStatus(tx) !== 'FINALIZED') rulingReceiptErrors.push(`Case ${caseInfo.caseId} ruling receipt is not FINALIZED.`);
    else if (execution(tx) !== 'SUCCESS' || String(tx.result_name ?? '').toUpperCase() !== 'MAJORITY_AGREE') {
      rulingReceiptErrors.push(`Case ${caseInfo.caseId} did not record a majority-agreed ruling.`);
    } else if (!chainCase?.rulings?.length) rulingReceiptErrors.push(`Case ${caseInfo.caseId} has no on-chain ruling record.`);
    if (caseInfo.timeoutVacancy && !(chainCase?.status === 'EXPIRED_VACANT'
      && manifest.transactions[caseInfo.closeLabel]
      && txStatus(fetched.get(String(manifest.transactions[caseInfo.closeLabel].hash).toLowerCase())) === 'FINALIZED')) {
      timeoutVacancyValid = false;
    }
  }
  add('Each disclosure has a majority-agreed ruling receipt', rulingReceiptErrors.length === 0,
    rulingReceiptErrors.length ? rulingReceiptErrors.join(' ') : `${(manifest.cases || []).filter((item) => item.expectRuling !== false).length} disclosure rulings are present in the ConflictRegister workflow.`);
  add('A timed-out seat is closed vacant after its frozen deadline', timeoutVacancyValid,
    timeoutVacancyValid ? `${timeoutCases.length} timeout vacancy is recorded; the timeout receipt is FINALIZED.`
      : 'No finalized timeout vacancy receipt matches the recorded expired seat.');

  return { status: errors.length ? 'FAIL' : 'PASS', checks, errors, tallies };
}\n