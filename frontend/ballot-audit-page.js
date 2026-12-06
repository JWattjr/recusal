import { buildEvidencePackage, runBallotAudit } from './ballot-audit.js';

const config = await (await fetch('./config.json', { cache: 'no-store' })).json();
const manifest = await (await fetch('./ballot-evidence.v1.json', { cache: 'no-store' })).json();
const client = window.GenLayer.createClient({ chain: window.GenLayer.studionet });
const $ = (id) => document.getElementById(id);
const explorer = manifest.network.explorerBase;
const names = manifest.walletNames;
let activeApplication = 'A';
let selectedPackage = null;
let completedAudit = null;
let auditBusy = false;

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function shortAddress(wallet) { return wallet ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : 'Vacant'; }
function walletName(wallet) { return wallet ? names[wallet.toLowerCase()] ?? shortAddress(wallet) : 'Vacant'; }
function txLink(hash, label = 'Open recorded receipt ↗') {
  return `<a class="receipt-link" href="${explorer}/tx/${encodeURIComponent(hash)}" target="_blank" rel="noopener"><span class="receipt-row-label">Recorded on-chain receipt</span>${escapeHtml(label)}</a>`;
}
function getAdapters() {
  return {
    readChainId: async () => Number(await client.request({ method: 'eth_chainId' })),
    readRound: () => client.readContract({
      address: manifest.contractAddress, functionName: 'get_round', args: [], transactionHashVariant: 'latest-final',
    }),
    getTransaction: (hash) => client.getTransaction({ hash }),
  };
}
function renderRuling() {
  $('policyVersion').textContent = manifest.policy.version;
  $('policyClause').textContent = manifest.policy.clause;
  $('disclosurePassage').textContent = `“${manifest.policy.disclosure}”`;
  $('relationshipSummary').textContent = manifest.policy.relationship;
  $('relationshipDate').textContent = manifest.policy.relationshipDate;
  $('referenceDate').textContent = manifest.policy.referenceDate;
  $('contractLink').href = `${explorer}/address/${manifest.contractAddress}`;
}
function renderRoster(round) {
  if (!round?.applications) return;
  const host = $('rosterComparison');
  host.innerHTML = ['A', 'B'].map((appId) => {
    const before = manifest.rosterBefore[appId] ?? [];
    const after = round.applications[appId]?.ballot ?? [];
    const length = Math.max(before.length, after.length);
    return `<article class="roster-app"><header><strong>Application ${appId} · ${escapeHtml(round.applications[appId]?.name ?? '')}</strong><span>${appId === 'A' ? 'conflict applies here' : 'unrelated assignment'}</span></header><ol>${Array.from({ length }, (_, index) => {
      const oldWallet = before[index] ?? '';
      const currentWallet = after[index] ?? '';
      const changed = String(oldWallet).toLowerCase() !== String(currentWallet).toLowerCase();
      return `<li><span class="roster-before">${escapeHtml(walletName(oldWallet))}</span><span class="roster-after">${escapeHtml(walletName(currentWallet))}</span><span class="roster-change">${changed ? 'replaced' : 'retained'}</span></li>`;
    }).join('')}</ol></article>`;
  }).join('');
}
function renderApplication(appId, round) {
  const app = round?.applications?.[appId];
  if (!app) return;
  const evidence = manifest.receipts.acceptedVotes[appId] ?? [];
  const yes = evidence.filter((vote) => vote.choice === 1).length;
  const no = evidence.filter((vote) => vote.choice === 0).length;
  $('applicationAudit').innerHTML = `<header class="application-meta"><div><h3>${escapeHtml(app.name)}</h3><p>Latest-final contract read · ${escapeHtml(round.phase)} · round ${escapeHtml(round.id)}</p></div><div class="tally" aria-label="${yes} yes, ${no} no, result ${escapeHtml(app.result)}"><div class="tally-number"><strong>${yes}</strong><span>Yes</span></div><div class="tally-number"><strong>${no}</strong><span>No</span></div><span class="tally-result">${escapeHtml(app.result)}</span></div></header><ol class="seat-vote-list">${(app.ballot ?? []).map((wallet, seatIndex) => {
    const vote = evidence.find((item) => item.seatIndex === seatIndex);
    if (!wallet || app.vacancies?.[seatIndex]) return `<li class="seat-vote"><span class="seat-tag">Seat ${seatIndex + 1}</span><span class="seat-wallet vacant-seat">Vacant by published rule<small>Excluded from the tally</small></span><span></span><div class="receipt-cell"><span class="receipt-row-label">Current contract read</span><small>No vote receipt is expected for this seat.</small></div></li>`;
    return `<li class="seat-vote"><span class="seat-tag">Seat ${seatIndex + 1}</span><span class="seat-wallet">${escapeHtml(walletName(wallet))}<small>${escapeHtml(shortAddress(wallet))}</small></span><span class="vote-choice">${vote?.choice === 1 ? 'YES' : 'NO'} · COUNTED</span><div class="receipt-cell">${txLink(vote?.hash ?? '', `Inspect decoded vote · ${shortAddress(vote?.hash)}`)}</div></li>`;
  }).join('')}</ol>`;
}
function renderRejected() {
  const item = manifest.receipts.excludedVote;
  $('rejectedReceipt').innerHTML = `<p>FINALIZED LIFECYCLE · EXECUTION ROLLBACK</p><strong>${escapeHtml(walletName(item.wallet))} · Application ${escapeHtml(item.application)} · seat ${item.seatIndex + 1}</strong><code>${escapeHtml(item.expectedExecutionError)}</code>${txLink(item.hash, `Inspect rejected vote · ${shortAddress(item.hash)}`)}`;
}
function setStatus(result, busy = false) {
  const box = document.querySelector('.audit-status');
  const state = result?.status === 'PASS' ? 'pass' : result?.status === 'FAIL' ? 'fail' : 'pending';
  box.dataset.state = state;
  $('statusMark').textContent = state === 'pass' ? '✓' : state === 'fail' ? '!' : '··';
  $('statusKicker').textContent = state === 'pass' ? 'Independent audit passed' : state === 'fail' ? 'Evidence check failed' : 'Verification could not complete';
  $('statusTitle').textContent = state === 'pass' ? 'Receipts match the frozen ballot.' : state === 'fail' ? 'Required evidence did not match.' : busy ? 'Connecting to StudioNet…' : 'Public chain data is unavailable.';
  $('statusDetail').textContent = state === 'pass' ? `${result.checks.length} checks passed. No wallet was connected; receipts were fetched and the tally was recomputed.`
    : (result?.errors ?? []).slice(0, 3).join(' ') || 'No pass is claimed. Retry when the public RPC is available.';
  $('downloadButton').disabled = !completedAudit?.package;
  if (result?.round) {
    renderRoster(result.round);
    renderApplication(activeApplication, result.round);
    $('readState').textContent = `Latest-final get_round read returned ${result.round.phase}; checked at ${new Date().toLocaleTimeString()}.`;
  } else {
    $('readState').textContent = 'Latest-final get_round read could not be completed.';
  }
}
async function runAudit() {
  if (auditBusy) return;
  auditBusy = true;
  $('recheckButton').disabled = true;
  setStatus(null, true);
  try {
    const candidate = selectedPackage ?? buildEvidencePackage(manifest, config.recordedRound.round);
    const result = await runBallotAudit(candidate, manifest, getAdapters());
    completedAudit = result;
    if (result.status === 'PASS') selectedPackage = result.package;
    setStatus(result);
  } catch (error) {
    completedAudit = { status: 'INCOMPLETE', errors: [error.message] };
    setStatus(completedAudit);
  } finally {
    $('recheckButton').disabled = false;
    auditBusy = false;
  }
}
function downloadReport() {
  const report = completedAudit?.package ?? selectedPackage;
  if (!report) return;
  const blob = new Blob([`${JSON.stringify(report, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'recusal-ballot-audit-v1.json';
  anchor.click();
  URL.revokeObjectURL(url);
}
function importReport(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  file.text().then((text) => {
    selectedPackage = JSON.parse(text);
    return runAudit();
  }).catch((error) => {
    completedAudit = { status: 'FAIL', errors: [`Could not read the evidence package: ${error.message}`] };
    setStatus(completedAudit);
  });
}

renderRuling();
renderRejected();
$('tabA').addEventListener('click', () => {
  activeApplication = 'A'; $('tabA').setAttribute('aria-selected', 'true'); $('tabB').setAttribute('aria-selected', 'false');
  if (completedAudit?.round) renderApplication('A', completedAudit.round);
});
$('tabB').addEventListener('click', () => {
  activeApplication = 'B'; $('tabB').setAttribute('aria-selected', 'true'); $('tabA').setAttribute('aria-selected', 'false');
  if (completedAudit?.round) renderApplication('B', completedAudit.round);
});
$('recheckButton').addEventListener('click', runAudit);
$('downloadButton').addEventListener('click', downloadReport);
const importer = document.createElement('input');
importer.type = 'file'; importer.accept = 'application/json,.json'; importer.hidden = true;
importer.setAttribute('aria-label', 'Choose an exported ballot evidence package to recheck');
importer.addEventListener('change', importReport);
const importButton = document.createElement('button');
importButton.type = 'button'; importButton.className = 'button button-outline'; importButton.textContent = 'Recheck a file';
importButton.addEventListener('click', () => importer.click());
document.querySelector('.audit-status-actions').append(importButton, importer);
runAudit();
