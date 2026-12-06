import { cp, mkdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const frontend = path.join(root, 'frontend');
const output = path.join(root, 'dist');
const proofManifest = path.join(root, 'docs', 'PROOF_MANIFEST.md');
for (const file of ['index.html', 'audit.html', 'docket.html', 'docket-audit.html', 'case.html', 'styles.css', 'audit.css', 'docket.css', 'wallet.css', 'app.js', 'ballot-audit.js', 'ballot-audit-page.js', 'docket-page.js', 'docket-audit-page.js', 'case-page.js', 'conflict-docket-audit.js', 'ballot-evidence.v1.json', 'docket-evidence.v2.json', 'docket-receipts.v2.json', 'config.json']) {
  const info = await stat(path.join(frontend, file));
  if (!info.isFile()) throw new Error(`Missing frontend file: ${file}`);
}
const html = await readFile(path.join(frontend, 'index.html'), 'utf8');
const app = await readFile(path.join(frontend, 'app.js'), 'utf8');
if (!html.includes('Conflict Docket') || !html.includes('Fictional microgrant round')) {
  throw new Error('Landing page is missing the featured public ruling entry point.');
}
if (/\b(simulation|simulated|policy example|illustrative record)\b/i.test(`${html}\n${app}`)
    || !html.includes('Inspect this ruling')) {
  throw new Error('The public landing page must show a real ruling link without simulation labels.');
}
const audit = await readFile(path.join(frontend, 'audit.html'), 'utf8');
const evidence = JSON.parse(await readFile(path.join(frontend, 'ballot-evidence.v1.json'), 'utf8'));
if (!audit.includes('Inspect this ruling') || evidence.version !== 1 || evidence.network.chainId !== 61999) {
  throw new Error('Wallet-free ballot audit page or versioned StudioNet evidence manifest is invalid.');
}
const docket = await readFile(path.join(frontend, 'docket.html'), 'utf8');
const casePage = await readFile(path.join(frontend, 'case.html'), 'utf8');
const docketEvidence = JSON.parse(await readFile(path.join(frontend, 'docket-evidence.v2.json'), 'utf8'));
if (!docket.includes('Conflict') || !casePage.includes('Consensus-recorded ruling')
    || docketEvidence.version !== 2 || docketEvidence.network.chainId !== 61999
    || !/^0x[0-9a-f]{40}$/i.test(docketEvidence.contractAddress || '')) {
  throw new Error('Conflict Docket case-file page or StudioNet v2 evidence is invalid.');
}
if (!html.includes('./docket.html') || !docket.includes('./docket-audit.html')) {
  throw new Error('The site navigation must expose the Conflict Docket and the independent audit.');
}
if (!(await stat(proofManifest)).isFile()) throw new Error('Published proof manifest is missing.');
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
const selectors = [...app.matchAll(/\$\('([^']+)'\)/g)].map((match) => match[1]);
const missing = [...new Set(selectors.filter((selector) => !ids.has(selector)))];
if (missing.length) throw new Error(`App code references missing page IDs: ${missing.join(', ')}`);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(frontend, output, { recursive: true });
await mkdir(path.join(output, 'docs'), { recursive: true });
await cp(proofManifest, path.join(output, 'docs', 'PROOF_MANIFEST.md'));
console.log(`Static frontend copied to ${output}`);
