import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center gap-1.5 rounded-md bg-[#E8EEF5] text-[#0B1117] font-semibold hover:bg-white transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 rounded-md border border-[#2E4057] bg-[#16202C] px-3 py-1.5 text-xs font-medium text-[#E8EEF5] hover:bg-[#1B2736] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Install App
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-xl border border-[#2E4057] bg-[#111923] p-6 space-y-4">
              <h3 className="text-base font-semibold text-[#E8EEF5]">Install on iPhone / iPad</h3>
              <p className="text-sm text-[#9FB0C3] leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari.
                <br />
                2. Select <strong>Add to Home Screen</strong> to launch Dragon Tiger AI Bot standalone.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-md bg-[#E8EEF5] text-[#0B1117] text-sm font-semibold hover:bg-white transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg border border-[#E6A23C]/60 bg-[#382811] px-3.5 py-2 text-xs font-medium text-[#F5CB86] shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — local tracking and statistical engine remain active.</span>
    </div>
  );
};
