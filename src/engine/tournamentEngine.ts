/**
 * Pure cricket tournament calculations: Net Run Rate (NRR), points table sorting,
 * and round-robin fixture generation.
 */

export function calculateNetRunRate(
  runsFor: number,
  ballsFaced: number,
  runsAgainst: number,
  ballsBowled: number,
): number {
  const oversFor = ballsFaced / 6;
  const oversAgainst = ballsBowled / 6;
  if (oversFor <= 0 || oversAgainst <= 0) return 0;
  const forRate = runsFor / oversFor;
  const againstRate = runsAgainst / oversAgainst;
  return Number((forRate - againstRate).toFixed(4));
}

export interface FixturePairing {
  round: number;
  teamAId: string;
  teamBId: string;
}

/**
 * Generates a balanced single round-robin schedule using the circle method.
 * Handles odd team counts by inserting a BYE slot.
 */
export function generateRoundRobinFixtures(teamIds: string[]): FixturePairing[] {
  if (teamIds.length < 2) return [];
  const teams = [...teamIds];
  if (teams.length % 2 === 1) {
    teams.push('__BYE__');
  }

  const n = teams.length;
  const rounds = n - 1;
  const pairings: FixturePairing[] = [];

  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < n / 2; i++) {
      const t1 = teams[i];
      const t2 = teams[n - 1 - i];
      if (t1 !== '__BYE__' && t2 !== '__BYE__') {
        pairings.push({
          round: r + 1,
          teamAId: r % 2 === 0 ? t1 : t2,
          teamBId: r % 2 === 0 ? t2 : t1,
        });
      }
    }
    // Rotate all teams except index 0
    const last = teams.pop()!;
    teams.splice(1, 0, last);
  }

  return pairings;
}

export interface PointsRow {
  team_id: string;
  points: number;
  net_run_rate: number;
  wins: number;
}

export function sortPointsTable<T extends PointsRow>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.net_run_rate !== a.net_run_rate) return b.net_run_rate - a.net_run_rate;
    return b.wins - a.wins;
  });
}
