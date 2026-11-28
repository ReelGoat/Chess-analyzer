import { ChevronDown, ChevronUp, Play } from 'lucide-react';
import type { EngineMode } from '../types/chess';

interface PgnPanelProps {
  pgnInput: string;
  isOpen: boolean;
  isAnalyzing: boolean;
  progress: { completed: number; total: number; statusText?: string };
  error: string | null;
  engineMode: EngineMode;
  onToggleOpen: () => void;
  onPgnChange: (val: string) => void;
  onEngineModeChange: (mode: EngineMode) => void;
  onLoadSample: () => void;
  onAnalyze: () => void;
}

export function PgnPanel({
  pgnInput,
  isOpen,
  isAnalyzing,
  progress,
  error,
  engineMode,
  onToggleOpen,
  onPgnChange,
  onEngineModeChange,
  onLoadSample,
  onAnalyze,
}: PgnPanelProps) {
  const pct =
    progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;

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
          <span>PGN Input</span>
        </button>

        <button
          type="button"
          onClick={onAnalyze}
          disabled={isAnalyzing}
          className="h-9 px-4 rounded bg-[#81B64C] hover:bg-[#8FC25A] active:bg-[#73A342] disabled:opacity-60 text-[#141510] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white"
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
              {progress.statusText || 'Evaluating positions...'}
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
            rows={4}
            spellCheck={false}
            placeholder="Paste PGN moves or headers here..."
            className="w-full rounded bg-[#161512] border border-white/10 focus:border-[#81B64C] focus:outline-none p-2.5 font-mono text-xs text-[#E4E1D8] placeholder:text-[#6B6860] chess-scroll resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onLoadSample}
                className="px-2.5 py-1.5 rounded bg-[#2B2925] hover:bg-[#36342F] text-[#D8D5CC] text-xs font-medium transition-colors whitespace-nowrap"
              >
                Load Sample PGN
              </button>
              <button
                type="button"
                onClick={() => onPgnChange('')}
                className="px-2.5 py-1.5 rounded bg-transparent hover:bg-white/[0.06] text-[#9C9990] hover:text-[#E4E1D8] text-xs font-medium transition-colors whitespace-nowrap"
              >
                Clear
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="engine-mode-select" className="text-[11px] text-[#9C9990]">
                Engine:
              </label>
              <select
                id="engine-mode-select"
                value={engineMode}
                onChange={(e) => onEngineModeChange(e.target.value as EngineMode)}
                className="rounded bg-[#161512] border border-white/10 px-2 py-1 text-[11px] text-[#E4E1D8] focus:border-[#81B64C] focus:outline-none"
              >
                <option value="browser">In-Browser (Stockfish d14)</option>
                <option value="local-api">Local Server (localhost:8000)</option>
              </select>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
