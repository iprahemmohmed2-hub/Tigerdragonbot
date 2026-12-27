import React, { useState } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import type { BetAdvice, BetStrategy, GameRound, Outcome, PredictionSnapshot, ShoeSession } from '../types';
import { calculateHouseEdge } from '../lib/analytics';

interface BankrollViewProps {
  session: ShoeSession;
  rounds: GameRound[];
  prediction: PredictionSnapshot;
  advice: BetAdvice;
  onUpdateSession: (patch: Partial<ShoeSession>) => void;
}

export const BankrollView: React.FC<BankrollViewProps> = ({
  session,
  rounds,
  prediction,
  advice,
  onUpdateSession,
}) => {
  const [calcSide, setCalcSide] = useState<Outcome>('DRAGON');
  const [calcStake, setCalcStake] = useState(session.baseUnit);

  const edge = calculateHouseEdge(calcSide, session.tiePayout);
  const settledBets = rounds.filter((r) => Boolean(r.betPlaced)).slice().reverse();

  return (
    <div className="space-y-6">
      {/* Live Recommendation Banner */}
      <section className="rounded-xl border border-[#223041] bg-[#111923] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-[#6E8299]">
            {advice.action === 'SKIP' ? (
              <AlertTriangle className="w-4 h-4 text-[#E6A23C]" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#2CA87F]" />
            )}
            <span>Smart Betting Assistant · Strategy: {session.strategy}</span>
          </div>
          <h2 className="text-2xl font-display font-semibold text-[#E8EEF5]">
            {advice.action === 'SKIP'
              ? 'Recommendation: Skip This Round ($0.00)'
              : `Suggested: ${advice.side} · $${advice.amount.toFixed(2)} (${advice.units} unit${advice.units === 1 ? '' : 's'})`}
          </h2>
          <p className="text-xs text-[#9FB0C3] max-w-2xl">{advice.reason}</p>
        </div>

        <div className="grid grid-cols-2 gap-6 shrink-0 border-t md:border-t-0 md:border-l border-[#223041] pt-4 md:pt-0 md:pl-6 font-mono tabular-nums">
          <div>
            <p className="text-[11px] text-[#6E8299]">Bankroll</p>
            <p className="text-xl font-semibold text-[#E8EEF5]">
              ${advice.currentBankroll.toFixed(2)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#6E8299]">Session P&amp;L</p>
            <p
              className={`text-xl font-semibold ${
                advice.netPnL > 0
                  ? 'text-[#52CFA5]'
                  : advice.netPnL < 0
                  ? 'text-[#F17A87]'
                  : 'text-[#E8EEF5]'
              }`}
            >
              {advice.netPnL >= 0 ? '+' : ''}${advice.netPnL.toFixed(2)}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Session Risk & Sizing Controls */}
        <section className="lg:col-span-6 rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#E8EEF5]">Sizing &amp; Guardrail Settings</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="start-bankroll" className="block text-xs text-[#9FB0C3] mb-1">
                Starting Bankroll ($)
              </label>
              <input
                id="start-bankroll"
                type="number"
                min={50}
                step={50}
                value={session.startingBankroll}
                onChange={(e) =>
                  onUpdateSession({ startingBankroll: Math.max(50, Number(e.target.value) || 0) })
                }
                className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-sm font-mono tabular-nums text-[#E8EEF5]"
              />
            </div>

            <div>
              <label htmlFor="base-unit" className="block text-xs text-[#9FB0C3] mb-1">
                Base Unit ($)
              </label>
              <input
                id="base-unit"
                type="number"
                min={1}
                step={5}
                value={session.baseUnit}
                onChange={(e) =>
                  onUpdateSession({ baseUnit: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-sm font-mono tabular-nums text-[#E8EEF5]"
              />
            </div>

            <div>
              <label htmlFor="bet-strategy" className="block text-xs text-[#9FB0C3] mb-1">
                Unit Sizing Strategy
              </label>
              <select
                id="bet-strategy"
                value={session.strategy}
                onChange={(e) => onUpdateSession({ strategy: e.target.value as BetStrategy })}
                className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-sm text-[#E8EEF5]"
              >
                <option value="flat">Flat (1.0 unit per signal)</option>
                <option value="conservative">Conservative (0.5–1.5 units)</option>
                <option value="kelly-capped">Fractional Kelly (capped 2u)</option>
              </select>
            </div>

            <div>
              <label htmlFor="tie-payout" className="block text-xs text-[#9FB0C3] mb-1">
                Tie Payout Ratio
              </label>
              <select
                id="tie-payout"
                value={session.tiePayout}
                onChange={(e) => onUpdateSession({ tiePayout: Number(e.target.value) })}
                className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-sm font-mono text-[#E8EEF5]"
              >
                <option value={8}>8 : 1 (Standard)</option>
                <option value={9}>9 : 1</option>
                <option value={11}>11 : 1</option>
              </select>
            </div>

            <div>
              <label htmlFor="stop-win" className="block text-xs text-[#9FB0C3] mb-1">
                Stop-Win Target (units)
              </label>
              <input
                id="stop-win"
                type="number"
                min={0}
                value={session.stopWinUnits}
                onChange={(e) =>
                  onUpdateSession({ stopWinUnits: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-sm font-mono tabular-nums text-[#E8EEF5]"
              />
            </div>

            <div>
              <label htmlFor="stop-loss" className="block text-xs text-[#9FB0C3] mb-1">
                Stop-Loss Limit (units)
              </label>
              <input
                id="stop-loss"
                type="number"
                min={0}
                value={session.stopLossUnits}
                onChange={(e) =>
                  onUpdateSession({ stopLossUnits: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-sm font-mono tabular-nums text-[#E8EEF5]"
              />
            </div>
          </div>

          <div className="pt-2 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="conf-threshold" className="text-[#9FB0C3]">
                Minimum Confidence Threshold (Skip below)
              </label>
              <span className="font-mono tabular-nums text-[#E8EEF5] font-semibold">
                {session.confidenceThreshold}%
              </span>
            </div>
            <input
              id="conf-threshold"
              type="range"
              min={45}
              max={80}
              step={1}
              value={session.confidenceThreshold}
              onChange={(e) =>
                onUpdateSession({ confidenceThreshold: Number(e.target.value) })
              }
              className="w-full accent-[#58A6FF]"
            />
            <p className="text-[11px] text-[#6E8299]">
              Current prediction confidence is {prediction.confidence}%. Higher thresholds skip more uncertain rounds.
            </p>
          </div>
        </section>

        {/* Theoretical Probability & House Edge Calculator */}
        <section className="lg:col-span-6 rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#E8EEF5]">Probability &amp; House Edge Calculator</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="calc-side" className="block text-xs text-[#9FB0C3] mb-1">
                Wager Side
              </label>
              <select
                id="calc-side"
                value={calcSide}
                onChange={(e) => setCalcSide(e.target.value as Outcome)}
                className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-sm text-[#E8EEF5]"
              >
                <option value="DRAGON">Dragon (1:1, half back on Tie)</option>
                <option value="TIGER">Tiger (1:1, half back on Tie)</option>
                <option value="TIE">Tie ({session.tiePayout}:1)</option>
              </select>
            </div>
            <div>
              <label htmlFor="calc-stake" className="block text-xs text-[#9FB0C3] mb-1">
                Wager Stake ($)
              </label>
              <input
                id="calc-stake"
                type="number"
                min={1}
                value={calcStake}
                onChange={(e) => setCalcStake(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-sm font-mono tabular-nums text-[#E8EEF5]"
              />
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-4 pt-3 border-t border-[#223041] font-mono tabular-nums text-sm">
            <div>
              <dt className="text-xs font-sans text-[#6E8299]">Win Probability</dt>
              <dd className="text-lg font-semibold text-[#E8EEF5] mt-0.5">{edge.winProb}%</dd>
            </div>
            <div>
              <dt className="text-xs font-sans text-[#6E8299]">House Edge</dt>
              <dd className="text-lg font-semibold text-[#F17A87] mt-0.5">{edge.houseEdgePct}%</dd>
            </div>
            <div>
              <dt className="text-xs font-sans text-[#6E8299]">Expected Value / Bet</dt>
              <dd className="text-lg font-semibold text-[#E8EEF5] mt-0.5">
                ${(calcStake * edge.evPerUnit).toFixed(2)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-sans text-[#6E8299]">Expected Loss / 100 Hands</dt>
              <dd className="text-lg font-semibold text-[#F0BA63] mt-0.5">
                ${(calcStake * edge.evPerUnit * 100).toFixed(2)}
              </dd>
            </div>
          </dl>

          <p className="text-[11px] text-[#6E8299] leading-relaxed">
            No statistical betting system eliminates the mathematical house edge over long horizons. Use stop-loss and flat sizing solely to manage session variance.
          </p>
        </section>
      </div>

      {/* Settled Bet Ledger */}
      <section className="rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-4">
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-semibold text-[#E8EEF5]">Tracked Wager Ledger</h3>
          <span className="text-xs font-mono tabular-nums text-[#6E8299]">
            {settledBets.length} settled bets
          </span>
        </div>

        {settledBets.length === 0 ? (
          <p className="text-xs text-[#6E8299] py-4">
            No bets recorded yet. Enable &ldquo;Auto-record suggested stake on log&rdquo; in Overview to populate this ledger.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[#223041] text-[#6E8299]">
                  <th className="py-2 text-left font-medium">Round</th>
                  <th className="py-2 text-left font-medium">Side</th>
                  <th className="py-2 text-left font-medium">Actual</th>
                  <th className="py-2 text-right font-medium">Stake</th>
                  <th className="py-2 text-right font-medium">Net P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223041]">
                {settledBets.slice(0, 25).map((r) => (
                  <tr key={r.id} className="hover:bg-[#16202C]/60">
                    <td className="py-2.5 text-[#E8EEF5]">#{r.roundNumber}</td>
                    <td className="py-2.5 text-[#E8EEF5]">{r.betPlaced?.side}</td>
                    <td className="py-2.5 text-[#9FB0C3]">{r.outcome}</td>
                    <td className="py-2.5 text-right text-[#E8EEF5]">
                      ${r.betPlaced?.amount.toFixed(2)}
                    </td>
                    <td
                      className={`py-2.5 text-right font-semibold ${
                        (r.betPlaced?.payout ?? 0) > 0
                          ? 'text-[#52CFA5]'
                          : 'text-[#F17A87]'
                      }`}
                    >
                      {(r.betPlaced?.payout ?? 0) >= 0 ? '+' : ''}$
                      {(r.betPlaced?.payout ?? 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
