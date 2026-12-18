import { DismissalType, ExtraType, MatchRules } from '@/types/database';
import { calcBowlingEconomy, calcStrikeRate, formatOversFromBalls } from '@/engine/statsCalculator';

export interface ScoringDeliveryInput {
  clientEventId: string;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  runsBatter: number;
  runsExtras: number;
  extraType: ExtraType;
  isWicket: boolean;
  dismissalType?: DismissalType | null;
  dismissedPlayerId?: string | null;
  fielderId?: string | null;
}

export interface ComputedDelivery extends ScoringDeliveryInput {
  sequenceNumber: number;
  overNumber: number;
  ballInOver: number;
  legalBallNumber: number;
  totalRuns: number;
  isLegalDelivery: boolean;
  isFour: boolean;
  isSix: boolean;
  isFreeHit: boolean;
  label: string;
}

export interface BatterInningsStats {
  playerId: string;
  battingPosition: number;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  isRetiredHurt: boolean;
  dismissalType: DismissalType | null;
  bowlerId: string | null;
  fielderId: string | null;
}

export interface BowlerInningsStats {
  playerId: string;
  legalBalls: number;
  overs: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
  dotBalls: number;
}

export interface FallOfWicketEntry {
  wicketNumber: number;
  runsAtFall: number;
  oversAtFall: string;
  dismissedPlayerId: string;
}

export interface OverSummary {
  overNumber: number;
  runs: number;
  wickets: number;
  cumulativeRuns: number;
}

export interface InningsConfig {
  overs: number;
  playersPerSide: number;
  rules: MatchRules;
  targetRuns: number | null;
  openingStrikerId: string;
  openingNonStrikerId: string;
  openingBowlerId: string;
}

export interface InningsEngineState {
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  oversFormatted: string;
  currentRunRate: number;
  requiredRunRate: number | null;
  runsNeeded: number | null;
  ballsRemaining: number;
  extras: {
    wide: number;
    noBall: number;
    bye: number;
    legBye: number;
    penalty: number;
    total: number;
  };
  strikerId: string;
  nonStrikerId: string;
  currentBowlerId: string;
  isFreeHit: boolean;
  isOverComplete: boolean;
  isInningsComplete: boolean;
  deliveries: ComputedDelivery[];
  batters: BatterInningsStats[];
  bowlers: BowlerInningsStats[];
  fallOfWickets: FallOfWicketEntry[];
  overSummaries: OverSummary[];
}

const BOWLER_CREDITED_DISMISSALS = new Set<DismissalType>([
  'bowled',
  'caught',
  'lbw',
  'stumped',
  'hit_wicket',
]);

const FREE_HIT_ALLOWED_DISMISSALS = new Set<DismissalType>([
  'run_out',
  'hit_ball_twice',
  'obstructing_field',
]);

export function isDismissalAllowedOnFreeHit(dismissalType: DismissalType): boolean {
  return FREE_HIT_ALLOWED_DISMISSALS.has(dismissalType);
}

export function formatDeliveryLabel(d: {
  runsBatter: number;
  runsExtras: number;
  extraType: ExtraType;
  isWicket: boolean;
}): string {
  if (d.isWicket) return d.runsBatter > 0 ? `${d.runsBatter}+W` : 'W';
  if (d.extraType === 'wide') return d.runsExtras > 1 ? `${d.runsExtras}wd` : 'wd';
  if (d.extraType === 'no_ball') {
    const total = d.runsBatter + d.runsExtras;
    return total > 1 ? `${total}nb` : 'nb';
  }
  if (d.extraType === 'bye') return `${d.runsExtras}b`;
  if (d.extraType === 'leg_bye') return `${d.runsExtras}lb`;
  if (d.extraType === 'penalty') return `${d.runsExtras}pen`;
  return String(d.runsBatter);
}

export function replayInnings(
  config: InningsConfig,
  events: ScoringDeliveryInput[],
  nextPlayers?: { incomingBatterId?: string; nextBowlerId?: string },
): InningsEngineState {
  let totalRuns = 0;
  let totalWickets = 0;
  let legalBalls = 0;

  let extrasWide = 0;
  let extrasNoBall = 0;
  let extrasBye = 0;
  let extrasLegBye = 0;
  let extrasPenalty = 0;

  let strikerId = config.openingStrikerId;
  let nonStrikerId = config.openingNonStrikerId;
  let currentBowlerId = config.openingBowlerId;
  let isFreeHit = false;

  const batterMap = new Map<string, BatterInningsStats>();
  const bowlerMap = new Map<string, BowlerInningsStats>();
  const fallOfWickets: FallOfWicketEntry[] = [];
  const computedDeliveries: ComputedDelivery[] = [];
  const overRunsMap = new Map<number, { bowlerId: string; runsConceded: number; legalBalls: number; wickets: number; totalRuns: number }>();

  const ensureBatter = (playerId: string) => {
    if (!batterMap.has(playerId)) {
      batterMap.set(playerId, {
        playerId,
        battingPosition: batterMap.size + 1,
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        isRetiredHurt: false,
        dismissalType: null,
        bowlerId: null,
        fielderId: null,
      });
    }
    return batterMap.get(playerId)!;
  };

  const ensureBowler = (playerId: string) => {
    if (!bowlerMap.has(playerId)) {
      bowlerMap.set(playerId, {
        playerId,
        legalBalls: 0,
        overs: '0.0',
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        economy: 0,
        wides: 0,
        noBalls: 0,
        dotBalls: 0,
      });
    }
    return bowlerMap.get(playerId)!;
  };

  if (config.openingStrikerId) ensureBatter(config.openingStrikerId);
  if (config.openingNonStrikerId) ensureBatter(config.openingNonStrikerId);
  if (config.openingBowlerId) ensureBowler(config.openingBowlerId);

  let currentOverDeliveries = 0;
  let currentOverIndex = 0;

  for (let idx = 0; idx < events.length; idx++) {
    const ev = events[idx];
    const isLegalDelivery = ev.extraType !== 'wide' && ev.extraType !== 'no_ball' && ev.extraType !== 'penalty';

    if (ev.isWicket && isFreeHit && ev.dismissalType && !isDismissalAllowedOnFreeHit(ev.dismissalType)) {
      throw new Error(`Dismissal "${ev.dismissalType}" is not allowed on a Free Hit`);
    }

    const totalDeliveryRuns = ev.runsBatter + ev.runsExtras;
    const isFour = ev.runsBatter === 4 && ev.extraType !== 'bye' && ev.extraType !== 'leg_bye';
    const isSix = ev.runsBatter === 6 && ev.extraType !== 'bye' && ev.extraType !== 'leg_bye';

    currentOverIndex = Math.floor(legalBalls / 6);
    currentOverDeliveries += 1;
    if (isLegalDelivery) {
      legalBalls += 1;
    }

    totalRuns += totalDeliveryRuns;

    if (ev.extraType === 'wide') extrasWide += ev.runsExtras;
    else if (ev.extraType === 'no_ball') extrasNoBall += ev.runsExtras;
    else if (ev.extraType === 'bye') extrasBye += ev.runsExtras;
    else if (ev.extraType === 'leg_bye') extrasLegBye += ev.runsExtras;
    else if (ev.extraType === 'penalty') extrasPenalty += ev.runsExtras;

    const bat = ensureBatter(ev.strikerId);
    ensureBatter(ev.nonStrikerId);
    bat.runs += ev.runsBatter;
    if (ev.extraType !== 'wide' && ev.extraType !== 'penalty') {
      bat.ballsFaced += 1;
    }
    if (isFour) bat.fours += 1;
    if (isSix) bat.sixes += 1;
    bat.strikeRate = calcStrikeRate(bat.runs, bat.ballsFaced);

    const bowl = ensureBowler(ev.bowlerId);
    const bowlerChargedRuns =
      ev.extraType === 'none' || ev.extraType === 'wide' || ev.extraType === 'no_ball'
        ? totalDeliveryRuns
        : 0;

    if (isLegalDelivery) bowl.legalBalls += 1;
    bowl.runsConceded += bowlerChargedRuns;
    if (ev.extraType === 'wide') bowl.wides += 1;
    if (ev.extraType === 'no_ball') bowl.noBalls += 1;
    if (isLegalDelivery && totalDeliveryRuns === 0) bowl.dotBalls += 1;

    const overBucket = overRunsMap.get(currentOverIndex) ?? {
      bowlerId: ev.bowlerId,
      runsConceded: 0,
      legalBalls: 0,
      wickets: 0,
      totalRuns: 0,
    };
    overBucket.runsConceded += bowlerChargedRuns;
    overBucket.totalRuns += totalDeliveryRuns;
    if (isLegalDelivery) overBucket.legalBalls += 1;

    if (ev.isWicket && ev.dismissedPlayerId) {
      const dismissedBat = ensureBatter(ev.dismissedPlayerId);
      if (ev.dismissalType === 'retired_hurt') {
        dismissedBat.isRetiredHurt = true;
      } else {
        dismissedBat.isOut = true;
        totalWickets += 1;
        overBucket.wickets += 1;
        fallOfWickets.push({
          wicketNumber: totalWickets,
          runsAtFall: totalRuns,
          oversAtFall: formatOversFromBalls(legalBalls),
          dismissedPlayerId: ev.dismissedPlayerId,
        });
        if (ev.dismissalType && BOWLER_CREDITED_DISMISSALS.has(ev.dismissalType)) {
          bowl.wickets += 1;
          dismissedBat.bowlerId = ev.bowlerId;
        }
      }
      dismissedBat.dismissalType = ev.dismissalType ?? null;
      dismissedBat.fielderId = ev.fielderId ?? null;
    }

    overRunsMap.set(currentOverIndex, overBucket);

    computedDeliveries.push({
      ...ev,
      sequenceNumber: idx + 1,
      overNumber: currentOverIndex,
      ballInOver: currentOverDeliveries,
      legalBallNumber: legalBalls,
      totalRuns: totalDeliveryRuns,
      isLegalDelivery,
      isFour,
      isSix,
      isFreeHit,
      label: formatDeliveryLabel({
        runsBatter: ev.runsBatter,
        runsExtras: ev.runsExtras,
        extraType: ev.extraType,
        isWicket: ev.isWicket,
      }),
    });

    // Next ball free-hit status
    if (config.rules.free_hit_on_no_ball) {
      if (ev.extraType === 'no_ball') {
        isFreeHit = true;
      } else if (ev.extraType !== 'wide') {
        isFreeHit = false;
      }
    }

    // Strike rotation on runs crossed
    const runningRuns =
      ev.extraType === 'wide'
        ? Math.max(0, ev.runsExtras - config.rules.wide_runs)
        : ev.extraType === 'no_ball'
          ? ev.runsBatter
          : totalDeliveryRuns;

    let nextStriker = ev.strikerId;
    let nextNonStriker = ev.nonStrikerId;

    if (runningRuns % 2 === 1) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
    }

    // End of over strike rotation
    const completedOver = isLegalDelivery && legalBalls % 6 === 0;
    if (completedOver) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
      currentOverDeliveries = 0;
    }

    strikerId = nextStriker;
    nonStrikerId = nextNonStriker;
    currentBowlerId = ev.bowlerId;
  }

  // Compute maidens & bowler economy/overs
  for (const [, bucket] of overRunsMap) {
    if (bucket.legalBalls === 6 && bucket.runsConceded === 0) {
      const bw = bowlerMap.get(bucket.bowlerId);
      if (bw) bw.maidens += 1;
    }
  }
  for (const bw of bowlerMap.values()) {
    bw.overs = formatOversFromBalls(bw.legalBalls);
    bw.economy = calcBowlingEconomy(bw.runsConceded, bw.legalBalls);
  }

  if (nextPlayers?.incomingBatterId) {
    const strikerOut = batterMap.get(strikerId)?.isOut || batterMap.get(strikerId)?.isRetiredHurt;
    if (strikerOut) strikerId = nextPlayers.incomingBatterId;
    else nonStrikerId = nextPlayers.incomingBatterId;
    ensureBatter(nextPlayers.incomingBatterId);
  }
  if (nextPlayers?.nextBowlerId) {
    currentBowlerId = nextPlayers.nextBowlerId;
    ensureBowler(nextPlayers.nextBowlerId);
  }

  const maxLegalBalls = config.overs * 6;
  const maxWickets = Math.max(1, config.playersPerSide - 1);
  const targetReached = config.targetRuns !== null && totalRuns >= config.targetRuns;
  const isInningsComplete =
    totalWickets >= maxWickets || legalBalls >= maxLegalBalls || targetReached;

  const isOverComplete =
    !isInningsComplete && legalBalls > 0 && legalBalls % 6 === 0 && currentOverDeliveries === 0;

  const oversPlayed = legalBalls / 6;
  const currentRunRate = oversPlayed > 0 ? Number((totalRuns / oversPlayed).toFixed(2)) : 0;
  const ballsRemaining = Math.max(0, maxLegalBalls - legalBalls);
  const runsNeeded =
    config.targetRuns !== null ? Math.max(0, config.targetRuns - totalRuns) : null;
  const requiredRunRate =
    runsNeeded !== null && ballsRemaining > 0
      ? Number(((runsNeeded / ballsRemaining) * 6).toFixed(2))
      : null;

  let cumRuns = 0;
  const overSummaries: OverSummary[] = Array.from(overRunsMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([overIdx, bucket]) => {
      cumRuns += bucket.totalRuns;
      return {
        overNumber: overIdx + 1,
        runs: bucket.totalRuns,
        wickets: bucket.wickets,
        cumulativeRuns: cumRuns,
      };
    });

  return {
    totalRuns,
    totalWickets,
    legalBalls,
    oversFormatted: formatOversFromBalls(legalBalls),
    currentRunRate,
    requiredRunRate,
    runsNeeded,
    ballsRemaining,
    extras: {
      wide: extrasWide,
      noBall: extrasNoBall,
      bye: extrasBye,
      legBye: extrasLegBye,
      penalty: extrasPenalty,
      total: extrasWide + extrasNoBall + extrasBye + extrasLegBye + extrasPenalty,
    },
    strikerId,
    nonStrikerId,
    currentBowlerId,
    isFreeHit,
    isOverComplete,
    isInningsComplete,
    deliveries: computedDeliveries,
    batters: Array.from(batterMap.values()),
    bowlers: Array.from(bowlerMap.values()),
    fallOfWickets,
    overSummaries,
  };
}

export function evaluateMatchResult(params: {
  teamAId: string;
  teamAName: string;
  teamBId: string;
  teamBName: string;
  firstInningsTeamId: string;
  firstInningsRuns: number;
  secondInningsTeamId: string;
  secondInningsRuns: number;
  secondInningsWickets: number;
  playersPerSide: number;
}): {
  status: 'completed' | 'tied';
  winnerTeamId: string | null;
  resultSummary: string;
} {
  const firstTeamName =
    params.firstInningsTeamId === params.teamAId ? params.teamAName : params.teamBName;
  const secondTeamName =
    params.secondInningsTeamId === params.teamAId ? params.teamAName : params.teamBName;

  if (params.secondInningsRuns > params.firstInningsRuns) {
    const wicketsRemaining = Math.max(1, params.playersPerSide - 1 - params.secondInningsWickets);
    return {
      status: 'completed',
      winnerTeamId: params.secondInningsTeamId,
      resultSummary: `${secondTeamName} won by ${wicketsRemaining} wicket${wicketsRemaining === 1 ? '' : 's'}`,
    };
  }

  if (params.firstInningsRuns > params.secondInningsRuns) {
    const margin = params.firstInningsRuns - params.secondInningsRuns;
    return {
      status: 'completed',
      winnerTeamId: params.firstInningsTeamId,
      resultSummary: `${firstTeamName} won by ${margin} run${margin === 1 ? '' : 's'}`,
    };
  }

  return {
    status: 'tied',
    winnerTeamId: null,
    resultSummary: 'Match Tied',
  };
}
