import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createClient } from 'genlayer-js';
import { studionet } from 'genlayer-js/chains';
import { buildEvidencePackage, runBallotAudit } from '../frontend/ballot-audit.js';
import { buildDocketReport, validateDocketReport } from '../frontend/conflict-docket-audit.js';

const [manifest, historicalManifest] = await Promise.all([
  readFile('frontend/docket-evidence.v2.json', 'utf8').then(JSON.parse),
  readFile('frontend/ballot-evidence.v1.json', 'utf8').then(JSON.parse),
]);
const client = createClient({ chain: studionet });
const parse = (value) => typeof value === 'string' ? JSON.parse(value) : value;
const read = async (contract, method, args = []) => parse(await client.readContract({
  address: contract, functionName: method, args, transactionHashVariant: 'latest-final',
}));
const hash = (item) => String(item.hash).toLowerCase();
const getReceipt = (txHash) => client.getTransaction({ hash: txHash });
const adapters = {
  readChainId: async () => Number(await client.request({ method: 'eth_chainId' })),
  readRound: () => read(manifest.historicalContractAddress, 'get_round'),
  getTransaction: getReceipt,
};

const chainId = Number(await client.request({ method: 'eth_chainId' }));
const historicalRound = await read(manifest.historicalContractAddress, 'get_round');
const historicalPackage = buildEvidencePackage(historicalManifest, historicalRound);
const firstRound = await runBallotAudit(historicalPackage, historicalManifest, adapters);
const [round2, caseIds, eligibilityA, eligibilityB, register] = await Promise.all([
  read(manifest.contractAddress, 'get_round2'),
  read(manifest.contractAddress, 'get_case_ids'),
  read(manifest.contractAddress, 'get_eligible', ['A']),
  read(manifest.contractAddress, 'get_eligible', ['B']),
  read(manifest.contractAddress, 'get_conflict_register', [manifest.featuredReviewer]),
]);
const cases = await Promise.all((manifest.cases || []).map((item) =>
  read(manifest.contractAddress, 'get_case', [String(item.caseId)])));
const receipts = new Map();
for (const item of Object.values(manifest.transactions || {})) {
  receipts.set(hash(item), await getReceipt(item.hash));
}
const live = { round2, caseIds, cases, eligibility: { A: eligibilityA, B: eligibilityB },
  conflictRegister: { reviewer: register }, receipts };
const report = buildDocketReport(manifest, {
  package: firstRound.package, status: firstRound.status, checks: firstRound.checks,
}, round2, live);
const result = validateDocketReport(report, manifest, chainId, firstRound, live);
for (const check of result.checks) console.log(`${check.ok ? 'PASS' : 'FAIL'} ${check.label}: ${check.detail}`);
const verification = { network: manifest.network.name, chainId, contractAddress: manifest.contractAddress,
  status: result.status, receiptCount: receipts.size, checks: result.checks, errors: result.errors,
  checkedAt: new Date().toISOString() };
await mkdir('docs/submission', { recursive: true });
await writeFile('docs/submission/verify-docket-v2.json', `${JSON.stringify(verification, null, 2)}\n`, 'utf8');
if (result.errors.length) {
  console.error(result.errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Conflict Docket audit ${result.status}: historical and second-round state, ${receipts.size} receipts, case register, and recalculated tallies.`);
}
