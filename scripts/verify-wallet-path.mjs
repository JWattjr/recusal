import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import vm from 'node:vm';
import { createAccount, createClient } from 'genlayer-js';
import { studionet } from 'genlayer-js/chains';

// Execute the shipped app and its SDK with an injected test wallet.
// Keys stay in this local process and only signed StudioNet envelopes leave it.
const keys = JSON.parse(await readFile('.test-wallets.json', 'utf8'));
const journal = 'deploy/receipts/wallet-path-v2-run.json';
const run = JSON.parse(await readFile(journal, 'utf8'));
const { contract } = run;
assert.equal(keys.chainId, 61999);
assert.equal(run.chainId, 61999);
assert.match(contract, /^0x[0-9a-f]{40}$/i);
const sdk = createClient({ chain: studionet });
const rpcUrl = studionet.rpcUrls.default.http[0];
const rpc = async (method, params = []) => {
  const response = await fetch(rpcUrl, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`${method}: HTTP ${response.status}`);
  const result = await response.json();
  if (result.error) throw new Error(`${method}: ${result.error.message}`);
  return result.result;
};
assert.equal(await rpc('eth_chainId'), '0xf22f');
const accounts = Object.fromEntries(Object.entries(keys.accounts).map(([role, entry]) => [
  role, createAccount(`0x${entry.privateKey.replace(/^0x/, '')}`),
]));
assert.equal(accounts.steward.address.toLowerCase(), run.wallets.steward.toLowerCase());
const values = new Map();
const nodes = new Map();
const element = (id) => {
  if (!nodes.has(id)) nodes.set(id, {
    value: '', textContent: '', innerHTML: '', dataset: {},
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {},
  });
  return nodes.get(id);
};
let role = 'steward';
let action = '';
const bridge = {
  async request({ method, params = [] }) {
    const wallet = accounts[role];
    if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [wallet.address];
    if (method === 'wallet_switchEthereumChain') {
      assert.equal(params[0].chainId, '0xf22f');
      return null;
    }
    if (method !== 'eth_sendTransaction') return rpc(method, params);
    const request = params[0];
    assert.equal(request.from.toLowerCase(), wallet.address.toLowerCase());
    assert.equal(Number(request.chainId), 61999);
    assert.equal(request.to.toLowerCase(), studionet.consensusMainContract.address.toLowerCase());
    const signed = await wallet.signTransaction({
      type: 'legacy', chainId: 61999, to: request.to, data: request.data,
      value: BigInt(request.value), gas: BigInt(request.gas),
      nonce: Number(request.nonce), gasPrice: BigInt(request.gasPrice),
    });
    const hash = await rpc('eth_sendRawTransaction', [signed]);
    run.transactions[action] = hash;
    run.submitters ??= {};
    run.submitters[action] = wallet.address;
    await save();
    console.log(action, 'SUBMITTED', hash);
    return hash;
  },
};
function appClient(options) {
  const client = createClient(options);
  // The SDK checks array prototypes during encoding. In a browser the controls
  // and SDK share a realm, while this harness runs the controls in a VM context.
  return {
    ...client,
    writeContract: (request) => client.writeContract({ ...request, args: Array.from(request.args) }),
    readContract: (request) => client.readContract({ ...request, args: Array.from(request.args) }),
  };
}
const context = vm.createContext({
  document: { getElementById: element }, window: {
    ethereum: bridge, GenLayer: { createClient: appClient, studionet }, setTimeout,
  },
  localStorage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
  TextEncoder, TextDecoder, console,
});
const source = await readFile('frontend/app.js', 'utf8');
assert.match(source, /\binit\(\);\s*$/);
vm.runInContext(source.replace(/\binit\(\);\s*$/, ''), context);
context.deployment = contract;
vm.runInContext('contractAddress = deployment', context);

async function save() {
  await writeFile(journal, JSON.stringify(run, null, 2) + '\n');
}
async function read(method, args = []) {
  const result = await sdk.readContract({ address: contract, functionName: method, args });
  return typeof result === 'string' ? JSON.parse(result) : result;
}
async function tx(label, signer, method, args = [], rejection = '') {
  role = signer;
  action = label;
  const expected = rejection ? /^Execution rejected/ : /^Execution succeeded$/;
  if (run.outcomes[label]?.status === 'FINALIZED') {
    assert.match(run.outcomes[label].executionOutcome, expected, label);
    if (rejection) assert.ok(run.outcomes[label].reason.includes(rejection), label);
    return;
  }
  const hash = run.transactions[label];
  let result;
  if (hash) {
    context.resumeItem = { hash, action: label, contract, status: 'SUBMITTED' };
    result = await vm.runInContext('trackReceipt(resumeItem)', context);
  } else {
    await vm.runInContext('connectWallet()', context);
    let submitted;
    if (method === 'configure_wallets') {
      const walletFields = ['walletReviewer', 'walletReviewer2', 'walletReviewer3',
        'walletAlternate1', 'walletAlternate2', 'walletApplicantA', 'walletApplicantB'];
      walletFields.forEach((field, index) => { element(field).value = args[index]; });
      submitted = await vm.runInContext("sendWrite('configure_wallets', walletValues(), 'Configure frozen demo wallet map')", context);
    } else {
      if (method === 'open_case' || method === 'vote' || method === 'finalize') {
        element('actionApplication').value = args[0];
        element('actionSeat').value = String(args[1] ?? 0);
      }
      if (method === 'open_case' || method === 'clarify') {
        const passageIndex = method === 'open_case' ? 2 : 1;
        element('actionPassage').value = args[passageIndex];
        element('actionDate').value = args[passageIndex + 1];
      }
      if (['adjudicate', 'clarify', 'close_expired'].includes(method)) element('actionCaseId').value = args[0];
      context.actionButton = method === 'vote' ? (args[2] ? 'vote_yes' : 'vote_no') : method;
      submitted = await vm.runInContext('actionFor(actionButton)', context);
    }
    assert.equal(submitted, run.transactions[label]);
    context.submitted = submitted;
    result = await vm.runInContext('pendingTrackers.get(submitted) || walletReceipts().find(({hash}) => hash === submitted)', context);
  }
  assert.equal(result.status, 'FINALIZED', label);
  const { executionOutcome } = result;
  // StudioNet also exposes the untransformed execution reason in the leader receipt.
  const raw = await rpc('eth_getTransactionByHash', [result.hash]);
  const leader = raw.consensus_data?.leader_receipt?.[0];
  const reason = leader?.execution_result === 'ERROR' && typeof leader.result === 'string'
    ? Buffer.from(leader.result, 'base64').subarray(1).toString('utf8') : '';
  run.outcomes[label] = { status: result.status, executionOutcome, reason };
  await save();
  assert.match(executionOutcome, expected, label);
  if (rejection) assert.ok(reason.includes(rejection), label);
  console.log(label, result.status, executionOutcome, reason);
}

const walletMap = ['reviewer', 'reviewer_two', 'reviewer_three', 'alternate_one',
  'alternate_two', 'applicant_a', 'applicant_b'].map((key) => accounts[key].address);
await tx('wallet-map', 'steward', 'configure_wallets', walletMap);
await tx('assignments', 'steward', 'open_assignments');
await tx('conflict-case', 'applicant_a', 'open_case', ['A', 0,
  "On 2026-05-23 I set the applicant's project goals, approved their work and signed their performance assessment.", '2024-11-22']);
await tx('timeout-case', 'applicant_b', 'open_case', ['B', 2,
  "I set the applicant's project goals, approved their work and signed their performance assessment. This disclosure was filed on 2026-05-23.", '2026-05-23']);
await tx('conflict-ruling', 'steward', 'adjudicate', ['1']);
await tx('unsupported-date-ruling', 'steward', 'adjudicate', ['2']);
const unsupported = await read('get_case', ['2']);
assert.equal(unsupported.decision, 'INSUFFICIENT');
assert.equal(unsupported.relationshipDate, '');
await tx('future-date-clarification', 'applicant_b', 'clarify', ['2',
  "On 2026-11-24 I set the applicant's project goals, approved their work and signed their performance assessment.", '2026-05-23']);
await tx('future-date-ruling', 'steward', 'adjudicate', ['2']);
const ruling = await read('get_case', ['1']);
const timeout = await read('get_case', ['2']);
assert.equal(ruling.decision, 'CONFLICT');
assert.equal(ruling.claimedRelationshipDate, '2024-11-22');
assert.equal(ruling.relationshipDate, '2026-05-23');
assert.equal(timeout.decision, 'INSUFFICIENT');
assert.equal(timeout.relationshipDate, '');
assert.equal(timeout.rulings.at(-1).citedRelationshipDate, '2026-11-24');
assert.equal(timeout.challengeCutoff - timeout.openedAt, 1800);
assert.equal(timeout.resolutionDeadline - timeout.challengeCutoff, 1800);
const until = (timeout.resolutionDeadline + 5) * 1000;
while (Date.now() < until) {
  console.log('Waiting for timeout case deadline', new Date(until).toISOString());
  await sleep(Math.min(60000, until - Date.now()));
}
await tx('timeout-vacancy', 'alternate_two', 'close_expired', ['2']);
await tx('open-ballot', 'alternate_two', 'open_ballot');
const ballot = await read('get_round');
assert.equal(ballot.applications.A.ballot[0].toLowerCase(), accounts.alternate_one.address.toLowerCase());
assert.equal(ballot.applications.B.ballot[0].toLowerCase(), accounts.reviewer.address.toLowerCase());
assert.equal(ballot.applications.B.ballot[2], '');
await tx('rejected-A', 'reviewer', 'vote', ['A', 0, 1], 'wallet is not eligible for this frozen seat');
await tx('accepted-B', 'reviewer', 'vote', ['B', 0, 1]);
await tx('accepted-A', 'alternate_one', 'vote', ['A', 0, 1]);
await tx('premature-finalization', 'steward', 'finalize', ['A'], 'all occupied seats must vote before finalization');
assert.equal((await read('get_round')).applications.A.result, 'VOTING');
await tx('accepted-A-seat-two', 'reviewer_two', 'vote', ['A', 1, 1]);
await tx('accepted-A-seat-three', 'reviewer_three', 'vote', ['A', 2, 0]);
await tx('accepted-B-seat-two', 'reviewer_two', 'vote', ['B', 1, 1]);
await tx('finalize-A', 'steward', 'finalize', ['A']);
await tx('finalize-B', 'steward', 'finalize', ['B']);
const final = await read('get_round');
assert.equal(final.phase, 'FINALIZED');
assert.equal(final.applications.A.result, 'YES');
assert.equal(final.applications.B.result, 'YES');
run.finalRound = final;
run.rulings = { conflict: ruling, timeout: await read('get_case', ['2']) };
await save();
console.log('Wallet path verified', contract);
