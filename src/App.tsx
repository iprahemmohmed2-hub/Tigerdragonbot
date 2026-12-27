import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  History,
  Layers,
  LayoutDashboard,
  Menu,
  ScanLine,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ActiveView,
  AIAnalysisReport,
  GameRound,
  Outcome,
  RoundSource,
  ShoeSession,
} from './types';
import {
  computeAccuracyStats,
  computeBetAdvice,
  computeOutcomeStats,
  generatePrediction,
  settleBet,
} from './lib/analytics';
import { loadState, saveState, type PersistedState } from './lib/storage';
import { OverviewView } from './components/OverviewView';
import { ScreenMonitorView } from './components/ScreenMonitorView';
import { AnalyticsView } from './components/AnalyticsView';
import { BankrollView } from './components/BankrollView';
import { HistoryView } from './components/HistoryView';
import { AndroidApkView } from './components/AndroidApkView';
import { FloatingOverlay } from './components/FloatingOverlay';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import {
  getNativeBridge,
  readInitialBridgeState,
  type AndroidBridgeState,
} from './lib/androidBridge';

const NAV_ITEMS: Array<{ id: ActiveView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'monitor', label: 'Screen Monitor', icon: ScanLine },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'bankroll', label: 'Bankroll', icon: Wallet },
  { id: 'history', label: 'History', icon: History },
  { id: 'android', label: 'Android APK', icon: Smartphone },
];

export default function App() {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [trackBetOnLog, setTrackBetOnLog] = useState(true);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [aiReport, setAiReport] = useState<AIAnalysisReport | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [bridgeState, setBridgeState] = useState<AndroidBridgeState>(() => readInitialBridgeState());

  const trackBetRef = useRef(trackBetOnLog);
  trackBetRef.current = trackBetOnLog;

  // Persist to localStorage on every state update
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Check server-side AI configuration status
  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && typeof data.aiConfigured === 'boolean') {
          setAiConfigured(data.aiConfigured);
        }
      })
      .catch(() => {
        if (active) setAiConfigured(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeSession = useMemo(
    () =>
      state.sessions.find((s) => s.id === state.activeSessionId) ??
      state.sessions[0],
    [state.sessions, state.activeSessionId]
  );

  const sessionRounds = useMemo(
    () => state.rounds.filter((r) => r.sessionId === activeSession.id),
    [state.rounds, activeSession.id]
  );

  const stats = useMemo(() => computeOutcomeStats(sessionRounds), [sessionRounds]);

  const prediction = useMemo(
    () => generatePrediction(sessionRounds, activeSession.confidenceThreshold),
    [sessionRounds, activeSession.confidenceThreshold]
  );

  const accuracy = useMemo(
    () => computeAccuracyStats(sessionRounds),
    [sessionRounds]
  );

  const advice = useMemo(
    () => computeBetAdvice(prediction, activeSession, sessionRounds),
    [prediction, activeSession, sessionRounds]
  );

  const handleLogOutcome = useCallback(
    (
      outcome: Outcome,
      meta?: {
        source?: RoundSource;
        dragonCard?: string;
        tigerCard?: string;
        recognitionConfidence?: number;
      }
    ) => {
      setState((prev) => {
        const session =
          prev.sessions.find((s) => s.id === prev.activeSessionId) ??
          prev.sessions[0];
        const currentRounds = prev.rounds.filter(
          (r) => r.sessionId === session.id
        );
        const currentPred = generatePrediction(
          currentRounds,
          session.confidenceThreshold
        );
        const currentAdvice = computeBetAdvice(
          currentPred,
          session,
          currentRounds
        );

        const betPlaced =
          trackBetRef.current &&
          currentAdvice.action === 'BET' &&
          currentAdvice.side
            ? {
                side: currentAdvice.side,
                amount: currentAdvice.amount,
                payout: settleBet(
                  currentAdvice.side,
                  currentAdvice.amount,
                  outcome,
                  session.tiePayout
                ),
              }
            : undefined;

        const newRound: GameRound = {
          id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sessionId: session.id,
          roundNumber:
            currentRounds.length > 0
              ? Math.max(...currentRounds.map((r) => r.roundNumber)) + 1
              : 1,
          outcome,
          timestamp: new Date().toISOString(),
          source: meta?.source ?? 'manual',
          dragonCard: meta?.dragonCard,
          tigerCard: meta?.tigerCard,
          recognitionConfidence: meta?.recognitionConfidence,
          prediction: currentPred,
          betPlaced,
        };

        return {
          ...prev,
          rounds: [...prev.rounds, newRound],
        };
      });
    },
    []
  );

  // Register native Android APK WebView callbacks
  useEffect(() => {
    window.__onAndroidBridgeState = (next) => {
      setBridgeState(next);
    };
    window.__onAndroidOutcome = (event) => {
      if (event.outcome === 'DRAGON' || event.outcome === 'TIGER' || event.outcome === 'TIE') {
        handleLogOutcome(event.outcome, {
          source: 'screen-ai',
          dragonCard: event.dragonCard ?? undefined,
          tigerCard: event.tigerCard ?? undefined,
          recognitionConfidence: event.confidence,
        });
      }
    };
    return () => {
      delete window.__onAndroidBridgeState;
      delete window.__onAndroidOutcome;
    };
  }, [handleLogOutcome]);

  // Keep native floating overlay bubble synced with the latest statistical signal
  useEffect(() => {
    const bridge = getNativeBridge();
    if (!bridge) return;
    const label =
      prediction.recommended === 'SKIP'
        ? 'Skip Round'
        : `Lean ${prediction.recommended}`;
    try {
      bridge.updateOverlayPrediction(label, prediction.confidence, prediction.lowConfidence);
    } catch {
      // Ignore if running outside native shell
    }
  }, [prediction]);

  const handleUndo = useCallback(() => {
    setState((prev) => {
      const idx = [...prev.rounds]
        .map((r, i) => ({ r, i }))
        .filter((x) => x.r.sessionId === prev.activeSessionId)
        .pop()?.i;
      if (idx === undefined) return prev;
      return {
        ...prev,
        rounds: prev.rounds.filter((_, i) => i !== idx),
      };
    });
  }, []);

  const handleDeleteRound = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      rounds: prev.rounds.filter((r) => r.id !== id),
    }));
  }, []);

  const handleUpdateSession = useCallback((patch: Partial<ShoeSession>) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === prev.activeSessionId ? { ...s, ...patch } : s
      ),
    }));
  }, []);

  const handleCreateSession = useCallback((name: string) => {
    const newId = `shoe-${Date.now().toString(36)}`;
    setState((prev) => {
      const base =
        prev.sessions.find((s) => s.id === prev.activeSessionId) ??
        prev.sessions[0];
      const nextSession: ShoeSession = {
        ...base,
        id: newId,
        name,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        sessions: [...prev.sessions, nextSession],
        activeSessionId: newId,
      };
    });
    setAiReport(null);
    setAiError(null);
  }, []);

  const handleClearSession = useCallback(() => {
    setState((prev) => ({
      ...prev,
      rounds: prev.rounds.filter((r) => r.sessionId !== prev.activeSessionId),
    }));
    setAiReport(null);
    setAiError(null);
  }, []);

  const handleImportOutcomes = useCallback((outcomes: Outcome[]) => {
    setState((prev) => {
      const session =
        prev.sessions.find((s) => s.id === prev.activeSessionId) ??
        prev.sessions[0];
      const existing = prev.rounds.filter((r) => r.sessionId === session.id);
      let nextNum =
        existing.length > 0
          ? Math.max(...existing.map((r) => r.roundNumber)) + 1
          : 1;
      const rolling = [...existing];
      const additions: GameRound[] = [];
      const baseTime = Date.now();

      for (let i = 0; i < outcomes.length; i++) {
        const pred = generatePrediction(rolling, session.confidenceThreshold);
        const rec: GameRound = {
          id: `imp-${baseTime}-${i}`,
          sessionId: session.id,
          roundNumber: nextNum++,
          outcome: outcomes[i],
          timestamp: new Date(baseTime + i * 1000).toISOString(),
          source: 'import',
          prediction: pred,
        };
        rolling.push(rec);
        additions.push(rec);
      }

      return {
        ...prev,
        rounds: [...prev.rounds, ...additions],
      };
    });
  }, []);

  const handleRunAiAnalysis = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const resp = await fetch('/api/analyze-pattern', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recentOutcomes: sessionRounds.map((r) => r.outcome),
          stats,
          currentPrediction: prediction,
          accuracy,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'AI pattern audit failed.');
      }
      setAiReport(data as AIAnalysisReport);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI analysis endpoint.');
    } finally {
      setAiLoading(false);
    }
  };

  const activeNavMeta =
    NAV_ITEMS.find((n) => n.id === activeView) ?? NAV_ITEMS[0];

  const handleNavSelect = (id: ActiveView) => {
    setActiveView(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#0B1117] text-[#E8EEF5] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col sticky top-0 h-screen w-60 shrink-0 border-r border-[#223041] bg-[#0E151D]">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-[#223041]">
          <img
            src="/icon.svg"
            alt=""
            className="w-7 h-7 rounded-md shrink-0"
          />
          <span className="font-display font-semibold text-sm tracking-tight text-[#E8EEF5] whitespace-nowrap">
            Dragon Tiger AI Bot
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavSelect(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#192431] text-[#E8EEF5]'
                    : 'text-[#9FB0C3] hover:text-[#E8EEF5] hover:bg-[#141D28]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#223041] text-[11px] leading-relaxed text-[#6E8299]">
          Predictions are statistical estimates based on logged outcomes, not guaranteed winning results.
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/60"
          />
          <aside className="relative w-64 max-w-[82vw] bg-[#0E151D] border-r border-[#223041] flex flex-col h-full z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#223041]">
              <span className="font-display font-semibold text-sm text-[#E8EEF5]">
                Dragon Tiger AI Bot
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="p-1.5 text-[#9FB0C3] hover:text-[#E8EEF5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavSelect(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#192431] text-[#E8EEF5]'
                        : 'text-[#9FB0C3] hover:text-[#E8EEF5]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#223041] text-[11px] leading-relaxed text-[#6E8299]">
              Estimates only, not guaranteed winning results.
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 lg:h-16 px-4 lg:px-8 border-b border-[#223041] bg-[#0B1117]/95 backdrop-blur flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1.5 rounded-md text-[#9FB0C3] hover:text-[#E8EEF5]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base lg:text-lg font-display font-semibold tracking-tight text-[#E8EEF5] truncate">
                {activeNavMeta.label}
              </h1>
            </div>
            <span className="hidden sm:inline text-xs text-[#6E8299] truncate">
              · {activeSession.name}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setOverlayOpen((o) => !o)}
              className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                overlayOpen
                  ? 'border-[#58A6FF] bg-[#58A6FF]/15 text-[#90C7FF]'
                  : 'border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] text-[#E8EEF5]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{overlayOpen ? 'Hide Overlay' : 'Floating Overlay'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1320px] w-full mx-auto">
          {activeView === 'overview' && (
            <OverviewView
              session={activeSession}
              rounds={sessionRounds}
              stats={stats}
              prediction={prediction}
              accuracy={accuracy}
              advice={advice}
              aiReport={aiReport}
              aiLoading={aiLoading}
              aiError={aiError}
              trackBetOnLog={trackBetOnLog}
              onToggleTrackBet={setTrackBetOnLog}
              onLogOutcome={handleLogOutcome}
              onUndo={handleUndo}
              onRunAiAnalysis={() => void handleRunAiAnalysis()}
            />
          )}

          {activeView === 'monitor' && (
            <ScreenMonitorView
              aiConfigured={aiConfigured}
              scanIntervalMs={state.settings.scanIntervalMs}
              onScanIntervalChange={(ms) =>
                setState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, scanIntervalMs: ms },
                }))
              }
              onOutcomeDetected={(outcome, meta) =>
                handleLogOutcome(outcome, meta)
              }
            />
          )}

          {activeView === 'analytics' && (
            <AnalyticsView
              session={activeSession}
              rounds={sessionRounds}
              stats={stats}
              accuracy={accuracy}
            />
          )}

          {activeView === 'bankroll' && (
            <BankrollView
              session={activeSession}
              rounds={sessionRounds}
              prediction={prediction}
              advice={advice}
              onUpdateSession={handleUpdateSession}
            />
          )}

          {activeView === 'history' && (
            <HistoryView
              sessions={state.sessions}
              activeSessionId={activeSession.id}
              rounds={sessionRounds}
              onSelectSession={(id) =>
                setState((prev) => ({ ...prev, activeSessionId: id }))
              }
              onCreateSession={handleCreateSession}
              onDeleteRound={handleDeleteRound}
              onClearSession={handleClearSession}
              onImportOutcomes={handleImportOutcomes}
            />
          )}

          {activeView === 'android' && (
            <AndroidApkView bridgeState={bridgeState} />
          )}
        </main>
      </div>

      {/* Draggable Floating Window Overlay HUD */}
      <FloatingOverlay
        visible={overlayOpen}
        onClose={() => setOverlayOpen(false)}
        prediction={prediction}
        advice={advice}
        totalRounds={sessionRounds.length}
        lastOutcome={sessionRounds[sessionRounds.length - 1]?.outcome ?? null}
        onLogOutcome={(o) => handleLogOutcome(o, { source: 'manual' })}
        onUndo={handleUndo}
        canUndo={sessionRounds.length > 0}
      />

      <OfflineBanner />
    </div>
  );
}
