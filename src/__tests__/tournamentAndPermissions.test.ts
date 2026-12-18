import { describe, expect, it } from 'vitest';
import { getTeamPermissions } from '@/engine/permissions';
import {
  calculateNetRunRate,
  generateRoundRobinFixtures,
  sortPointsTable,
} from '@/engine/tournamentEngine';

describe('Team Permissions & Tournament Engine', () => {
  it('grants full admin capabilities only to team admin', () => {
    const admin = getTeamPermissions('admin');
    expect(admin.canEditTeamDetails).toBe(true);
    expect(admin.canAddRemovePlayers).toBe(true);
    expect(admin.canApproveMembership).toBe(true);
    expect(admin.canTransferOwnership).toBe(true);

    const captain = getTeamPermissions('captain');
    expect(captain.canEditTeamDetails).toBe(false);
    expect(captain.canEditSquad).toBe(true);
    expect(captain.canTransferOwnership).toBe(false);

    const scorer = getTeamPermissions('scorer');
    expect(scorer.canScoreAssignedMatches).toBe(true);
    expect(scorer.canAddRemovePlayers).toBe(false);

    const player = getTeamPermissions('player');
    expect(player.canScoreAssignedMatches).toBe(false);
    expect(player.canEditTeamDetails).toBe(false);
  });

  it('calculates Net Run Rate (NRR) accurately', () => {
    // 180 runs in 20 overs (120 balls) vs 150 runs in 20 overs (120 balls) => +1.5000
    expect(calculateNetRunRate(180, 120, 150, 120)).toBe(1.5);
    // 120 runs in 20 overs vs 140 runs in 16 overs (96 balls) => 6.0 - 8.75 = -2.75
    expect(calculateNetRunRate(120, 120, 140, 96)).toBe(-2.75);
    expect(calculateNetRunRate(0, 0, 0, 0)).toBe(0);
  });

  it('generates balanced round-robin fixtures for even and odd team counts', () => {
    const fourTeams = generateRoundRobinFixtures(['T1', 'T2', 'T3', 'T4']);
    expect(fourTeams.length).toBe(6); // 4 * 3 / 2

    const threeTeams = generateRoundRobinFixtures(['T1', 'T2', 'T3']);
    expect(threeTeams.length).toBe(3); // 3 * 2 / 2
  });

  it('sorts points table by points, then NRR, then wins', () => {
    const sorted = sortPointsTable([
      { team_id: 'A', points: 4, net_run_rate: 0.5, wins: 2 },
      { team_id: 'B', points: 4, net_run_rate: 1.2, wins: 2 },
      { team_id: 'C', points: 6, net_run_rate: -0.1, wins: 3 },
    ]);
    expect(sorted.map((s) => s.team_id)).toEqual(['C', 'B', 'A']);
  });
});
