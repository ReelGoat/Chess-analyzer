import { ArrowLeft, ChevronLeft, ChevronRight, Play } from 'lucide-react';
import type { EngineLine, GameAnalysisResult } from '../types/chess';
import { formatEvalLabel } from '../utils/chessMath';
import type { ExplorationState } from '../utils/exploration';
import { explainMoveAsCoach } from '../utils/moveCoach';
import { ClassificationBadge } from './ClassificationBadge';

interface CoachBoxProps {
  analysis: GameAnalysisResult;
  currentPlyIndex: number;
  isAnalyzing: boolean;
  currentTopLine?: EngineLine;
  exploration?: ExplorationState | null;
  isEvaluatingLive?: boolean;
  liveTopLines?: EngineLine[];
  onTryBestMove?: () => void;
  onTryTopLine?: (line: EngineLine, upToMoveIndex?: number) => void;
  onStepExploration?: (delta: number) => void;
  onGoToExplorationStep?: (step: number) => void;
  onExitExploration?: () => void;
}

function CoachAvatar() {
  return (
    <div
      className="w-11 h-11 rounded-md bg-[#2B2924] border border-white/10 flex items-center justify-center shrink-0 overflow-hidden"
      aria-hidden="true"
    >
      <svg viewBox="0 0 48 48" className="w-10 h-10">
        <rect width="48" height="48" rx="8" fill="#2B2924" />
        {/* Shoulders / Jacket */}
        <path
          d="M8 46c1.5-8.5 7.5-13 16-13s14.5 4.5 16 13H8z"
          fill="#4A6B33"
        />
        <path d="M19 33l5 7 5-7h-10z" fill="#EFECE4" />
        {/* Head */}
        <circle cx="24" cy="20" r="8.5" fill="#E6C3A3" />
        {/* Hair */}
        <path
          d="M15.5 19c0-5.5 3.8-9.5 8.8-9.5 4.6 0 8.2 3.2 8.2 8.2-2.2-2-5-2.8-8.4-2.8-3.5 0-6.3 1.4-8.6 4.1z"
          fill="#4B3B31"
        />
        {/* Glasses */}
        <rect
          x="17.5"
          y="17.5"
          width="5.2"
          height="4.2"
          rx="1.2"
          fill="none"
          stroke="#1C1B18"
          strokeWidth="1.4"
        />
        <rect
          x="25.3"
          y="17.5"
          width="5.2"
          height="4.2"
          rx="1.2"
          fill="none"
          stroke="#1C1B18"
          strokeWidth="1.4"
        />
        <line
          x1="22.7"
          y1="19.5"
          x2="25.3"
          y2="19.5"
          stroke="#1C1B18"
          strokeWidth="1.2"
        />
        {/* Friendly smile */}
        <path
          d="M21 24.5c1.5 1.3 4.5 1.3 6 0"
          fill="none"
          stroke="#7A4B3A"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function CoachBox({
  analysis,
  currentPlyIndex,
  isAnalyzing,
  currentTopLine,
  exploration,
  isEvaluatingLive = false,
  liveTopLines = [],
  onTryBestMove,
  onTryTopLine,
  onStepExploration,
  onGoToExplorationStep,
  onExitExploration,
}: CoachBoxProps) {
  const explanation = explainMoveAsCoach(analysis, currentPlyIndex);
  const activePly =
    currentPlyIndex > 0 ? analysis.plies[currentPlyIndex - 1] : undefined;

  if (exploration) {
    const isFreePlay = analysis.plies.length === 0;
    const topReply = liveTopLines[0];
    const evalText = isEvaluatingLive
      ? 'Analyzing...'
      : topReply
        ? formatEvalLabel(topReply.cp, topReply.mate)
        : '';

    return (
      <section
        aria-label="Move Coach Exploration"
        className="rounded-md bg-[#22211E] border border-[#81B64C]/40 p-3 flex items-start gap-3"
        data-testid="coach-box"
        data-exploring="true"
      >
        <CoachAvatar />

        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center justify-center h-5 px-1.5 rounded font-mono text-[10px] font-bold shrink-0 bg-[#2E4F2F] text-[#A8F07A]">
                {isFreePlay ? 'FREE PLAY' : 'LINE'}
              </span>
              <h2
                className="text-xs sm:text-[13px] font-semibold text-[#F2F2EE] truncate"
                data-testid="coach-headline"
              >
                {isFreePlay ? 'Board Exploration' : `Exploring: ${exploration.branchLabel}`}
              </h2>
            </div>

            {evalText && (
              <span
                className="font-mono text-[11px] font-semibold text-[#9ED168] tabular-nums shrink-0"
                data-testid="exploration-live-eval"
              >
                {evalText}
              </span>
            )}
          </div>

          <p className="text-xs text-[#D6D2C9] leading-relaxed" data-testid="coach-body">
            {isFreePlay
              ? 'Drag pieces or click engine lines to analyze any opening or position live, or paste a PGN anytime.'
              : 'Step through the engine continuation below, click a reply, or drag any piece on the board to test your own ideas.'}
          </p>

          {/* Clickable variation moves */}
          <div
            className="flex flex-wrap items-center gap-1 bg-[#1A1916] border border-white/6 rounded px-2 py-1.5"
            data-testid="exploration-moves-strip"
          >
            <button
              type="button"
              onClick={() => onGoToExplorationStep?.(0)}
              className={`px-1.5 py-0.5 rounded font-mono text-[11px] transition-colors ${
                exploration.activeStep === 0
                  ? 'bg-[#3D3A34] text-white font-semibold'
                  : 'text-[#9C9990] hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              Start
            </button>
            {exploration.moves.map((step, idx) => {
              const stepNum = idx + 1;
              const isActive = exploration.activeStep === stepNum;
              return (
                <button
                  key={`${step.uci}-${stepNum}`}
                  type="button"
                  onClick={() => onGoToExplorationStep?.(stepNum)}
                  data-testid={`exploration-step-${stepNum}`}
                  className={`px-1.5 py-0.5 rounded font-mono text-[11px] transition-colors ${
                    isActive
                      ? 'bg-[#81B64C] text-[#141411] font-bold'
                      : 'text-[#E4E1D8] hover:bg-white/[0.08]'
                  }`}
                >
                  {step.san}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onStepExploration?.(-1)}
                disabled={exploration.activeStep <= 0}
                data-testid="exploration-prev-btn"
                className="h-7 px-2 rounded bg-[#2B2925] hover:bg-[#36332D] disabled:opacity-35 disabled:pointer-events-none text-xs text-[#E4E1D8] flex items-center gap-1 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                onClick={() => onStepExploration?.(1)}
                disabled={exploration.activeStep >= exploration.moves.length}
                data-testid="exploration-next-btn"
                className="h-7 px-2 rounded bg-[#2B2925] hover:bg-[#36332D] disabled:opacity-35 disabled:pointer-events-none text-xs text-[#E4E1D8] flex items-center gap-1 transition-colors"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              {!isEvaluatingLive && topReply && (
                <button
                  type="button"
                  onClick={() => onTryTopLine?.(topReply, 0)}
                  data-testid="exploration-extend-btn"
                  className="h-7 px-2 rounded bg-[#81B64C]/20 hover:bg-[#81B64C]/30 border border-[#81B64C]/40 text-[11px] font-mono font-semibold text-[#A8E36B] flex items-center gap-1 transition-colors"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Play {topReply.san}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onExitExploration}
              data-testid="exit-exploration-btn"
              className="h-7 px-2.5 rounded bg-[#36332D] hover:bg-[#444038] text-xs font-medium text-white flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isFreePlay ? 'Reset Board' : 'Back to Game'}</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const canSeeBestMove =
    !isAnalyzing &&
    Boolean(activePly) &&
    Boolean(onTryBestMove) &&
    activePly!.bestMoveUci !== activePly!.uci;

  const canPlayFollowUp =
    !isAnalyzing && Boolean(currentTopLine) && Boolean(onTryTopLine);

  return (
    <section
      aria-label="Move Coach Explanation"
      className="rounded-md bg-[#22211E] border border-white/8 p-3 flex items-start gap-3"
      data-testid="coach-box"
    >
      <CoachAvatar />

      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {explanation.classification ? (
              <ClassificationBadge
                classification={explanation.classification}
                variant="inline"
              />
            ) : (
              <span
                className={`inline-flex items-center justify-center h-5 px-1.5 rounded font-mono text-[10px] font-bold shrink-0 ${explanation.badgeBg} ${explanation.badgeText}`}
              >
                {explanation.tag}
              </span>
            )}
            <h2
              className="text-xs sm:text-[13px] font-semibold text-[#F2F2EE] truncate"
              data-testid="coach-headline"
            >
              {isAnalyzing && currentPlyIndex > 0
                ? 'Analyzing position...'
                : explanation.headline}
            </h2>
          </div>

          {explanation.evalShift && !isAnalyzing && (
            <span className="font-mono text-[11px] font-semibold text-[#B8B4AA] tabular-nums shrink-0">
              {explanation.evalShift}
            </span>
          )}
        </div>

        <p
          className="text-xs text-[#D6D2C9] leading-relaxed"
          data-testid="coach-body"
        >
          {isAnalyzing && currentPlyIndex > 0
            ? 'Stockfish 19 NNUE is evaluating tactics and continuations for this move.'
            : explanation.body}
        </p>

        {explanation.followUpLine && !isAnalyzing && (
          <div
            className="text-[11px] font-mono text-[#9ED168] bg-[#1A1916] border border-white/6 rounded px-2 py-1 truncate"
            data-testid="coach-followup"
            title={explanation.followUpLine}
          >
            {explanation.followUpLine}
          </div>
        )}

        {(canSeeBestMove || canPlayFollowUp) && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {canSeeBestMove && activePly && (
              <button
                type="button"
                onClick={onTryBestMove}
                data-testid="try-best-move-btn"
                className="h-7 px-2.5 rounded bg-[#81B64C]/20 hover:bg-[#81B64C]/30 border border-[#81B64C]/45 text-xs font-medium text-[#A8E36B] flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>See Best Move ({activePly.bestMoveSan})</span>
              </button>
            )}
            {canPlayFollowUp && currentTopLine && (
              <button
                type="button"
                onClick={() => onTryTopLine?.(currentTopLine, 0)}
                data-testid="try-followup-btn"
                className="h-7 px-2.5 rounded bg-[#2B2925] hover:bg-[#36332D] border border-white/10 text-xs font-medium text-[#E4E1D8] flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Play className="w-3 h-3 fill-current text-[#9ED168]" />
                <span>Play {currentTopLine.san}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
