import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Monitor,
  Play,
  ScanLine,
  Square,
  Upload,
} from 'lucide-react';
import type { Outcome, RecognitionResult } from '../types';
import { simulateCardDeal } from '../lib/analytics';

interface ScreenMonitorViewProps {
  aiConfigured: boolean | null;
  scanIntervalMs: number;
  onScanIntervalChange: (ms: number) => void;
  onOutcomeDetected: (
    outcome: Outcome,
    meta: {
      source: 'screen-ai' | 'simulator';
      dragonCard?: string;
      tigerCard?: string;
      recognitionConfidence?: number;
    }
  ) => void;
}

export const ScreenMonitorView: React.FC<ScreenMonitorViewProps> = ({
  aiConfigured,
  scanIntervalMs,
  onScanIntervalChange,
  onOutcomeDetected,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [capturing, setCapturing] = useState(false);
  const [autoScan, setAutoScan] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<RecognitionResult | null>(null);
  const [roiEnabled, setRoiEnabled] = useState(true);

  // Live Simulator for testing real-time tracking without an external game screen
  const [simRunning, setSimRunning] = useState(false);
  const [simSpeedMs, setSimSpeedMs] = useState(2500);
  const [simCount, setSimCount] = useState(0);
  const [lastSimDeal, setLastSimDeal] = useState<{
    outcome: Outcome;
    dragonCard: string;
    tigerCard: string;
  } | null>(null);

  const stopCapture = () => {
    setAutoScan(false);
    setCapturing(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startCapture = async () => {
    setCaptureError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCaptureError(
        'Live screen capture is unavailable in this browser context. Upload a game screenshot below or use the Android MediaProjection bridge in the Android APK tab.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 10, max: 24 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        stopCapture();
      });
      setCapturing(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Screen sharing permission denied.';
      setCaptureError(`Could not start screen monitoring: ${msg}`);
    }
  };

  const recognizeBase64 = async (imageBase64: string, mimeType: string) => {
    setScanning(true);
    setCaptureError(null);
    try {
      const resp = await fetch('/api/recognize-frame', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64, mimeType }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Frame recognition failed.');
      }
      const res: RecognitionResult = data;
      setLastResult(res);
      if (res.detected && res.outcome) {
        onOutcomeDetected(res.outcome, {
          source: 'screen-ai',
          dragonCard: res.dragonCard ?? undefined,
          tigerCard: res.tigerCard ?? undefined,
          recognitionConfidence: res.confidence,
        });
      }
    } catch (err) {
      setCaptureError(err instanceof Error ? err.message : 'Recognition request failed.');
    } finally {
      setScanning(false);
    }
  };

  const captureAndScanFrame = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !capturing || video.videoWidth === 0) return;

    const sx = roiEnabled ? Math.floor(video.videoWidth * 0.15) : 0;
    const sy = roiEnabled ? Math.floor(video.videoHeight * 0.15) : 0;
    const sw = roiEnabled ? Math.floor(video.videoWidth * 0.7) : video.videoWidth;
    const sh = roiEnabled ? Math.floor(video.videoHeight * 0.7) : video.videoHeight;

    canvas.width = Math.min(960, sw);
    canvas.height = Math.round((canvas.width / sw) * sh);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    await recognizeBase64(dataUrl, 'image/jpeg');
  };

  useEffect(() => {
    if (!autoScan || !capturing) return;
    const id = window.setInterval(() => {
      if (!scanning) {
        void captureAndScanFrame();
      }
    }, Math.max(3000, scanIntervalMs));
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoScan, capturing, scanIntervalMs, scanning, roiEnabled]);

  useEffect(() => {
    if (!simRunning) return;
    const dealOnce = () => {
      const deal = simulateCardDeal();
      setLastSimDeal(deal);
      setSimCount((c) => c + 1);
      onOutcomeDetected(deal.outcome, {
        source: 'simulator',
        dragonCard: deal.dragonCard,
        tigerCard: deal.tigerCard,
        recognitionConfidence: 100,
      });
    };
    const id = window.setInterval(dealOnce, simSpeedMs);
    return () => window.clearInterval(id);
  }, [simRunning, simSpeedMs, onOutcomeDetected]);

  const handleDealSingleRound = () => {
    const deal = simulateCardDeal();
    setLastSimDeal(deal);
    setSimCount((c) => c + 1);
    onOutcomeDetected(deal.outcome, {
      source: 'simulator',
      dragonCard: deal.dragonCard,
      tigerCard: deal.tigerCard,
      recognitionConfidence: 100,
    });
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void recognizeBase64(reader.result, file.type || 'image/jpeg');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Live Capture Feed */}
        <section className="xl:col-span-8 rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#E8EEF5]">Live Screen Monitoring</h2>
              <p className="text-xs text-[#6E8299] mt-0.5">
                Capture a Dragon Tiger table window and scan completed results automatically with vision AI.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!capturing ? (
                <button
                  type="button"
                  onClick={startCapture}
                  className="flex items-center gap-1.5 rounded-md bg-[#E8EEF5] text-[#0B1117] px-3.5 py-2 text-xs font-semibold hover:bg-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Start Screen Capture
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCapture}
                  className="flex items-center gap-1.5 rounded-md border border-[#E04F5F]/60 bg-[#E04F5F]/15 text-[#F69BA5] px-3.5 py-2 text-xs font-semibold hover:bg-[#E04F5F]/25 transition-colors whitespace-nowrap shrink-0"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop Capture
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] text-[#E8EEF5] px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Screenshot
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleUploadFile}
                className="hidden"
              />
            </div>
          </div>

          {/* Video viewport */}
          <div className="relative aspect-video w-full rounded-lg border border-[#223041] bg-[#0B1117] overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              className={`w-full h-full object-contain ${capturing ? 'block' : 'hidden'}`}
            />
            {capturing && roiEnabled && (
              <div
                aria-hidden="true"
                className="absolute inset-[15%] border-2 border-dashed border-[#58A6FF]/80 rounded-md pointer-events-none flex items-start justify-end p-2"
              >
                <span className="bg-[#0B1117]/80 px-2 py-0.5 text-[10px] font-mono text-[#58A6FF] rounded">
                  ROI scan zone
                </span>
              </div>
            )}
            {!capturing && (
              <div className="text-center px-6 space-y-2 max-w-md">
                <ScanLine className="w-8 h-8 text-[#4F6175] mx-auto" />
                <p className="text-sm text-[#9FB0C3]">
                  No active display stream.
                </p>
                <p className="text-xs text-[#6E8299]">
                  Start screen capture to monitor a browser tab or game window, or upload a screenshot frame to test automatic Dragon/Tiger/Tie recognition.
                </p>
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {/* Capture & Scan Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#223041]">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#9FB0C3]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={roiEnabled}
                  onChange={(e) => setRoiEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#58A6FF]"
                />
                <span>Crop center region (ROI)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoScan}
                  disabled={!capturing}
                  onChange={(e) => setAutoScan(e.target.checked)}
                  className="w-4 h-4 accent-[#58A6FF] disabled:opacity-40"
                />
                <span>Auto-scan every</span>
              </label>

              <select
                aria-label="Auto-scan interval"
                value={scanIntervalMs}
                onChange={(e) => onScanIntervalChange(Number(e.target.value))}
                className="rounded border border-[#223041] bg-[#0B1117] px-2 py-1 text-xs font-mono text-[#E8EEF5]"
              >
                <option value={4000}>4s</option>
                <option value={6000}>6s</option>
                <option value={10000}>10s</option>
                <option value={15000}>15s</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => void captureAndScanFrame()}
              disabled={!capturing || scanning}
              className="flex items-center gap-1.5 rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] disabled:opacity-40 px-3.5 py-2 text-xs font-semibold text-[#E8EEF5] transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              {scanning ? 'Scanning frame…' : 'Scan Frame Now'}
            </button>
          </div>

          {captureError && (
            <div role="alert" className="rounded-lg border border-[#E04F5F]/40 bg-[#3A161D]/50 px-3.5 py-2.5 text-xs text-[#F69BA5]">
              {captureError}
            </div>
          )}

          {aiConfigured === false && (
            <div className="rounded-lg border border-[#E6A23C]/40 bg-[#382811]/40 px-3.5 py-2.5 text-xs text-[#F5CB86]">
              Vision recognition requires a Gemini API key configured in Settings &gt; Secrets. Local tracking, statistical predictions, and the simulator below work offline.
            </div>
          )}

          {lastResult && (
            <div className="pt-3 border-t border-[#223041] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <p className="text-[#6E8299]">Detection</p>
                <p className="font-semibold text-[#E8EEF5] mt-0.5">
                  {lastResult.detected ? lastResult.outcome : 'No result'}
                </p>
              </div>
              <div>
                <p className="text-[#6E8299]">Cards</p>
                <p className="font-mono text-[#E8EEF5] mt-0.5">
                  {lastResult.dragonCard ?? '—'} vs {lastResult.tigerCard ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-[#6E8299]">Confidence</p>
                <p className="font-mono tabular-nums text-[#E8EEF5] mt-0.5">
                  {lastResult.confidence}%
                </p>
              </div>
              <div>
                <p className="text-[#6E8299]">Notes</p>
                <p className="text-[#9FB0C3] mt-0.5">{lastResult.notes}</p>
              </div>
            </div>
          )}
        </section>

        {/* Live Data Collection Simulator */}
        <section className="xl:col-span-4 rounded-xl border border-[#223041] bg-[#111923] p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#E8EEF5]">Live Table Simulator</h2>
            <p className="text-xs text-[#6E8299] mt-0.5">
              Stream random 1-card Dragon Tiger deals into the active shoe to test real-time tracking, predictions, and accuracy grading.
            </p>
          </div>

          {/* Card preview */}
          <div className="grid grid-cols-2 gap-3 py-4 border-y border-[#223041] text-center">
            <div className="space-y-1">
              <p className="text-[11px] text-[#F17A87]">Dragon</p>
              <div className="h-20 rounded-lg border border-[#223041] bg-[#0B1117] flex items-center justify-center font-mono text-2xl font-bold text-[#E8EEF5]">
                {lastSimDeal ? lastSimDeal.dragonCard : '—'}
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] text-[#F0BA63]">Tiger</p>
              <div className="h-20 rounded-lg border border-[#223041] bg-[#0B1117] flex items-center justify-center font-mono text-2xl font-bold text-[#E8EEF5]">
                {lastSimDeal ? lastSimDeal.tigerCard : '—'}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[#9FB0C3]">
            <span>
              Last outcome:{' '}
              <strong className="text-[#E8EEF5]">{lastSimDeal?.outcome ?? 'Waiting'}</strong>
            </span>
            <span className="font-mono tabular-nums">{simCount} dealt</span>
          </div>

          <div className="space-y-2">
            <label htmlFor="sim-speed" className="block text-xs text-[#6E8299]">
              Deal cadence
            </label>
            <select
              id="sim-speed"
              value={simSpeedMs}
              onChange={(e) => setSimSpeedMs(Number(e.target.value))}
              className="w-full rounded-md border border-[#223041] bg-[#0B1117] px-3 py-2 text-xs font-mono text-[#E8EEF5]"
            >
              <option value={1200}>Fast — every 1.2s</option>
              <option value={2500}>Standard — every 2.5s</option>
              <option value={4500}>Slow — every 4.5s</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDealSingleRound}
              className="rounded-md border border-[#2E4057] bg-[#16202C] hover:bg-[#1B2736] py-2.5 text-xs font-semibold text-[#E8EEF5] transition-colors"
            >
              Deal 1 Round
            </button>
            <button
              type="button"
              onClick={() => setSimRunning((r) => !r)}
              className={`flex items-center justify-center gap-1.5 rounded-md py-2.5 text-xs font-semibold transition-colors ${
                simRunning
                  ? 'border border-[#E04F5F]/60 bg-[#E04F5F]/15 text-[#F69BA5] hover:bg-[#E04F5F]/25'
                  : 'bg-[#E8EEF5] text-[#0B1117] hover:bg-white'
              }`}
            >
              {simRunning ? (
                <>
                  <Square className="w-3.5 h-3.5" />
                  Stop Auto
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Auto-Stream
                </>
              )}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
