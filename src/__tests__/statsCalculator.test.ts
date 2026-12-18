import { describe, expect, it } from 'vitest';
import {
  aggregateFromScorecards,
  calcAllRounderPoints,
  calcBattingAverage,
  calcBowlingAverage,
  calcBowlingEconomy,
  calcBowlingStrikeRate,
  calcStrikeRate,
  formatOversFromBalls,
} from '@/engine/statsCalculator';
import { BattingScorecard, BowlingScorecard } from '@/types/database';

describe('Cricket Statistics Calculator', () => {
  it('formats legal balls to cricket overs accurately', () => {
    expect(formatOversFromBalls(0)).toBe('0.0');
    expect(formatOversFromBalls(5)).toBe('0.5');
    expect(formatOversFromBalls(6)).toBe('1.0');
    expect(formatOversFromBalls(24)).toBe('4.0');
    expect(formatOversFromBalls(125)).toBe('20.5');
  });

  it('calculates batting average and strike rate accurately', () => {
    expect(calcStrikeRate(75, 50)).toBe(150);
    expect(calcStrikeRate(10, 0)).toBe(0);
    expect(calcBattingAverage(240, 6, 2)).toBe(60);
    expect(calcBattingAverage(85, 2, 2)).toBe(85);
  });

  it('calculates bowling economy, average, and strike rate accurately', () => {
    expect(calcBowlingEconomy(36, 24)).toBe(9);
    expect(calcBowlingAverage(120, 6)).toBe(20);
    expect(calcBowlingStrikeRate(120, 6)).toBe(20);
    expect(calcBowlingEconomy(10, 0)).toBe(0);
  });

  it('aggregates batting and bowling scorecards with 50s, 100s, ducks, and best figures', () => {
    const batting: BattingScorecard[] = [
      {
        id: '1', innings_id: 'i1', match_id: 'm1', player_id: 'p1', batting_position: 1,
        runs: 105, balls_faced: 60, fours: 10, sixes: 5, strike_rate: 175,
        is_out: false, dismissal_type: null, bowler_id: null, fielder_id: null,
        dismissal_text: null, is_retired_hurt: false,
      },
      {
        id: '2', innings_id: 'i2', match_id: 'm2', player_id: 'p1', batting_position: 1,
        runs: 52, balls_faced: 40, fours: 6, sixes: 1, strike_rate: 130,
        is_out: true, dismissal_type: 'bowled', bowler_id: 'b1', fielder_id: null,
        dismissal_text: null, is_retired_hurt: false,
      },
      {
        id: '3', innings_id: 'i3', match_id: 'm3', player_id: 'p1', batting_position: 1,
        runs: 0, balls_faced: 2, fours: 0, sixes: 0, strike_rate: 0,
        is_out: true, dismissal_type: 'lbw', bowler_id: 'b1', fielder_id: null,
        dismissal_text: null, is_retired_hurt: false,
      },
    ];

    const bowling: BowlingScorecard[] = [
      {
        id: 'bw1', innings_id: 'i1', match_id: 'm1', player_id: 'p1',
        legal_balls: 24, overs: 4, maidens: 0, runs_conceded: 28, wickets: 3,
        economy: 7, wides: 1, no_balls: 0, dot_balls: 10,
      },
      {
        id: 'bw2', innings_id: 'i2', match_id: 'm2', player_id: 'p1',
        legal_balls: 24, overs: 4, maidens: 1, runs_conceded: 19, wickets: 3,
        economy: 4.75, wides: 0, no_balls: 0, dot_balls: 14,
      },
    ];

    const agg = aggregateFromScorecards(batting, bowling, 3);
    expect(agg.runs).toBe(157);
    expect(agg.notOuts).toBe(1);
    expect(agg.highestScore).toBe(105);
    expect(agg.highestScoreNotOut).toBe(true);
    expect(agg.hundreds).toBe(1);
    expect(agg.fifties).toBe(1);
    expect(agg.ducks).toBe(1);
    expect(agg.wickets).toBe(6);
    expect(agg.oversBowled).toBe('8.0');
    expect(agg.bestBowlingWickets).toBe(3);
    expect(agg.bestBowlingRuns).toBe(19);
  });

  it('computes all-rounder leaderboard points consistently', () => {
    expect(
      calcAllRounderPoints({
        runs_scored: 250,
        wickets: 12,
        catches: 5,
        run_outs: 1,
        stumpings: 0,
      }),
    ).toBe(250 + 240 + 60);
  });
});
