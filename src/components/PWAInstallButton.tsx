import { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Install KnightSight standalone app"
        data-testid="pwa-install-button"
        className="px-3 py-1.5 rounded bg-[#81B64C] hover:bg-[#8FC25A] text-xs font-bold text-[#141510] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install on iOS"
          className="px-3 py-1.5 rounded bg-[#2A2824] hover:bg-[#35322D] text-xs font-medium text-[#E4E1D8] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#81B64C]"
        >
          <Download className="w-3.5 h-3.5 text-[#9ED168]" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone or iPad"
          >
            <div className="w-full max-w-sm rounded-md bg-[#22211E] border border-white/10 p-5 shadow-xl">
              <h3 className="text-sm font-semibold text-white">
                Install KnightSight on iPhone / iPad
              </h3>
              <p className="mt-2 text-xs text-[#CFCBC2] leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full py-2 rounded bg-[#81B64C] hover:bg-[#8FC25A] text-xs font-bold text-[#141510]"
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
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-md bg-[#2A2824] border border-[#E6912C]/50 px-3 py-1.5 text-xs font-medium text-[#F4C88A] shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#E6912C]" />
      <span>Offline mode — Built-in Stockfish &amp; cached app ready</span>
    </div>
  );
}
