import type {
  AccuracyStats,
  BetAdvice,
  BetStrategy,
  BigRoadCell,
  GameRound,
  Outcome,
  OutcomeStats,
  PredictionSnapshot,
  ShoeSession,
} from '../types';

/**
 * Exact theoretical probabilities for standard 8-deck Dragon Tiger (1 card each, ranks A-K).
 * Total ordered pairs: 416 * 415 = 172,640
 * Ties (same rank): 13 * 32 * 31 = 12,896  -> 7.4699%
 * Dragon wins: (172640 - 12896) / 2 = 79,872 -> 46.2651%
 * Tiger wins: 46.2651%
 */
export const THEORETICAL_PROBS: Record<Outcome, number> = {
  DRAGON: 0.462651,
  TIGER: 0.462651,
  TIE: 0.074699,
};

export const OUTCOMES: Outcome[] = ['DRAGON', 'TIGER', 'TIE'];

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function roundTo(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

/**
 * Complementary survival approximation for Chi-Square with df = 2:
 * For df = 2, P(X >= x) = exp(-x / 2) EXACTLY!
 */
export function chiSquareDf2PValue(chiSq: number): number {
  if (!Number.isFinite(chiSq) || chiSq < 0) return 1;
  return clamp(Math.exp(-chiSq / 2), 0, 1);
}

/**
 * Computes full descriptive statistics, streaks, Markov transition matrix,
 * Shannon entropy, and Chi-Square randomness diagnostic for a list of rounds.
 */
export function computeOutcomeStats(rounds: GameRound[]): OutcomeStats {
  const total = rounds.length;
  let dragon = 0;
  let tiger = 0;
  let tie = 0;

  const longestStreaks: Record<Outcome, number> = {
    DRAGON: 0,
    TIGER: 0,
    TIE: 0,
  };

  let curOutcome: Outcome | null = null;
  let curLen = 0;

  let nonTieTransitions = 0;
  let alternations = 0;
  let prevNonTie: 'DRAGON' | 'TIGER' | null = null;

  const transitionMatrix: Record<Outcome, Record<Outcome, number>> = {
    DRAGON: { DRAGON: 0, TIGER: 0, TIE: 0 },
    TIGER: { DRAGON: 0, TIGER: 0, TIE: 0 },
    TIE: { DRAGON: 0, TIGER: 0, TIE: 0 },
  };

  for (let i = 0; i < total; i++) {
    const o = rounds[i].outcome;
    if (o === 'DRAGON') dragon++;
    else if (o === 'TIGER') tiger++;
    else tie++;

    if (o === curOutcome) {
      curLen++;
    } else {
      curOutcome = o;
      curLen = 1;
    }
    if (curLen > longestStreaks[o]) {
      longestStreaks[o] = curLen;
    }

    if (i > 0) {
      transitionMatrix[rounds[i - 1].outcome][o]++;
    }

    if (o !== 'TIE') {
      if (prevNonTie !== null) {
        nonTieTransitions++;
        if (prevNonTie !== o) alternations++;
      }
      prevNonTie = o;
    }
  }

  const dragonPct = total > 0 ? (dragon / total) * 100 : THEORETICAL_PROBS.DRAGON * 100;
  const tigerPct = total > 0 ? (tiger / total) * 100 : THEORETICAL_PROBS.TIGER * 100;
  const tiePct = total > 0 ? (tie / total) * 100 : THEORETICAL_PROBS.TIE * 100;

  let shannonEntropy = 0;
  if (total > 0) {
    for (const count of [dragon, tiger, tie]) {
      if (count > 0) {
        const p = count / total;
        shannonEntropy -= p * Math.log2(p);
      }
    }
  }
  const maxEntropy = Math.log2(3);
  const normalizedEntropy = maxEntropy > 0 ? shannonEntropy / maxEntropy : 0;

  let chiSquare = 0;
  if (total > 0) {
    const expD = total * THEORETICAL_PROBS.DRAGON;
    const expT = total * THEORETICAL_PROBS.TIGER;
    const expX = total * THEORETICAL_PROBS.TIE;
    chiSquare =
      Math.pow(dragon - expD, 2) / expD +
      Math.pow(tiger - expT, 2) / expT +
      Math.pow(tie - expX, 2) / expX;
  }

  const chiSquarePApprox = total >= 10 ? chiSquareDf2PValue(chiSquare) : 1;
  const isStatisticallyRandom = total < 20 || chiSquarePApprox > 0.05;

  return {
    total,
    dragon,
    tiger,
    tie,
    dragonPct: roundTo(dragonPct, 1),
    tigerPct: roundTo(tigerPct, 1),
    tiePct: roundTo(tiePct, 1),
    expectedDragonPct: roundTo(THEORETICAL_PROBS.DRAGON * 100, 1),
    expectedTigerPct: roundTo(THEORETICAL_PROBS.TIGER * 100, 1),
    expectedTiePct: roundTo(THEORETICAL_PROBS.TIE * 100, 1),
    currentStreak: {
      outcome: curOutcome,
      length: curLen,
    },
    longestStreaks,
    alternationRate:
      nonTieTransitions > 0 ? roundTo((alternations / nonTieTransitions) * 100, 1) : 50,
    shannonEntropy: roundTo(shannonEntropy, 3),
    normalizedEntropy: roundTo(normalizedEntropy, 3),
    chiSquare: roundTo(chiSquare, 2),
    chiSquarePApprox: roundTo(chiSquarePApprox, 3),
    isStatisticallyRandom,
    transitionMatrix,
  };
}

/**
 * Generates the next-round statistical prediction using Dirichlet-smoothed
 * Bayesian base rates, recent window momentum, and 1st-order Markov transition
 * weights. Properly abstains (SKIP) and flags low confidence when sample size
 * is small or empirical signal cannot overcome independence noise.
 */
export function generatePrediction(
  rounds: GameRound[],
  confidenceThreshold = 58
): PredictionSnapshot {
  const n = rounds.length;
  const reasons: string[] = [];

  if (n < 8) {
    return {
      recommended: 'SKIP',
      probabilities: {
        DRAGON: roundTo(THEORETICAL_PROBS.DRAGON * 100, 1),
        TIGER: roundTo(THEORETICAL_PROBS.TIGER * 100, 1),
        TIE: roundTo(THEORETICAL_PROBS.TIE * 100, 1),
      },
      confidence: Math.round(28 + n * 2.5),
      lowConfidence: true,
      reasons: [
        `Only ${n} round${n === 1 ? '' : 's'} logged — minimum 8 rounds required before pattern estimation.`,
        'Falling back to theoretical 8-deck baseline odds.',
      ],
      modelLabel: 'Bayesian Baseline',
    };
  }

  const stats = computeOutcomeStats(rounds);

  // Dirichlet-smoothed empirical posterior (prior strength alpha=40 keeps estimates honest)
  const priorStrength = 40;
  const postD =
    (stats.dragon + priorStrength * THEORETICAL_PROBS.DRAGON) / (n + priorStrength);
  const postT =
    (stats.tiger + priorStrength * THEORETICAL_PROBS.TIGER) / (n + priorStrength);
  const postX =
    (stats.tie + priorStrength * THEORETICAL_PROBS.TIE) / (n + priorStrength);

  // 1st-order Markov transition posterior from last observed outcome
  const last = rounds[n - 1].outcome;
  const transRow = stats.transitionMatrix[last];
  const transTotal = transRow.DRAGON + transRow.TIGER + transRow.TIE;
  const markovPrior = 14;
  const mkD =
    (transRow.DRAGON + markovPrior * THEORETICAL_PROBS.DRAGON) /
    (transTotal + markovPrior);
  const mkT =
    (transRow.TIGER + markovPrior * THEORETICAL_PROBS.TIGER) /
    (transTotal + markovPrior);
  const mkX =
    (transRow.TIE + markovPrior * THEORETICAL_PROBS.TIE) /
    (transTotal + markovPrior);

  // Short rolling window (last 12 rounds) for local drift detection
  const recent = rounds.slice(-12);
  let recD = 0;
  let recT = 0;
  let recX = 0;
  for (const r of recent) {
    if (r.outcome === 'DRAGON') recD++;
    else if (r.outcome === 'TIGER') recT++;
    else recX++;
  }
  const winPrior = 18;
  const winD =
    (recD + winPrior * THEORETICAL_PROBS.DRAGON) / (recent.length + winPrior);
  const winT =
    (recT + winPrior * THEORETICAL_PROBS.TIGER) / (recent.length + winPrior);
  const winX =
    (recX + winPrior * THEORETICAL_PROBS.TIE) / (recent.length + winPrior);

  // Weighted ensemble
  let rawD = 0.45 * postD + 0.35 * mkD + 0.2 * winD;
  let rawT = 0.45 * postT + 0.35 * mkT + 0.2 * winT;
  let rawX = 0.55 * postX + 0.25 * mkX + 0.2 * winX;

  const sum = rawD + rawT + rawX;
  rawD /= sum;
  rawT /= sum;
  rawX /= sum;

  const pD = roundTo(rawD * 100, 1);
  const pT = roundTo(rawT * 100, 1);
  const pX = roundTo(Math.max(0, 100 - pD - pT), 1);

  const edgeDT = Math.abs(rawD - rawT);
  const lean: Outcome = rawD >= rawT ? 'DRAGON' : 'TIGER';

  // Confidence metric reflects BOTH separation between Dragon/Tiger AND sample stability
  const sampleFactor = clamp(Math.sqrt(n / 60), 0.35, 1);
  const chiBonus = stats.chiSquarePApprox < 0.05 ? 10 : stats.chiSquarePApprox < 0.15 ? 4 : 0;
  const streakSignal =
    stats.currentStreak.outcome !== 'TIE' && stats.currentStreak.length >= 4 ? 5 : 0;

  // Penalty when alternation rate is right around coin-flip 45-55%
  const chopPenalty =
    stats.alternationRate >= 46 && stats.alternationRate <= 54 ? 6 : 0;

  const rawConfidence =
    42 + edgeDT * 240 * sampleFactor + chiBonus + streakSignal - chopPenalty;
  const confidence = Math.round(clamp(rawConfidence, 24, 82));
  const lowConfidence = confidence < confidenceThreshold;

  // Human-readable reasoning
  if (stats.isStatisticallyRandom) {
    reasons.push(
      `Chi-square test (χ²=${stats.chiSquare}, p=${stats.chiSquarePApprox}) is consistent with a fair, independent shoe.`
    );
  } else {
    reasons.push(
      `Observed distribution diverges from baseline (χ²=${stats.chiSquare}, p=${stats.chiSquarePApprox}).`
    );
  }

  if (stats.currentStreak.outcome && stats.currentStreak.length >= 3) {
    reasons.push(
      `Active ${stats.currentStreak.length}-round ${stats.currentStreak.outcome} streak logged.`
    );
  }

  if (stats.alternationRate >= 64) {
    reasons.push(
      `High chop/alternation rate (${stats.alternationRate}%) detected between Dragon and Tiger.`
    );
  } else if (stats.alternationRate <= 36) {
    reasons.push(
      `Strong clustering tendency (${stats.alternationRate}% alternation) observed in recent transitions.`
    );
  }

  if (lowConfidence) {
    reasons.push(
      `Confidence (${confidence}%) is below your ${confidenceThreshold}% threshold — skipping round reduces variance.`
    );
  } else {
    reasons.push(
      `Markov + Bayesian blend leans ${lean} at ${lean === 'DRAGON' ? pD : pT}% (estimate, not guaranteed).`
    );
  }

  return {
    recommended: lowConfidence ? 'SKIP' : lean,
    probabilities: {
      DRAGON: pD,
      TIGER: pT,
      TIE: pX,
    },
    confidence,
    lowConfidence,
    reasons,
    modelLabel: 'Bayesian + Markov Ensemble',
  };
}

/**
 * Computes prediction accuracy tracking metrics across all rounds that recorded
 * a prediction prior to logging the outcome.
 */
export function computeAccuracyStats(rounds: GameRound[]): AccuracyStats {
  let totalGraded = 0;
  let actionableCount = 0;
  let abstainedCount = 0;
  let hits = 0;
  let misses = 0;
  let tiesOnMainBet = 0;
  let brierSum = 0;

  const recentActionable: boolean[] = [];
  const rollingSeries: AccuracyStats['rollingSeries'] = [];

  for (const r of rounds) {
    const p = r.prediction;
    if (!p) continue;

    totalGraded++;
    const probD = p.probabilities.DRAGON / 100;
    const probT = p.probabilities.TIGER / 100;
    const probX = p.probabilities.TIE / 100;

    const obsD = r.outcome === 'DRAGON' ? 1 : 0;
    const obsT = r.outcome === 'TIGER' ? 1 : 0;
    const obsX = r.outcome === 'TIE' ? 1 : 0;

    const brier =
      Math.pow(probD - obsD, 2) +
      Math.pow(probT - obsT, 2) +
      Math.pow(probX - obsX, 2);
    brierSum += brier;

    if (p.recommended === 'SKIP') {
      abstainedCount++;
    } else {
      actionableCount++;
      const isHit = p.recommended === r.outcome;
      if (isHit) {
        hits++;
      } else if (r.outcome === 'TIE' && p.recommended !== 'TIE') {
        tiesOnMainBet++;
      } else {
        misses++;
      }
      recentActionable.push(isHit);

      rollingSeries.push({
        roundNumber: r.roundNumber,
        cumulativeHitRate: roundTo((hits / actionableCount) * 100, 1),
        brierRunning: roundTo(brierSum / totalGraded, 3),
        correct: isHit,
      });
    }
  }

  const last15 = recentActionable.slice(-15);
  const last15Hits = last15.filter(Boolean).length;

  return {
    totalGraded,
    actionableCount,
    abstainedCount,
    hits,
    misses,
    tiesOnMainBet,
    hitRate: actionableCount > 0 ? roundTo((hits / actionableCount) * 100, 1) : 0,
    brierScore: totalGraded > 0 ? roundTo(brierSum / totalGraded, 3) : 0,
    recentWindowHitRate:
      last15.length > 0 ? roundTo((last15Hits / last15.length) * 100, 1) : 0,
    baselineExpectedRate: roundTo(THEORETICAL_PROBS.DRAGON * 100, 1),
    rollingSeries,
  };
}

/**
 * Calculates theoretical House Edge and Expected Value for a bet side.
 * Standard Dragon Tiger: 1:1 on D/T, HALF stake returned on Tie (3.73% house edge).
 * Tie bet: default 8:1 payout (~32.77% house edge).
 */
export function calculateHouseEdge(side: Outcome, tiePayout = 8): {
  winProb: number;
  loseProb: number;
  tieProb: number;
  houseEdgePct: number;
  evPerUnit: number;
} {
  if (side === 'TIE') {
    const winProb = THEORETICAL_PROBS.TIE;
    const loseProb = 1 - winProb;
    const evPerUnit = winProb * tiePayout - loseProb * 1;
    return {
      winProb: roundTo(winProb * 100, 2),
      loseProb: roundTo(loseProb * 100, 2),
      tieProb: 0,
      houseEdgePct: roundTo(-evPerUnit * 100, 2),
      evPerUnit: roundTo(evPerUnit, 4),
    };
  }

  const winProb = THEORETICAL_PROBS.DRAGON;
  const tieProb = THEORETICAL_PROBS.TIE;
  const loseProb = THEORETICAL_PROBS.TIGER;
  // Standard rule: losing half the wager on a Tie
  const evPerUnit = winProb * 1 - loseProb * 1 - tieProb * 0.5;
  return {
    winProb: roundTo(winProb * 100, 2),
    loseProb: roundTo(loseProb * 100, 2),
    tieProb: roundTo(tieProb * 100, 2),
    houseEdgePct: roundTo(-evPerUnit * 100, 2),
    evPerUnit: roundTo(evPerUnit, 4),
  };
}

/**
 * Calculates net payout for a placed bet given actual outcome.
 * Dragon/Tiger pay 1:1, Tie loses half of main stake. Tie bet pays tiePayout:1.
 */
export function settleBet(
  side: Outcome,
  amount: number,
  actual: Outcome,
  tiePayout = 8
): number {
  if (amount <= 0) return 0;
  if (side === 'TIE') {
    return actual === 'TIE' ? roundTo(amount * tiePayout, 2) : -roundTo(amount, 2);
  }
  if (actual === side) return roundTo(amount, 2);
  if (actual === 'TIE') return -roundTo(amount * 0.5, 2);
  return -roundTo(amount, 2);
}

/**
 * Smart betting assistant advice honoring confidence threshold, stop-win, and stop-loss guardrails.
 */
export function computeBetAdvice(
  prediction: PredictionSnapshot,
  session: ShoeSession,
  rounds: GameRound[]
): BetAdvice {
  const netPnL = roundTo(
    rounds.reduce((acc, r) => acc + (r.betPlaced ? r.betPlaced.payout : 0), 0),
    2
  );
  const currentBankroll = roundTo(session.startingBankroll + netPnL, 2);
  const riskFlags: string[] = [];

  const stopWinAmt = session.stopWinUnits * session.baseUnit;
  const stopLossAmt = -session.stopLossUnits * session.baseUnit;

  if (netPnL >= stopWinAmt && session.stopWinUnits > 0) {
    return {
      action: 'SKIP',
      side: null,
      units: 0,
      amount: 0,
      reason: `Stop-win target reached (+${netPnL.toFixed(2)}). Lock in session gains and pause.`,
      riskFlags: ['Stop-win guardrail triggered'],
      currentBankroll,
      netPnL,
      stopTriggered: 'STOP_WIN',
      expectedValuePct: -3.73,
    };
  }

  if (netPnL <= stopLossAmt && session.stopLossUnits > 0) {
    return {
      action: 'SKIP',
      side: null,
      units: 0,
      amount: 0,
      reason: `Stop-loss limit reached (${netPnL.toFixed(2)}). End session to protect bankroll.`,
      riskFlags: ['Stop-loss guardrail triggered'],
      currentBankroll,
      netPnL,
      stopTriggered: 'STOP_LOSS',
      expectedValuePct: -3.73,
    };
  }

  if (currentBankroll < session.baseUnit) {
    return {
      action: 'SKIP',
      side: null,
      units: 0,
      amount: 0,
      reason: 'Remaining bankroll is below one base unit.',
      riskFlags: ['Insufficient bankroll'],
      currentBankroll,
      netPnL,
      stopTriggered: 'STOP_LOSS',
      expectedValuePct: -3.73,
    };
  }

  if (prediction.recommended === 'SKIP' || prediction.lowConfidence) {
    riskFlags.push('Low statistical confidence');
    if (rounds.length < 15) riskFlags.push('Small sample size');
    return {
      action: 'SKIP',
      side: null,
      units: 0,
      amount: 0,
      reason: `No bet recommended: confidence (${prediction.confidence}%) is below threshold (${session.confidenceThreshold}%).`,
      riskFlags,
      currentBankroll,
      netPnL,
      stopTriggered: 'NONE',
      expectedValuePct: -3.73,
    };
  }

  const side = prediction.recommended;
  const edgeInfo = calculateHouseEdge(side, session.tiePayout);
  const estProb = prediction.probabilities[side] / 100;

  let units = 1;
  const strategy: BetStrategy = session.strategy;
  if (strategy === 'conservative') {
    units = prediction.confidence >= 72 ? 1.5 : 0.5;
  } else if (strategy === 'kelly-capped') {
    // Fractional Kelly (25%) using estimated probability, strictly capped at 2 units
    const b = side === 'TIE' ? session.tiePayout : 1;
    const rawKelly = (b * estProb - (1 - estProb)) / b;
    units = rawKelly <= 0 ? 0.5 : clamp(roundTo((rawKelly * 0.25 * currentBankroll) / session.baseUnit, 1), 0.5, 2);
  }

  const amount = roundTo(Math.min(currentBankroll, units * session.baseUnit), 2);

  if (side === 'TIE') {
    riskFlags.push('Very high house edge (~32.8%) on Tie bets');
  }

  const estimatedEv = roundTo((estProb * 1 - (1 - estProb - 0.075) * 1 - 0.075 * 0.5) * 100, 2);

  return {
    action: 'BET',
    side,
    units,
    amount,
    reason: `Model estimate leans ${side} (${prediction.probabilities[side]}%) at ${prediction.confidence}% confidence. Baseline house edge remains ${edgeInfo.houseEdgePct}%.`,
    riskFlags,
    currentBankroll,
    netPnL,
    stopTriggered: 'NONE',
    expectedValuePct: estimatedEv,
  };
}

/**
 * Computes standard Baccarat / Dragon Tiger "Big Road" column grid.
 * Ties attach as counts onto the latest Dragon/Tiger cell instead of creating new columns.
 */
export function buildBigRoad(rounds: GameRound[], maxRows = 6): {
  cells: BigRoadCell[];
  totalCols: number;
} {
  const cells: BigRoadCell[] = [];
  let col = -1;
  let row = 0;
  let lastSide: 'DRAGON' | 'TIGER' | null = null;
  let occupied = new Set<string>();

  for (const r of rounds) {
    if (r.outcome === 'TIE') {
      if (cells.length > 0) {
        cells[cells.length - 1].ties++;
      }
      continue;
    }

    if (lastSide === null) {
      col = 0;
      row = 0;
    } else if (r.outcome === lastSide) {
      const nextRow = row + 1;
      if (nextRow < maxRows && !occupied.has(`${col},${nextRow}`)) {
        row = nextRow;
      } else {
        col++;
      }
    } else {
      // Find first empty column starting from the column after where the previous streak started
      let targetCol = 0;
      while (occupied.has(`${targetCol},0`)) {
        targetCol++;
      }
      col = targetCol;
      row = 0;
    }

    lastSide = r.outcome;
    occupied.add(`${col},${row}`);
    cells.push({
      outcome: r.outcome,
      ties: 0,
      roundNumber: r.roundNumber,
      col,
      row,
    });
  }

  const totalCols = cells.length > 0 ? Math.max(...cells.map((c) => c.col)) + 1 : 0;
  return { cells, totalCols };
}

/**
 * Formats rounds into a properly escaped RFC 4180 CSV string for report downloads.
 */
export function formatRoundsCsv(rounds: GameRound[]): string {
  const escape = (val: string | number | undefined | null): string => {
    const str = val === undefined || val === null ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'round_number',
    'timestamp',
    'outcome',
    'source',
    'dragon_card',
    'tiger_card',
    'predicted',
    'confidence_pct',
    'prob_dragon',
    'prob_tiger',
    'prob_tie',
    'bet_side',
    'bet_amount',
    'bet_pnl',
    'note',
  ];

  const rows = rounds.map((r) => [
    r.roundNumber,
    r.timestamp,
    r.outcome,
    r.source,
    r.dragonCard ?? '',
    r.tigerCard ?? '',
    r.prediction?.recommended ?? '',
    r.prediction?.confidence ?? '',
    r.prediction?.probabilities.DRAGON ?? '',
    r.prediction?.probabilities.TIGER ?? '',
    r.prediction?.probabilities.TIE ?? '',
    r.betPlaced?.side ?? '',
    r.betPlaced?.amount ?? '',
    r.betPlaced?.payout ?? '',
    r.note ?? '',
  ]);

  return [headers.join(','), ...rows.map((row) => row.map(escape).join(','))].join('\n');
}

/**
 * Draws a single realistic Dragon Tiger round (rank 1..13) for the optional Live Table Simulator.
 */
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♦', '♣'];

export function simulateCardDeal(): {
  outcome: Outcome;
  dragonCard: string;
  tigerCard: string;
} {
  const dRankIdx = Math.floor(Math.random() * 13);
  const tRankIdx = Math.floor(Math.random() * 13);
  const dSuit = SUITS[Math.floor(Math.random() * 4)];
  const tSuit = SUITS[Math.floor(Math.random() * 4)];

  let outcome: Outcome = 'TIE';
  if (dRankIdx > tRankIdx) outcome = 'DRAGON';
  else if (tRankIdx > dRankIdx) outcome = 'TIGER';

  return {
    outcome,
    dragonCard: `${RANKS[dRankIdx]}${dSuit}`,
    tigerCard: `${RANKS[tRankIdx]}${tSuit}`,
  };
}
