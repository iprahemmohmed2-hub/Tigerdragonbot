import React, { useMemo, useRef, useState } from 'react';
import { Download, Plus, Search, Trash2, Upload } from 'lucide-react';
import type { GameRound, Outcome, ShoeSession } from '../types';
import { formatRoundsCsv } from '../lib/analytics';
import { downloadTextFile } from '../lib/storage';

interface HistoryViewProps {
  sessions: ShoeSession[];
  activeSessionId: string;
  rounds: GameRound[];
  onSelectSession: (id: string) => void;
  onCreateSession: (name: string) => void;
  onDeleteRound: (id: string) => void;
  onClearSession: () => void;
  onImportOutcomes: (outcomes: Outcome[]) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  sessions,
  activeSessionId,
  rounds,
  onSelectSession,
  onCreateSession,
  onDeleteRound,
  onClearSession,
  onImportOutcomes,
}) => {
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | Outcome>('ALL');
  const [search, setSearch] = useState('');
  const [newShoeName, setNewShoeName] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rounds
      .filter((r) => {
        if (outcomeFilter !== 'ALL' && r.outcome !== outcomeFilter) return false;
        if (!q) return true;
        return (
          r.outcome.toLowerCase().includes(q) ||
          (r.dragonCard ?? '').toLowerCase().includes(q) ||
          (r.tigerCard ?? '').toLowerCase().includes(q) ||
          r.source.toLowerCase().includes(q) ||
          String(r.roundNumber).includes(q)
        );
      })
      .slice()
      .reverse();
  }, [rounds, outcomeFilter, search]);

  const handleCreateShoe = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newShoeName.trim();
    if (!trimmed) return;
    onCreateSession(trimmed);
    setNewShoeName('');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const tokens = text
          .toUpperCase()
          .split(/[\s,;\n\r]+/)
          .map((t) => t.trim())
          .filter(Boolean);
        const mapped: Outcome[] = [];
        for (const tok of tokens) {
          if (tok === 'D' || tok === 'DRAGON') mapped.push('DRAGON');
          else if (tok === 'T' || tok === 'TIGER') mapped.push('TIGER');
          else if (tok === 'X' || tok === 'TIE' || tok === 'DRAW') mapped.push('TIE');
        }
        if (mapped.length === 0) {
          setImportError('No DRAGON, TIGER, TIE, D, T, or X values found in file.');
          return;
        }
        onImportOutcomes(mapped);
      } catch {
        setImportError('Failed to parse imported file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Session Management Bar */}
      <section className="rounded-xl border border-[#223041] bg-[#111923] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="session-select" className="text-xs text-[#6E8299]">
            Active shoe
          </label>
          <select
            id="session-select"
            value={activeSessionId}
            onChange={(e) => onSelectSession(e.target.value)}
            className="rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-xs text-[#E8EEF5]"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleCreateShoe} className="flex items-center gap-2">
          <input
            type="text"
            aria-label="New shoe name"
            value={newShoeName}
            onChange={(e) => setNewShoeName(e.target.value)}
            placeholder="New shoe name…"
            className="rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-xs text-[#E8EEF5] placeholder:text-[#4F6175] w-44"
          />
          <button
            type="submit"
            disabled={!newShoeName.trim()}
            className="flex items-center gap-1.5 rounded-md bg-[#E8EEF5] text-[#0B1117] disabled:opacity-40 px-3 py-2 text-xs font-semibold hover:bg-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Shoe
          </button>
        </form>
      </section>

      {/* Filters & Import/Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111923] border border-[#223041]">
            {(['ALL', 'DRAGON', 'TIGER', 'TIE'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setOutcomeFilter(f)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  outcomeFilter === f
                    ? 'bg-[#1F2D3D] text-[#E8EEF5]'
                    : 'text-[#9FB0C3] hover:text-[#E8EEF5]'
                }`}
              >
                {f === 'ALL' ? 'All' : f === 'DRAGON' ? 'Dragon' : f === 'TIGER' ? 'Tiger' : 'Tie'}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6E8299] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search history"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search round, card, source…"
              className="rounded-md border border-[#223041] bg-[#111923] pl-8 pr-3 py-2 text-xs text-[#E8EEF5] placeholder:text-[#4F6175] w-56"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] px-3 py-2 text-xs font-medium text-[#E8EEF5] transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            disabled={rounds.length === 0}
            onClick={() =>
              downloadTextFile(
                `${activeSessionId}-history.csv`,
                formatRoundsCsv(rounds),
                'text/csv;charset=utf-8'
              )
            }
            className="flex items-center gap-1.5 rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] disabled:opacity-40 px-3 py-2 text-xs font-medium text-[#E8EEF5] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>

          {!confirmClear ? (
            <button
              type="button"
              disabled={rounds.length === 0}
              onClick={() => setConfirmClear(true)}
              className="flex items-center gap-1.5 rounded-md border border-[#E04F5F]/50 bg-[#E04F5F]/10 hover:bg-[#E04F5F]/20 disabled:opacity-40 px-3 py-2 text-xs font-medium text-[#F69BA5] transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Shoe
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClearSession();
                  setConfirmClear(false);
                }}
                className="rounded-md bg-[#E04F5F] text-white px-3 py-2 text-xs font-semibold hover:bg-[#CC3F4F] whitespace-nowrap"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-md border border-[#2E4057] px-2.5 py-2 text-xs text-[#9FB0C3] hover:text-[#E8EEF5]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {importError && (
        <p role="alert" className="text-xs text-[#F17A87]">
          {importError}
        </p>
      )}

      {/* Results Table */}
      <section className="rounded-xl border border-[#223041] bg-[#111923] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-[#6E8299]">
            {rounds.length === 0
              ? 'This shoe has no logged rounds yet. Record outcomes in Overview or import a CSV.'
              : 'No rounds match your current filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[#223041] text-[#6E8299] bg-[#0E151D]">
                  <th className="py-2.5 px-4 text-left font-medium">#</th>
                  <th className="py-2.5 px-4 text-left font-medium">Outcome</th>
                  <th className="py-2.5 px-4 text-left font-medium">Cards</th>
                  <th className="py-2.5 px-4 text-left font-medium">Predicted</th>
                  <th className="py-2.5 px-4 text-right font-medium">Confidence</th>
                  <th className="py-2.5 px-4 text-left font-medium">Source</th>
                  <th className="py-2.5 px-4 text-left font-medium">Time</th>
                  <th className="py-2.5 px-4 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223041]">
                {filtered.map((r) => {
                  const outcomeColor =
                    r.outcome === 'DRAGON'
                      ? 'text-[#F17A87]'
                      : r.outcome === 'TIGER'
                      ? 'text-[#F0BA63]'
                      : 'text-[#52CFA5]';
                  const pred = r.prediction;
                  const resultTag =
                    !pred || pred.recommended === 'SKIP'
                      ? 'Skipped'
                      : pred.recommended === r.outcome
                      ? 'Hit'
                      : 'Miss';

                  return (
                    <tr key={r.id} className="hover:bg-[#16202C]/60">
                      <td className="py-2.5 px-4 text-[#9FB0C3]">{r.roundNumber}</td>
                      <td className={`py-2.5 px-4 font-semibold ${outcomeColor}`}>{r.outcome}</td>
                      <td className="py-2.5 px-4 text-[#E8EEF5]">
                        {r.dragonCard ? `${r.dragonCard} vs ${r.tigerCard ?? '?'}` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-[#9FB0C3]">
                        {pred ? `${pred.recommended} · ${resultTag}` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right text-[#E8EEF5]">
                        {pred ? `${pred.confidence}%` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-[#6E8299]">{r.source}</td>
                      <td className="py-2.5 px-4 text-[#6E8299]">
                        {new Date(r.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRound(r.id)}
                          aria-label={`Delete round ${r.roundNumber}`}
                          className="p-1 text-[#6E8299] hover:text-[#F17A87] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
