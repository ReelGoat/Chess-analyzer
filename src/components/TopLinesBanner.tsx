import type { EngineLine, PlyAnalysis } from '../types/chess';
import { formatEvalLabel } from '../utils/chessMath';
import { CLASSIFICATION_META } from '../utils/classificationMeta';
import { ClassificationBadge } from './ClassificationBadge';

interface TopLinesBannerProps {
  topLines: EngineLine[];
  activePly?: PlyAnalysis;
  engineSource: 'stockfish' | 'heuristic' | 'local-api';
  engineName?: string;
  depth: number;
  isAnalyzing?: boolean;
  isExploring?: boolean;
  onPlayEngineLine?: (line: EngineLine, upToMoveIndex?: number) => void;
  onTryBestMove?: () => void;
}

export function TopLinesBanner({
  topLines,
  activePly,
  engineSource,
  engineName,
  depth,
  isAnalyzing = false,
  isExploring = false,
  onPlayEngineLine,
  onTryBestMove,
}: TopLinesBannerProps) {
  const activeMeta = activePly
    ? CLASSIFICATION_META[activePly.classification]
    : undefined;

  const engineLabel =
    engineSource === 'stockfish'
      ? `${engineName || 'Stockfish 19 NNUE'} · d${depth}`
      : engineSource === 'local-api'
        ? `Local API · d${depth}`
        : `Browser Engine · d${depth}`;

  return (
    <section
      aria-label="Engine top lines"
      className="rounded-md bg-[#22211E] border border-white/8 p-3 flex flex-col gap-2"
      data-testid="top-lines-banner"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-[#C8C5BC] tracking-wide">
          {isExploring ? 'Variation Top Lines' : 'Engine Top Lines'}
        </h2>
        <span className="font-mono text-[11px] text-[#8E8B82] tabular-nums">
          {engineLabel}
        </span>
      </div>

      {/* Played move feedback when viewing a game ply */}
      {!isExploring && activePly && activeMeta && (
        <div
          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#1B1A17] border border-white/6 text-xs"
          data-testid="active-move-verdict"
        >
          <div className="flex items-center gap-2 min-w-0">
            <ClassificationBadge
              classification={activePly.classification}
              variant="inline"
            />
            <span className="font-mono font-semibold text-[#F2F2EE] shrink-0">
              {activePly.moveNumber}
              {activePly.color === 'w' ? '.' : '...'} {activePly.san}
            </span>
            <span className="text-[#B8B4AA] truncate">
              is {activeMeta.label.toLowerCase()}
            </span>
          </div>

          {activeMeta.showBestMoveArrow &&
            activePly.bestMoveSan !== activePly.san &&
            (onTryBestMove && !isAnalyzing ? (
              <button
                type="button"
                onClick={onTryBestMove}
                className="font-mono text-[11px] text-[#9ED168] hover:text-[#BAEE84] underline decoration-[#9ED168]/40 underline-offset-2 shrink-0 transition-colors"
                title={`Play ${activePly.bestMoveSan} on board`}
              >
                Best: {activePly.bestMoveSan}
              </button>
            ) : (
              <span className="font-mono text-[11px] text-[#9ED168] shrink-0">
                Best: {activePly.bestMoveSan}
              </span>
            ))}
        </div>
      )}

      {/* Top-2 lines for current board position */}
      {topLines.length > 0 ? (
        <div className="flex flex-col divide-y divide-white/6 rounded bg-[#1B1A17] border border-white/6 overflow-hidden">
          {topLines.slice(0, 2).map((line) => {
            const evalText = formatEvalLabel(line.cp, line.mate);
            const positive =
              line.mate !== undefined && line.mate !== 0
                ? line.mate > 0
                : line.cp >= 0;
            const pvMoves = line.pvSan.length > 0 ? line.pvSan : [line.san];

            return (
              <div
                key={`${line.rank}-${line.uci}`}
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs overflow-x-auto chess-scroll"
                data-testid={`engine-line-${line.rank}`}
              >
                <span
                  className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded tabular-nums min-w-[44px] text-center shrink-0 ${
                    positive
                      ? 'bg-[#EFECE4] text-[#181714]'
                      : 'bg-[#32302B] text-[#F2F2EE]'
                  }`}
                >
                  {evalText}
                </span>
                <div className="flex items-center gap-1 min-w-0">
                  {pvMoves.map((san, moveIdx) =>
                    onPlayEngineLine && !isAnalyzing ? (
                      <button
                        key={`${line.rank}-${moveIdx}-${san}`}
                        type="button"
                        onClick={() => onPlayEngineLine(line, moveIdx)}
                        title={`Play through ${san} on board`}
                        className={`px-1 py-0.5 rounded font-mono transition-colors shrink-0 ${
                          moveIdx === 0
                            ? 'font-semibold text-[#F2F2EE] hover:bg-[#81B64C]/25 hover:text-[#B8F07A]'
                            : 'text-[11px] text-[#A29E95] hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {san}
                      </button>
                    ) : (
                      <span
                        key={`${line.rank}-${moveIdx}-${san}`}
                        className={`font-mono shrink-0 ${
                          moveIdx === 0
                            ? 'font-semibold text-[#F2F2EE]'
                            : 'text-[11px] text-[#8E8B82]'
                        }`}
                      >
                        {san}
                      </span>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="px-2.5 py-2 rounded bg-[#1B1A17] border border-white/6 text-xs text-[#9C9990]">
          {isAnalyzing
            ? 'Calculating top engine lines...'
            : 'Game position reached terminal state.'}
        </div>
      )}
    </section>
  );
}
