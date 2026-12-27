import React, { useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type {
  AccuracyStats,
  AIAnalysisReport,
  BetAdvice,
  GameRound,
  Outcome,
  OutcomeStats,
  PredictionSnapshot,
  ShoeSession,
} from '../types';
import { RoadmapBoards } from './RoadmapBoards';

interface OverviewViewProps {
  session: ShoeSession;
  rounds: GameRound[];
  stats: OutcomeStats;
  prediction: PredictionSnapshot;
  accuracy: AccuracyStats;
  advice: BetAdvice;
  aiReport: AIAnalysisReport | null;
  aiLoading: boolean;
  aiError: string | null;
  trackBetOnLog: boolean;
  onToggleTrackBet: (val: boolean) => void;
  onLogOutcome: (outcome: Outcome, meta?: { dragonCard?: string; tigerCard?: string }) => void;
  onUndo: () => void;
  onRunAiAnalysis: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  session,
  rounds,
  stats,
  prediction,
  accuracy,
  advice,
  aiReport,
  aiLoading,
  aiError,
  trackBetOnLog,
  onToggleTrackBet,
  onLogOutcome,
  onUndo,
  onRunAiAnalysis,
}) => {
  const [dCard, setDCard] = useState('');
  const [tCard, setTCard] = useState('');

  const handleManualLog = (outcome: Outcome) => {
    onLogOutcome(outcome, {
      dragonCard: dCard.trim() || undefined,
      tigerCard: tCard.trim() || undefined,
    });
    setDCard('');
    setTCard('');
  };

  const recLabel =
    prediction.recommended === 'SKIP'
      ? 'Skip Round'
      : `Lean ${prediction.recommended === 'DRAGON' ? 'Dragon' : prediction.recommended === 'TIGER' ? 'Tiger' : 'Tie'}`;

  const recColor =
    prediction.recommended === 'DRAGON'
      ? 'text-[#F17A87]'
      : prediction.recommended === 'TIGER'
      ? 'text-[#F0BA63]'
      : prediction.recommended === 'TIE'
      ? 'text-[#52CFA5]'
      : 'text-[#E8EEF5]';

  const latestRound = rounds[rounds.length - 1] ?? null;

  return (
    <div className="space-y-6">
      {/* Low-Confidence or Guardrail Warning Banner */}
      {(prediction.lowConfidence || advice.stopTriggered !== 'NONE') && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#E6A23C]/50 bg-[#382811]/45 px-4 py-3 text-sm text-[#F5CB86]"
        >
          <div className="flex items-start gap-2.5">
            {advice.stopTriggered !== 'NONE' ? (
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#E6A23C]" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#E6A23C]" />
            )}
            <div>
              <span className="font-semibold">
                {advice.stopTriggered === 'STOP_WIN'
                  ? 'Stop-Win Target Reached.'
                  : advice.stopTriggered === 'STOP_LOSS'
                  ? 'Stop-Loss Limit Reached.'
                  : 'Low-Confidence Warning.'}
              </span>{' '}
              <span className="text-[#EED29E]">
                {advice.stopTriggered !== 'NONE'
                  ? advice.reason
                  : `Statistical evidence is weak (${prediction.confidence}% confidence vs ${session.confidenceThreshold}% threshold). Skipping this round is recommended.`}
              </span>
            </div>
          </div>
          <span className="text-xs font-mono text-[#E6A23C] whitespace-nowrap shrink-0">
            Estimates only · No guarantee
          </span>
        </div>
      )}

      {/* Main Focal Row: Prediction Engine (7 cols) + Quick Log Panel (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Prediction & Probabilities */}
        <section
          aria-label="Next round prediction"
          className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs text-[#6E8299]">
                Round #{rounds.length + 1} · {prediction.modelLabel}
              </p>
              <h2 className={`text-3xl sm:text-4xl font-display font-semibold tracking-tight ${recColor}`}>
                {recLabel}
              </h2>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-xs text-[#6E8299]">Confidence</p>
              <div className="flex items-baseline gap-2 sm:justify-end">
                <span className="text-3xl font-mono font-semibold tabular-nums text-[#E8EEF5]">
                  {prediction.confidence}%
                </span>
              </div>
              <p className="text-[11px] text-[#6E8299] tabular-nums">
                Threshold {session.confidenceThreshold}%
              </p>
            </div>
          </div>

          {/* Calibrated Probabilities Split */}
          <div className="space-y-3">
            <div className="h-3 w-full rounded overflow-hidden flex bg-[#0B1117] border border-[#223041]">
              <div
                style={{ width: `${prediction.probabilities.DRAGON}%` }}
                className="bg-[#E04F5F] transition-all duration-300"
                title={`Dragon ${prediction.probabilities.DRAGON}%`}
              />
              <div
                style={{ width: `${prediction.probabilities.TIE}%` }}
                className="bg-[#2CA87F] transition-all duration-300"
                title={`Tie ${prediction.probabilities.TIE}%`}
              />
              <div
                style={{ width: `${prediction.probabilities.TIGER}%` }}
                className="bg-[#E6A23C] transition-all duration-300"
                title={`Tiger ${prediction.probabilities.TIGER}%`}
              />
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-4 pt-1">
              <div>
                <p className="text-xs text-[#F17A87]">Dragon</p>
                <p className="text-xl font-mono font-semibold tabular-nums text-[#E8EEF5]">
                  {prediction.probabilities.DRAGON}%
                </p>
                <p className="text-[11px] text-[#6E8299] font-mono tabular-nums whitespace-nowrap">
                  <span className="hidden sm:inline">Shoe: </span>
                  {stats.dragonPct}% ({stats.dragon})
                </p>
              </div>
              <div>
                <p className="text-xs text-[#F0BA63]">Tiger</p>
                <p className="text-xl font-mono font-semibold tabular-nums text-[#E8EEF5]">
                  {prediction.probabilities.TIGER}%
                </p>
                <p className="text-[11px] text-[#6E8299] font-mono tabular-nums whitespace-nowrap">
                  <span className="hidden sm:inline">Shoe: </span>
                  {stats.tigerPct}% ({stats.tiger})
                </p>
              </div>
              <div>
                <p className="text-xs text-[#52CFA5]">Tie (Draw)</p>
                <p className="text-xl font-mono font-semibold tabular-nums text-[#E8EEF5]">
                  {prediction.probabilities.TIE}%
                </p>
                <p className="text-[11px] text-[#6E8299] font-mono tabular-nums whitespace-nowrap">
                  <span className="hidden sm:inline">Shoe: </span>
                  {stats.tiePct}% ({stats.tie})
                </p>
              </div>
            </div>
          </div>

          {/* Reasoning & AI Deep Assessment CTA */}
          <div className="pt-4 border-t border-[#223041] space-y-3">
            <ul className="space-y-1.5 text-xs text-[#9FB0C3]">
              {prediction.reasons.map((reason, idx) => (
                <li key={idx} className="leading-relaxed">
                  {reason}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-[#6E8299] font-mono tabular-nums">
                Suggested stake:{' '}
                <span className="text-[#E8EEF5] font-semibold">
                  {advice.action === 'BET' ? `$${advice.amount.toFixed(2)} (${advice.units}u)` : '$0.00 (Skip)'}
                </span>
              </div>
              <button
                type="button"
                onClick={onRunAiAnalysis}
                disabled={aiLoading || rounds.length === 0}
                className="flex items-center gap-2 rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-[#E8EEF5] transition-colors whitespace-nowrap shrink-0"
              >
                <BrainCircuit className="w-3.5 h-3.5 text-[#58A6FF]" />
                {aiLoading ? 'Analyzing shoe…' : 'Run AI Pattern Audit'}
              </button>
            </div>
          </div>
        </section>

        {/* Quick Result Entry */}
        <section
          aria-label="Log game outcome"
          className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-5"
        >
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#E8EEF5]">Record Round Result</h2>
              <p className="text-xs text-[#6E8299] mt-0.5">
                Last logged:{' '}
                {latestRound
                  ? `#${latestRound.roundNumber} ${latestRound.outcome}${latestRound.dragonCard ? ` (${latestRound.dragonCard} vs ${latestRound.tigerCard ?? '?'})` : ''}`
                  : 'None'}
              </p>
            </div>
            <button
              type="button"
              onClick={onUndo}
              disabled={rounds.length === 0}
              className="flex items-center gap-1.5 text-xs text-[#9FB0C3] hover:text-[#E8EEF5] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5">
            <button
              type="button"
              onClick={() => handleManualLog('DRAGON')}
              className="flex items-center justify-between rounded-lg border border-[#E04F5F]/60 bg-[#E04F5F]/15 hover:bg-[#E04F5F]/25 px-4 py-3.5 text-sm font-semibold text-[#F8B4BC] transition-colors active:scale-[0.99]"
            >
              <span>Log Dragon</span>
              <span className="font-mono text-xs text-[#F17A87]">D · 1:1</span>
            </button>
            <button
              type="button"
              onClick={() => handleManualLog('TIGER')}
              className="flex items-center justify-between rounded-lg border border-[#E6A23C]/60 bg-[#E6A23C]/15 hover:bg-[#E6A23C]/25 px-4 py-3.5 text-sm font-semibold text-[#F6D59C] transition-colors active:scale-[0.99]"
            >
              <span>Log Tiger</span>
              <span className="font-mono text-xs text-[#F0BA63]">T · 1:1</span>
            </button>
            <button
              type="button"
              onClick={() => handleManualLog('TIE')}
              className="flex items-center justify-between rounded-lg border border-[#2CA87F]/60 bg-[#2CA87F]/15 hover:bg-[#2CA87F]/25 px-4 py-3.5 text-sm font-semibold text-[#84E1C1] transition-colors active:scale-[0.99]"
            >
              <span>Log Tie</span>
              <span className="font-mono text-xs text-[#52CFA5]">X · {session.tiePayout}:1</span>
            </button>
          </div>

          {/* Optional Card Values + Bet Tracking Toggle */}
          <div className="space-y-3 pt-3 border-t border-[#223041]">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dragon-card-input" className="block text-[11px] text-[#6E8299] mb-1">
                  Dragon card (optional)
                </label>
                <input
                  id="dragon-card-input"
                  type="text"
                  value={dCard}
                  onChange={(e) => setDCard(e.target.value)}
                  placeholder="e.g. K♠"
                  maxLength={6}
                  className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-2.5 py-1.5 text-xs font-mono text-[#E8EEF5] placeholder:text-[#4F6175] focus:outline-none focus:border-[#58A6FF]"
                />
              </div>
              <div>
                <label htmlFor="tiger-card-input" className="block text-[11px] text-[#6E8299] mb-1">
                  Tiger card (optional)
                </label>
                <input
                  id="tiger-card-input"
                  type="text"
                  value={tCard}
                  onChange={(e) => setTCard(e.target.value)}
                  placeholder="e.g. 9♥"
                  maxLength={6}
                  className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-2.5 py-1.5 text-xs font-mono text-[#E8EEF5] placeholder:text-[#4F6175] focus:outline-none focus:border-[#58A6FF]"
                />
              </div>
            </div>

            <label className="flex items-center justify-between gap-2 text-xs text-[#9FB0C3] cursor-pointer">
              <span>Auto-record suggested stake on log</span>
              <input
                type="checkbox"
                checked={trackBetOnLog}
                onChange={(e) => onToggleTrackBet(e.target.checked)}
                className="w-4 h-4 accent-[#58A6FF]"
              />
            </label>
          </div>
        </section>
      </div>

      {/* Full-width KPI Summary Row (single hairline grid) */}
      <section
        aria-label="Live shoe statistics"
        className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-[#223041] bg-[#111923] divide-y lg:divide-y-0 divide-x divide-[#223041] overflow-hidden"
      >
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#6E8299]">Total Rounds</p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-[#E8EEF5] mt-1">
            {stats.total}
          </p>
          <p className="text-[11px] text-[#6E8299] mt-1 font-mono tabular-nums">
            D {stats.dragon} · T {stats.tiger} · X {stats.tie}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#6E8299]">Model Hit Rate</p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-[#E8EEF5] mt-1">
            {accuracy.actionableCount > 0 ? `${accuracy.hitRate}%` : '—'}
          </p>
          <p className="text-[11px] text-[#6E8299] mt-1 font-mono tabular-nums">
            {accuracy.hits}/{accuracy.actionableCount} picks · {accuracy.abstainedCount} skipped
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#6E8299]">Active Streak</p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-[#E8EEF5] mt-1">
            {stats.currentStreak.outcome ? `${stats.currentStreak.length}×` : '—'}
          </p>
          <p className="text-[11px] text-[#6E8299] mt-1">
            {stats.currentStreak.outcome ?? 'No rounds'} · Chop {stats.alternationRate}%
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#6E8299]">Session Bankroll</p>
          <p
            className={`text-2xl font-mono font-semibold tabular-nums mt-1 ${
              advice.netPnL > 0
                ? 'text-[#52CFA5]'
                : advice.netPnL < 0
                ? 'text-[#F17A87]'
                : 'text-[#E8EEF5]'
            }`}
          >
            ${advice.currentBankroll.toFixed(0)}
          </p>
          <p className="text-[11px] text-[#6E8299] mt-1 font-mono tabular-nums">
            Net {advice.netPnL >= 0 ? '+' : ''}${advice.netPnL.toFixed(2)} · Base ${session.baseUnit}
          </p>
        </div>
      </section>

      {/* AI Pattern Audit Result or Error */}
      {(aiError || aiReport) && (
        <section
          aria-label="AI pattern audit report"
          className="rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#58A6FF]" />
              <h3 className="text-sm font-semibold text-[#E8EEF5]">AI Pattern Audit</h3>
            </div>
            {aiReport && (
              <span className="text-[11px] text-[#6E8299] font-mono">
                {aiReport.recommendedAction.replace('_', ' ')} · Lean {aiReport.lean} · Adj {aiReport.confidenceAdjustment >= 0 ? '+' : ''}{aiReport.confidenceAdjustment}%
              </span>
            )}
          </div>

          {aiError && (
            <p className="text-sm text-[#F17A87]">{aiError}</p>
          )}

          {aiReport && (
            <div className="space-y-3 text-sm text-[#9FB0C3]">
              <p className="text-[#E8EEF5] leading-relaxed">{aiReport.summary}</p>
              <p className="leading-relaxed text-xs">{aiReport.patternAssessment}</p>
              {aiReport.keyObservations.length > 0 && (
                <ul className="list-disc list-inside space-y-1 text-xs">
                  {aiReport.keyObservations.map((obs, idx) => (
                    <li key={idx}>{obs}</li>
                  ))}
                </ul>
              )}
              <p className="text-[11px] text-[#F0BA63] pt-2 border-t border-[#223041]">
                {aiReport.riskWarning}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Scorecards Section */}
      <section className="rounded-xl border border-[#223041] bg-[#111923] p-6">
        <RoadmapBoards rounds={rounds} />
      </section>
    </div>
  );
};
