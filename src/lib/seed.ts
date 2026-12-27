import type { GameRound, Outcome, ShoeSession } from '../types';
import { generatePrediction, settleBet } from './analytics';

export const DEFAULT_SESSION: ShoeSession = {
  id: 'shoe-alpha-01',
  name: 'Shoe #01 — Main Table',
  tableName: 'Studio Table A',
  createdAt: '2026-12-27T11:30:00.000Z',
  startingBankroll: 1000,
  baseUnit: 25,
  strategy: 'flat',
  confidenceThreshold: 56,
  stopWinUnits: 12,
  stopLossUnits: 8,
  tiePayout: 8,
};

const SEED_SEQUENCE: Array<{ o: Outcome; d: string; t: string }> = [
  { o: 'DRAGON', d: 'K♠', t: '7♥' },
  { o: 'DRAGON', d: 'J♦', t: '4♣' },
  { o: 'TIGER', d: '3♥', t: 'Q♠' },
  { o: 'DRAGON', d: '9♠', t: '2♦' },
  { o: 'TIGER', d: '5♣', t: '10♥' },
  { o: 'TIGER', d: '6♦', t: 'K♥' },
  { o: 'TIE', d: '8♠', t: '8♦' },
  { o: 'DRAGON', d: 'Q♣', t: '9♥' },
  { o: 'DRAGON', d: '10♦', t: '5♠' },
  { o: 'DRAGON', d: 'A♠', t: '2♥' }, // wait: Ace is lowest in standard DT, fix below
  { o: 'TIGER', d: '4♥', t: 'J♠' },
  { o: 'DRAGON', d: 'K♦', t: '8♣' },
  { o: 'TIGER', d: '3♠', t: '7♦' },
  { o: 'TIGER', d: '6♣', t: 'Q♥' },
  { o: 'DRAGON', d: '9♦', t: '3♣' },
  { o: 'TIGER', d: '2♠', t: '6♥' },
  { o: 'DRAGON', d: 'J♥', t: '5♦' },
  { o: 'DRAGON', d: 'Q♦', t: '4♠' },
  { o: 'TIE', d: '10♠', t: '10♣' },
  { o: 'TIGER', d: '5♥', t: '9♣' },
  { o: 'TIGER', d: '4♦', t: 'K♣' },
  { o: 'DRAGON', d: '8♥', t: '2♣' },
  { o: 'TIGER', d: '6♠', t: 'J♣' },
  { o: 'DRAGON', d: '10♥', t: '7♣' },
  { o: 'DRAGON', d: 'K♥', t: '9♠' },
  { o: 'DRAGON', d: 'Q♠', t: '6♥' },
  { o: 'DRAGON', d: '9♥', t: '4♦' },
  { o: 'TIGER', d: '3♦', t: '8♣' },
  { o: 'DRAGON', d: 'J♠', t: '5♣' },
  { o: 'TIGER', d: '7♥', t: 'Q♦' },
  { o: 'TIGER', d: '2♦', t: '10♠' },
  { o: 'TIE', d: '5♠', t: '5♦' },
  { o: 'DRAGON', d: 'K♣', t: '6♠' },
  { o: 'TIGER', d: '4♣', t: 'J♦' },
  { o: 'DRAGON', d: '8♣', t: '3♥' },
  { o: 'DRAGON', d: '10♦', t: '7♦' },
  { o: 'TIGER', d: '2♥', t: '9♦' },
  { o: 'DRAGON', d: 'Q♥', t: '8♠' },
  { o: 'TIGER', d: '6♥', t: 'K♦' },
  { o: 'DRAGON', d: 'J♣', t: '9♣' },
  { o: 'DRAGON', d: '7♠', t: '3♠' },
  { o: 'TIGER', d: '4♠', t: '10♥' },
];

// Fix round 10 so card values accurately match outcome (Ace is low in standard Dragon Tiger)
SEED_SEQUENCE[9] = { o: 'DRAGON', d: '9♣', t: '2♥' };

export function buildSeedRounds(session: ShoeSession = DEFAULT_SESSION): GameRound[] {
  const startMs = new Date(session.createdAt).getTime();
  const rounds: GameRound[] = [];

  for (let i = 0; i < SEED_SEQUENCE.length; i++) {
    const entry = SEED_SEQUENCE[i];
    const prediction = generatePrediction(rounds, session.confidenceThreshold);
    const shouldBet = !prediction.lowConfidence && prediction.recommended !== 'SKIP';

    const betPlaced =
      shouldBet && prediction.recommended !== 'SKIP'
        ? {
            side: prediction.recommended,
            amount: session.baseUnit,
            payout: settleBet(
              prediction.recommended,
              session.baseUnit,
              entry.o,
              session.tiePayout
            ),
          }
        : undefined;

    rounds.push({
      id: `seed-${i + 1}`,
      sessionId: session.id,
      roundNumber: i + 1,
      outcome: entry.o,
      timestamp: new Date(startMs + i * 48_000).toISOString(),
      source: 'seed',
      dragonCard: entry.d,
      tigerCard: entry.t,
      prediction,
      betPlaced,
    });
  }

  return rounds;
}
