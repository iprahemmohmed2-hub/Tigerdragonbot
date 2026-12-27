import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBigRoad,
  calculateHouseEdge,
  chiSquareDf2PValue,
  computeAccuracyStats,
  computeBetAdvice,
  computeOutcomeStats,
  formatRoundsCsv,
  generatePrediction,
  settleBet,
} from './analytics';
import { DEFAULT_SESSION, buildSeedRounds } from './seed';
import type { GameRound, Outcome } from '../types';

function makeRounds(outcomes: Outcome[]): GameRound[] {
  return outcomes.map((outcome, idx) => ({
    id: `r-${idx + 1}`,
    sessionId: DEFAULT_SESSION.id,
    roundNumber: idx + 1,
    outcome,
    timestamp: `2026-12-27T12:${String(idx % 60).padStart(2, '0')}:00.000Z`,
    source: 'manual',
  }));
}

test('empty history yields theoretical baseline and low-confidence SKIP', () => {
  const stats = computeOutcomeStats([]);
  assert.equal(stats.total, 0);
  assert.equal(stats.dragon, 0);
  assert.equal(stats.currentStreak.outcome, null);
  assert.equal(stats.isStatisticallyRandom, true);

  const pred = generatePrediction([], 56);
  assert.equal(pred.recommended, 'SKIP');
  assert.equal(pred.lowConfidence, true);
  assert.equal(pred.probabilities.DRAGON, 46.3);
  assert.equal(pred.probabilities.TIGER, 46.3);
  assert.equal(pred.probabilities.TIE, 7.5);
});

test('chiSquareDf2PValue matches exact exponential survival formula', () => {
  assert.equal(chiSquareDf2PValue(0), 1);
  assert.ok(Math.abs(chiSquareDf2PValue(5.991) - 0.05) < 0.002);
  assert.equal(chiSquareDf2PValue(-5), 1);
});

test('computeOutcomeStats counts streaks, alternations, and transition matrix', () => {
  const rounds = makeRounds(['DRAGON', 'DRAGON', 'DRAGON', 'TIE', 'TIGER', 'DRAGON', 'TIGER']);
  const stats = computeOutcomeStats(rounds);

  assert.equal(stats.total, 7);
  assert.equal(stats.dragon, 4);
  assert.equal(stats.tiger, 2);
  assert.equal(stats.tie, 1);
  assert.equal(stats.longestStreaks.DRAGON, 3);
  assert.equal(stats.currentStreak.outcome, 'TIGER');
  assert.equal(stats.currentStreak.length, 1);
  assert.equal(stats.transitionMatrix.DRAGON.DRAGON, 2);
  assert.equal(stats.transitionMatrix.DRAGON.TIE, 1);
  assert.equal(stats.transitionMatrix.TIE.TIGER, 1);
  assert.equal(stats.alternationRate, 60); // 3 flips out of 5 non-tie transitions (D,D,D,T,D,T -> flips at 3,4,5)
});

test('buildBigRoad attaches ties to preceding Dragon/Tiger cell', () => {
  const rounds = makeRounds(['DRAGON', 'TIE', 'TIE', 'DRAGON', 'TIGER', 'TIGER']);
  const road = buildBigRoad(rounds, 6);

  assert.equal(road.cells.length, 4);
  assert.equal(road.cells[0].outcome, 'DRAGON');
  assert.equal(road.cells[0].ties, 2);
  assert.equal(road.cells[0].col, 0);
  assert.equal(road.cells[0].row, 0);
  assert.equal(road.cells[1].col, 0);
  assert.equal(road.cells[1].row, 1);
  assert.equal(road.cells[2].outcome, 'TIGER');
  assert.equal(road.cells[2].col, 1);
  assert.equal(road.cells[2].row, 0);
  assert.equal(road.totalCols, 2);
});

test('settleBet handles Dragon/Tiger half-loss on Tie and 8:1 Tie payout', () => {
  assert.equal(settleBet('DRAGON', 100, 'DRAGON', 8), 100);
  assert.equal(settleBet('DRAGON', 100, 'TIGER', 8), -100);
  assert.equal(settleBet('DRAGON', 100, 'TIE', 8), -50);
  assert.equal(settleBet('TIE', 25, 'TIE', 8), 200);
  assert.equal(settleBet('TIE', 25, 'DRAGON', 8), -25);
});

test('calculateHouseEdge reports ~3.73% on Dragon/Tiger and ~32.77% on Tie', () => {
  const dt = calculateHouseEdge('DRAGON', 8);
  const tie = calculateHouseEdge('TIE', 8);
  assert.ok(dt.houseEdgePct > 3.5 && dt.houseEdgePct < 4.0);
  assert.ok(tie.houseEdgePct > 32.0 && tie.houseEdgePct < 33.5);
});

test('computeBetAdvice triggers stop-loss and low-confidence skip guardrails', () => {
  const lowConfPred = generatePrediction(makeRounds(['DRAGON', 'TIGER']), 60);
  const skipAdvice = computeBetAdvice(lowConfPred, DEFAULT_SESSION, []);
  assert.equal(skipAdvice.action, 'SKIP');
  assert.equal(skipAdvice.amount, 0);

  const losingRounds: GameRound[] = [
    {
      id: 'loss-1',
      sessionId: DEFAULT_SESSION.id,
      roundNumber: 1,
      outcome: 'TIGER',
      timestamp: '2026-12-27T12:00:00.000Z',
      source: 'manual',
      betPlaced: { side: 'DRAGON', amount: 250, payout: -250 },
    },
  ];
  const highPred = {
    recommended: 'DRAGON' as const,
    probabilities: { DRAGON: 56, TIGER: 38, TIE: 6 },
    confidence: 70,
    lowConfidence: false,
    reasons: ['Strong test signal'],
    modelLabel: 'Test',
  };
  const stopAdvice = computeBetAdvice(highPred, DEFAULT_SESSION, losingRounds);
  assert.equal(stopAdvice.stopTriggered, 'STOP_LOSS');
  assert.equal(stopAdvice.action, 'SKIP');
});

test('accuracy grading and CSV export work on seeded rounds', () => {
  const seeded = buildSeedRounds(DEFAULT_SESSION);
  assert.equal(seeded.length, 42);
  const acc = computeAccuracyStats(seeded);
  assert.equal(acc.totalGraded, 42);
  assert.equal(acc.actionableCount + acc.abstainedCount, 42);
  assert.ok(acc.brierScore >= 0 && acc.brierScore <= 2);

  const csv = formatRoundsCsv(seeded.slice(0, 2));
  const lines = csv.split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].includes('round_number,timestamp,outcome'));
  assert.ok(lines[1].startsWith('1,'));
});
