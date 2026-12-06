const config = await (await fetch('./config.json', { cache: 'no-store' })).json();
const evidence = await (await fetch('./docket-evidence.v2.json', { cache: 'no-store' })).json();
const $ = (id) => document.getElementById(id);
const explorer = config.explorerBase || 'https://explorer-studio.genlayer.com';
const names = Object.fromEntries(Object.entries(evidence.walletNames || config.walletNames || {})
  .map(([address, name]) => [address.toLowerCase(), name]));
const caseId = new URLSearchParams(location.search).get('id');

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function walletName(address) { return address ? names[String(address).toLowerCase()] || `${address.slice(0, 7)}…${address.slice(-5)}` : 'Vacant'; }
function tally(app) {
  const yes = (app.votes || []).filter((vote) => String(vote) === '1').length;
  const no = (app.votes || []).filter((vote) => String(vote) === '0').length;
  return { yes, no, result: yes === no ? 'TIE' : yes > no ? 'YES' : 'NO' };
}
function txLink(hash, title, status) {
  if (!/^0x[0-9a-f]{64}$/i.test(hash || '')) return '';
  return `<a href="${explorer}/tx/${encodeURIComponent(hash)}" target="_blank" rel="noopener">${escapeHtml(title)} ↗</a><small> · ${escapeHtml(status || 'recorded')}</small>`;
}

function renderCase(record, round2, currentReadStatus) {
  const meta = (evidence.cases || []).find((item) => String(item.caseId) === String(record.id));
  const round = { referenceDate: evidence.round2.referenceDate,
    applications: { [record.appId]: { baseSeats: evidence.preRound2Roster?.[record.appId]?.baseSeats || [] } } };
  const historical = evidence.historicalRound;
  const reviewer = record.assignedReviewer || round.applications[record.appId].baseSeats?.[record.seat] || '';
  const register = (record.rulings || []).map((ruling) => ({ application: record.appId,
    verdict: ruling.decision, relationshipDate: ruling.relationshipDate, quoteHash: ruling.quoteHash }));
  const last = record.rulings?.at(-1) || null;
  const ruling = evidence.rulingReceipts?.[String(record.id)] || null;
  const entry = [...register].reverse().find((item) => item.application === record.appId
    && (!last?.quoteHash || item.quoteHash === last.quoteHash));
  $('caseNumber').textContent = `Case ${record.id} · ${record.appId} · assignment version ${record.assignmentVersion}`;
  $('rulingLabel').textContent = last ? 'Consensus-recorded ruling' : 'No consensus ruling recorded';
  $('caseTitle').innerHTML = `${escapeHtml((evidence.caseTitles || {})[meta?.label] || `Application ${record.appId} ruling`)}<br /><em>case file.</em>`;
  $('caseSubhead').textContent = `Recorded case status: ${record.status}. Opened at ${new Date(Number(record.openedAt) * 1000).toISOString()}.`;
  $('challengeCutoff').textContent = new Date(Number(record.challengeCutoff) * 1000).toISOString();
  $('resolutionDeadline').textContent = new Date(Number(record.resolutionDeadline) * 1000).toISOString();
  $('policyVersion').textContent = `${record.policyVersion} · frozen at case opening`;
  $('policyClause').textContent = record.policyClause;
  $('disclosurePassage').textContent = last?.disclosurePassage || record.passage;
  $('relationship').textContent = last?.relationship || 'No consensus relationship finding recorded.';
  $('explanation').textContent = last?.explanation || record.explanation || 'No finalized explanation recorded.';
  $('relationshipDate').textContent = last?.relationshipDate || 'No supported date';
  $('verdict').textContent = last?.decision || record.decision || record.status;
  $('verdict').classList.toggle('no-conflict', last?.decision === 'NO_CONFLICT');
  const date = last?.relationshipDate || '';
  const ref = round.referenceDate;
  const cutoff = `${Number(ref.slice(0, 4)) - 2}${ref.slice(4)}`;
  $('cutoffDate').textContent = cutoff;
  $('comparison').textContent = !date ? 'Not applied' : date > ref ? 'After reference' : date < cutoff ? 'Outside window' : 'Inside window';
  $('registerEntry').innerHTML = entry ? `<p><strong>Application:</strong> ${escapeHtml(entry.application)} · <strong>Verdict:</strong> ${escapeHtml(entry.verdict)} · <strong>Relationship date:</strong> ${escapeHtml(entry.relationshipDate || 'none supported')} · <strong>Quote hash:</strong> <code>${escapeHtml(entry.quoteHash || '')}</code></p>` : '<p>No finalized register entry matches this cited quote. The ruling receipt below shows whether the attempted transaction finalized.</p>';
  $('quoteHash').innerHTML = last?.quoteHash ? `<span class="case-label">SHA-256 of the cited passage</span><br /><code>${escapeHtml(last.quoteHash)}</code>` : '';
  $('impactNote').textContent = record.appId === 'A' || record.appId === 'B'
    ? `This case names application ${record.appId}. The before tally is the historical finalized round; the after tally is the register-derived finalized Round 2.`
    : 'This is an isolated fictional calibration assignment. It does not alter the A/B ballot roster; both A/B tallies are shown so the scope remains auditable.';
  $('tallyImpact').innerHTML = ['A', 'B'].map((id) => {
    const old = tally(historical.applications[id]);
    const next = tally(round2.applications[id]);
    return `<article><span class="case-label">Application ${id} · Round 1 → Round 2</span><p><strong>${old.yes}–${old.no} · ${old.result}</strong> <span aria-hidden="true">→</span> <strong>${next.yes}–${next.no} · ${next.result}</strong></p></article>`;
  }).join('');
  $('rosterImpact').innerHTML = `<table class="docket-table"><thead><tr><th>Application</th><th>Before register reassignment</th><th>After · Round 2</th><th>Assignment</th></tr></thead><tbody>${['A', 'B'].map((id) => { const before=evidence.preRound2Roster?.[id]?.baseSeats?.[0] || ''; const after=round2.applications[id].ballot[0] || ''; return `<tr><td>${id}</td><td>${escapeHtml(walletName(before))}</td><td>${escapeHtml(walletName(after))}</td><td>${String(before).toLowerCase() === String(after).toLowerCase() ? 'Retained' : 'Reassigned'}</td></tr>`; }).join('')}</tbody></table>`;
  const receipts = [];
  if (ruling?.openHash) receipts.push(txLink(ruling.openHash, 'Disclosure opened', ruling.openStatus));
  if (ruling?.rulingHash) receipts.push(txLink(ruling.rulingHash, 'Ruling receipt', ruling.rulingStatus));
  if (ruling?.closeHash) receipts.push(txLink(ruling.closeHash, 'Timeout vacancy receipt', ruling.closeStatus));
  $('caseReceipts').innerHTML = receipts.filter(Boolean).join('') || '<span>No receipt hash is recorded for this case action.</span>';
  $('currentReads').textContent = `${currentReadStatus} This page is a recorded latest-final case file. The docket and independent audit separately show current contract reads.`;
}

async function start() {
  $('contractExplorer').href = `${explorer}/address/${config.contractAddress}`;
  if (!caseId) throw new Error('This case file URL is missing its case id. Return to the docket and choose a ruling.');
  const meta = (evidence.cases || []).find((item) => String(item.caseId) === caseId);
  const record = meta && evidence.caseFiles?.[meta.label];
  if (!record) throw new Error(`No finalized case snapshot is published for case ${caseId}.`);
  renderCase(record, evidence.round2,
    `Recorded latest-final Round 2 snapshot for ${config.contractAddress}.`);
}

start().catch((error) => {
  $('caseTitle').textContent = 'Case file unavailable';
  $('caseSubhead').textContent = error.message;
  $('verdict').textContent = 'READ INCOMPLETE';
  $('verdict').classList.add('conflict');
});
