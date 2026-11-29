import { useMemo } from 'react';
import { Chessboard } from 'react-chessboard';
import type { Arrow } from 'react-chessboard';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  MoveUpRight,
  Pause,
  Play,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  EcoOpening,
  EngineLine,
  GameAnalysisResult,
  PlyAnalysis,
} from '../types/chess';
import {
  BOARD_SIZE_PX,
  BOARD_THEMES,
  type UiSettings,
} from '../types/uiSettings';
import { computeEngineArrows } from '../utils/chessMath';
import { CLASSIFICATION_META } from '../utils/classificationMeta';
import type { ExplorationState } from '../utils/exploration';
import { getVisibleEcoOpening } from '../utils/openingGuide';
import { ClassificationBadge } from './ClassificationBadge';
import { EvalBar } from './EvalBar';
import { PlayerBar } from './PlayerBar';

function getSquareOverlayPosition(
  square: string,
  orientation: 'white' | 'black'
): { leftPct: number; topPct: number } | null {
  if (square.length < 2) return null;
  const fileIdx = 'abcdefgh'.indexOf(square[0].toLowerCase());
  const rankNum = Number(square[1]);
  if (fileIdx < 0 || rankNum < 1 || rankNum > 8) return null;
  const col = orientation === 'white' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'white' ? 8 - rankNum : rankNum - 1;
  return { leftPct: col * 12.5, topPct: row * 12.5 };
}

export interface ExplorationBoardOverride {
  fen: string;
  from?: string;
  to?: string;
  evalCp: number;
  evalMate?: number;
  topLine?: EngineLine;
  branchLabel: string;
  activeStep: number;
  totalSteps: number;
}

interface BoardPanelProps {
  analysis: GameAnalysisResult;
  currentPlyIndex: number; // 0 = starting position, 1..N = after ply N
  orientation: 'white' | 'black';
  isPlaying: boolean;
  currentTopLine?: EngineLine;
  uiSettings: UiSettings;
  explorationOverride?: ExplorationBoardOverride | null;
  exploration?: ExplorationState | null;
  onGoToPly: (plyIndex: number) => void;
  onTogglePlay: () => void;
  onFlipBoard: () => void;
  onToggleBestArrow: () => void;
  onToggleSound: () => void;
  onPieceDropMove?: (sourceSquare: string, targetSquare: string) => boolean;
  onStepExploration?: (delta: number) => void;
  onGoToExplorationStep?: (step: number) => void;
  onExitExploration?: () => void;
}

export function BoardPanel({
  analysis,
  currentPlyIndex,
  orientation,
  isPlaying,
  currentTopLine,
  uiSettings,
  explorationOverride,
  exploration,
  onGoToPly,
  onTogglePlay,
  onFlipBoard,
  onToggleBestArrow,
  onToggleSound,
  onPieceDropMove,
  onStepExploration,
  onGoToExplorationStep,
  onExitExploration,
}: BoardPanelProps) {
  const totalPlies = analysis.plies.length;
  const hasGame = totalPlies > 0;
  const activePly: PlyAnalysis | undefined =
    currentPlyIndex > 0 ? analysis.plies[currentPlyIndex - 1] : undefined;

  const isExploring = Boolean(explorationOverride);
  const hasActiveBoard = hasGame || isExploring;
  const positionFen = explorationOverride
    ? explorationOverride.fen
    : activePly
      ? activePly.fenAfter
      : analysis.initialFen;
  const evalCp = explorationOverride
    ? explorationOverride.evalCp
    : activePly
      ? activePly.evalCp
      : analysis.initialEval.cp;
  const evalMate = explorationOverride
    ? explorationOverride.evalMate
    : activePly
      ? activePly.evalMate
      : analysis.initialEval.mate;

  const currentTurn: 'w' | 'b' = explorationOverride
    ? positionFen.split(' ')[1] === 'b'
      ? 'b'
      : 'w'
    : currentPlyIndex % 2 === 0
      ? 'w'
      : 'b';

  const visibleOpening: EcoOpening = useMemo(
    () =>
      getVisibleEcoOpening(
        analysis.opening,
        analysis.plies,
        currentPlyIndex,
        explorationOverride?.fen,
        exploration
      ),
    [analysis, currentPlyIndex, explorationOverride?.fen, exploration]
  );

  const arrows: Arrow[] = useMemo(() => {
    if (explorationOverride) {
      return computeEngineArrows(
        uiSettings.showBestMoveArrow,
        undefined,
        explorationOverride.topLine,
        false
      );
    }
    const isMistake = activePly
      ? CLASSIFICATION_META[activePly.classification].showBestMoveArrow
      : false;
    return computeEngineArrows(
      uiSettings.showBestMoveArrow,
      activePly,
      currentTopLine,
      isMistake
    );
  }, [
    uiSettings.showBestMoveArrow,
    explorationOverride,
    activePly,
    currentTopLine,
  ]);

  const squareStyles = useMemo(() => {
    if (explorationOverride) {
      const styles: Record<string, { backgroundColor: string }> = {};
      if (explorationOverride.from) {
        styles[explorationOverride.from] = {
          backgroundColor: 'rgba(129, 182, 76, 0.34)',
        };
      }
      if (explorationOverride.to) {
        styles[explorationOverride.to] = {
          backgroundColor: 'rgba(129, 182, 76, 0.54)',
        };
      }
      return styles;
    }
    if (!activePly) return {};
    const meta = CLASSIFICATION_META[activePly.classification];
    return {
      [activePly.from]: {
        backgroundColor: 'rgba(255, 255, 51, 0.30)',
      },
      [activePly.to]: {
        backgroundColor:
          meta.showBestMoveArrow || activePly.classification === 'brilliant'
            ? `${meta.color}50`
            : 'rgba(255, 255, 51, 0.42)',
      },
    };
  }, [explorationOverride, activePly]);

  const topSide: 'w' | 'b' = orientation === 'white' ? 'b' : 'w';
  const bottomSide: 'w' | 'b' = orientation === 'white' ? 'w' : 'b';

  const topPlayer = topSide === 'w' ? analysis.white : analysis.black;
  const bottomPlayer = bottomSide === 'w' ? analysis.white : analysis.black;

  const whiteResult =
    analysis.result === '1-0'
      ? '1'
      : analysis.result === '0-1'
        ? '0'
        : analysis.result === '1/2-1/2'
          ? '½'
          : undefined;
  const blackResult =
    analysis.result === '0-1'
      ? '1'
      : analysis.result === '1-0'
        ? '0'
        : analysis.result === '1/2-1/2'
          ? '½'
          : undefined;

  const theme = BOARD_THEMES[uiSettings.boardTheme];
  const maxWidthPx = BOARD_SIZE_PX[uiSettings.boardSize];
  const badgePos = useMemo(
    () =>
      !isExploring && activePly
        ? getSquareOverlayPosition(activePly.to, orientation)
        : null,
    [isExploring, activePly, orientation]
  );

  const canStepFirstOrPrev = explorationOverride
    ? explorationOverride.activeStep > 0
    : currentPlyIndex > 0;
  const canStepNextOrLast = explorationOverride
    ? explorationOverride.activeStep < explorationOverride.totalSteps
    : currentPlyIndex < totalPlies;

  return (
    <div
      className="flex flex-col gap-2.5 w-full mx-auto lg:mx-0"
      style={{ maxWidth: `${maxWidthPx}px` }}
      data-testid="board-panel"
      data-board-theme={theme.id}
      data-board-size={uiSettings.boardSize}
    >
      {/* Top Player Bar */}
      <PlayerBar
        side={topSide}
        player={topPlayer}
        isTurn={hasActiveBoard && currentTurn === topSide}
        opening={visibleOpening}
        showOpeningBadge
        resultBadge={topSide === 'w' ? whiteResult : blackResult}
        hasGame={hasGame}
      />

      {/* Mobile ECO badge when screen < sm */}
      {hasActiveBoard && visibleOpening.name && (
        <div className="flex sm:hidden items-center justify-between px-2 py-1 rounded bg-[#22211E] border border-white/8 text-xs">
          <span className="font-mono font-semibold text-[#D5A47D]">
            {visibleOpening.eco}
          </span>
          <span className="text-[#CFCBC2] truncate ml-2">
            {visibleOpening.name}
          </span>
        </div>
      )}

      {/* Eval Bar + Chessboard */}
      <div className="flex items-stretch gap-2.5 w-full">
        {uiSettings.showEvalBar && (
          <EvalBar
            evalCp={evalCp}
            evalMate={evalMate}
            orientation={orientation}
          />
        )}

        <div
          className="flex-1 aspect-square rounded-[4px] overflow-hidden border border-white/10 bg-[#242320] relative"
          data-testid="chessboard-container"
          data-ply={currentPlyIndex}
          data-exploring={isExploring ? 'true' : 'false'}
        >
          <Chessboard
            options={{
              id: 'game-review-board',
              position: positionFen,
              boardOrientation: orientation,
              arrows,
              squareStyles,
              showNotation: uiSettings.showCoordinates,
              allowDragging: Boolean(onPieceDropMove),
              onPieceDrop: ({ sourceSquare, targetSquare }) => {
                if (!targetSquare || !onPieceDropMove) return false;
                return onPieceDropMove(sourceSquare, targetSquare);
              },
              allowDrawingArrows: true,
              animationDurationInMs: uiSettings.animationMs,
              showAnimations: uiSettings.animationMs > 0,
              darkSquareStyle: { backgroundColor: theme.darkSquare },
              lightSquareStyle: { backgroundColor: theme.lightSquare },
              boardStyle: {
                borderRadius: '4px',
              },
              arrowOptions: {
                color: 'rgba(129, 182, 76, 0.92)',
                secondaryColor: 'rgba(247, 198, 49, 0.85)',
                tertiaryColor: 'rgba(230, 145, 44, 0.85)',
                colors: {
                  default: 'rgba(129, 182, 76, 0.92)',
                  shift: 'rgba(247, 198, 49, 0.85)',
                  ctrl: 'rgba(230, 145, 44, 0.85)',
                  alt: 'rgba(56, 189, 248, 0.85)',
                  meta: 'rgba(129, 182, 76, 0.92)',
                },
                arrowLengthReducerDenominator: 8,
                sameTargetArrowLengthReducerDenominator: 4,
                arrowWidthDenominator: 5.5,
                activeArrowWidthMultiplier: 1.25,
                opacity: 0.92,
                activeOpacity: 1,
                arrowStartOffset: 0.15,
              },
            }}
          />

          {uiSettings.showBoardBadges && !isExploring && activePly && badgePos && (
            <div
              className="pointer-events-none absolute z-20 flex items-start justify-end p-[2px] sm:p-[3px]"
              style={{
                left: `${badgePos.leftPct}%`,
                top: `${badgePos.topPct}%`,
                width: '12.5%',
                height: '12.5%',
              }}
            >
              <ClassificationBadge
                classification={activePly.classification}
                variant="board"
              />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Player Bar */}
      <PlayerBar
        side={bottomSide}
        player={bottomPlayer}
        isTurn={hasActiveBoard && currentTurn === bottomSide}
        resultBadge={bottomSide === 'w' ? whiteResult : blackResult}
        hasGame={hasGame}
      />

      {/* Playback Controls + Quick Best-Move Arrow Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 rounded-md bg-[#22211E] border border-white/8">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              explorationOverride
                ? onGoToExplorationStep?.(0)
                : onGoToPly(0)
            }
            disabled={!canStepFirstOrPrev}
            aria-label="First move"
            title="First move (Home)"
            className="h-10 w-9 sm:w-10 flex items-center justify-center rounded text-[#D8D5CC] hover:bg-white/10 hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[#81B64C]"
          >
            <ChevronFirst className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() =>
              explorationOverride
                ? onStepExploration?.(-1)
                : onGoToPly(Math.max(0, currentPlyIndex - 1))
            }
            disabled={!canStepFirstOrPrev}
            aria-label="Previous move"
            title="Previous move (Left Arrow)"
            className="h-10 w-9 sm:w-10 flex items-center justify-center rounded text-[#D8D5CC] hover:bg-white/10 hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[#81B64C]"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {explorationOverride ? (
            <button
              type="button"
              onClick={onExitExploration}
              data-testid="board-exit-exploration-btn"
              className="h-9 px-2.5 rounded bg-[#2E4F2F] hover:bg-[#3A633B] text-xs font-semibold text-[#C8F7A6] transition-colors whitespace-nowrap"
            >
              {hasGame ? 'Back to Game' : 'Reset Board'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={totalPlies === 0}
              aria-label={isPlaying ? 'Pause auto-play' : 'Play moves'}
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              className={`h-10 w-10 sm:w-11 flex items-center justify-center rounded font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#81B64C] ${
                isPlaying
                  ? 'bg-[#81B64C] text-[#141411]'
                  : 'bg-[#2E2C27] text-[#F2F2EE] hover:bg-[#3A3731]'
              }`}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              explorationOverride
                ? onStepExploration?.(1)
                : onGoToPly(Math.min(totalPlies, currentPlyIndex + 1))
            }
            disabled={!canStepNextOrLast}
            aria-label="Next move"
            title="Next move (Right Arrow)"
            className="h-10 w-9 sm:w-10 flex items-center justify-center rounded text-[#D8D5CC] hover:bg-white/10 hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[#81B64C]"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() =>
              explorationOverride
                ? onGoToExplorationStep?.(explorationOverride.totalSteps)
                : onGoToPly(totalPlies)
            }
            disabled={!canStepNextOrLast}
            aria-label="Last move"
            title="Last move (End)"
            className="h-10 w-9 sm:w-10 flex items-center justify-center rounded text-[#D8D5CC] hover:bg-white/10 hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[#81B64C]"
          >
            <ChevronLast className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className="font-mono text-xs text-[#9C9990] tabular-nums px-1"
            data-testid="ply-counter"
          >
            {explorationOverride
              ? `Line ${explorationOverride.activeStep}/${explorationOverride.totalSteps}`
              : `${currentPlyIndex}/${totalPlies}`}
          </span>

          <button
            type="button"
            onClick={onToggleBestArrow}
            aria-pressed={uiSettings.showBestMoveArrow}
            aria-label={
              uiSettings.showBestMoveArrow
                ? 'Turn off best move arrow'
                : 'Turn on best move arrow'
            }
            title="Toggle Engine Best-Move Arrow (A)"
            data-testid="toggle-best-arrow"
            className={`h-9 px-2.5 flex items-center gap-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#81B64C] ${
              uiSettings.showBestMoveArrow
                ? 'bg-[#81B64C]/20 text-[#9ED168] border border-[#81B64C]/40 hover:bg-[#81B64C]/30'
                : 'bg-[#2B2925] text-[#9C9990] border border-white/8 hover:text-[#E4E1D8]'
            }`}
          >
            <MoveUpRight className="w-3.5 h-3.5" />
            <span>Best Arrow</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={uiSettings.soundEnabled}
            aria-label={
              uiSettings.soundEnabled ? 'Mute move sounds' : 'Unmute move sounds'
            }
            title="Toggle move sounds (M)"
            data-testid="toggle-sound"
            className={`h-9 w-9 flex items-center justify-center rounded text-xs transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#81B64C] ${
              uiSettings.soundEnabled
                ? 'bg-[#2B2925] text-[#E4E1D8] border border-white/8 hover:bg-[#35322D]'
                : 'bg-[#22211E] text-[#7D7970] border border-white/6 hover:text-[#B8B4AA]'
            }`}
          >
            {uiSettings.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onFlipBoard}
            aria-label="Flip board"
            title="Flip board (F)"
            className="h-9 px-2.5 flex items-center gap-1.5 rounded text-xs font-medium text-[#D8D5CC] hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#81B64C]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Flip</span>
          </button>
        </div>
      </div>
    </div>
  );
}
