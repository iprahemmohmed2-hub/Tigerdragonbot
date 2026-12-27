import type { Outcome } from '../types';

export interface AndroidBridgeState {
  isNativeApk: boolean;
  hasOverlayPermission: boolean;
  captureRunning: boolean;
  apiBaseUrl: string;
}

export interface AndroidOutcomeEvent {
  outcome: Outcome;
  dragonCard: string | null;
  tigerCard: string | null;
  confidence: number;
}

interface NativeAndroidBridge {
  isNativeApk: () => boolean;
  hasOverlayPermission: () => boolean;
  isCaptureRunning: () => boolean;
  setApiBaseUrl: (url: string) => void;
  requestOverlayPermission: () => void;
  startScreenCapture: () => void;
  stopScreenCapture: () => void;
  openOverlayOnly: () => void;
  updateOverlayPrediction: (label: string, confidence: number, lowConfidence: boolean) => void;
}

declare global {
  interface Window {
    AndroidBridge?: NativeAndroidBridge;
    __onAndroidBridgeState?: (state: AndroidBridgeState) => void;
    __onAndroidOutcome?: (event: AndroidOutcomeEvent) => void;
  }
}

export function getNativeBridge(): NativeAndroidBridge | null {
  if (typeof window === 'undefined') return null;
  return window.AndroidBridge ?? null;
}

export function readInitialBridgeState(): AndroidBridgeState {
  const bridge = getNativeBridge();
  if (!bridge) {
    return {
      isNativeApk: false,
      hasOverlayPermission: false,
      captureRunning: false,
      apiBaseUrl: '',
    };
  }
  try {
    return {
      isNativeApk: Boolean(bridge.isNativeApk()),
      hasOverlayPermission: Boolean(bridge.hasOverlayPermission()),
      captureRunning: Boolean(bridge.isCaptureRunning()),
      apiBaseUrl: '',
    };
  } catch {
    return {
      isNativeApk: true,
      hasOverlayPermission: false,
      captureRunning: false,
      apiBaseUrl: '',
    };
  }
}
