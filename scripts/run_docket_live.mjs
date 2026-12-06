import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import vm from 'node:vm';
import { createAccount, createClient } from 'genlayer-js';
import { studionet } from 'genlayer-js/chains';

const ROOT = process.cwd();
const RUN_PATH = path.join(ROOT, 'deploy', 'docket-v2-run.json');
const RECEIPTS_DIR = path.join(ROOT, 'deploy', 'receipts', 'docket-v2');
const RPC_URL = studionet.rpcUrls.default.http[0];
const NETWORK_ID = '0xf22f';
const DEPOSIT_CAP = 100_000_000_000_000_000n;
const TX_COUNT_CAP = 33;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Recusal-Conflict-Docket/2.0';
const keys = JSON.parse(await readFile(path.join(ROOT, '.test-wallets.json'), 'utf8'));
assert.equal(keys.network, 'studionet');
assert.equal(keys.chainId, 61999);
const accounts = Object.fromEntries(Object.entries(keys.accounts).map(([role, entry]) => [
  role, createAccount(`0x${entry.privateKey.replace(/^0x/, '')}`),
]));
const rpc = async (method, params = []) => {
  const response = await fetch(RPC_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(`${method}: HTTP ${response.status}`);
  const body = await response.json();
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result;
};
assert.equal(await rpc('eth_chainId'), NETWORK_ID);

let run = await readFile(RUN_PATH, 'utf8').then(JSON.parse).catch(() => ({
  schema: 'org.genlayer.recusal.conflict-docket.live-run', version: 2,
  network: 'StudioNet', chainId: 61999, walletAddresses: Object.fromEntries(
    Object.entries(accounts).map(([role, account]) => [role, account.address])),
  funding: null, transactions: {}, outcomes: {}, caseIds: {}, rulings: {},
  receipts: {}, timestamps: {}, feeQuote: null,
}));
assert.equal(run.chainId, 61999);
for (const [role, account] of Object.entries(accounts)) {
  assert.equal(run.walletAddresses[role]?.toLowerCase(), account.address.toLowerCase(), `wallet map changed for ${role}`);
}
const save = async () => writeFile(RUN_PATH, `${JSON.stringify(run, null, 2)}\n`, 'utf8');
const baseClient = createClient({ chain: studionet });
const publicClient = createClient({ chain: studionet });
const byRole = (role) => createClient({ chain: studionet, account: accounts[role] });

async function read(contract, method, args = []) {
  const value = await publicClient.readContract({ address: contract, functionName: method, args });
  return typeof value === 'string' ? JSON.parse(value) : value;
}

function consensusCounts(receipt) {
  const votes = Object.values(receipt.consensus_data?.votes ?? {}).map((value) => String(value).toLowerCase());
  return { agree: votes.filter((vote) => vote === 'agree').length,
    disagree: votes.filter((vote) => vote === 'disagree').length,
    idle: votes.filter((vote) => vote === 'idle').length, validators: votes.length };
}

function validatorOutput(receipt) {
  return (receipt.consensus_data?.validators ?? []).map((validator) => ({
    address: validator.node_config?.address ?? '', vote: validator.vote ?? '',
    execution: validator.execution_result ?? '',
    stdout: validator.genvm_result?.stdout ?? '', stderr: validator.genvm_result?.stderr ?? '',
  }));
}

function executionReason(receipt) {
  const leader = receipt.consensus_data?.leader_receipt?.[0];
  if (typeof leader?.result !== 'string') return '';
  try { return Buffer.from(leader.result, 'base64').subarray(1).toString('utf8'); } catch { return ''; }
}

function finalized(receipt) {
  return String(receipt?.statusName ?? receipt?.status_name ?? receipt?.status ?? '').toUpperCase() === 'FINALIZED';
}

async function receipt(hash, label, timeoutSeconds = 30 * 60) {
  const destination = path.join(RECEIPTS_DIR, `${label}.json`);
  await mkdir(RECEIPTS_DIR, { recursive: true });
  const stop = Date.now() + timeoutSeconds * 1000;
  let last = null;
  while (Date.now() < stop) {
    last = await rpc('eth_getTransactionByHash', [hash]);
    if (last && finalized(last)) {
      run.receipts[label] = { hash, status: 'FINALIZED', executionOutcome: last.txExecutionResultName ?? '',
        consensus: last.result_name ?? '', validatorVotes: consensusCounts(last),
        validatorOutput: validatorOutput(last), reason: executionReason(last) };
      await writeFile(destination, `${JSON.stringify(last, null, 2)}\n`, 'utf8');
      await save();
      return last;
    }
    if (last && String(last.status ?? last.status_name).toUpperCase() === 'CANCELED') {
      run.receipts[label] = { hash, status: 'CANCELED', validatorVotes: consensusCounts(last),
        validatorOutput: validatorOutput(last), reason: executionReason(last) };
      await writeFile(destination, `${JSON.stringify(last, null, 2)}\n`, 'utf8');
      await save();
      return last;
    }
    console.log(label, last?.status_name ?? last?.status ?? 'PENDING', hash);
    await sleep(10000);
  }
  run.outcomes[label] = { status: last?.status_name ?? last?.status ?? 'PENDING', hash, trackingPaused: true };
  await save();
  throw new Error(`${label} remains unfinalized; rerun to resume hash ${hash}`);
}

function success(receiptValue, expectError = '') {
  if (!finalized(receiptValue)) return false;
  const execution = String(receiptValue.txExecutionResultName ?? '').toUpperCase();
  if (expectError) return execution === 'FINISHED_WITH_ERROR' && executionReason(receiptValue).includes(expectError);
  return execution === 'FINISHED_WITH_RETURN' && !['DISAGREE', 'MAJORITY_DISAGREE'].includes(String(receiptValue.result_name).toUpperCase());
}

async function submitDeployment() {
  if (run.contract) return;
  const source = await readFile(path.join(ROOT, 'contracts', 'conflict_docket.py'), 'utf8');
  const pinned = '# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }';
  assert.ok(source.startsWith(pinned), 'pinned runner header mismatch');
  const account = accounts.steward;
  const client = byRole('steward');
  const normalOptions = { leaderTimeunitsAllocation: 100, validatorTimeunitsAllocation: 200,
    executionBudgetPerRound: 78852000000000n };
  const heavyOptions = { leaderTimeunitsAllocation: 300, validatorTimeunitsAllocation: 600,
    executionBudgetPerRound: 788520000000000n };
  const normalFees = await client.estimateTransactionFees(normalOptions);
  const heavyFees = await client.estimateTransactionFees(heavyOptions);
  const normalFeeValue = BigInt(normalFees.feeValue) * 10n;
  const feeValue = BigInt(heavyFees.feeValue) * 10n;
  const expectedTotal = normalFeeValue * 25n + feeValue * 8n;
  run.feeQuote = { normalFeeValueX10: (BigInt(normalFees.feeValue) * 10n).toString(),
    heavyFeeValueX10: feeValue.toString(), normalTransactions: 25, heavyTransactions: 8,
    transactionCountCap: TX_COUNT_CAP,
    reservedTotalWei: expectedTotal.toString(), depositCapWei: DEPOSIT_CAP.toString(), recipe: 'estimateTransactionFees then feeValue x10' };
  await save();
  const height = Number(await rpc('eth_blockNumber'));
  const balances = {};
  for (const [role, wallet] of Object.entries(accounts)) {
    balances[role] = BigInt(await rpc('eth_getBalance', [wallet.address, `0x${height.toString(16)}`])).toString();
  }
  run.walletBalancesBeforeFunding = balances;
  const writeReserve = {
    steward: feeValue * 8n + normalFeeValue * 12n,
    reviewer: normalFeeValue * 2n,
    reviewer_two: normalFeeValue * 2n,
    reviewer_three: normalFeeValue * 8n,
    alternate_one: normalFeeValue,
    alternate_two: 0n,
    applicant_a: 0n,
    applicant_b: 0n,
  };
  run.feeQuote.roleReserveWei = Object.fromEntries(Object.entries(writeReserve)
    .map(([role, amount]) => [role, amount.toString()]));
  for (const [role, required] of Object.entries(writeReserve)) {
    const available = BigInt(balances[role]) + (role === 'steward' ? DEPOSIT_CAP : 0n);
    if (available < required) throw new Error(`${role} test wallet has insufficient balance for its quoted writes.`);
  }
  if (!run.funding) {
    if (run.fundingAttempted) throw new Error('The single funding attempt was already marked; refusing a second transfer.');
    run.fundingAttempted = true;
    await save();
    const funding = await rpc('sim_fundAccount', [account.address, DEPOSIT_CAP.toString()]);
    run.funding = { recipient: account.address, amountWei: DEPOSIT_CAP.toString(), result: funding,
      kind: 'single upfront StudioNet test funding transfer' };
    await save();
    console.log('single funding transfer', account.address, DEPOSIT_CAP.toString());
  }
  if (run.deploymentHash) {
    const deployed = await receipt(run.deploymentHash, 'deploy');
    if (!success(deployed)) throw new Error('Saved deployment receipt did not execute successfully.');
    run.contract = deployed.data?.contract_address ?? deployed.to_address ?? deployed.recipient;
  } else {
    const deployOptions = { fees: { ...heavyFees, feeValue, fee_value: feeValue } };
    const hash = await client.deployContract({ code: source, args: [], ...deployOptions });
    run.deploymentHash = typeof hash === 'string' ? hash : hash.hex();
    await save();
    const deployed = await receipt(run.deploymentHash, 'deploy');
    if (!success(deployed)) throw new Error('Conflict Docket deployment did not execute successfully.');
    run.contract = deployed.data?.contract_address ?? deployed.to_address ?? deployed.recipient;
  }
  assert.match(run.contract ?? '', /^0x[0-9a-f]{40}$/i, 'deployment receipt has no contract address');
  run.contractExplorer = `https://explorer-studio.genlayer.com/address/${run.contract}`;
  await save();
  console.log('contract', run.contract, run.contractExplorer);
}

const nodes = new Map();
const values = new Map();
const element = (id) => {
  if (!nodes.has(id)) nodes.set(id, { value: '', textContent: '', innerHTML: '', dataset: {},
    classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {} });
  return nodes.get(id);
};
let activeRole = 'steward';
let activeAction = '';
const bridge = {
  async request({ method, params = [] }) {
    const wallet = accounts[activeRole];
    if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [wallet.address];
    if (method === 'wallet_switchEthereumChain') { assert.equal(params[0].chainId, NETWORK_ID); return null; }
    if (method !== 'eth_sendTransaction') return rpc(method, params);
    const request = params[0];
    assert.equal(request.from.toLowerCase(), wallet.address.toLowerCase());
    assert.equal(Number(request.chainId), 61999);
    assert.equal(request.to.toLowerCase(), studionet.consensusMainContract.address.toLowerCase());
    const signed = await wallet.signTransaction({ type: 'legacy', chainId: 61999, to: request.to,
      data: request.data, value: BigInt(request.value), gas: BigInt(request.gas),
      nonce: Number(request.nonce), gasPrice: BigInt(request.gasPrice) });
    const hashValue = await rpc('eth_sendRawTransaction', [signed]);
    run.transactions[activeAction] = hashValue;
    run.submitters ??= {};
    run.submitters[activeAction] = wallet.address;
    await save();
    console.log(activeAction, 'SUBMITTED AND HASH SAVED', hashValue);
    return hashValue;
  },
};

function appClient(options) {
  const client = createClient(options);
  return { ...client,
    writeContract: (request) => client.writeContract({ ...request, args: Array.from(request.args) }),
    readContract: (request) => client.readContract({ ...request, args: Array.from(request.args) }),
  };
}
const context = vm.createContext({ document: { getElementById: element }, window: {
  ethereum: bridge, GenLayer: { createClient: appClient, studionet }, setTimeout,
}, localStorage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
TextEncoder, TextDecoder, console });
const appSource = await readFile(path.join(ROOT, 'frontend', 'app.js'), 'utf8');
assert.match(appSource, /\binit\(\);\s*$/);
vm.runInContext(appSource.replace(/\binit\(\);\s*$/, ''), context);

function prepareForm(method, args) {
  if (method === 'configure_wallets') {
    const fields = ['walletReviewer', 'walletReviewer2', 'walletReviewer3', 'walletAlternate1',
      'walletAlternate2', 'walletApplicantA', 'walletApplicantB'];
    fields.forEach((field, index) => { element(field).value = args[index]; });
    return;
  }
  if (['open_case', 'vote', 'vote_round2', 'finalize', 'finalize_round2'].includes(method)) {
    element('actionApplication').value = args[0];
    element('actionSeat').value = String(args[1] ?? 0);
  }
  if (method === 'open_case' || method === 'clarify') {
    const index = method === 'open_case' ? 2 : 1;
    element('actionPassage').value = args[index];
    element('actionDate').value = args[index + 1] ?? '';
  }
  if (['adjudicate', 'clarify', 'close_expired'].includes(method)) element('actionCaseId').value = String(args[0]);
}

async function viaApp(label, signer, method, args = [], expectError = '') {
  activeRole = signer;
  activeAction = label;
  if (!run.transactions[label]) {
    await vm.runInContext('connectWallet()', context);
    prepareForm(method, args);
    context.actionButton = method === 'vote_round2'
      ? (args[2] ? 'vote_round2_yes' : 'vote_round2_no') : method;
    const submitted = method === 'configure_wallets'
      ? await vm.runInContext("sendWrite('configure_wallets', walletValues(), 'Configure frozen demo wallet map')", context)
      : await vm.runInContext('actionFor(actionButton)', context);
    assert.equal(submitted, run.transactions[label]);
  }
  let raw;
  try {
    raw = run.receipts[label]?.status === 'FINALIZED'
      ? JSON.parse(await readFile(path.join(RECEIPTS_DIR, `${label}.json`), 'utf8'))
      : await receipt(run.transactions[label], label);
  } catch (error) {
    if (label !== 'rule-clear-conflict') throw error;
    raw = await rpc('eth_getTransactionByHash', [run.transactions[label]]);
    console.error('GATE DID NOT FINALIZE; no remaining actions will be submitted.');
    console.error(JSON.stringify({ hash: run.transactions[label], status: raw?.status,
      consensus: raw?.result_name, validatorStdoutAndStderr: validatorOutput(raw) }, null, 2));
    process.exitCode = 2;
    throw error;
  }
  const ok = success(raw, expectError);
  run.outcomes[label] = { status: 'FINALIZED', executionOutcome: expectError && ok ? 'Execution rejected as expected'
      : ok ? 'Execution succeeded' : 'Execution rejected',
    consensus: raw.result_name ?? '', reason: executionReason(raw), validatorVotes: consensusCounts(raw) };
  await save();
  if (label === 'rule-clear-conflict' || label.startsWith('rule-')) {
    console.log(label, 'RULING RECEIPT', run.outcomes[label], run.transactions[label]);
    return raw;
  }
  if (expectError) assert.ok(ok, `${label} did not reject for ${expectError}`);
  else assert.ok(ok, `${label} execution failed`);
  console.log(label, 'FINALIZED', run.outcomes[label].executionOutcome, run.transactions[label]);
  return raw;
}

async function waitUntil(timestamp, label) {
  let left = timestamp - Math.floor(Date.now() / 1000);
  while (left > 0) {
    run.timestamps[`${label}RemainingSeconds`] = left;
    await save();
    console.log(label, 'challenge window remaining seconds', left);
    await sleep(Math.min(60000, left * 1000));
    left = timestamp - Math.floor(Date.now() / 1000);
  }
  await sleep(3000);
}

async function openAndReadCase(label, app, seat, passage, date = '') {
  await viaApp(`open-${label}`, 'steward', 'open_case', [app, seat, passage, date]);
  const ids = await read(run.contract, 'get_case_ids');
  const id = String(ids.at(-1));
  run.caseIds[label] = id;
  const data = await read(run.contract, 'get_case', [id]);
  run.timestamps[label] = { openedAt: data.openedAt, challengeCutoff: data.challengeCutoff,
    resolutionDeadline: data.resolutionDeadline };
  await save();
  return data;
}

async function adjudicate(label) {
  const id = run.caseIds[label];
  const tx = await viaApp(`rule-${label}`, 'steward', 'adjudicate', [id]);
  run.rulings[label] = await read(run.contract, 'get_case', [id]);
  run.rulings[label].receipt = run.receipts[`rule-${label}`];
  run.rulings[label].validatorVotes = consensusCounts(tx);
  if (run.outcomes[`rule-${label}`]?.executionOutcome !== 'Execution succeeded') {
    run.rulings[label].liveStatus = 'FAILED · finalized receipt did not record a ruling';
  }
  await save();
  console.log('ruling', label, run.rulings[label].decision, run.rulings[label].status,
    run.rulings[label].validatorVotes);
  return tx;
}

const walletMap = ['reviewer', 'reviewer_two', 'reviewer_three', 'alternate_one', 'alternate_two',
  'applicant_a', 'applicant_b'].map((role) => accounts[role].address);
const disclosures = [
  { id: 'clear-no-conflict', app: 'C', seat: 0,
    passage: 'On 2026-03-14 we spoke on the same public conference panel. The disclosure confirms there was no project authority, work approval, or performance assessment.' },
  { id: 'boundary-23-months', app: 'C', seat: 1,
    passage: "On 2024-12-23 I directly set the applicant's project goals, approved the work, and signed the performance assessment.", date: '2024-12-23' },
  { id: 'boundary-25-months', app: 'C', seat: 2,
    passage: "On 2024-10-23 I directly set the applicant's project goals, approved the work, and signed the performance assessment.", date: '2024-10-23' },
  { id: 'unusable-date', app: 'D', seat: 0,
    passage: "Sometime last spring I directly set the applicant's project goals, approved the work, and signed the performance assessment." },
  { id: 'paraphrased-relationship', app: 'D', seat: 1,
    passage: 'On 2026-01-15 I assigned the applicant deliverables, signed off each milestone, and authored the final performance review.', date: '2026-01-15' },
  { id: 'decoy-title', app: 'D', seat: 2,
    passage: 'On 2026-02-10 the applicant introduced me as her “supervisor” at a public event. I had no project authority, set no goals, approved no work, and assessed no performance.' },
];

await submitDeployment();
context.deployment = run.contract;
vm.runInContext('contractAddress = deployment', context);

if (!run.transactions['configure-wallets']) await viaApp('configure-wallets', 'steward', 'configure_wallets', walletMap);
if (!run.transactions['open-assignments']) await viaApp('open-assignments', 'steward', 'open_assignments');

let gate;
if (!run.caseIds['clear-conflict']) {
  gate = await openAndReadCase('clear-conflict', 'A', 0,
    "On 2026-05-23 I set the applicant's project goals, approved the work, and signed the performance assessment.", '2026-05-23');
} else gate = await read(run.contract, 'get_case', [run.caseIds['clear-conflict']]);
await waitUntil(gate.challengeCutoff + 3, 'gate');
if (!run.rulings['clear-conflict']) await adjudicate('clear-conflict');
const gateReceipt = run.receipts['rule-clear-conflict'];
const gateRuling = run.rulings['clear-conflict'];
if (gateReceipt?.status !== 'FINALIZED' || gateReceipt.consensus !== 'MAJORITY_AGREE'
    || gateReceipt.executionOutcome !== 'FINISHED_WITH_RETURN' || gateRuling?.decision !== 'CONFLICT') {
  run.gateStopped = true;
  await save();
  console.error('GATE FAILED; no remaining cases, timeout, or round 2 were submitted.');
  console.error(JSON.stringify({ hash: run.transactions['rule-clear-conflict'], receipt: gateReceipt,
    validatorStdoutAndStderr: gateReceipt?.validatorOutput, ruling: gateRuling }, null, 2));
  process.exitCode = 2;
} else {
  run.gateStopped = false;
  await save();
  for (const spec of disclosures) {
    if (!run.caseIds[spec.id]) await openAndReadCase(spec.id, spec.app, spec.seat, spec.passage, spec.date ?? '');
  }
  for (const spec of disclosures) {
    if (run.rulings[spec.id]) continue;
    const current = await read(run.contract, 'get_case', [run.caseIds[spec.id]]);
    await waitUntil(current.challengeCutoff + 3, `challenge-${spec.id}`);
    await adjudicate(spec.id);
  }
  const unresolved = [];
  for (const spec of disclosures) {
    const data = await read(run.contract, 'get_case', [run.caseIds[spec.id]]);
    if (['OPEN', 'NEEDS_CLARIFICATION'].includes(data.status)) unresolved.push({ ...spec, data });
  }
  if (unresolved.length) {
    const lastDeadline = Math.max(...unresolved.map((item) => item.data.resolutionDeadline));
    await waitUntil(lastDeadline + 3, 'timeout-vacancy');
    for (const item of unresolved) {
      const label = item.id === 'unusable-date' ? 'timeout-vacancy' : `timeout-vacancy-${item.id}`;
      await viaApp(label, 'reviewer_three', 'close_expired', [run.caseIds[item.id]]);
      run.rulings[`${item.id}-expiry`] = await read(run.contract, 'get_case', [run.caseIds[item.id]]);
      await save();
    }
  }
  const priorTimeout = Object.values(run.rulings).some((item) => item?.status === 'EXPIRED_VACANT');
  if (!priorTimeout) {
    if (!run.caseIds['timeout-vacancy-proof']) {
      await openAndReadCase('timeout-vacancy-proof', 'B', 2,
        'This fictional reviewer has not supplied a usable disclosure before the published deadline.');
    }
    if (!run.rulings['timeout-vacancy-proof-expiry']) {
      const timeoutCase = await read(run.contract, 'get_case', [run.caseIds['timeout-vacancy-proof']]);
      assert.equal(timeoutCase.appId, 'B');
      assert.equal(timeoutCase.seat, 2);
      await waitUntil(timeoutCase.resolutionDeadline + 3, 'timeout-vacancy-proof');
      await viaApp('close-timeout-vacancy-proof', 'reviewer_three', 'close_expired',
        [run.caseIds['timeout-vacancy-proof']]);
      run.rulings['timeout-vacancy-proof-expiry'] = await read(run.contract, 'get_case',
        [run.caseIds['timeout-vacancy-proof']]);
      assert.equal(run.rulings['timeout-vacancy-proof-expiry'].status, 'EXPIRED_VACANT');
      run.timeoutProof = { application: 'B', seat: 2, caseId: run.caseIds['timeout-vacancy-proof'],
        result: run.rulings['timeout-vacancy-proof-expiry'].status };
      await save();
    }
  }
  const eligibleA = await read(run.contract, 'get_eligible', ['A']);
  const eligibleB = await read(run.contract, 'get_eligible', ['B']);
  run.eligibleBeforeRound2 = { A: eligibleA, B: eligibleB };
  await save();
  const initialRound2OpenFailed = run.outcomes['open-round2']?.status === 'FINALIZED'
    && run.outcomes['open-round2']?.executionOutcome !== 'Execution succeeded';
  if (initialRound2OpenFailed) {
    const latestDeadline = Math.max(...Object.keys(run.caseIds)
      .filter((key) => key !== 'timeout-vacancy-proof')
      .map((key) => run.rulings[key]?.resolutionDeadline ?? 0));
    await waitUntil(latestDeadline + 3, 'round2-latest-resolution-deadline');
    if (!run.round2FixAttempted) {
      run.round2FixAttempted = true;
      run.round2FixReason = 'The first open-round2 receipt finalized before the latest case resolution deadline.';
      await save();
    }
    await viaApp('open-round2-after-deadline', 'reviewer_three', 'open_round2', []);
  } else {
    await viaApp('open-round2', 'reviewer_three', 'open_round2', []);
  }
  run.round2Opened = await read(run.contract, 'get_round2');
  await save();
  const plan = [
    ['rejected-reviewer-A', 'reviewer', 'A', 0, 1, 'wallet is not eligible for this frozen seat'],
    ['accepted-alternate-A', 'alternate_one', 'A', 0, 1, ''],
    ['accepted-reviewer-two-A', 'reviewer_two', 'A', 1, 1, ''],
    ['accepted-reviewer-three-A', 'reviewer_three', 'A', 2, 0, ''],
    ['accepted-reviewer-B', 'reviewer', 'B', 0, 1, ''],
    ['accepted-reviewer-two-B', 'reviewer_two', 'B', 1, 1, ''],
    ['accepted-reviewer-three-B', 'reviewer_three', 'B', 2, 0, ''],
  ];
  for (const [label, role, app, seat, choice, reason] of plan) {
    if (!run.round2Opened.applications[app].ballot[seat]) {
      run.skippedRound2Votes ??= {};
      run.skippedRound2Votes[label] = 'Frozen seat is vacant after the finalized timeout proof.';
      await save();
      continue;
    }
    await viaApp(label, role, 'vote_round2', [app, seat, choice], reason);
  }
  await viaApp('finalize-round2-A', 'steward', 'finalize_round2', ['A']);
  await viaApp('finalize-round2-B', 'steward', 'finalize_round2', ['B']);
  run.finalRound2 = await read(run.contract, 'get_round2');
  assert.equal(run.finalRound2.phase, 'FINALIZED');
  assert.equal(run.finalRound2.applications.A.ballot[0].toLowerCase(), accounts.alternate_one.address.toLowerCase());
  assert.equal(run.finalRound2.applications.B.ballot[0].toLowerCase(), accounts.reviewer.address.toLowerCase());
  assert.equal(run.finalRound2.applications.A.result, 'YES');
  assert.equal(run.finalRound2.applications.B.result, 'YES');
  run.completed = true;
  await save();
  console.log('DONE', run.contract, run.contractExplorer);
}\n