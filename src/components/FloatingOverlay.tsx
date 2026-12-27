import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  GripHorizontal,
  Minus,
  Maximize2,
  RotateCcw,
  X,
} from 'lucide-react';
import type { BetAdvice, Outcome, PredictionSnapshot } from '../types';

interface FloatingOverlayProps {
  visible: boolean;
  onClose: () => void;
  prediction: PredictionSnapshot;
  advice: BetAdvice;
  totalRounds: number;
  lastOutcome: Outcome | null;
  onLogOutcome: (outcome: Outcome) => void;
  onUndo: () => void;
  canUndo: boolean;
}

export const FloatingOverlay: React.FC<FloatingOverlayProps> = ({
  visible,
  onClose,
  prediction,
  advice,
  totalRounds,
  lastOutcome,
  onLogOutcome,
  onUndo,
  canUndo,
}) => {
  const [minimized, setMinimized] = useState(false);
  const [pos, setPos] = useState(() => {
    if (typeof window === 'undefined') return { x: 24, y: 84 };
    return {
      x: Math.max(12, window.innerWidth - 316),
      y: 76,
    };
  });
  const [pipError, setPipError] = useState<string | null>(null);
  const dragState = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (!dragState.current.dragging) return;
      const dx = e.clientX - dragState.current.startX;
      const dy = e.clientY - dragState.current.startY;
      const maxX = Math.max(12, window.innerWidth - 304);
      const maxY = Math.max(12, window.innerHeight - 100);
      setPos({
        x: Math.max(12, Math.min(maxX, dragState.current.origX + dx)),
        y: Math.max(12, Math.min(maxY, dragState.current.origY + dy)),
      });
    };
    const handleUp = () => {
      dragState.current.dragging = false;
    };
    const handleResize = () => {
      setPos((cur) => ({
        x: Math.max(12, Math.min(Math.max(12, window.innerWidth - 304), cur.x)),
        y: Math.max(12, Math.min(Math.max(12, window.innerHeight - 100), cur.y)),
      }));
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  if (!visible) return null;

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    dragState.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handlePopOutPiP = async () => {
    setPipError(null);
    const pipApi = (
      window as unknown as {
        documentPictureInPicture?: {
          requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
        };
      }
    ).documentPictureInPicture;

    if (!pipApi) {
      setPipError('Pop-out Picture-in-Picture requires desktop Chromium; use the docked overlay here or the Android APK overlay service.');
      return;
    }

    try {
      const pipWin = await pipApi.requestWindow({ width: 320, height: 220 });
      pipWin.document.body.style.cssText =
        'margin:0;padding:14px;background:#0B1117;color:#E8EEF5;font-family:system-ui,sans-serif;';
      const renderPiP = () => {
        const rec = prediction.recommended;
        const color =
          rec === 'DRAGON' ? '#E04F5F' : rec === 'TIGER' ? '#E6A23C' : rec === 'TIE' ? '#2CA87F' : '#9FB0C3';
        pipWin.document.body.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #223041;padding-bottom:8px;margin-bottom:10px;">
            <strong style="font-size:13px;">DT AI Overlay</strong>
            <span style="font-size:11px;color:#9FB0C3;">R${totalRounds + 1}</span>
          </div>
          <div style="font-size:20px;font-weight:700;color:${color};margin-bottom:6px;">
            ${rec === 'SKIP' ? 'SKIP ROUND' : `LEAN ${rec}`}
          </div>
          <div style="font-size:12px;color:#9FB0C3;margin-bottom:12px;">
            D ${prediction.probabilities.DRAGON}% · T ${prediction.probabilities.TIGER}% · Tie ${prediction.probabilities.TIE}% · Conf ${prediction.confidence}%
          </div>
          <div style="font-size:11px;color:${prediction.lowConfidence ? '#E6A23C' : '#9FB0C3'};">
            ${prediction.lowConfidence ? 'Low confidence warning — estimate only.' : `Suggested stake: $${advice.amount.toFixed(2)} (estimate, not guaranteed).`}
          </div>
        `;
      };
      renderPiP();
    } catch {
      setPipError('Could not open floating Picture-in-Picture window.');
    }
  };

  const recColor =
    prediction.recommended === 'DRAGON'
      ? 'text-[#F17A87]'
      : prediction.recommended === 'TIGER'
      ? 'text-[#F0BA63]'
      : prediction.recommended === 'TIE'
      ? 'text-[#52CFA5]'
      : 'text-[#E8EEF5]';

  return (
    <aside
      data-testid="floating-overlay"
      aria-label="Floating Window Overlay HUD"
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
      }}
      className="fixed top-0 left-0 z-40 w-[292px] rounded-xl border border-[#2E4057] bg-[#111923]/95 backdrop-blur-md shadow-2xl shadow-black/50 text-[#E8EEF5] no-print"
    >
      {/* Drag Handle Header */}
      <div
        onPointerDown={startDrag}
        className="flex items-center justify-between px-3 py-2 border-b border-[#223041] cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-4 h-4 text-[#6E8299] shrink-0" />
          <span className="text-xs font-semibold tracking-tight whitespace-nowrap truncate">
            Floating Overlay
          </span>
          <span className="text-[11px] font-mono tabular-nums text-[#6E8299]">
            R{totalRounds + 1}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handlePopOutPiP}
            aria-label="Pop out mini window"
            title="Pop out mini window"
            className="p-1.5 rounded text-[#9FB0C3] hover:text-[#E8EEF5] hover:bg-[#1B2736] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            aria-label={minimized ? 'Expand floating overlay' : 'Minimize floating overlay'}
            className="p-1.5 rounded text-[#9FB0C3] hover:text-[#E8EEF5] hover:bg-[#1B2736] transition-colors"
          >
            {minimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close floating overlay"
            className="p-1.5 rounded text-[#9FB0C3] hover:text-[#E8EEF5] hover:bg-[#1B2736] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-3 space-y-3">
          {/* Primary Signal */}
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-[11px] text-[#6E8299]">Next round signal</p>
              <p className={`text-lg font-display font-semibold tracking-tight ${recColor}`}>
                {prediction.recommended === 'SKIP' ? 'Skip Round' : `Lean ${prediction.recommended}`}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#6E8299]">Confidence</p>
              <p className="text-lg font-mono font-semibold tabular-nums text-[#E8EEF5]">
                {prediction.confidence}%
              </p>
            </div>
          </div>

          {/* Probabilities Row */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#223041] text-center font-mono tabular-nums">
            <div>
              <div className="text-[11px] text-[#F17A87]">Dragon</div>
              <div className="text-sm font-semibold">{prediction.probabilities.DRAGON}%</div>
            </div>
            <div>
              <div className="text-[11px] text-[#F0BA63]">Tiger</div>
              <div className="text-sm font-semibold">{prediction.probabilities.TIGER}%</div>
            </div>
            <div>
              <div className="text-[11px] text-[#52CFA5]">Tie</div>
              <div className="text-sm font-semibold">{prediction.probabilities.TIE}%</div>
            </div>
          </div>

          {/* Low confidence inline warning */}
          {prediction.lowConfidence && (
            <div className="flex items-start gap-2 rounded-lg bg-[#382811]/60 border border-[#E6A23C]/40 px-2.5 py-2 text-[11px] text-[#F3CA82]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#E6A23C]" />
              <span>Weak evidence — skipping reduces variance.</span>
            </div>
          )}

          {pipError && (
            <p className="text-[11px] text-[#9FB0C3] leading-snug">{pipError}</p>
          )}

          {/* Quick Log Controls */}
          <div className="space-y-1.5 pt-2 border-t border-[#223041]">
            <div className="flex items-center justify-between text-[11px] text-[#6E8299]">
              <span>Quick log result</span>
              <span>Last: {lastOutcome ?? 'None'}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onLogOutcome('DRAGON')}
                aria-label="Overlay log Dragon"
                className="py-2 rounded-md border border-[#E04F5F]/60 bg-[#E04F5F]/15 hover:bg-[#E04F5F]/25 text-xs font-semibold text-[#F69BA5] transition-colors whitespace-nowrap"
              >
                Dragon
              </button>
              <button
                type="button"
                onClick={() => onLogOutcome('TIGER')}
                aria-label="Overlay log Tiger"
                className="py-2 rounded-md border border-[#E6A23C]/60 bg-[#E6A23C]/15 hover:bg-[#E6A23C]/25 text-xs font-semibold text-[#F5CB86] transition-colors whitespace-nowrap"
              >
                Tiger
              </button>
              <button
                type="button"
                onClick={() => onLogOutcome('TIE')}
                aria-label="Overlay log Tie"
                className="py-2 rounded-md border border-[#2CA87F]/60 bg-[#2CA87F]/15 hover:bg-[#2CA87F]/25 text-xs font-semibold text-[#70D9B5] transition-colors whitespace-nowrap"
              >
                Tie
              </button>
            </div>
            <div className="flex items-center justify-between pt-1 text-[11px] text-[#9FB0C3]">
              <span className="font-mono tabular-nums">
                {advice.action === 'BET' ? `Unit: $${advice.amount.toFixed(0)}` : 'Stake: $0 (Skip)'}
              </span>
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                className="flex items-center gap-1 text-[#9FB0C3] hover:text-[#E8EEF5] disabled:opacity-40 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                Undo
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
