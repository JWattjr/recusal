"""Publish the verified fields from the private StudioNet wallet-path journal."""
import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'deploy/receipts/wallet-path-v2-run.json'
OUTPUT = ROOT / 'deploy/steward-review.json'
LABELS = {
    'wallet-path-deploy': 'Deploy wallet path verification contract',
    'wallet-map': 'Freeze wallet map',
    'assignments': 'Open assignments',
    'conflict-case': 'Open A disclosure',
    'timeout-case': 'Open unresolved B disclosure',
    'conflict-ruling': 'Record A conflict ruling',
    'unsupported-date-ruling': 'Record INSUFFICIENT for an unsupported date claim',
    'future-date-clarification': 'Clarify B with a date after the frozen reference date',
    'future-date-ruling': 'Record INSUFFICIENT for the future date',
    'timeout-vacancy': 'Close expired B seat as a vacancy',
    'open-ballot': 'Freeze the ballot',
    'rejected-A': 'Former reviewer vote on A',
    'accepted-B': 'Shared reviewer vote on B',
    'accepted-A': 'Alternate vote on A',
    'premature-finalization': 'Reject premature finalization of A',
    'accepted-A-seat-two': 'Reviewer two vote on A',
    'accepted-A-seat-three': 'Reviewer three vote on A',
    'accepted-B-seat-two': 'Reviewer two vote on B',
    'finalize-A': 'Finalize A',
    'finalize-B': 'Finalize B',
}


def main():
    source = json.loads(SOURCE.read_text(encoding='utf-8'))
    assert source['network'] == 'studionet' and source['chainId'] == 61999
    address = source['contract']
    assert re.fullmatch('0x[0-9a-fA-F]{40}', address)
    final, rulings = source['finalRound'], source['rulings']
    assert final['phase'] == 'FINALIZED'
    assert rulings['conflict']['decision'] == 'CONFLICT'
    assert rulings['conflict']['claimedRelationshipDate'] == '2024-11-22'
    assert rulings['conflict']['relationshipDate'] == '2026-05-23'
    assert rulings['timeout']['status'] == 'EXPIRED_VACANT'
    first, clarified = rulings['timeout']['rulings']
    assert first['decision'] == clarified['decision'] == 'INSUFFICIENT'
    assert first['citedRelationshipDate'] == ''
    assert clarified['citedRelationshipDate'] == '2026-11-24'
    assert first['relationshipDate'] == clarified['relationshipDate'] == ''
    app_a, app_b = (final['applications'][key] for key in ('A', 'B'))
    assert app_a['votes'][0] == app_b['votes'][0] == '1'
    assert app_a['result'] == app_b['result'] == 'YES'
    assert app_b['ballot'][2] == ''
    for app in (app_a, app_b):
        assert all(vote in ('0', '1') for wallet, vote in zip(app['ballot'], app['votes']) if wallet)
    submitters = source['submitters']
    assert submitters['rejected-A'] == submitters['accepted-B']
    assert submitters['accepted-A'].lower() == app_a['ballot'][0].lower()
    assert submitters['accepted-B'].lower() == app_b['ballot'][0].lower()
    assert submitters['timeout-vacancy'] == submitters['open-ballot'] != source['wallets']['steward']

    receipts = []
    for key, label in LABELS.items():
        hash_value, outcome = source['transactions'][key], source['outcomes'][key]
        assert re.fullmatch('0x[0-9a-fA-F]{64}', hash_value)
        assert outcome['status'] == 'FINALIZED'
        if key == 'wallet-path-deploy':
            assert outcome['executed']
            execution = 'Execution succeeded'
        elif key in ('rejected-A', 'premature-finalization'):
            reason = ('wallet is not eligible for this frozen seat' if key == 'rejected-A'
                      else 'all occupied seats must vote before finalization')
            assert outcome['executionOutcome'].startswith('Execution rejected')
            assert reason in outcome['reason']
            execution = 'Execution rejected: ' + reason
        else:
            execution = outcome['executionOutcome']
            assert execution == 'Execution succeeded'
        receipts.append({'id': key, 'action': label, 'hash': hash_value, 'status': 'FINALIZED',
                         'executionOutcome': execution})
    proof = {
        'network': 'studionet', 'chainId': 61999,
        'contractAddress': address,
        'explorerUrl': f'https://explorer-studio.genlayer.com/address/{address}',
        'receipts': receipts,
        'wallets': source['wallets'],
        'recordedRound': {'round': final, 'cases': list(rulings.values())},
    }
    OUTPUT.write_text(json.dumps(proof, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
