import json
import sys
from datetime import datetime, timezone

import pytest


POLICY_WORK = "On 2026-05-23 I set the applicant's project goals, approved their work, and signed their performance assessment."
BASE_TIME = '2026-11-23T00:00:00Z'
WALLETS = [f'0x{number:040x}' for number in range(1, 8)]


def warp(direct_vm, timestamp):
    direct_vm.warp(timestamp)
    genlayer_gl = sys.modules.get('genlayer.gl')
    if genlayer_gl is not None:
        genlayer_gl.message_raw['datetime'] = timestamp


def warp_seconds(direct_vm, seconds):
    warp(direct_vm, datetime.fromtimestamp(seconds, timezone.utc).isoformat().replace('+00:00', 'Z'))


def deploy_open(direct_vm, direct_deploy):
    warp(direct_vm, BASE_TIME)
    contract = direct_deploy('contracts/conflict_docket.py')
    contract.configure_wallets(*WALLETS)
    contract.open_assignments()
    return contract


def mock_ruling(direct_vm, decision='CONFLICT', passage=POLICY_WORK, date='2026-05-23'):
    direct_vm.mock_llm(
        'RECUSAL_POLICY_ADJUDICATION',
        '```json\n' + json.dumps({
            'decision': decision, 'passage': passage,
            'relationship': 'The reviewer set goals, approved the work, and signed its assessment.',
            'explanation': 'Those acts establish the described work relationship.',
            'relationshipDate': date, 'ignoredExtraKey': '123',
        }) + '\n```',
    )


def test_ruling_register_is_scoped_and_round_two_reassigns_from_it(direct_vm, direct_deploy):
    contract = deploy_open(direct_vm, direct_deploy)
    case_id = contract.open_case('A', 0, POLICY_WORK, '2024-01-01')
    with direct_vm.expect_revert('a case already exists for this assignment version'):
        contract.open_case('A', 0, POLICY_WORK, '2024-01-01')
    mock_ruling(direct_vm)

    contract.adjudicate(case_id)

    register = json.loads(contract.get_conflict_register(WALLETS[0]))
    assert len(register) == 1
    assert register[0]['application'] == 'A'
    assert register[0]['verdict'] == 'CONFLICT'
    assert register[0]['relationshipDate'] == '2026-05-23'
    assert len(register[0]['quoteHash']) == 64
    assert json.loads(contract.get_eligible('A'))['eligibleSeats'][0] == WALLETS[3]
    assert json.loads(contract.get_eligible('B'))['eligibleSeats'][0] == WALLETS[0]

    case = json.loads(contract.get_case(case_id))
    warp_seconds(direct_vm, case['challengeCutoff'] + 1)
    contract.open_round2()
    round2 = json.loads(contract.get_round2())
    assert round2['applications']['A']['ballot'][0] == WALLETS[3]
    assert round2['applications']['B']['ballot'][0] == WALLETS[0]

    with direct_vm.prank(WALLETS[0]):
        with direct_vm.expect_revert('wallet is not eligible for this frozen seat'):
            contract.vote_round2('A', 0, 1)
    with direct_vm.prank(WALLETS[0]):
        contract.vote_round2('B', 0, 1)
    with direct_vm.prank(WALLETS[3]):
        contract.vote_round2('A', 0, 1)
    for app in ('A', 'B'):
        for seat, wallet in ((1, WALLETS[1]), (2, WALLETS[2])):
            with direct_vm.prank(wallet):
                contract.vote_round2(app, seat, 1 if seat == 1 else 0)
        contract.finalize_round2(app)
    round2 = json.loads(contract.get_round2())
    assert round2['phase'] == 'FINALIZED'
    assert round2['applications']['A']['yes'] == 2
    assert round2['applications']['A']['no'] == 1
    assert round2['applications']['B']['yes'] == 2


def test_replacement_reviewers_have_their_own_register_entries(direct_vm, direct_deploy):
    contract = deploy_open(direct_vm, direct_deploy)
    original_case = contract.open_case('A', 0, POLICY_WORK, '')
    mock_ruling(direct_vm)
    contract.adjudicate(original_case)

    replacement_case = contract.open_case('A', 0, POLICY_WORK, '')
    assert json.loads(contract.get_case(replacement_case))['assignedReviewer'] == WALLETS[3]
    mock_ruling(direct_vm)
    contract.adjudicate(replacement_case)

    assert len(json.loads(contract.get_conflict_register(WALLETS[0]))) == 1
    replacement_register = json.loads(contract.get_conflict_register(WALLETS[3]))
    assert len(replacement_register) == 1
    assert replacement_register[0]['application'] == 'A'


def test_deadlines_are_case_scoped_and_clarification_never_extends_them(direct_vm, direct_deploy):
    contract = deploy_open(direct_vm, direct_deploy)
    first_id = contract.open_case('A', 0, POLICY_WORK, '')
    first = json.loads(contract.get_case(first_id))
    assert first['challengeCutoff'] == first['openedAt'] + 30 * 60
    assert first['resolutionDeadline'] == first['challengeCutoff'] + 30 * 60
    mock_ruling(direct_vm, decision='INSUFFICIENT', date='')
    warp_seconds(direct_vm, first['challengeCutoff'] + 1)
    contract.adjudicate(first_id)

    second_id = contract.open_case('B', 0, POLICY_WORK, '')
    second = json.loads(contract.get_case(second_id))
    assert second['openedAt'] > first['openedAt']
    assert second['challengeCutoff'] == second['openedAt'] + 30 * 60
    assert second['resolutionDeadline'] == second['challengeCutoff'] + 30 * 60

    contract.clarify(first_id, POLICY_WORK, '2026-05-23')
    clarified = json.loads(contract.get_case(first_id))
    assert clarified['openedAt'] == first['openedAt']
    assert clarified['challengeCutoff'] == first['challengeCutoff']
    assert clarified['resolutionDeadline'] == first['resolutionDeadline']
    assert json.loads(contract.get_case(second_id))['resolutionDeadline'] == second['resolutionDeadline']


def test_23_months_is_inside_the_frozen_24_month_window(direct_vm, direct_deploy):
    contract = deploy_open(direct_vm, direct_deploy)
    inside_passage = "On 2024-12-23 I directly set the applicant's project goals, approved the work, and signed the assessment."
    inside_id = contract.open_case('A', 0, inside_passage, '2024-12-23')
    warp_seconds(direct_vm, json.loads(contract.get_case(inside_id))['challengeCutoff'] + 1)
    mock_ruling(direct_vm, passage=inside_passage, date='2024-12-23')
    contract.adjudicate(inside_id)
    assert json.loads(contract.get_case(inside_id))['decision'] == 'CONFLICT'


def test_25_months_is_outside_the_frozen_24_month_window(direct_vm, direct_deploy):
    contract = deploy_open(direct_vm, direct_deploy)
    outside_passage = "On 2024-10-23 I directly set the applicant's project goals, approved the work, and signed the assessment."
    outside_id = contract.open_case('B', 0, outside_passage, '2024-10-23')
    warp_seconds(direct_vm, json.loads(contract.get_case(outside_id))['challengeCutoff'] + 1)
    mock_ruling(direct_vm, passage=outside_passage, date='2024-10-23')
    contract.adjudicate(outside_id)
    assert json.loads(contract.get_case(outside_id))['decision'] == 'NO_CONFLICT'


def test_otherwise_relevant_relationship_without_supported_date_is_insufficient(direct_vm, direct_deploy):
    contract = deploy_open(direct_vm, direct_deploy)
    passage = "Sometime last spring I set the applicant's project goals, approved the work, and signed its assessment."
    case_id = contract.open_case('A', 0, passage, '')
    warp_seconds(direct_vm, json.loads(contract.get_case(case_id))['challengeCutoff'] + 1)
    mock_ruling(direct_vm, passage=passage, date='')
    contract.adjudicate(case_id)
    case = json.loads(contract.get_case(case_id))
    assert case['decision'] == 'INSUFFICIENT'
    assert case['status'] == 'NEEDS_CLARIFICATION'
    assert case['relationshipDate'] == ''
    register = json.loads(contract.get_conflict_register(WALLETS[0]))
    assert register[-1]['verdict'] == 'INSUFFICIENT'
    assert register[-1]['relationshipDate'] == ''


def test_timeout_vacancy_is_permissionless_and_does_not_open_early(direct_vm, direct_deploy):
    contract = deploy_open(direct_vm, direct_deploy)
    case_id = contract.open_case('B', 0, POLICY_WORK, '')
    case = json.loads(contract.get_case(case_id))
    with direct_vm.prank(WALLETS[6]):
        with direct_vm.expect_revert('resolution deadline has not passed'):
            contract.close_expired(case_id)
    warp_seconds(direct_vm, case['resolutionDeadline'] + 1)
    with direct_vm.prank(WALLETS[6]):
        contract.close_expired(case_id)
    expired = json.loads(contract.get_case(case_id))
    assert expired['status'] == 'EXPIRED_VACANT'
    assert json.loads(contract.get_eligible('B'))['eligibleSeats'][0] == ''
    with direct_vm.expect_revert('case is not ready for adjudication'):
        contract.adjudicate(case_id)
    with direct_vm.prank(WALLETS[6]):
        contract.open_round2()
    round2 = json.loads(contract.get_round2())
    assert round2['phase'] == 'VOTING'
    assert round2['applications']['B']['ballot'][0] == ''
    for wallet in (WALLETS[0], WALLETS[3]):
        with direct_vm.prank(wallet):
            with direct_vm.expect_revert('wallet is not eligible for this frozen seat'):
                contract.vote_round2('B', 0, 1)


def test_tolerant_json_coercion_does_not_weaken_semantic_validation(direct_vm, direct_deploy):
    contract = deploy_open(direct_vm, direct_deploy)
    case_id = contract.open_case('A', 0, POLICY_WORK, '')
    direct_vm.mock_llm(
        'RECUSAL_POLICY_ADJUDICATION',
        json.dumps({'decision': 'CONFLICT', 'passage': POLICY_WORK, 'relationship': None,
                    'explanation': 'missing relationship must fail closed', 'relationshipDate': None}),
    )
    with direct_vm.expect_revert('invalid relationship finding'):
        contract.adjudicate(case_id)


def test_integer_like_string_is_coerced_then_rejected_semantically(direct_vm, direct_deploy):
    contract = deploy_open(direct_vm, direct_deploy)
    case_id = contract.open_case('A', 0, POLICY_WORK, '')
    direct_vm.mock_llm(
        'RECUSAL_POLICY_ADJUDICATION',
        '```json\n' + json.dumps({
            'decision': 'CONFLICT', 'passage': POLICY_WORK, 'relationship': '123',
            'explanation': 'The text must not replace the relationship finding.',
            'relationshipDate': '2026-05-23', 'ignoredExtraKey': 'kept out of the ruling',
        }) + '\n```',
    )
    with direct_vm.expect_revert('invalid relationship finding'):
        contract.adjudicate(case_id)\n