import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createClient } from 'genlayer-js';
import { studionet } from 'genlayer-js/chains';
import { runBallotAudit } from '../frontend/ballot-audit.js';

const filename = process.argv[2];
if (!filename) {
  console.error('Usage: npm run verify:ballot -- <evidence-package.json>');
  process.exit(2);
}

try {
  const [pkgText, manifestText] = await Promise.all([
    readFile(resolve(filename), 'utf8'),
    readFile(new URL('../frontend/ballot-evidence.v1.json', import.meta.url), 'utf8'),
  ]);
  const pkg = JSON.parse(pkgText);
  const manifest = JSON.parse(manifestText);
  const client = createClient({ chain: studionet });
  const result = await runBallotAudit(pkg, manifest, {
    readChainId: () => client.request({ method: 'eth_chainId' }).then((value) => Number(value)),
    readRound: () => client.readContract({
      address: manifest.contractAddress,
      functionName: 'get_round',
      args: [],
      transactionHashVariant: 'latest-final',
    }),
    getTransaction: (hash) => client.getTransaction({ hash }),
  });

  console.log(`Recusal ballot audit: ${result.status}`);
  if (result.status === 'PASS') {
    for (const check of result.checks) console.log(`PASS  ${check}`);
    console.log(`Contract: ${manifest.contractAddress}`);
    console.log(`Explorer: ${manifest.network.explorerBase}/address/${manifest.contractAddress}`);
    console.log(`Round: ${manifest.roundId}`);
    process.exitCode = 0;
  } else {
    for (const error of result.errors) console.error(`${result.status === 'FAIL' ? 'FAIL' : 'WAIT'}  ${error}`);
    if (result.status === 'INCOMPLETE') console.error('Verification could not complete. No pass is claimed.');
    process.exitCode = result.status === 'FAIL' ? 1 : 2;
  }
} catch (error) {
  console.error(`Verification could not complete: ${error.message}`);
  process.exitCode = 2;
}
