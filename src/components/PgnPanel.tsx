import type { ClipboardEvent, KeyboardEvent } from 'react';
import { ChevronDown, ChevronUp, Play } from 'lucide-react';

interface PgnPanelProps {
  pgnInput: string;
  isOpen: boolean;
  isAnalyzing: boolean;
  engineDepth: 14 | 16 | 18;
  progress: { completed: number; total: number; statusText?: string };
  error: string | null;
  onToggleOpen: () => void;
  onPgnChange: (val: string) => void;
  onPastePgn: (pastedPgn: string) => void;
  onClear: () => void;
  onAnalyze: () => void;
}

export function PgnPanel({
  pgnInput,
  isOpen,
  isAnalyzing,
  engineDepth,
  progress,
  error,
  onToggleOpen,
  onPgnChange,
  onPastePgn,
  onClear,
  onAnalyze,
}: PgnPanelProps) {
  const pct =
    progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted.trim()) return;
    const target = e.currentTarget;
    const start = target.selectionStart ?? 0;
    const end = target.selectionEnd ?? target.value.length;
    const nextValue =
      target.value.slice(0, start) + pasted + target.value.slice(end);
    e.preventDefault();
    onPgnChange(nextValue);
    onPastePgn(nextValue);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onAnalyze();
    }
  };

  return (
    <section
      aria-label="PGN Input and Analysis Controls"
      className="rounded-md bg-[#22211E] border border-white/8 p-3 flex flex-col gap-2.5"
      data-testid="pgn-panel"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={isOpen}
          aria-controls="pgn-textarea-container"
          className="flex items-center gap-2 text-xs font-semibold text-[#E4E1D8] hover:text-white transition-colors py-1.5 px-2 -ml-1 rounded hover:bg-white/[0.05] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#81B64C]"
        >
          {isOpen ? (
            <ChevronUp className="w-4 h-4 text-[#9C9990]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#9C9990]" />
          )}
          <span>Paste PGN</span>
        </button>

        <button
          type="button"
          onClick={onAnalyze}
          disabled={isAnalyzing || !pgnInput.trim()}
          className="h-9 px-4 rounded bg-[#81B64C] hover:bg-[#8FC25A] active:bg-[#73A342] disabled:opacity-50 disabled:pointer-events-none text-[#141510] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white"
          data-testid="analyze-button"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{isAnalyzing ? 'Analyzing...' : 'Analyze Game'}</span>
        </button>
      </div>

      {/* Analysis progress indicator */}
      {isAnalyzing && (
        <div
          className="flex flex-col gap-1"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          data-testid="analysis-progress"
        >
          <div className="flex items-center justify-between text-[11px] text-[#B8B4AA] font-mono tabular-nums">
            <span className="truncate">
              {progress.statusText || 'Evaluating positions with Stockfish...'}
            </span>
            <span className="shrink-0 ml-2">{pct}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#161512] overflow-hidden">
            <div
              className="h-full bg-[#81B64C] transition-[width] duration-150 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      {/* Validation / parse error */}
      {error && (
        <div
          role="alert"
          className="px-2.5 py-2 rounded bg-[#CA3431]/15 border border-[#CA3431]/40 text-xs text-[#F49A98]"
          data-testid="pgn-error"
        >
          {error}
        </div>
      )}

      {/* Collapsible PGN paste box */}
      {isOpen && (
        <div id="pgn-textarea-container" className="flex flex-col gap-2 pt-0.5">
          <label htmlFor="pgn-textarea" className="sr-only">
            Paste PGN notation
          </label>
          <textarea
            id="pgn-textarea"
            value={pgnInput}
            onChange={(e) => onPgnChange(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            rows={5}
            spellCheck={false}
            placeholder="Paste any chess game PGN here (from Chess.com, Lichess, etc.) — analysis starts automatically..."
            className="w-full rounded bg-[#161512] border border-white/10 focus:border-[#81B64C] focus:outline-none p-2.5 font-mono text-xs text-[#E4E1D8] placeholder:text-[#7D7970] chess-scroll resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[11px] text-[#9C9990]">
              Stockfish 19 NNUE · Depth {engineDepth}
            </span>

            <button
              type="button"
              onClick={onClear}
              disabled={!pgnInput && !error}
              className="px-2.5 py-1.5 rounded bg-transparent hover:bg-white/[0.06] disabled:opacity-40 disabled:pointer-events-none text-[#9C9990] hover:text-[#E4E1D8] text-xs font-medium transition-colors whitespace-nowrap"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
