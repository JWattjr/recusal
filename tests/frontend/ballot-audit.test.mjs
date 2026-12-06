import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildEvidencePackage, decodeGenLayerCall, runBallotAudit } from '../../frontend/ballot-audit.js';

const manifest = JSON.parse(await readFile(new URL('../../frontend/ballot-evidence.v1.json', import.meta.url), 'utf8'));
const config = JSON.parse(await readFile(new URL('../../frontend/config.json', import.meta.url), 'utf8'));
const round = config.recordedRound.round;

function uleb(value) {
  let remaining = BigInt(value);
  const bytes = [];
  do {
    let next = Number(remaining & 127n);
    remaining >>= 7n;
    if (remaining) next |= 128;
    bytes.push(next);
  } while (remaining);
  return bytes;
}
function encodeValue(value) {
  if (typeof value === 'string') {
    const raw = [...new TextEncoder().encode(value)];
    return [...uleb((BigInt(raw.length) << 3n) | 4n), ...raw];
  }
  if (Number.isInteger(value) && value >= 0) return uleb((BigInt(value) << 3n) | 1n);
  if (Array.isArray(value)) return [...uleb((BigInt(value.length) << 3n) | 5n), ...value.flatMap(encodeValue)];
  throw new Error(`Unsupported test calldata value: ${value}`);
}
function calldata(method, args = []) {
  const entries = [['', method], ...(args.length ? [['args', args]] : [])];
  return [...uleb((BigInt(entries.length) << 3n) | 6n), ...entries.flatMap(([key, value]) => {
    const raw = [...new TextEncoder().encode(key)];
    return [...uleb(raw.length), ...raw, ...encodeValue(value)];
  })];
}
function transaction(hash, from, method, args, { execution = 'SUCCESS', reason = '' } = {}) {
  return {
    hash,
    from_address: from,
    to_address: manifest.contractAddress,
    statusName: 'FINALIZED',
    txExecutionResultName: execution === 'SUCCESS' ? 'FINISHED_WITH_RETURN' : 'FINISHED_WITH_ERROR',
    result_name: 'MAJORITY_AGREE',
    consensus_data: { leader_receipt: [{
      mode: 'leader',
      execution_result: execution,
      calldata: { raw: calldata(method, args) },
      result: execution === 'SUCCESS'
        ? { status: 'return', payload: '' }
        : { status: 'rollback', payload: `[EXPECTED] ${reason}` },
    }] },
  };
}
function fakeReceipts() {
  const map = new Map();
  const steward = round.steward;
  const add = (hash, from, method, args, options) => map.set(hash.toLowerCase(), transaction(hash, from, method, args, options));
  add(manifest.receipts.ballotOpen, manifest.receipts.ballotOpenSender, 'open_ballot', []);
  for (const [appId, hash] of Object.entries(manifest.receipts.finalizations)) add(hash, steward, 'finalize', [appId]);
  for (const [appId, votes] of Object.entries(manifest.receipts.acceptedVotes)) {
    for (const vote of votes) add(vote.hash, vote.wallet, 'vote', [appId, vote.seatIndex, vote.choice]);
  }
  const rejected = manifest.receipts.excludedVote;
  add(rejected.hash, rejected.wallet, 'vote', [rejected.application, rejected.seatIndex, rejected.choice], {
    execution: 'ERROR', reason: rejected.expectedExecutionError,
  });
  return map;
}
function adapters(receipts = fakeReceipts()) {
  return {
    readChainId: async () => 61999,
    readRound: async () => JSON.stringify(round),
    getTransaction: async (hash) => receipts.get(hash.toLowerCase()) ?? null,
  };
}
function candidate() { return buildEvidencePackage(manifest, round); }

test('genuine StudioNet-shaped audit evidence passes and includes a complete export', async () => {
  const result = await runBallotAudit(candidate(), manifest, adapters());
  assert.equal(result.status, 'PASS', result.errors.join('\n'));
  assert.equal(result.package.applications.A.tally.yes, 2);
  assert.equal(result.package.applications.A.tally.no, 1);
  assert.equal(result.package.applications.B.tally.result, 'YES');
  assert.equal(result.package.applications.B.frozenSeats[2].vacant, true);
  assert.equal(result.package.receipts.excludedVote.hash, manifest.receipts.excludedVote.hash);
});

test('an altered exported vote choice fails', async () => {
  const pkg = structuredClone(candidate());
  pkg.receipts.acceptedVotes.A[0].choice = 0;
  const result = await runBallotAudit(pkg, manifest, adapters());
  assert.equal(result.status, 'FAIL');
  assert.ok(result.errors.some((error) => /receipt reference is missing or altered/.test(error)));
});

test('a receipt whose decoded application belongs to another ballot fails', async () => {
  const receipts = fakeReceipts();
  const item = manifest.receipts.acceptedVotes.A[0];
  receipts.set(item.hash.toLowerCase(), transaction(item.hash, item.wallet, 'vote', ['B', item.seatIndex, item.choice]));
  const result = await runBallotAudit(candidate(), manifest, adapters(receipts));
  assert.equal(result.status, 'FAIL');
  assert.ok(result.errors.some((error) => /decoded call does not match vote arguments/.test(error)));
});

test('a missing required public receipt fails', async () => {
  const receipts = fakeReceipts();
  receipts.delete(manifest.receipts.acceptedVotes.B[0].hash.toLowerCase());
  const result = await runBallotAudit(candidate(), manifest, adapters(receipts));
  assert.equal(result.status, 'FAIL');
  assert.ok(result.errors.some((error) => /is missing from public chain data/.test(error)));
});

test('an unavailable RPC returns INCOMPLETE and never passes', async () => {
  const result = await runBallotAudit(candidate(), manifest, {
    ...adapters(),
    readChainId: async () => { throw new Error('StudioNet RPC offline'); },
  });
  assert.equal(result.status, 'INCOMPLETE');
  assert.match(result.errors[0], /StudioNet RPC offline/);
});

test('GenLayer calldata decoder exposes the empty-string method key and positional vote args', () => {
  assert.deepEqual(decodeGenLayerCall(calldata('vote', ['A', 0, 1])), { method: 'vote', args: ['A', 0, 1] });
});
