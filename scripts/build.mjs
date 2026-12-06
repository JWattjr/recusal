import { cp, mkdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const frontend = path.join(root, 'frontend');
const output = path.join(root, 'dist');
const proofManifest = path.join(root, 'docs', 'PROOF_MANIFEST.md');
for (const file of ['index.html', 'audit.html', 'styles.css', 'audit.css', 'wallet.css', 'app.js', 'ballot-audit.js', 'ballot-audit-page.js', 'ballot-evidence.v1.json', 'config.json']) {
  const info = await stat(path.join(frontend, file));
  if (!info.isFile()) throw new Error(`Missing frontend file: ${file}`);
}
const html = await readFile(path.join(frontend, 'index.html'), 'utf8');
const app = await readFile(path.join(frontend, 'app.js'), 'utf8');
if (!html.includes('Inspect this ruling') || !html.includes('Fictional microgrant round')) {
  throw new Error('Landing page is missing the featured public ruling entry point.');
}
const audit = await readFile(path.join(frontend, 'audit.html'), 'utf8');
const evidence = JSON.parse(await readFile(path.join(frontend, 'ballot-evidence.v1.json'), 'utf8'));
if (!audit.includes('Inspect this ruling') || evidence.version !== 1 || evidence.network.chainId !== 61999) {
  throw new Error('Wallet-free ballot audit page or versioned StudioNet evidence manifest is invalid.');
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
