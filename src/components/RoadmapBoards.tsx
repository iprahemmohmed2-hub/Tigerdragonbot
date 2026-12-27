import React, { useMemo } from 'react';
import type { GameRound, Outcome } from '../types';
import { buildBigRoad } from '../lib/analytics';

interface RoadmapBoardsProps {
  rounds: GameRound[];
}

function outcomeStyle(outcome: Outcome): { bg: string; border: string; text: string; short: string; label: string } {
  if (outcome === 'DRAGON') {
    return {
      bg: 'bg-[#E04F5F]/15',
      border: 'border-[#E04F5F]/60',
      text: 'text-[#F17A87]',
      short: 'D',
      label: 'Dragon',
    };
  }
  if (outcome === 'TIGER') {
    return {
      bg: 'bg-[#E6A23C]/15',
      border: 'border-[#E6A23C]/60',
      text: 'text-[#F0BA63]',
      short: 'T',
      label: 'Tiger',
    };
  }
  return {
    bg: 'bg-[#2CA87F]/18',
    border: 'border-[#2CA87F]/70',
    text: 'text-[#52CFA5]',
    short: 'X',
    label: 'Tie',
  };
}

export const RoadmapBoards: React.FC<RoadmapBoardsProps> = ({ rounds }) => {
  const bigRoad = useMemo(() => buildBigRoad(rounds, 6), [rounds]);
  const bigRoadCols = Math.max(18, bigRoad.totalCols + 1);
  const beadCols = Math.max(15, Math.ceil(Math.max(rounds.length, 1) / 6) + 1);

  const bigRoadMap = useMemo(() => {
    const map = new Map<string, (typeof bigRoad.cells)[number]>();
    for (const c of bigRoad.cells) {
      map.set(`${c.col},${c.row}`, c);
    }
    return map;
  }, [bigRoad.cells]);

  if (rounds.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-[#9FB0C3]">
        No rounds recorded in this shoe yet. Log Dragon, Tiger, or Tie to populate the Bead Plate and Big Road.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Big Road */}
      <div className="xl:col-span-7 min-w-0">
        <div className="flex items-baseline justify-between mb-3">
          <h3 className="text-sm font-semibold text-[#E8EEF5]">Big Road</h3>
          <div className="flex items-center gap-3 text-xs text-[#6E8299]">
            <span>Streak columns</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Ties marked with count</span>
          </div>
        </div>
        <div className="overflow-x-auto border border-[#223041] rounded-lg bg-[#0B1117]">
          <div
            className="grid gap-px bg-[#1B2736] min-w-max"
            style={{
              gridTemplateColumns: `repeat(${bigRoadCols}, 28px)`,
              gridTemplateRows: 'repeat(6, 28px)',
            }}
            role="grid"
            aria-label="Big Road scorecard"
          >
            {Array.from({ length: 6 * bigRoadCols }).map((_, idx) => {
              const r = Math.floor(idx / bigRoadCols);
              const c = idx % bigRoadCols;
              const cell = bigRoadMap.get(`${c},${r}`);
              return (
                <div
                  key={`${c}-${r}`}
                  className="bg-[#0E151D] flex items-center justify-center relative"
                  title={
                    cell
                      ? `Round #${cell.roundNumber}: ${cell.outcome}${cell.ties > 0 ? ` (+${cell.ties} tie${cell.ties > 1 ? 's' : ''})` : ''}`
                      : undefined
                  }
                >
                  {cell && (
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center text-[9px] font-mono font-bold tabular-nums ${
                        cell.outcome === 'DRAGON'
                          ? 'border-[#E04F5F] text-[#F17A87]'
                          : 'border-[#E6A23C] text-[#F0BA63]'
                      }`}
                    >
                      {cell.ties > 0 ? (
                        <span
                          className="text-[#52CFA5]"
                          aria-label={`${cell.ties} ${cell.ties === 1 ? 'tie' : 'ties'}`}
                        >
                          {cell.ties}
                        </span>
                      ) : (
                        <span className="sr-only">{cell.outcome === 'DRAGON' ? 'D' : 'T'}</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bead Plate */}
      <div className="xl:col-span-5 min-w-0">
        <div className="flex items-baseline justify-between mb-3">
          <h3 className="text-sm font-semibold text-[#E8EEF5]">Bead Plate</h3>
          <div className="flex items-center gap-3 text-xs text-[#6E8299]">
            <span className="tabular-nums">Last {rounds.length} rounds</span>
            <span aria-hidden="true">·</span>
            <span>D / T / X</span>
          </div>
        </div>
        <div className="overflow-x-auto border border-[#223041] rounded-lg bg-[#0B1117]">
          <div
            className="grid gap-px bg-[#1B2736] min-w-max"
            style={{
              gridTemplateColumns: `repeat(${beadCols}, 28px)`,
              gridTemplateRows: 'repeat(6, 28px)',
            }}
            role="grid"
            aria-label="Bead Plate scorecard"
          >
            {Array.from({ length: 6 * beadCols }).map((_, idx) => {
              const r = Math.floor(idx / beadCols);
              const c = idx % beadCols;
              const roundIndex = c * 6 + r;
              const item = rounds[roundIndex];
              const style = item ? outcomeStyle(item.outcome) : null;
              return (
                <div
                  key={`b-${c}-${r}`}
                  className="bg-[#0E151D] flex items-center justify-center"
                  title={
                    item
                      ? `Round #${item.roundNumber}: ${style?.label}${item.dragonCard ? ` (${item.dragonCard} vs ${item.tigerCard ?? '?'})` : ''}`
                      : undefined
                  }
                >
                  {style && item && (
                    <span
                      className={`w-[22px] h-[22px] rounded-full border flex items-center justify-center text-[10px] font-mono font-semibold ${style.bg} ${style.border} ${style.text}`}
                    >
                      {style.short}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
