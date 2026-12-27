import React from 'react';
import type { AccuracyStats, GameRound, OutcomeStats } from '../types';

interface DistributionChartProps {
  stats: OutcomeStats;
}

export const DistributionChart: React.FC<DistributionChartProps> = ({ stats }) => {
  const rows = [
    {
      label: 'Dragon',
      actual: stats.dragonPct,
      expected: stats.expectedDragonPct,
      count: stats.dragon,
      barColor: '#E04F5F',
    },
    {
      label: 'Tiger',
      actual: stats.tigerPct,
      expected: stats.expectedTigerPct,
      count: stats.tiger,
      barColor: '#E6A23C',
    },
    {
      label: 'Tie (Draw)',
      actual: stats.tiePct,
      expected: stats.expectedTiePct,
      count: stats.tie,
      barColor: '#2CA87F',
    },
  ];

  return (
    <div className="space-y-4">
      {rows.map((r) => {
        const diff = (r.actual - r.expected).toFixed(1);
        const diffLabel = Number(diff) > 0 ? `+${diff}%` : `${diff}%`;
        return (
          <div key={r.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="font-medium text-[#E8EEF5]">{r.label}</span>
                <span className="text-[#6E8299] font-mono tabular-nums">
                  {r.count} hits
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <span className="text-[#E8EEF5] font-semibold">{r.actual}%</span>
                <span className="text-[#6E8299]">vs {r.expected}% ({diffLabel})</span>
              </div>
            </div>
            <div className="relative h-3 rounded bg-[#0B1117] border border-[#223041] overflow-hidden">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(0, (r.actual / 65) * 100))}%`,
                  backgroundColor: r.barColor,
                }}
              />
              {/* Expected baseline marker */}
              <div
                aria-hidden="true"
                title={`Theoretical 8-deck baseline: ${r.expected}%`}
                className="absolute top-0 bottom-0 w-0.5 bg-[#E8EEF5]/80"
                style={{ left: `${Math.min(100, (r.expected / 65) * 100)}%` }}
              />
            </div>
          </div>
        );
      })}
      <p className="text-[11px] text-[#6E8299]">
        White vertical ticks mark theoretical 8-deck expectations (46.3% Dragon · 46.3% Tiger · 7.5% Tie).
      </p>
    </div>
  );
};

interface AccuracyLineChartProps {
  accuracy: AccuracyStats;
}

export const AccuracyLineChart: React.FC<AccuracyLineChartProps> = ({ accuracy }) => {
  const series = accuracy.rollingSeries;
  const width = 560;
  const height = 200;
  const pad = { top: 18, right: 20, bottom: 28, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  if (series.length < 2) {
    return (
      <div className="h-[200px] flex items-center justify-center text-sm text-[#6E8299] border border-dashed border-[#223041] rounded-lg">
        Log at least 2 actionable predictions to render the accuracy curve.
      </div>
    );
  }

  const minR = series[0].roundNumber;
  const maxR = Math.max(minR + 1, series[series.length - 1].roundNumber);

  const xPos = (roundNum: number) => pad.left + ((roundNum - minR) / (maxR - minR)) * plotW;
  const yPos = (pct: number) => pad.top + ((100 - Math.max(0, Math.min(100, pct))) / 100) * plotH;

  const linePath = series
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xPos(pt.roundNumber).toFixed(1)} ${yPos(pt.cumulativeHitRate).toFixed(1)}`)
    .join(' ');

  const baselineY = yPos(accuracy.baselineExpectedRate);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto"
      role="img"
      aria-label="Rolling prediction hit rate chart"
    >
      {[0, 25, 50, 75, 100].map((tick) => {
        const y = yPos(tick);
        return (
          <g key={tick}>
            <line
              x1={pad.left}
              y1={y}
              x2={width - pad.right}
              y2={y}
              stroke="#1E2B3A"
              strokeWidth={1}
            />
            <text
              x={pad.left - 8}
              y={y + 4}
              textAnchor="end"
              fill="#6E8299"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {tick}%
            </text>
          </g>
        );
      })}

      {/* 46.3% Theoretical Baseline */}
      <line
        x1={pad.left}
        y1={baselineY}
        x2={width - pad.right}
        y2={baselineY}
        stroke="#E6A23C"
        strokeWidth={1}
        strokeDasharray="4 4"
      />
      <text
        x={width - pad.right - 2}
        y={baselineY - 5}
        textAnchor="end"
        fill="#E6A23C"
        fontSize="10"
        fontFamily="JetBrains Mono, monospace"
      >
        Baseline {accuracy.baselineExpectedRate}%
      </text>

      {/* Cumulative accuracy line */}
      <path d={linePath} fill="none" stroke="#58A6FF" strokeWidth={2.2} strokeLinejoin="round" />

      {series.map((pt) => (
        <circle
          key={pt.roundNumber}
          cx={xPos(pt.roundNumber)}
          cy={yPos(pt.cumulativeHitRate)}
          r={2.8}
          fill={pt.correct ? '#2CA87F' : '#E04F5F'}
        >
          <title>
            Round #{pt.roundNumber}: {pt.cumulativeHitRate}% ({pt.correct ? 'Hit' : 'Miss'})
          </title>
        </circle>
      ))}

      <text
        x={pad.left}
        y={height - 8}
        fill="#6E8299"
        fontSize="10"
        fontFamily="JetBrains Mono, monospace"
      >
        Round #{minR}
      </text>
      <text
        x={width - pad.right}
        y={height - 8}
        textAnchor="end"
        fill="#6E8299"
        fontSize="10"
        fontFamily="JetBrains Mono, monospace"
      >
        Round #{maxR}
      </text>
    </svg>
  );
};

interface BankrollEquityChartProps {
  startingBankroll: number;
  rounds: GameRound[];
}

export const BankrollEquityChart: React.FC<BankrollEquityChartProps> = ({
  startingBankroll,
  rounds,
}) => {
  const points = [{ idx: 0, balance: startingBankroll }];
  let running = startingBankroll;
  for (const r of rounds) {
    if (r.betPlaced) {
      running += r.betPlaced.payout;
      points.push({ idx: r.roundNumber, balance: Math.round(running * 100) / 100 });
    }
  }

  const width = 560;
  const height = 200;
  const pad = { top: 18, right: 20, bottom: 28, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  if (points.length < 2) {
    return (
      <div className="h-[200px] flex items-center justify-center text-sm text-[#6E8299] border border-dashed border-[#223041] rounded-lg">
        No settled wagers yet. Place or simulate tracked units to view the equity curve.
      </div>
    );
  }

  const values = points.map((p) => p.balance);
  const rawMin = Math.min(...values, startingBankroll);
  const rawMax = Math.max(...values, startingBankroll);
  const margin = Math.max(25, (rawMax - rawMin) * 0.15);
  const minVal = rawMin - margin;
  const maxVal = rawMax + margin;

  const xPos = (i: number) => pad.left + (i / (points.length - 1)) * plotW;
  const yPos = (val: number) => pad.top + ((maxVal - val) / (maxVal - minVal)) * plotH;

  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(p.balance).toFixed(1)}`)
    .join(' ');
  const area = `${path} L ${xPos(points.length - 1).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${xPos(0).toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

  const lastBalance = points[points.length - 1].balance;
  const strokeColor = lastBalance >= startingBankroll ? '#2CA87F' : '#E04F5F';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto"
      role="img"
      aria-label="Bankroll equity curve chart"
    >
      {[0, 0.5, 1].map((t) => {
        const val = minVal + (maxVal - minVal) * t;
        const y = yPos(val);
        return (
          <g key={t}>
            <line
              x1={pad.left}
              y1={y}
              x2={width - pad.right}
              y2={y}
              stroke="#1E2B3A"
              strokeWidth={1}
            />
            <text
              x={pad.left - 8}
              y={y + 4}
              textAnchor="end"
              fill="#6E8299"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              ${val.toFixed(0)}
            </text>
          </g>
        );
      })}

      {/* Starting Bankroll line */}
      <line
        x1={pad.left}
        y1={yPos(startingBankroll)}
        x2={width - pad.right}
        y2={yPos(startingBankroll)}
        stroke="#6E8299"
        strokeWidth={1}
        strokeDasharray="3 3"
      />

      <path d={area} fill={strokeColor} fillOpacity={0.12} />
      <path d={path} fill="none" stroke={strokeColor} strokeWidth={2.2} strokeLinejoin="round" />

      <text
        x={pad.left}
        y={height - 8}
        fill="#6E8299"
        fontSize="10"
        fontFamily="JetBrains Mono, monospace"
      >
        Start (${startingBankroll})
      </text>
      <text
        x={width - pad.right}
        y={height - 8}
        textAnchor="end"
        fill="#6E8299"
        fontSize="10"
        fontFamily="JetBrains Mono, monospace"
      >
        {points.length - 1} settled bets · ${lastBalance.toFixed(0)}
      </text>
    </svg>
  );
};
