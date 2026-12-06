const ZERO = '0x0000000000000000000000000000000000000000';

function readUleb(bytes, cursor) {
  let value = 0n;
  let shift = 0n;
  let byte;
  do {
    if (cursor.index >= bytes.length) throw new Error('Truncated GenLayer calldata.');
    byte = bytes[cursor.index++];
    value |= BigInt(byte & 127) << shift;
    shift += 7n;
  } while (byte >= 128);
  return value;
}

function decodeValue(bytes, cursor, depth = 0) {
  if (depth > 20) throw new Error('Calldata nesting is too deep.');
  const encoded = readUleb(bytes, cursor);
  if (encoded === 0n) return null;
  if (encoded === 8n) return false;
  if (encoded === 16n) return true;
  if (encoded === 24n) {
    if (cursor.index + 20 > bytes.length) throw new Error('Truncated calldata address.');
    const address = bytes.slice(cursor.index, cursor.index + 20);
    cursor.index += 20;
    return `0x${[...address].map((part) => part.toString(16).padStart(2, '0')).join('')}`;
  }
  const type = Number(encoded & 7n);
  const rest = encoded >> 3n;
  if (type === 1) return rest <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(rest) : rest.toString();
  if (type === 2) {
    const value = -1n - rest;
    return value >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(value) : value.toString();
  }
  if (type === 3 || type === 4) {
    const length = Number(rest);
    if (!Number.isSafeInteger(length) || cursor.index + length > bytes.length) throw new Error('Invalid calldata length.');
    const payload = bytes.slice(cursor.index, cursor.index + length);
    cursor.index += length;
    return type === 3 ? payload : new TextDecoder().decode(Uint8Array.from(payload));
  }
  if (type === 5) {
    const count = Number(rest);
    if (!Number.isSafeInteger(count) || count > 1000) throw new Error('Invalid calldata array size.');
    return Array.from({ length: count }, () => decodeValue(bytes, cursor, depth + 1));
  }
  if (type === 6) {
    const count = Number(rest);
    if (!Number.isSafeInteger(count) || count > 1000) throw new Error('Invalid calldata map size.');
    const result = new Map();
    for (let i = 0; i < count; i++) {
      const keyLength = Number(readUleb(bytes, cursor));
      if (!Number.isSafeInteger(keyLength) || cursor.index + keyLength > bytes.length) throw new Error('Invalid calldata key length.');
      const key = new TextDecoder().decode(Uint8Array.from(bytes.slice(cursor.index, cursor.index + keyLength)));
      cursor.index += keyLength;
      result.set(key, decodeValue(bytes, cursor, depth + 1));
    }
    return result;
  }
  throw new Error(`Unsupported GenLayer calldata type ${type}.`);
}

export function decodeGenLayerCall(rawBytes) {
  if (!Array.isArray(rawBytes) || rawBytes.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 255)) {
    throw new Error('Transaction does not contain decoded GenLayer calldata bytes.');
  }
  const cursor = { index: 0 };
  const decoded = decodeValue(rawBytes, cursor);
  if (cursor.index !== rawBytes.length || !(decoded instanceof Map)) throw new Error('Malformed GenLayer call data.');
  const method = decoded.get('');
  const args = decoded.get('args') ?? [];
  if (typeof method !== 'string' || !Array.isArray(args)) throw new Error('Call method or arguments are missing.');
  return { method, args };
}

function record(value, path) {
  let current = value;
  for (const key of path) current = current?.[key];
  return current;
}

function leaderReceipt(tx) {
  const receipts = record(tx, ['consensus_data', 'leader_receipt']);
  return Array.isArray(receipts) ? (receipts.find((item) => item?.mode === 'leader') ?? receipts[0]) : null;
}

function decodeTransactionCall(tx) {
  const leader = leaderReceipt(tx);
  const bytes = leader?.calldata?.raw ?? tx?.data?.calldata?.raw;
  return decodeGenLayerCall(bytes);
}

function eqAddress(a, b) {
  return typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
}

function normalizedExecution(tx) {
  const explicit = String(tx?.txExecutionResultName ?? '').toUpperCase();
  if (explicit === 'FINISHED_WITH_RETURN') return 'SUCCESS';
  if (explicit === 'FINISHED_WITH_ERROR') return 'ERROR';
  return String(leaderReceipt(tx)?.execution_result ?? '').toUpperCase();
}

function txHash(tx) {
  return tx?.hash ?? tx?.tx_id ?? tx?.txId ?? '';
}

function expectedRefs(manifest) {
  return [manifest.receipts.ballotOpen,
    ...Object.values(manifest.receipts.finalizations),
    ...Object.values(manifest.receipts.acceptedVotes).flat().map((item) => item.hash),
    manifest.receipts.excludedVote.hash];
}

function packageRefs(pkg) {
  return [pkg.receipts?.ballotOpen,
    ...Object.values(pkg.receipts?.finalizations ?? {}),
    ...Object.values(pkg.receipts?.acceptedVotes ?? {}).flat().map((item) => item.hash),
    pkg.receipts?.excludedVote?.hash];
}

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function tallyChoices(votes) {
  const yes = votes.filter((item) => item.choice === 1).length;
  const no = votes.filter((item) => item.choice === 0).length;
  return { yes, no, result: yes === no ? 'TIE' : yes > no ? 'YES' : 'NO' };
}

function chainTally(app) {
  const votes = Array.isArray(app?.votes) ? app.votes : [];
  let yes = 0;
  let no = 0;
  for (let i = 0; i < (app?.ballot ?? []).length; i++) {
    const seat = app.ballot[i];
    const vote = votes[i];
    if (!seat || app.vacancies?.[i]) {
      if (vote !== '' && vote !== null && vote !== undefined) throw new Error(`Vacant seat ${i + 1} contains a recorded vote.`);
    } else if (String(vote) === '1') yes++;
    else if (String(vote) === '0') no++;
    else throw new Error(`Occupied seat ${i + 1} has no finalized vote.`);
  }
  return { yes, no, result: yes === no ? 'TIE' : yes > no ? 'YES' : 'NO' };
}

function verifyBase(pkg, manifest, round, chainId) {
  const errors = [];
  const check = (ok, message) => { if (!ok) errors.push(message); };
  check(pkg?.schema === 'org.genlayer.recusal.ballot-audit', 'Unsupported evidence package schema.');
  check(pkg?.version === 1, 'Unsupported evidence package version.');
  check(Number(chainId) === manifest.network.chainId, 'RPC chain ID does not match StudioNet.');
  check(same(pkg?.network, { name: manifest.network.name, chainId: manifest.network.chainId, rpcUrl: manifest.network.rpcUrl }),
    'Evidence package network does not match StudioNet.');
  check(eqAddress(pkg?.contractAddress, manifest.contractAddress), 'Evidence package contract address is altered.');
  check(eqAddress(pkg?.contractAddress, pkg?.contractExplorerAddress)
    && pkg?.contractExplorerUrl === `${manifest.network.explorerBase}/address/${manifest.contractAddress}`,
  'Contract Explorer evidence does not match the deployed contract.');
  check(pkg?.roundId === manifest.roundId && round?.id === manifest.roundId && pkg?.round?.id === manifest.roundId,
    'Round identifier does not match the finalized contract.');
  check(String(round?.phase ?? '').toUpperCase() === 'FINALIZED', 'The latest finalized round is not FINALIZED.');
  check(pkg?.round?.phase === round?.phase && pkg?.round?.title === round?.title
    && pkg?.round?.policyVersion === round?.policyVersion && pkg?.round?.referenceDate === round?.referenceDate,
  'Reported round details differ from latest-final contract state.');
  check(round?.policyVersion === manifest.policy.version && round?.policy === manifest.policy.clause
    && round?.referenceDate === manifest.policy.referenceDate,
  'Latest-final contract policy differs from the published frozen clause or reference date.');
  check(same(pkg?.ruling, manifest.policy), 'The frozen policy clause or ruling context was altered.');
  check(same(pkg?.rosterBefore, manifest.rosterBefore), 'The before-ruling roster was altered.');
  check(same(pkg?.receipts, manifest.receipts), 'A required receipt reference is missing or altered.');
  const expected = expectedRefs(manifest);
  const supplied = packageRefs(pkg);
  check(expected.length === supplied.length && new Set(supplied).size === supplied.length,
    'Receipt references are missing, duplicated, or assigned to the wrong evidence slot.');
  for (const appId of ['A', 'B']) {
    const live = round?.applications?.[appId];
    const reported = pkg?.applications?.[appId];
    check(Boolean(live && reported), `Application ${appId} is missing from the round or package.`);
    if (!live || !reported) continue;
    const seats = (live.ballot ?? []).map((wallet, index) => ({
      seatIndex: index, seatNumber: index + 1, wallet: wallet || null,
      vacant: !wallet || Boolean(live.vacancies?.[index]),
      assignmentVersion: live.versions?.[index] ?? null,
    }));
    check(same(reported.frozenSeats, seats), `Application ${appId} frozen seats differ from latest-final state.`);
    check(reported.result === live.result, `Application ${appId} reported result differs from the contract.`);
    try {
      const expectedTally = chainTally(live);
      check(same(reported.tally, expectedTally), `Application ${appId} tally differs from the finalized vote slots.`);
      check(expectedTally.result === live.result, `Application ${appId} result does not match the recomputed tally.`);
    } catch (error) {
      errors.push(`Application ${appId}: ${error.message}`);
    }
  }
  const expectedRejected = manifest.receipts.excludedVote;
  const rejected = pkg?.receipts?.excludedVote;
  check(rejected?.application === expectedRejected.application && rejected?.seatIndex === expectedRejected.seatIndex
    && eqAddress(rejected?.wallet, expectedRejected.wallet) && rejected?.choice === expectedRejected.choice,
  'The separately reported rejected vote metadata is missing or altered.');
  return errors;
}

function verifyReceipt(tx, hash, { contract, sender, method, args, execution, errorText }) {
  if (!tx) throw new Error(`Receipt ${hash} is missing from public chain data.`);
  if (txHash(tx).toLowerCase() !== hash.toLowerCase()) throw new Error(`Receipt hash mismatch for ${hash}.`);
  if (!eqAddress(tx.to_address ?? tx.to, contract)) throw new Error(`Receipt ${hash} targets a different contract.`);
  if (!eqAddress(tx.from_address ?? tx.sender, sender)) throw new Error(`Receipt ${hash} has an unexpected sender.`);
  if (String(tx.statusName ?? tx.status ?? '').toUpperCase() !== 'FINALIZED') throw new Error(`Receipt ${hash} is not FINALIZED.`);
  const result = normalizedExecution(tx);
  if (result !== execution) throw new Error(`Receipt ${hash} execution is ${result || 'unknown'}, expected ${execution}.`);
  const consensus = String(tx.result_name ?? tx.resultName ?? '').toUpperCase();
  if (consensus && consensus !== 'MAJORITY_AGREE') throw new Error(`Receipt ${hash} does not have majority agreement.`);
  const call = decodeTransactionCall(tx);
  if (call.method !== method || !same(call.args, args)) throw new Error(`Receipt ${hash} decoded call does not match ${method} arguments.`);
  if (errorText) {
    const leader = leaderReceipt(tx);
    const details = `${leader?.result?.payload ?? ''} ${leader?.result?.readable ?? ''} ${leader?.result?.message ?? ''}`.toLowerCase();
    if (leader?.result?.status !== 'rollback' || !details.includes(errorText.toLowerCase())) {
      throw new Error(`Receipt ${hash} is missing the expected execution-level rejection reason.`);
    }
  }
  return call;
}

export function buildEvidencePackage(manifest, round) {
  const applications = {};
  for (const appId of ['A', 'B']) {
    const app = round.applications[appId];
    applications[appId] = {
      name: app.name,
      frozenSeats: (app.ballot ?? []).map((wallet, index) => ({
        seatIndex: index, seatNumber: index + 1, wallet: wallet || null,
        vacant: !wallet || Boolean(app.vacancies?.[index]),
        assignmentVersion: app.versions?.[index] ?? null,
      })),
      tally: chainTally(app),
      result: app.result,
    };
  }
  return {
    schema: 'org.genlayer.recusal.ballot-audit',
    version: 1,
    createdAt: new Date().toISOString(),
    network: { name: manifest.network.name, chainId: manifest.network.chainId, rpcUrl: manifest.network.rpcUrl },
    contractAddress: manifest.contractAddress,
    contractExplorerAddress: manifest.contractAddress,
    contractExplorerUrl: `${manifest.network.explorerBase}/address/${manifest.contractAddress}`,
    roundId: round.id,
    round: { id: round.id, title: round.title, phase: round.phase, policyVersion: round.policyVersion, referenceDate: round.referenceDate },
    ruling: manifest.policy,
    rosterBefore: manifest.rosterBefore,
    applications,
    receipts: manifest.receipts,
    receiptVerification: 'Re-fetch from StudioNet and recheck using npm run verify:ballot -- <file>.',
  };
}

export function validateBallotPackage(pkg, manifest, round, chainId, receiptMap) {
  const errors = verifyBase(pkg, manifest, round, chainId);
  const checkReceipt = (hash, spec) => {
    try { verifyReceipt(receiptMap.get(hash.toLowerCase()), hash, spec); }
    catch (error) { errors.push(error.message); }
  };
  if (!round?.applications || !pkg?.applications) return { status: 'FAIL', checks: [], errors: [...errors, 'Latest-final round is incomplete.'] };
  const steward = round.steward;
  checkReceipt(manifest.receipts.ballotOpen, {
    contract: manifest.contractAddress, sender: manifest.receipts.ballotOpenSender, method: 'open_ballot', args: [], execution: 'SUCCESS',
  });
  for (const appId of ['A', 'B']) {
    checkReceipt(manifest.receipts.finalizations[appId], {
      contract: manifest.contractAddress, sender: steward, method: 'finalize', args: [appId], execution: 'SUCCESS',
    });
    const app = round.applications[appId];
    const votes = manifest.receipts.acceptedVotes[appId];
    const occupied = (app.ballot ?? []).filter((wallet, index) => wallet && !app.vacancies?.[index]).length;
    if (votes.length !== occupied) errors.push(`Application ${appId} must have exactly one receipt per occupied seat.`);
    const seenSeats = new Set();
    for (const item of votes) {
      if (seenSeats.has(item.seatIndex)) errors.push(`Application ${appId} has duplicate receipts for seat ${item.seatIndex + 1}.`);
      seenSeats.add(item.seatIndex);
      if (!app.ballot?.[item.seatIndex] || app.vacancies?.[item.seatIndex]) {
        errors.push(`Application ${appId} receipt is assigned to a vacant seat.`);
        continue;
      }
      if (!eqAddress(app.ballot[item.seatIndex], item.wallet)) errors.push(`Application ${appId} seat ${item.seatIndex + 1} wallet differs from the frozen roster.`);
      if (String(app.votes?.[item.seatIndex]) !== String(item.choice)) errors.push(`Application ${appId} seat ${item.seatIndex + 1} receipt choice differs from the finalized contract vote.`);
      const choice = item.choice;
      checkReceipt(item.hash, {
        contract: manifest.contractAddress, sender: item.wallet, method: 'vote',
        args: [appId, item.seatIndex, choice], execution: 'SUCCESS',
      });
    }
  }
  const excluded = manifest.receipts.excludedVote;
  checkReceipt(excluded.hash, {
    contract: manifest.contractAddress, sender: excluded.wallet, method: 'vote',
    args: [excluded.application, excluded.seatIndex, excluded.choice], execution: 'ERROR', errorText: excluded.expectedExecutionError,
  });
  const proofReceipts = [manifest.receipts.ballotOpen, ...Object.values(manifest.receipts.finalizations),
    ...Object.values(manifest.receipts.acceptedVotes).flat().map((vote) => vote.hash), excluded.hash];
  const unique = new Set(proofReceipts.map((hash) => String(hash).toLowerCase()));
  if (unique.size !== proofReceipts.length) errors.push('The official proof reuses a transaction hash for multiple receipt roles.');
  return {
    status: errors.length ? 'FAIL' : 'PASS',
    checks: errors.length ? [] : [
      'StudioNet chain ID and contract address match.',
      'Latest-final contract state is FINALIZED and matches the exported package.',
      'Ballot-open, finalization, and every occupied-seat vote receipt are finalized and successful.',
      'Decoded destinations, senders, applications, seats, and choices match the frozen roster.',
      'Vacancies have no votes; tallies were recomputed and match the contract.',
      'The former reviewer’s A vote is separately verified as a finalized execution rollback.',
    ],
    errors,
  };
}

export async function runBallotAudit(pkg, manifest, adapters) {
  let chainId;
  let round;
  const hashes = expectedRefs(manifest).filter((hash) => typeof hash === 'string');
  const receipts = new Map();
  const boundedRead = async (operation, label) => {
    let lastError;
    for (let attempt = 0; attempt < 2; attempt++) {
      let timeout;
      try {
        return await Promise.race([
          operation(),
          new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error(`${label} timed out.`)), 12000); }),
        ]);
      } catch (error) {
        lastError = error;
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 250));
      } finally {
        clearTimeout(timeout);
      }
    }
    throw lastError;
  };
  try {
    [chainId, round] = await Promise.all([
      boundedRead(adapters.readChainId, 'StudioNet chain ID read'),
      boundedRead(adapters.readRound, 'Latest-final contract read'),
    ]);
    round = typeof round === 'string' ? JSON.parse(round) : round;
    await Promise.all(hashes.map(async (hash) => {
      const tx = await boundedRead(() => adapters.getTransaction(hash), `Receipt ${hash}`);
      receipts.set(hash.toLowerCase(), tx ?? null);
    }));
  } catch (error) {
    return { status: 'INCOMPLETE', checks: [], errors: [error?.message || 'Public RPC is unavailable.'], round: null, package: null };
  }
  const result = validateBallotPackage(pkg, manifest, round, chainId, receipts);
  return { ...result, round, package: buildEvidencePackage(manifest, round), receipts };
}

export const auditInternals = { chainTally, expectedRefs, normalizedExecution };
