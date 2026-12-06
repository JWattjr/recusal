import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDocketReport, validateDocketReport } from '../../frontend/conflict-docket-audit.js';

const round = {
  phase: 'FINALIZED',
  applications: {
    A: { name: 'Civic cooling map', ballot: ['0x4444444444444444444444444444444444444444'], votes: ['1'], vacancies: [false], yes: 1, no: 0, result: 'YES' },
    B: { name: 'Library repair grants', ballot: ['0x1111111111111111111111111111111111111111'], votes: ['1'], vacancies: [false], yes: 1, no: 0, result: 'YES' },
  },
};
const manifest = {
  network: { name: 'StudioNet', chainId: 61999 },
  contractAddress: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  historicalContractAddress: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
  featuredReviewer: '0x1111111111111111111111111111111111111111',
  featuredAlternate: '0x4444444444444444444444444444444444444444',
  transactions: {}, calls: {}, cases: [], round2: { acceptedVotes: [], excludedVote: null },
};
const live = {
  round2: structuredClone(round), cases: [], receipts: new Map(),
  eligibility: {
    A: { eligibleSeats: [manifest.featuredAlternate] },
    B: { eligibleSeats: [manifest.featuredReviewer] },
  },
  conflictRegister: { reviewer: [{ application: 'A', verdict: 'CONFLICT' }] },
};
const firstRoundResult = { status: 'PASS', checks: Array(6).fill({}), package: { phase: 'FINALIZED' } };

test('altering a reported Round 2 tally is detected against the current contract read', () => {
  const report = buildDocketReport(manifest, {
    package: firstRoundResult.package, status: 'PASS', checks: firstRoundResult.checks,
  }, round, live);
  report.round2.applications.A.yes = 2;
  const result = validateDocketReport(report, manifest, 61999, firstRoundResult, live);
  assert.equal(result.status, 'FAIL');
  assert.ok(result.errors.some((error) => /Round 2 report differs/.test(error)));
});

test('a receipt that has not finalized is explicitly flagged', () => {
  const hash = `0x${'1'.repeat(64)}`;
  const localManifest = { ...manifest, transactions: { pending: { hash } } };
  const localLive = { ...live, receipts: new Map([[hash, { hash, statusName: 'ACCEPTED' }]]) };
  const report = buildDocketReport(localManifest, {
    package: firstRoundResult.package, status: 'PASS', checks: firstRoundResult.checks,
  }, round, localLive);
  const result = validateDocketReport(report, localManifest, 61999, firstRoundResult, localLive);
  assert.ok(result.errors.some((error) => /not FINALIZED/.test(error)));
});

test('a missing finalized timeout vacancy is explicitly flagged', () => {
  const report = buildDocketReport(manifest, {
    package: firstRoundResult.package, status: 'PASS', checks: firstRoundResult.checks,
  }, round, live);
  const result = validateDocketReport(report, manifest, 61999, firstRoundResult, live);
  assert.ok(result.errors.some((error) => /No finalized timeout vacancy receipt/.test(error)));
});

test('Round 2 tallies use the published v2 receipt section', () => {
  const voteA = `0x${'a'.repeat(64)}`;
  const voteB = `0x${'b'.repeat(64)}`;
  const rejected = `0x${'c'.repeat(64)}`;
  const localManifest = {
    ...manifest,
    transactions: { voteA: { hash: voteA }, voteB: { hash: voteB }, rejected: { hash: rejected } },
    round2Receipts: {
      acceptedVotes: [
        { application: 'A', seatIndex: 0, choice: 1, wallet: manifest.featuredAlternate, hash: voteA },
        { application: 'B', seatIndex: 0, choice: 1, wallet: manifest.featuredReviewer, hash: voteB },
      ],
      excludedVote: { application: 'A', seatIndex: 0, choice: 1, wallet: manifest.featuredReviewer, hash: rejected },
    },
  };
  const successful = (hash) => ({ hash, statusName: 'FINALIZED', txExecutionResultName: 'FINISHED_WITH_RETURN' });
  const rejectedReceipt = { hash: rejected, statusName: 'FINALIZED', txExecutionResultName: 'FINISHED_WITH_ERROR' };
  const localLive = { ...live, receipts: new Map([
    [voteA, successful(voteA)], [voteB, successful(voteB)], [rejected, rejectedReceipt],
  ]) };
  const report = buildDocketReport(localManifest, {
    package: firstRoundResult.package, status: 'PASS', checks: firstRoundResult.checks,
  }, round, localLive);
  const result = validateDocketReport(report, localManifest, 61999, firstRoundResult, localLive);
  const tallyCheck = result.checks.find((item) => item.label === 'Round 2 tallies recompute from counted and rejected receipts');
  assert.equal(tallyCheck.ok, true, tallyCheck.detail);
});
