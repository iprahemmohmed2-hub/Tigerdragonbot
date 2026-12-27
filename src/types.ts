export type Outcome = 'DRAGON' | 'TIGER' | 'TIE';

export type RoundSource = 'manual' | 'screen-ai' | 'simulator' | 'import' | 'seed';

export interface PredictionSnapshot {
  recommended: Outcome | 'SKIP';
  probabilities: Record<Outcome, number>;
  confidence: number; // 0 to 100
  lowConfidence: boolean;
  reasons: string[];
  modelLabel: string;
}

export interface GameRound {
  id: string;
  sessionId: string;
  roundNumber: number;
  outcome: Outcome;
  timestamp: string; // ISO string
  source: RoundSource;
  dragonCard?: string;
  tigerCard?: string;
  recognitionConfidence?: number;
  prediction?: PredictionSnapshot;
  betPlaced?: {
    side: Outcome;
    amount: number;
    payout: number; // net profit/loss
  };
  note?: string;
}

export interface ShoeSession {
  id: string;
  name: string;
  tableName: string;
  createdAt: string;
  startingBankroll: number;
  baseUnit: number;
  strategy: BetStrategy;
  confidenceThreshold: number; // min confidence % before recommending a bet
  stopWinUnits: number;
  stopLossUnits: number;
  tiePayout: number; // usually 8 (8:1)
}

export type BetStrategy = 'flat' | 'conservative' | 'kelly-capped';

export interface AppSettings {
  autoPredict: boolean;
  scanIntervalMs: number;
  tiePayout: number;
  confidenceThreshold: number;
  showWarnings: boolean;
  autoLogSimulator: boolean;
}

export interface OutcomeStats {
  total: number;
  dragon: number;
  tiger: number;
  tie: number;
  dragonPct: number;
  tigerPct: number;
  tiePct: number;
  expectedDragonPct: number;
  expectedTigerPct: number;
  expectedTiePct: number;
  currentStreak: {
    outcome: Outcome | null;
    length: number;
  };
  longestStreaks: Record<Outcome, number>;
  alternationRate: number; // % of non-tie transitions that flip D<->T
  shannonEntropy: number; // bits (max log2(3) ~= 1.585)
  normalizedEntropy: number; // 0..1
  chiSquare: number;
  chiSquarePApprox: number; // rough p-value for df=2
  isStatisticallyRandom: boolean;
  transitionMatrix: Record<Outcome, Record<Outcome, number>>;
}

export interface AccuracyStats {
  totalGraded: number;
  actionableCount: number;
  abstainedCount: number;
  hits: number;
  misses: number;
  tiesOnMainBet: number; // half-loss on Dragon/Tiger main bets
  hitRate: number; // hits / actionableCount * 100
  brierScore: number; // lower is better (0..2)
  recentWindowHitRate: number; // last 15 actionable
  baselineExpectedRate: number; // ~46.27%
  rollingSeries: Array<{
    roundNumber: number;
    cumulativeHitRate: number;
    brierRunning: number;
    correct: boolean;
  }>;
}

export interface BetAdvice {
  action: 'SKIP' | 'BET';
  side: Outcome | null;
  units: number;
  amount: number;
  reason: string;
  riskFlags: string[];
  currentBankroll: number;
  netPnL: number;
  stopTriggered: 'NONE' | 'STOP_WIN' | 'STOP_LOSS';
  expectedValuePct: number;
}

export interface BigRoadCell {
  outcome: 'DRAGON' | 'TIGER';
  ties: number;
  roundNumber: number;
  col: number;
  row: number;
}

export interface AIAnalysisReport {
  summary: string;
  patternAssessment: string;
  confidenceAdjustment: number; // -15 to +10
  recommendedAction: 'SKIP' | 'OBSERVE' | 'LIGHT_UNIT';
  lean: Outcome | 'NONE';
  keyObservations: string[];
  riskWarning: string;
  generatedAt: string;
  model: string;
}

export interface RecognitionResult {
  detected: boolean;
  outcome: Outcome | null;
  dragonCard: string | null;
  tigerCard: string | null;
  confidence: number; // 0..100
  notes: string;
}

export type ActiveView =
  | 'overview'
  | 'monitor'
  | 'analytics'
  | 'bankroll'
  | 'history'
  | 'android';
