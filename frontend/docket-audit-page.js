import { buildEvidencePackage, runBallotAudit } from './ballot-audit.js';
import { buildDocketReport, validateDocketReport } from './conflict-docket-audit.js';

const [config, manifest, historicalManifest, receiptEvidence] = await Promise.all([
  fetch('./config.json', { cache: 'no-store' }).then((response) => response.json()),
  fetch('./docket-evidence.v2.json', { cache: 'no-store' }).then((response) => response.json()),
  fetch('./ballot-evidence.v1.json', { cache: 'no-store' }).then((response) => response.json()),
  fetch('./docket-receipts.v2.json', { cache: 'no-store' }).then((response) => response.json()),
]);
const client = window.GenLayer.createClient({ chain: window.GenLayer.studionet });
const $ = (id) => document.getElementById(id);
const explorer = config.explorerBase || 'https://explorer-studio.genlayer.com';
let completed = null;
const receiptMap = new Map(Object.entries(receiptEvidence.receipts || {}));

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function decode(value) { return typeof value === 'string' ? JSON.parse(value) : value; }
async function read(address, method, args = []) {
  return decode(await client.readContract({ address, functionName: method, args, transactionHashVariant: 'latest-final' }));
}
async function getReceipt(hash) {
  return receiptMap.get(String(hash).toLowerCase()) || null;
}
function makeAdapters(chainId, historicalRound) {
  return {
    readChainId: async () => chainId,
    readRound: async () => historicalRound,
    getTransaction: getReceipt,
  };
}
function renderChecks(result) {
  $('auditStatus').textContent = result.status;
  $('auditStatus').dataset.state = result.status === 'PASS' ? 'pass' : 'fail';
  $('auditTitle').textContent = result.status === 'PASS' ? 'The receipts agree with the report.'
    : result.status === 'INCOMPLETE' ? 'Live evidence could not be completed.' : 'The audit found an evidence mismatch.';
  $('auditSummary').textContent = result.status === 'PASS'
    ? `${result.checks.length} checks passed. Recorded finalized receipts are checked against separate latest-final StudioNet reads.`
    : (result.errors || []).join(' ');
  $('auditChecks').innerHTML = (result.checks || []).map((item) => `<article class="audit-v2-check" data-state="${item.ok ? 'pass' : 'fail'}"><span class="check-mark">${item.ok ? '✓' : '×'}</span><div><strong>${escapeHtml(item.label)}</strong><p>${escapeHtml(item.detail)}</p></div><span class="case-label">${item.ok ? 'PASS' : 'FAIL'}</span></article>`).join('');
}
function renderReceiptLinks() {
  $('contractExplorer').href = `${explorer}/address/${manifest.contractAddress}`;
  $('auditReceipts').innerHTML = Object.entries(manifest.transactions || {}).map(([label, item]) =>
    `<li><span>${escapeHtml(item.action || label)}<span class="record-kind">Recorded receipt · ${escapeHtml(item.status || 'unknown')} · ${escapeHtml(item.executionOutcome || '')}</span></span><span><a href="${explorer}/tx/${encodeURIComponent(item.hash)}" target="_blank" rel="noopener">Open Explorer receipt ↗</a></span></li>`).join('');
}
async function readLive(chainId) {
  const [round2, eligibilityA, eligibilityB, conflictRegister] = await Promise.all([
    read(manifest.contractAddress, 'get_round2'),
    read(manifest.contractAddress, 'get_eligible', ['A']),
    read(manifest.contractAddress, 'get_eligible', ['B']),
    read(manifest.contractAddress, 'get_conflict_register', [manifest.featuredReviewer]),
  ]);
  const cases = await Promise.all((manifest.cases || []).map((item) =>
    read(manifest.contractAddress, 'get_case', [String(item.caseId)])));
  return { chainId, round2, cases,
    eligibility: { A: eligibilityA, B: eligibilityB },
    conflictRegister: { reviewer: conflictRegister }, receipts: receiptMap };
}
async function check() {
  $('auditStatus').textContent = 'Checking';
  $('auditStatus').dataset.state = 'pending';
  $('auditSummary').textContent = 'Checking the recorded finalized receipts against current StudioNet register and Round 2 reads.';
  $('auditChecks').innerHTML = '';
  try {
    if (receiptEvidence.schema !== 'org.genlayer.recusal.finalized-receipts'
        || receiptEvidence.version !== 2
        || Number(receiptEvidence.network?.chainId) !== 61999
        || String(receiptEvidence.contractAddress).toLowerCase() !== String(manifest.contractAddress).toLowerCase()
        || !Object.values(manifest.transactions || {}).every((item) => receiptMap.has(String(item.hash).toLowerCase()))) {
      throw new Error('The published finalized receipt package is incomplete or targets a different StudioNet contract.');
    }
    const chainId = Number(await client.request({ method: 'eth_chainId' }));
    const historicalRound = await read(manifest.historicalContractAddress, 'get_round');
    const oldPackage = buildEvidencePackage(historicalManifest, historicalRound);
    const firstRoundResult = await runBallotAudit(oldPackage, historicalManifest, makeAdapters(chainId, historicalRound));
    const live = await readLive(chainId);
    const report = buildDocketReport(manifest, {
      package: firstRoundResult.package, status: firstRoundResult.status, checks: firstRoundResult.checks,
    }, live.round2, live);
    const result = validateDocketReport(report, manifest, live.chainId, firstRoundResult, live);
    completed = { report, result, manifest, firstRoundResult, live };
    renderChecks(result);
    $('downloadButton').disabled = result.status !== 'PASS';
    $('tamperButton').disabled = result.status !== 'PASS';
  } catch (error) {
    completed = null;
    $('downloadButton').disabled = true;
    $('tamperButton').disabled = true;
    renderChecks({ status: 'INCOMPLETE', checks: [], errors: [error?.message || 'Public StudioNet evidence could not be read.'] });
  }
}

renderReceiptLinks();
$('recheckButton').addEventListener('click', check);
$('downloadButton').addEventListener('click', () => {
  if (!completed || completed.result.status !== 'PASS') return;
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(new Blob([`${JSON.stringify(completed.report, null, 2)}\n`], { type: 'application/json' }));
  anchor.download = 'recusal-conflict-docket-audit-v2.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
});
$('tamperButton').addEventListener('click', () => {
  if (!completed) return;
  const altered = structuredClone(completed.report);
  altered.round2.applications.A.yes += 1;
  const checkResult = validateDocketReport(altered, completed.manifest,
    completed.live.chainId, completed.firstRoundResult, completed.live);
  const failed = checkResult.status === 'FAIL' && checkResult.errors.some((error) => /report differs|tally/i.test(error));
  $('tamperStatus').textContent = failed
    ? 'Altered report rejected: its A tally no longer matches the current contract read and vote receipts.'
    : 'Alteration was not detected; the audit has failed its tamper check.';
  $('tamperStatus').dataset.state = failed ? 'pass' : 'fail';
});
check();
