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

async function start() {
  $('contractExplorer').href = `${explorer}/address/${config.contractAddress}`;
  const [chainId, current, ids, historical] = await Promise.all([
    client.request({ method: 'eth_chainId' }),
    read(config.contractAddress, 'get_round'),
    read(config.contractAddress, 'get_case_ids'),
    read(evidence.historicalContractAddress, 'get_round'),
  ]);
  if (Number(chainId) !== 61999) throw new Error(`RPC returned chain ${Number(chainId)} instead of StudioNet 61999.`);
  const cases = await Promise.all(ids.map((id) => read(config.contractAddress, 'get_case', [String(id)])));
  const round2 = await read(config.contractAddress, 'get_round2');
  const eligibility = await Promise.all(['A', 'B'].map(async (app) => [app, await read(config.contractAddress, 'get_eligible', [app])]));
  const eligible = Object.fromEntries(eligibility);
  $('liveStatus').textContent = `StudioNet · ${round2.phase}`;
  $('liveStatus').dataset.state = round2.phase === 'FINALIZED' ? 'pass' : 'pending';
  $('readSummary').textContent = `Current Conflict Docket contract ${config.contractAddress} is read at latest-final. Historical baseline ${evidence.historicalContractAddress} is read separately. Round 2 is ${round2.phase}.`;
  $('roundSummary').innerHTML = ['A', 'B'].map((appId) => {
    const before = historical.applications[appId];
    const after = round2.applications[appId];
    const oldTally = tally(before);
    const newTally = tally(after);
    return `<article class="docket-card"><span class="docket-label">Application ${appId} · ${escapeHtml(after.name)}</span><h3>${appId === 'A' ? 'The conflicted seat changes.' : 'The shared reviewer stays.'}</h3><p>Round 1: <strong>${escapeHtml(displayTally(oldTally))}</strong> · Round 2: <strong>${escapeHtml(displayTally(newTally))}</strong></p><p>Frozen Round 2 seats: ${after.ballot.map(walletName).map(escapeHtml).join(' · ')}</p><p class="docket-label">Register eligibility: ${eligible[appId].eligibleSeats.map(walletName).map(escapeHtml).join(' · ')}</p></article>`;
  }).join('');
  const labelToTitle = evidence.caseTitles || {};
  $('caseList').innerHTML = cases.map((item) => {
    const evidenceItem = Object.entries(evidence.caseIds || {}).find(([, caseId]) => String(caseId) === String(item.id));
    const label = evidenceItem?.[0] || `case-${item.id}`;
    const ruling = item.rulings?.at(-1);
    const passage = ruling?.disclosurePassage || item.passage;
    const title = labelToTitle[label] || label.replaceAll('-', ' ');
    return `<a class="docket-case-link" href="./case.html?id=${encodeURIComponent(item.id)}"><span class="docket-case-meta"><span class="docket-label">${escapeHtml(item.appId)} · seat ${Number(item.seat) + 1}</span>${statusPill(ruling?.decision || item.status)}</span><strong>${escapeHtml(title)}</strong><p>${escapeHtml(passage.slice(0, 180))}${passage.length > 180 ? '…' : ''}</p></a>`;
  }).join('');
  $('rosterComparison').innerHTML = `<p class="docket-section-intro">Before reassignment, Rowan Hale held seat 1 on both applications. The finalized conflict register replaces Rowan with Jules Park on A only; Rowan remains eligible on B. Round 1 results above are the separate historical baseline.</p><table class="docket-table"><thead><tr><th>Application / seat</th><th>Before register reassignment</th><th>Round 2 frozen roster</th><th>Effect</th></tr></thead><tbody>${['A', 'B'].flatMap((appId) => (round2.applications[appId].ballot || []).map((wallet, index) => {
    const before = evidence.preRound2Roster?.[appId]?.baseSeats?.[index] || eligible[appId].baseSeats?.[index] || '';
    const changed = before.toLowerCase() !== String(wallet || '').toLowerCase();
    return `<tr><td>${appId} · seat ${index + 1}</td><td>${escapeHtml(walletName(before))}</td><td>${escapeHtml(walletName(wallet))}</td><td class="docket-roster-change">${changed ? 'Reassigned from register' : 'Retained'}</td></tr>`;
  })).join('')}</tbody></table>`;
  const receiptEntries = Object.entries(evidence.transactions || {});
  $('receiptList').innerHTML = receiptEntries.map(([id, item]) => `<li><span>${escapeHtml(item.action || id)}<span class="record-kind">Recorded receipt · ${escapeHtml(item.status || 'unknown')} · ${escapeHtml(item.executionOutcome || '')}</span></span><span>${txHref(item.hash, 'Open Explorer receipt') || '<code>Hash unavailable</code>'}</span></li>`).join('') || '<li>No published transaction records.</li>';
}

start().catch((error) => {
  $('liveStatus').textContent = 'Live read unavailable';
  $('liveStatus').dataset.state = 'fail';
  $('readSummary').textContent = `The read-only StudioNet check could not complete: ${error.message}`;
  $('roundSummary').innerHTML = '';
  $('caseList').innerHTML = '<p>Case files will load when the published contract read is available.</p>';
});
