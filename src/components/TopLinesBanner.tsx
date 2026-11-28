import type { EngineLine, PlyAnalysis } from '../types/chess';
import { formatEvalLabel } from '../utils/chessMath';
import { CLASSIFICATION_META } from '../utils/classificationMeta';

interface TopLinesBannerProps {
  topLines: EngineLine[];
  activePly?: PlyAnalysis;
  engineSource: 'stockfish' | 'heuristic' | 'local-api';
  depth: number;
  isAnalyzing?: boolean;
}

export function TopLinesBanner({
  topLines,
  activePly,
  engineSource,
  depth,
  isAnalyzing = false,
}: TopLinesBannerProps) {
  const activeMeta = activePly
    ? CLASSIFICATION_META[activePly.classification]
    : undefined;

  const engineLabel =
    engineSource === 'stockfish'
      ? `Stockfish d${depth}`
      : engineSource === 'local-api'
        ? `Local API d${depth}`
        : 'Browser Engine';

  return (
    <section
      aria-label="Engine top lines"
      className="rounded-md bg-[#22211E] border border-white/8 p-3 flex flex-col gap-2"
      data-testid="top-lines-banner"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-[#C8C5BC] tracking-wide">
          Engine Top Lines
        </h2>
        <span className="font-mono text-[11px] text-[#8E8B82] tabular-nums">
          {engineLabel}
        </span>
      </div>

      {/* Played move feedback when viewing a ply */}
      {activePly && activeMeta && (
        <div
          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#1B1A17] border border-white/6 text-xs"
          data-testid="active-move-verdict"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded font-mono text-[11px] font-bold shrink-0 ${activeMeta.badgeBg} ${activeMeta.badgeText}`}
            >
              {activeMeta.symbol}
            </span>
            <span className="font-mono font-semibold text-[#F2F2EE] shrink-0">
              {activePly.moveNumber}
              {activePly.color === 'w' ? '.' : '...'} {activePly.san}
            </span>
            <span className="text-[#B8B4AA] truncate">
              is {activeMeta.label.toLowerCase()}
            </span>
          </div>

          {activeMeta.showBestMoveArrow &&
            activePly.bestMoveSan !== activePly.san && (
              <span className="font-mono text-[11px] text-[#9ED168] shrink-0">
                Best: {activePly.bestMoveSan}
              </span>
            )}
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
            return (
              <div
                key={`${line.rank}-${line.uci}`}
                className="flex items-center gap-2.5 px-2.5 py-1.5 text-xs"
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
                <span className="font-mono font-semibold text-[#F2F2EE] shrink-0">
                  {line.san}
                </span>
                <span className="font-mono text-[11px] text-[#8E8B82] truncate">
                  {line.pvSan.slice(1).join(' ')}
                </span>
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
