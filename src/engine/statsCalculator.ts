import { BattingScorecard, BowlingScorecard, PlayerStatistics } from '@/types/database';

export function formatOversFromBalls(legalBalls: number): string {
  const safe = Math.max(0, Math.floor(legalBalls));
  const overs = Math.floor(safe / 6);
  const balls = safe % 6;
  return `${overs}.${balls}`;
}

export function calcStrikeRate(runs: number, balls: number): number {
  if (balls <= 0) return 0;
  return Number(((runs / balls) * 100).toFixed(2));
}

export function calcBattingAverage(runs: number, innings: number, notOuts: number): number {
  const dismissals = innings - notOuts;
  if (dismissals <= 0) return runs > 0 ? runs : 0;
  return Number((runs / dismissals).toFixed(2));
}

export function calcBowlingEconomy(runsConceded: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runsConceded / legalBalls) * 6).toFixed(2));
}

export function calcBowlingAverage(runsConceded: number, wickets: number): number {
  if (wickets <= 0) return 0;
  return Number((runsConceded / wickets).toFixed(2));
}

export function calcBowlingStrikeRate(legalBalls: number, wickets: number): number {
  if (wickets <= 0) return 0;
  return Number((legalBalls / wickets).toFixed(2));
}

export function calcAllRounderPoints(stats: Pick<PlayerStatistics, 'runs_scored' | 'wickets' | 'catches' | 'run_outs' | 'stumpings'>): number {
  return (
    stats.runs_scored * 1 +
    stats.wickets * 20 +
    (stats.catches + stats.run_outs + stats.stumpings) * 10
  );
}

export interface AggregatedPlayerStats {
  matches: number;
  inningsBatted: number;
  notOuts: number;
  runs: number;
  ballsFaced: number;
  highestScore: number;
  highestScoreNotOut: boolean;
  battingAverage: number;
  battingStrikeRate: number;
  fours: number;
  sixes: number;
  fifties: number;
  hundreds: number;
  ducks: number;
  inningsBowled: number;
  legalBallsBowled: number;
  oversBowled: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  bowlingAverage: number;
  bowlingEconomy: number;
  bowlingStrikeRate: number;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
  dotBalls: number;
}

export function aggregateFromScorecards(
  battingRows: BattingScorecard[],
  bowlingRows: BowlingScorecard[],
  totalMatches: number,
): AggregatedPlayerStats {
  let runs = 0;
  let ballsFaced = 0;
  let notOuts = 0;
  let highestScore = 0;
  let highestScoreNotOut = false;
  let fours = 0;
  let sixes = 0;
  let fifties = 0;
  let hundreds = 0;
  let ducks = 0;

  for (const b of battingRows) {
    runs += b.runs;
    ballsFaced += b.balls_faced;
    if (!b.is_out) notOuts += 1;
    if (b.runs > highestScore || (b.runs === highestScore && !b.is_out && !highestScoreNotOut)) {
      highestScore = b.runs;
      highestScoreNotOut = !b.is_out;
    }
    fours += b.fours;
    sixes += b.sixes;
    if (b.runs >= 100) hundreds += 1;
    else if (b.runs >= 50) fifties += 1;
    if (b.runs === 0 && b.is_out) ducks += 1;
  }

  let legalBallsBowled = 0;
  let maidens = 0;
  let runsConceded = 0;
  let wickets = 0;
  let dotBalls = 0;
  let bestBowlingWickets = 0;
  let bestBowlingRuns = 0;

  for (const bw of bowlingRows) {
    legalBallsBowled += bw.legal_balls;
    maidens += bw.maidens;
    runsConceded += bw.runs_conceded;
    wickets += bw.wickets;
    dotBalls += bw.dot_balls;
    if (
      bw.wickets > bestBowlingWickets ||
      (bw.wickets === bestBowlingWickets && bw.wickets > 0 && bw.runs_conceded < bestBowlingRuns)
    ) {
      bestBowlingWickets = bw.wickets;
      bestBowlingRuns = bw.runs_conceded;
    }
  }

  return {
    matches: totalMatches,
    inningsBatted: battingRows.length,
    notOuts,
    runs,
    ballsFaced,
    highestScore,
    highestScoreNotOut,
    battingAverage: calcBattingAverage(runs, battingRows.length, notOuts),
    battingStrikeRate: calcStrikeRate(runs, ballsFaced),
    fours,
    sixes,
    fifties,
    hundreds,
    ducks,
    inningsBowled: bowlingRows.length,
    legalBallsBowled,
    oversBowled: formatOversFromBalls(legalBallsBowled),
    maidens,
    runsConceded,
    wickets,
    bowlingAverage: calcBowlingAverage(runsConceded, wickets),
    bowlingEconomy: calcBowlingEconomy(runsConceded, legalBallsBowled),
    bowlingStrikeRate: calcBowlingStrikeRate(legalBallsBowled, wickets),
    bestBowlingWickets,
    bestBowlingRuns,
    dotBalls,
  };
}
