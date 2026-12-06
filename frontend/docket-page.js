const config = await (await fetch('./config.json', { cache: 'no-store' })).json();
const evidence = await (await fetch('./docket-evidence.v2.json', { cache: 'no-store' })).json();
const client = window.GenLayer.createClient({ chain: window.GenLayer.studionet });
const $ = (id) => document.getElementById(id);
const explorer = config.explorerBase || 'https://explorer-studio.genlayer.com';
const names = Object.fromEntries(Object.entries(evidence.walletNames || config.walletNames || {})
  .map(([address, name]) => [address.toLowerCase(), name]));

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function walletName(address) { return address ? names[String(address).toLowerCase()] || `${address.slice(0, 7)}…${address.slice(-5)}` : 'Vacant'; }
function decode(value) { return typeof value === 'string' ? JSON.parse(value) : value; }
async function read(address, method, args = []) {
  return decode(await client.readContract({ address, functionName: method, args, transactionHashVariant: 'latest-final' }));
}
function tally(app) {
  const yes = (app.votes || []).filter((vote) => String(vote) === '1').length;
  const no = (app.votes || []).filter((vote) => String(vote) === '0').length;
  return { yes, no, result: yes === no ? 'TIE' : yes > no ? 'YES' : 'NO' };
}
function displayTally(app) {
  const value = app?.yes !== undefined && app?.no !== undefined ? app : tally(app || {});
  return `${value.yes}–${value.no} · ${value.result || 'NOT FINAL'}`;
}
function statusPill(value) {
  const decision = String(value || 'PENDING').toUpperCase();
  const className = decision === 'CONFLICT' || decision.includes('FAIL') ? 'conflict'
    : decision === 'NO_CONFLICT' || decision === 'FINALIZED' ? '' : 'pending';
  return `<span class="docket-pill ${className}">${escapeHtml(decision.replaceAll('_', ' '))}</span>`;
}
function txHref(hash, label) {
  if (!/^0x[0-9a-f]{64}$/i.test(hash || '')) return '';
  return `<a href="${explorer}/tx/${encodeURIComponent(hash)}" target="_blank" rel="noopener">${escapeHtml(label)} ↗</a>`;
}

function renderCaseList() {
  return (evidence.cases || []).map((item) => {
    const record = evidence.caseFiles?.[item.label] || {};
    const ruling = record.rulings?.at(-1);
    const passage = ruling?.disclosurePassage || record.passage || '';
    const title = evidence.caseTitles?.[item.label] || item.label.replaceAll('-', ' ');
    return `<a class="docket-case-link" href="./case.html?id=${encodeURIComponent(item.caseId)}"><span class="docket-case-meta"><span class="docket-label">${escapeHtml(item.appId)} · seat ${Number(item.seat) + 1}</span>${statusPill(ruling?.decision || record.decision || record.status)}</span><strong>${escapeHtml(title)}</strong><p>${escapeHtml(passage.slice(0, 180))}${passage.length > 180 ? '…' : ''}</p></a>`;
  }).join('') || '<p>No recorded case files are available.</p>';
}

function renderRoundSummary(round2, eligibility) {
  const historical = evidence.historicalRound;
  $('roundSummary').innerHTML = ['A', 'B'].map((appId) => {
    const before = historical.applications[appId];
    const after = round2.applications[appId];
    return `<article class="docket-card"><span class="docket-label">Application ${appId} · ${escapeHtml(after.name)}</span><h3>${appId === 'A' ? 'The conflicted seat changes.' : 'The shared reviewer stays.'}</h3><p>Round 1: <strong>${escapeHtml(displayTally(tally(before)))}</strong> · Round 2: <strong>${escapeHtml(displayTally(tally(after)))}</strong></p><p>Frozen Round 2 seats: ${after.ballot.map(walletName).map(escapeHtml).join(' · ')}</p><p class="docket-label">Register eligibility: ${eligibility[appId].eligibleSeats.map(walletName).map(escapeHtml).join(' · ')}</p></article>`;
  }).join('');
}

function renderRoster(round2, eligibility) {
  $('rosterComparison').innerHTML = `<p class="docket-section-intro">Before reassignment, Rowan Hale held seat 1 on both applications. The finalized conflict register replaces Rowan with Jules Park on A only; Rowan remains eligible on B. Round 1 results above are the separate historical baseline.</p><table class="docket-table"><thead><tr><th>Application / seat</th><th>Before register reassignment</th><th>Round 2 frozen roster</th><th>Effect</th></tr></thead><tbody>${['A', 'B'].flatMap((appId) => (round2.applications[appId].ballot || []).map((wallet, index) => {
    const before = evidence.preRound2Roster?.[appId]?.baseSeats?.[index] || '';
    const changed = before.toLowerCase() !== String(wallet || '').toLowerCase();
    return `<tr><td>${appId} · seat ${index + 1}</td><td>${escapeHtml(walletName(before))}</td><td>${escapeHtml(walletName(wallet))}</td><td class="docket-roster-change">${changed ? 'Reassigned from register' : 'Retained'}</td></tr>`;
  })).join('')}</tbody></table>`;
}

function renderReceipts() {
  const receiptEntries = Object.entries(evidence.transactions || {});
  $('receiptList').innerHTML = receiptEntries.map(([id, item]) => `<li><span>${escapeHtml(item.action || id)}<span class="record-kind">Recorded receipt · ${escapeHtml(item.status || 'unknown')} · ${escapeHtml(item.executionOutcome || '')}</span></span><span>${txHref(item.hash, 'Open Explorer receipt') || '<code>Hash unavailable</code>'}</span></li>`).join('') || '<li>No published transaction records.</li>';
}

$('contractExplorer').href = `${explorer}/address/${config.contractAddress}`;
$('caseList').innerHTML = renderCaseList();
renderRoundSummary(evidence.round2, evidence.preRound2Roster);
renderRoster(evidence.round2, evidence.preRound2Roster);
renderReceipts();

async function start() {
  const [chainId, round2, eligibilityA, eligibilityB] = await Promise.all([
    client.request({ method: 'eth_chainId' }),
    read(config.contractAddress, 'get_round2'),
    read(config.contractAddress, 'get_eligible', ['A']),
    read(config.contractAddress, 'get_eligible', ['B']),
  ]);
  if (Number(chainId) !== 61999) throw new Error(`RPC returned chain ${Number(chainId)} instead of StudioNet 61999.`);
  const eligible = { A: eligibilityA, B: eligibilityB };
  $('liveStatus').textContent = `StudioNet · ${round2.phase}`;
  $('liveStatus').dataset.state = round2.phase === 'FINALIZED' ? 'pass' : 'pending';
  $('readSummary').textContent = `Current Conflict Docket Round 2 and A/B eligibility are read live at latest-final from ${config.contractAddress}. Round 1 and the linked transaction receipts are recorded evidence.`;
  renderRoundSummary(round2, eligible);
  renderRoster(round2, eligible);
}

start().catch((error) => {
  $('liveStatus').textContent = 'Live read unavailable';
  $('liveStatus').dataset.state = 'fail';
  $('readSummary').textContent = `The live StudioNet read could not complete: ${error.message} The case files, historical result, and recorded receipts remain available from the published finalized evidence snapshot.`;
  renderRoundSummary(evidence.round2, evidence.preRound2Roster);
  renderRoster(evidence.round2, evidence.preRound2Roster);
});
