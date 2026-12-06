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
const receipts = new Map();
const getReceipt = async (txHash) => {
  const transaction = await client.getTransaction({ hash: txHash });
  if (transaction) receipts.set(String(txHash).toLowerCase(), transaction);
  return transaction;
};
const adapters = {
  readChainId: async () => Number(await client.request({ method: 'eth_chainId' })),
  readRound: () => read(manifest.historicalContractAddress, 'get_round'),
  getTransaction: getReceipt,
};

const chainId = Number(await client.request({ method: 'eth_chainId' }));
const historicalRound = await read(manifest.historicalContractAddress, 'get_round');
const historicalPackage = buildEvidencePackage(historicalManifest, historicalRound);
const firstRound = await runBallotAudit(historicalPackage, historicalManifest, adapters);
const [round2, eligibilityA, eligibilityB, register] = await Promise.all([
  read(manifest.contractAddress, 'get_round2'),
  read(manifest.contractAddress, 'get_eligible', ['A']),
  read(manifest.contractAddress, 'get_eligible', ['B']),
  read(manifest.contractAddress, 'get_conflict_register', [manifest.featuredReviewer]),
]);
const cases = await Promise.all((manifest.cases || []).map((item) =>
  read(manifest.contractAddress, 'get_case', [String(item.caseId)])));
for (const item of Object.values(manifest.transactions || {})) {
  receipts.set(hash(item), await getReceipt(item.hash));
}
const live = { round2, cases, eligibility: { A: eligibilityA, B: eligibilityB },
  conflictRegister: { reviewer: register }, receipts };
const report = buildDocketReport(manifest, {
  package: firstRound.package, status: firstRound.status, checks: firstRound.checks,
}, round2, live);
const result = validateDocketReport(report, manifest, chainId, firstRound, live);
for (const check of result.checks) console.log(`${check.ok ? 'PASS' : 'FAIL'} ${check.label}: ${check.detail}`);
const verification = { network: manifest.network.name, chainId, contractAddress: manifest.contractAddress,
  status: result.status, receiptCount: Object.keys(manifest.transactions || {}).length,
  receiptEvidenceCount: receipts.size, checks: result.checks, errors: result.errors,
  checkedAt: new Date().toISOString() };
await mkdir('docs/submission', { recursive: true });
await writeFile('docs/submission/verify-docket-v2.json', `${JSON.stringify(verification, null, 2)}\n`, 'utf8');
if (result.errors.length) {
  console.error(result.errors.join('\n'));
  process.exitCode = 1;
} else {
  const toJson = (value) => {
    if (typeof value === 'bigint') return value.toString();
    if (value instanceof Date) return value.toISOString();
    if (ArrayBuffer.isView(value)) return Array.from(value, toJson);
    if (value instanceof ArrayBuffer) return Array.from(new Uint8Array(value));
    if (Array.isArray(value)) return value.map(toJson);
    if (value instanceof Map) return Object.fromEntries([...value].map(([key, item]) => [String(key), toJson(item)]));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toJson(item)]));
    return value;
  };
  const compactReceipt = (transaction) => {
    const compactLeader = (leader) => leader && ({
      mode: leader.mode,
      execution_result: leader.execution_result,
      calldata: leader.calldata?.raw ? { raw: leader.calldata.raw } : undefined,
      result: leader.result && ({
        status: leader.result.status,
        payload: leader.result.payload,
        readable: leader.result.readable,
        message: leader.result.message,
      }),
    });
    const leader = transaction.consensus_data?.leader_receipt;
    return {
      hash: transaction.hash ?? transaction.tx_id ?? transaction.txId,
      from_address: transaction.from_address ?? transaction.sender,
      to_address: transaction.to_address ?? transaction.to,
      statusName: transaction.statusName ?? transaction.status_name ?? transaction.status,
      result_name: transaction.result_name ?? transaction.resultName,
      txExecutionResultName: transaction.txExecutionResultName,
      data: transaction.data?.calldata?.raw ? { calldata: { raw: transaction.data.calldata.raw } } : undefined,
      consensus_data: leader ? { leader_receipt: Array.isArray(leader)
        ? leader.map(compactLeader) : compactLeader(leader) } : undefined,
    };
  };
  const receiptPackage = { schema: 'org.genlayer.recusal.finalized-receipts', version: 2,
    network: manifest.network, contractAddress: manifest.contractAddress,
    checkedAt: verification.checkedAt,
    receipts: Object.fromEntries([...receipts].map(([txHash, transaction]) => [txHash, toJson(compactReceipt(transaction))])) };
  await writeFile('frontend/docket-receipts.v2.json', `${JSON.stringify(receiptPackage, null, 2)}\n`, 'utf8');
  console.log(`Conflict Docket audit ${result.status}: historical and second-round state, ${receipts.size} recorded receipts, case register, and recalculated tallies.`);
}
