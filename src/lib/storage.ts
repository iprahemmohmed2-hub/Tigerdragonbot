import type { AppSettings, GameRound, ShoeSession } from '../types';
import { DEFAULT_SESSION, buildSeedRounds } from './seed';

const STORAGE_KEY = 'dt_ai_bot_state_v1';

export interface PersistedState {
  sessions: ShoeSession[];
  activeSessionId: string;
  rounds: GameRound[];
  settings: AppSettings;
}

export const DEFAULT_SETTINGS: AppSettings = {
  autoPredict: true,
  scanIntervalMs: 6000,
  tiePayout: 8,
  confidenceThreshold: 56,
  showWarnings: true,
  autoLogSimulator: true,
};

export function createInitialState(): PersistedState {
  return {
    sessions: [DEFAULT_SESSION],
    activeSessionId: DEFAULT_SESSION.id,
    rounds: buildSeedRounds(DEFAULT_SESSION),
    settings: DEFAULT_SETTINGS,
  };
}

export function loadState(): PersistedState {
  if (typeof window === 'undefined') return createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!Array.isArray(parsed.sessions) || parsed.sessions.length === 0) {
      return createInitialState();
    }
    if (!Array.isArray(parsed.rounds)) {
      return createInitialState();
    }
    return {
      sessions: parsed.sessions,
      activeSessionId:
        parsed.activeSessionId &&
        parsed.sessions.some((s) => s.id === parsed.activeSessionId)
          ? parsed.activeSessionId
          : parsed.sessions[0].id,
      rounds: parsed.rounds,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return createInitialState();
  }
}

export function saveState(state: PersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota exceeded or blocked in private context
  }
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
