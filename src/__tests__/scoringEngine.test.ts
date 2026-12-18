import { describe, expect, it } from 'vitest';
import {
  evaluateMatchResult,
  InningsConfig,
  replayInnings,
  ScoringDeliveryInput,
} from '@/engine/scoringEngine';

const BASE_CONFIG: InningsConfig = {
  overs: 2,
  playersPerSide: 11,
  rules: {
    max_overs_per_bowler: 1,
    powerplay_overs: 1,
    wide_runs: 1,
    no_ball_runs: 1,
    free_hit_on_no_ball: true,
    super_over_enabled: true,
  },
  targetRuns: null,
  openingStrikerId: 'BAT1',
  openingNonStrikerId: 'BAT2',
  openingBowlerId: 'BOWL1',
};

function makeBall(
  id: string,
  overrides: Partial<ScoringDeliveryInput> = {},
): ScoringDeliveryInput {
  return {
    clientEventId: id,
    strikerId: 'BAT1',
    nonStrikerId: 'BAT2',
    bowlerId: 'BOWL1',
    runsBatter: 0,
    runsExtras: 0,
    extraType: 'none',
    isWicket: false,
    ...overrides,
  };
}

describe('Authoritative Cricket Scoring Engine', () => {
  it('calculates runs, boundaries, legal balls, and strike rotation accurately', () => {
    const events: ScoringDeliveryInput[] = [
      makeBall('1', { runsBatter: 1, strikerId: 'BAT1', nonStrikerId: 'BAT2' }), // BAT2 on strike
      makeBall('2', { runsBatter: 4, strikerId: 'BAT2', nonStrikerId: 'BAT1' }), // BAT2 stays on strike
      makeBall('3', { runsBatter: 6, strikerId: 'BAT2', nonStrikerId: 'BAT1' }), // BAT2 stays on strike
    ];

    const state = replayInnings(BASE_CONFIG, events);
    expect(state.totalRuns).toBe(11);
    expect(state.legalBalls).toBe(3);
    expect(state.oversFormatted).toBe('0.3');
    expect(state.strikerId).toBe('BAT2');
    expect(state.nonStrikerId).toBe('BAT1');

    const bat2 = state.batters.find((b) => b.playerId === 'BAT2')!;
    expect(bat2.runs).toBe(10);
    expect(bat2.ballsFaced).toBe(2);
    expect(bat2.fours).toBe(1);
    expect(bat2.sixes).toBe(1);
    expect(bat2.strikeRate).toBe(500);
  });

  it('handles wides and no-balls without counting legal deliveries or batter balls on wides', () => {
    const events: ScoringDeliveryInput[] = [
      makeBall('1', { extraType: 'wide', runsExtras: 1, runsBatter: 0 }),
      makeBall('2', { extraType: 'no_ball', runsExtras: 1, runsBatter: 4 }),
    ];

    const state = replayInnings(BASE_CONFIG, events);
    expect(state.totalRuns).toBe(6);
    expect(state.legalBalls).toBe(0);
    expect(state.extras.wide).toBe(1);
    expect(state.extras.noBall).toBe(1);
    expect(state.isFreeHit).toBe(true);

    const bat1 = state.batters.find((b) => b.playerId === 'BAT1')!;
    expect(bat1.runs).toBe(4);
    expect(bat1.ballsFaced).toBe(1); // No-ball counts as ball faced, wide does not
  });

  it('enforces free-hit dismissal restrictions', () => {
    const events: ScoringDeliveryInput[] = [
      makeBall('1', { extraType: 'no_ball', runsExtras: 1, runsBatter: 0 }),
      makeBall('2', { isWicket: true, dismissalType: 'bowled', dismissedPlayerId: 'BAT1' }),
    ];

    expect(() => replayInnings(BASE_CONFIG, events)).toThrow(/Free Hit/);

    // Run out IS allowed on a free hit
    const validEvents: ScoringDeliveryInput[] = [
      makeBall('1', { extraType: 'no_ball', runsExtras: 1, runsBatter: 0 }),
      makeBall('2', { isWicket: true, dismissalType: 'run_out', dismissedPlayerId: 'BAT1' }),
    ];
    const state = replayInnings(BASE_CONFIG, validEvents);
    expect(state.totalWickets).toBe(1);
    expect(state.bowlers[0].wickets).toBe(0); // Run out not credited to bowler
  });

  it('computes maiden overs, end-of-over strike rotation, and byes exclusion from bowler runs', () => {
    const events: ScoringDeliveryInput[] = [
      makeBall('1', { runsBatter: 0 }),
      makeBall('2', { runsBatter: 0 }),
      makeBall('3', { runsBatter: 0 }),
      makeBall('4', { runsBatter: 0 }),
      makeBall('5', { extraType: 'bye', runsExtras: 1 }), // 1 bye -> BAT2 on strike
      makeBall('6', { runsBatter: 0, strikerId: 'BAT2', nonStrikerId: 'BAT1' }), // end of over -> BAT1 on strike
    ];

    const state = replayInnings(BASE_CONFIG, events);
    expect(state.legalBalls).toBe(6);
    expect(state.oversFormatted).toBe('1.0');
    expect(state.isOverComplete).toBe(true);
    expect(state.strikerId).toBe('BAT1'); // Rotated at end of over

    const bowler = state.bowlers[0];
    expect(bowler.maidens).toBe(1); // Bye does not count against bowler
    expect(bowler.runsConceded).toBe(0);
    expect(bowler.dotBalls).toBe(5);
  });

  it('detects innings completion on target chase and supports undo via event replay', () => {
    const chaseConfig: InningsConfig = { ...BASE_CONFIG, targetRuns: 10 };
    const events: ScoringDeliveryInput[] = [
      makeBall('1', { runsBatter: 6 }),
      makeBall('2', { runsBatter: 4 }),
    ];

    const chased = replayInnings(chaseConfig, events);
    expect(chased.isInningsComplete).toBe(true);
    expect(chased.runsNeeded).toBe(0);

    // Undo last delivery
    const undone = replayInnings(chaseConfig, events.slice(0, -1));
    expect(undone.totalRuns).toBe(6);
    expect(undone.isInningsComplete).toBe(false);
    expect(undone.runsNeeded).toBe(4);
  });

  it('evaluates match results for wins by runs, wickets, and ties', () => {
    const chaseWin = evaluateMatchResult({
      teamAId: 'A',
      teamAName: 'Titans',
      teamBId: 'B',
      teamBName: 'Royals',
      firstInningsTeamId: 'A',
      firstInningsRuns: 150,
      secondInningsTeamId: 'B',
      secondInningsRuns: 152,
      secondInningsWickets: 4,
      playersPerSide: 11,
    });
    expect(chaseWin.status).toBe('completed');
    expect(chaseWin.winnerTeamId).toBe('B');
    expect(chaseWin.resultSummary).toBe('Royals won by 6 wickets');

    const defendWin = evaluateMatchResult({
      teamAId: 'A',
      teamAName: 'Titans',
      teamBId: 'B',
      teamBName: 'Royals',
      firstInningsTeamId: 'A',
      firstInningsRuns: 150,
      secondInningsTeamId: 'B',
      secondInningsRuns: 135,
      secondInningsWickets: 9,
      playersPerSide: 11,
    });
    expect(defendWin.winnerTeamId).toBe('A');
    expect(defendWin.resultSummary).toBe('Titans won by 15 runs');

    const tie = evaluateMatchResult({
      teamAId: 'A',
      teamAName: 'Titans',
      teamBId: 'B',
      teamBName: 'Royals',
      firstInningsTeamId: 'A',
      firstInningsRuns: 150,
      secondInningsTeamId: 'B',
      secondInningsRuns: 150,
      secondInningsWickets: 10,
      playersPerSide: 11,
    });
    expect(tie.status).toBe('tied');
    expect(tie.winnerTeamId).toBeNull();
  });
});
