import { mkdir, readFile, writeFile } from 'node:fs/promises';
const base = 'https://explorer-studio.genlayer.com';
const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.108 Safari/537.36' };
const manifest = JSON.parse(await readFile('frontend/docket-evidence.v2.json', 'utf8'));
const historical = JSON.parse(await readFile('frontend/ballot-evidence.v1.json', 'utf8'));
const addresses = [...new Set([manifest.contractAddress, manifest.historicalContractAddress,
  ...(manifest.supersededContracts || []).map((item) => item.contract)])];
const txs = new Map();
for (const [label, item] of Object.entries(manifest.transactions || {})) {
  txs.set(String(item.hash).toLowerCase(), { label, hash: item.hash,
    expectedTo: item.targetAddress || manifest.contractAddress });
}
for (const [label, hash] of Object.entries({ ballotOpen: historical.receipts.ballotOpen,
  ...historical.receipts.finalizations,
  ...Object.fromEntries(Object.values(historical.receipts.acceptedVotes).flat().map((item, index) => [`accepted-${index + 1}`, item.hash])),
  excludedVote: historical.receipts.excludedVote.hash })) {
  txs.set(String(hash).toLowerCase(), { label: `historical-${label}`, hash,
    expectedTo: manifest.historicalContractAddress });
}
const addressResults = [];
for (const address of addresses) {
  const response = await fetch(`${base}/api/address/${encodeURIComponent(address)}`, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Address API returned HTTP ${response.status} for ${address}`);
  const record = await response.json();
  if (String(record.type).toUpperCase() !== 'CONTRACT' || String(record.address).toLowerCase() !== address.toLowerCase()) {
    throw new Error(`Explorer did not verify ${address} as the requested contract address.`);
  }
  const directUrl = `${base}/address/${address}`;
  const page = await fetch(directUrl, { headers, redirect: 'follow', signal: AbortSignal.timeout(30000) });
  if (!page.ok) throw new Error(`Direct address page returned HTTP ${page.status} for ${address}.`);
  addressResults.push({ address, type: record.type, directUrl, pageStatus: page.status,
    pageContentType: page.headers.get('content-type') || '', verified: true });
}
const transactionResults = [];
for (const item of txs.values()) {
  const response = await fetch(`${base}/api/transactions/${encodeURIComponent(item.hash)}`, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Transaction API returned HTTP ${response.status} for ${item.label} ${item.hash}`);
  const payload = await response.json();
  const tx = payload.transaction || payload;
  if (String(tx.hash).toLowerCase() !== item.hash.toLowerCase()) throw new Error(`Explorer hash mismatch for ${item.label}.`);
  if (String(tx.status).toUpperCase() !== 'FINALIZED') throw new Error(`${item.label} is ${tx.status}, not FINALIZED.`);
  if (String(tx.to_address).toLowerCase() !== item.expectedTo.toLowerCase()) throw new Error(`${item.label} targets ${tx.to_address}, expected ${item.expectedTo}.`);
  transactionResults.push({ label: item.label, hash: item.hash, status: tx.status,
    directUrl: `${base}/tx/${item.hash}`, destination: tx.to_address, verified: true });
}
const result = { checkedAt: new Date().toISOString(), network: 'StudioNet · chain 61999',
  userAgent: headers['User-Agent'], addresses: addressResults, transactions: transactionResults,
  summary: `${addressResults.length} contract address links and ${transactionResults.length} transaction links verified through the Explorer API.` };
await mkdir('docs/submission', { recursive: true });
await writeFile('docs/submission/explorer-link-audit.json', `${JSON.stringify(result, null, 2)}\n`, 'utf8');
console.log(result.summary);
console.log(`Link audit saved: ${addressResults.length} addresses, ${transactionResults.length} transactions.`);
