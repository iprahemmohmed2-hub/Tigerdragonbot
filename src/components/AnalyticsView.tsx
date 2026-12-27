import React from 'react';
import { Download, Printer } from 'lucide-react';
import type { AccuracyStats, GameRound, Outcome, OutcomeStats, ShoeSession } from '../types';
import { formatRoundsCsv } from '../lib/analytics';
import { downloadTextFile } from '../lib/storage';
import { AccuracyLineChart, BankrollEquityChart, DistributionChart } from './Charts';

interface AnalyticsViewProps {
  session: ShoeSession;
  rounds: GameRound[];
  stats: OutcomeStats;
  accuracy: AccuracyStats;
}

const MATRIX_ORDER: Outcome[] = ['DRAGON', 'TIGER', 'TIE'];

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  session,
  rounds,
  stats,
  accuracy,
}) => {
  const handleExportCsv = () => {
    const csv = formatRoundsCsv(rounds);
    downloadTextFile(`${session.id}-report.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      session,
      stats,
      accuracy,
      rounds,
    };
    downloadTextFile(
      `${session.id}-analytics.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  // Segment breakdown (chunks of 20 rounds)
  const segments: Array<{ label: string; d: number; t: number; x: number; total: number }> = [];
  for (let i = 0; i < rounds.length; i += 20) {
    const slice = rounds.slice(i, i + 20);
    segments.push({
      label: `#${i + 1}–${i + slice.length}`,
      d: slice.filter((r) => r.outcome === 'DRAGON').length,
      t: slice.filter((r) => r.outcome === 'TIGER').length,
      x: slice.filter((r) => r.outcome === 'TIE').length,
      total: slice.length,
    });
  }

  return (
    <div className="space-y-6">
      {/* Report Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#E8EEF5]">Analytics &amp; Diagnostics</h2>
          <p className="text-xs text-[#6E8299] mt-0.5">
            {session.name} · {stats.total} rounds · Brier score {accuracy.brierScore}
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rounds.length === 0}
            className="flex items-center gap-1.5 rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] disabled:opacity-40 px-3 py-2 text-xs font-medium text-[#E8EEF5] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={rounds.length === 0}
            className="flex items-center gap-1.5 rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] disabled:opacity-40 px-3 py-2 text-xs font-medium text-[#E8EEF5] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] px-3 py-2 text-xs font-medium text-[#E8EEF5] transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-4">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[#E8EEF5]">Outcome Distribution vs Baseline</h3>
            <span className="text-[11px] font-mono tabular-nums text-[#6E8299]">n = {stats.total}</span>
          </div>
          <DistributionChart stats={stats} />
        </section>

        <section className="rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-4">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[#E8EEF5]">Statistical Randomness Tests</h3>
            <span
              className={`text-xs font-medium ${
                stats.isStatisticallyRandom ? 'text-[#F0BA63]' : 'text-[#58A6FF]'
              }`}
            >
              {stats.isStatisticallyRandom ? 'Consistent with random' : 'Deviation detected'}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-y-4 gap-x-6 text-sm pt-1">
            <div>
              <dt className="text-xs text-[#6E8299]">Chi-Square (df=2)</dt>
              <dd className="font-mono tabular-nums font-semibold text-[#E8EEF5] mt-0.5">
                {stats.chiSquare} <span className="text-xs font-normal text-[#6E8299]">(p={stats.chiSquarePApprox})</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6E8299]">Shannon Entropy</dt>
              <dd className="font-mono tabular-nums font-semibold text-[#E8EEF5] mt-0.5">
                {stats.shannonEntropy} bits <span className="text-xs font-normal text-[#6E8299]">({Math.round(stats.normalizedEntropy * 100)}%)</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6E8299]">Alternation (Chop) Rate</dt>
              <dd className="font-mono tabular-nums font-semibold text-[#E8EEF5] mt-0.5">
                {stats.alternationRate}%
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6E8299]">Longest Streaks</dt>
              <dd className="font-mono tabular-nums font-semibold text-[#E8EEF5] mt-0.5">
                D {stats.longestStreaks.DRAGON} · T {stats.longestStreaks.TIGER} · X {stats.longestStreaks.TIE}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6E8299]">Brier Calibration Score</dt>
              <dd className="font-mono tabular-nums font-semibold text-[#E8EEF5] mt-0.5">
                {accuracy.brierScore} <span className="text-xs font-normal text-[#6E8299]">(lower is better)</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6E8299]">Last 15 Pick Accuracy</dt>
              <dd className="font-mono tabular-nums font-semibold text-[#E8EEF5] mt-0.5">
                {accuracy.actionableCount > 0 ? `${accuracy.recentWindowHitRate}%` : '—'}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-3">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[#E8EEF5]">Rolling Prediction Accuracy</h3>
            <span className="text-[11px] font-mono tabular-nums text-[#6E8299]">
              {accuracy.hits} hits / {accuracy.actionableCount} picks
            </span>
          </div>
          <AccuracyLineChart accuracy={accuracy} />
        </section>

        <section className="rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-3">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[#E8EEF5]">Bankroll Equity Curve</h3>
            <span className="text-[11px] font-mono tabular-nums text-[#6E8299]">
              Base unit ${session.baseUnit}
            </span>
          </div>
          <BankrollEquityChart startingBankroll={session.startingBankroll} rounds={rounds} />
        </section>
      </div>

      {/* Transition Matrix & Segment Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#E8EEF5]">1st-Order Markov Transition Matrix</h3>
            <p className="text-xs text-[#6E8299] mt-0.5">
              Frequency of each next outcome given the immediately preceding outcome.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[#223041] text-[#6E8299]">
                  <th className="py-2 text-left font-medium">From \ To</th>
                  <th className="py-2 text-right font-medium text-[#F17A87]">Dragon</th>
                  <th className="py-2 text-right font-medium text-[#F0BA63]">Tiger</th>
                  <th className="py-2 text-right font-medium text-[#52CFA5]">Tie</th>
                  <th className="py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223041]">
                {MATRIX_ORDER.map((from) => {
                  const row = stats.transitionMatrix[from];
                  const rowSum = row.DRAGON + row.TIGER + row.TIE;
                  return (
                    <tr key={from} className="hover:bg-[#16202C]/60">
                      <td className="py-2.5 text-left font-semibold text-[#E8EEF5]">{from}</td>
                      {MATRIX_ORDER.map((to) => {
                        const count = row[to];
                        const pct = rowSum > 0 ? Math.round((count / rowSum) * 100) : 0;
                        return (
                          <td key={to} className="py-2.5 text-right text-[#E8EEF5]">
                            {count} <span className="text-[#6E8299]">({pct}%)</span>
                          </td>
                        );
                      })}
                      <td className="py-2.5 text-right text-[#9FB0C3]">{rowSum}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-6 rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#E8EEF5]">Shoe Segment Breakdown</h3>
            <p className="text-xs text-[#6E8299] mt-0.5">
              Outcome counts grouped in 20-round blocks to visualize variance drift.
            </p>
          </div>
          {segments.length === 0 ? (
            <p className="text-xs text-[#6E8299]">No rounds logged yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-[#223041] text-[#6E8299]">
                    <th className="py-2 text-left font-medium">Rounds</th>
                    <th className="py-2 text-right font-medium text-[#F17A87]">Dragon</th>
                    <th className="py-2 text-right font-medium text-[#F0BA63]">Tiger</th>
                    <th className="py-2 text-right font-medium text-[#52CFA5]">Tie</th>
                    <th className="py-2 text-right font-medium">Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#223041]">
                  {segments.map((seg) => (
                    <tr key={seg.label} className="hover:bg-[#16202C]/60">
                      <td className="py-2.5 text-left text-[#E8EEF5]">{seg.label}</td>
                      <td className="py-2.5 text-right text-[#E8EEF5]">{seg.d}</td>
                      <td className="py-2.5 text-right text-[#E8EEF5]">{seg.t}</td>
                      <td className="py-2.5 text-right text-[#E8EEF5]">{seg.x}</td>
                      <td className="py-2.5 text-right text-[#9FB0C3]">{seg.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
