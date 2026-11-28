import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { BoardPanel } from './components/BoardPanel';
import { CoachBox } from './components/CoachBox';
import { MoveList } from './components/MoveList';
import { MoveSummaryTable } from './components/MoveSummaryTable';
import { PgnPanel } from './components/PgnPanel';
import { TopLinesBanner } from './components/TopLinesBanner';
import { UiSettingsPanel } from './components/UiSettingsPanel';
import { SAMPLE_PGN } from './data/samplePgn';
import { analyzeGame, parsePgnGame } from './services/analyzer';
import type { EngineMode, GameAnalysisResult } from './types/chess';
import {
  loadUiSettings,
  saveUiSettings,
  type UiSettings,
} from './types/uiSettings';
import { createEmptyClassificationCounts } from './utils/chessMath';

function createSkeletonAnalysis(pgnText: string): GameAnalysisResult | null {
  try {
    const parsed = parsePgnGame(pgnText);
    return {
      headers: parsed.headers,
      result: parsed.result,
      white: {
        name: parsed.headers.White || 'White',
        elo: parsed.headers.WhiteElo,
        accuracy: 0,
        counts: createEmptyClassificationCounts(),
      },
      black: {
        name: parsed.headers.Black || 'Black',
        elo: parsed.headers.BlackElo,
        accuracy: 0,
        counts: createEmptyClassificationCounts(),
      },
      opening: {
        eco: parsed.headers.ECO || 'A00',
        name: parsed.headers.Opening || 'Analyzing opening...',
      },
      initialFen: parsed.initialFen,
      initialEval: { cp: 20, topLines: [] },
      plies: parsed.moves.map((m) => ({
        ply: m.ply,
        moveNumber: m.moveNumber,
        color: m.color,
        san: m.san,
        uci: m.uci,
        from: m.from,
        to: m.to,
        fenBefore: m.fenBefore,
        fenAfter: m.fenAfter,
        evalCp: 20,
        winPercentBefore: 50,
        winPercentAfter: 50,
        winPercentLoss: 0,
        classification: 'good',
        bestMoveSan: m.san,
        bestMoveUci: m.uci,
        bestMoveFrom: m.from,
        bestMoveTo: m.to,
        topLinesBefore: [],
        topLinesAfter: [],
      })),
      engineSource: 'heuristic',
      depth: 14,
    };
  } catch {
    return null;
  }
}

export default function App() {
  const [pgnInput, setPgnInput] = useState<string>(SAMPLE_PGN);
  const [isPgnOpen, setIsPgnOpen] = useState<boolean>(false);
  const [engineMode, setEngineMode] = useState<EngineMode>('browser');
  const [uiSettings, setUiSettings] = useState<UiSettings>(() =>
    loadUiSettings()
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<GameAnalysisResult | null>(() =>
    createSkeletonAnalysis(SAMPLE_PGN)
  );
  const [currentPlyIndex, setCurrentPlyIndex] = useState<number>(0);
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [progress, setProgress] = useState<{
    completed: number;
    total: number;
    statusText?: string;
  }>({ completed: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const handleUiSettingsChange = useCallback((next: UiSettings) => {
    setUiSettings(next);
    saveUiSettings(next);
  }, []);

  const handleToggleBestArrow = useCallback(() => {
    setUiSettings((prev) => {
      const next = { ...prev, showBestMoveArrow: !prev.showBestMoveArrow };
      saveUiSettings(next);
      return next;
    });
  }, []);

  const runAnalysis = useCallback(
    async (textToAnalyze: string, modeOverride?: EngineMode) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsPlaying(false);
      setError(null);

      try {
        parsePgnGame(textToAnalyze);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid PGN input.');
        setIsAnalyzing(false);
        return;
      }

      setIsAnalyzing(true);
      setProgress({ completed: 0, total: 1, statusText: 'Preparing analysis...' });

      try {
        const result = await analyzeGame(textToAnalyze, {
          mode: modeOverride ?? engineMode,
          depth: 14,
          signal: controller.signal,
          onProgress: (completed, total, statusText) => {
            setProgress({ completed, total, statusText });
          },
        });
        if (!controller.signal.aborted) {
          setAnalysis(result);
          setCurrentPlyIndex((prev) =>
            prev <= result.plies.length ? prev : 0
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Failed to analyze the PGN game.'
        );
      } finally {
        if (abortControllerRef.current === controller) {
          setIsAnalyzing(false);
        }
      }
    },
    [engineMode]
  );

  // Run initial analysis for the preloaded sample PGN on mount
  useEffect(() => {
    void runAnalysis(SAMPLE_PGN, 'browser');
    return () => {
      abortControllerRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-step playback interval
  useEffect(() => {
    if (!isPlaying || !analysis) return;
    const total = analysis.plies.length;
    if (currentPlyIndex >= total) {
      setIsPlaying(false);
      return;
    }

    const timer = setInterval(() => {
      setCurrentPlyIndex((prev) => {
        if (prev + 1 >= total) {
          setIsPlaying(false);
          return total;
        }
        return prev + 1;
      });
    }, 750);

    return () => clearInterval(timer);
  }, [isPlaying, analysis, currentPlyIndex]);

  // Keyboard navigation (Left/Right arrows, Home/End, Space, F, A)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'textarea' || tag === 'input' || tag === 'select') {
        return;
      }
      if (isSettingsOpen) return;
      if (!analysis) return;
      const total = analysis.plies.length;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentPlyIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentPlyIndex((prev) => Math.min(total, prev + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentPlyIndex(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentPlyIndex(total);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((prev) => {
          if (!prev && currentPlyIndex >= total) {
            setCurrentPlyIndex(0);
          }
          return !prev;
        });
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setOrientation((prev) => (prev === 'white' ? 'black' : 'white'));
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleToggleBestArrow();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [analysis, currentPlyIndex, isSettingsOpen, handleToggleBestArrow]);

  const activePly = useMemo(() => {
    if (!analysis || currentPlyIndex === 0) return undefined;
    return analysis.plies[currentPlyIndex - 1];
  }, [analysis, currentPlyIndex]);

  const currentTopLines = useMemo(() => {
    if (!analysis) return [];
    if (currentPlyIndex === 0) return analysis.initialEval.topLines;
    return activePly?.topLinesAfter ?? [];
  }, [analysis, currentPlyIndex, activePly]);

  const handleGoToPly = useCallback((plyIndex: number) => {
    setIsPlaying(false);
    setCurrentPlyIndex(plyIndex);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (!analysis) return;
    setIsPlaying((prev) => {
      if (!prev && currentPlyIndex >= analysis.plies.length) {
        setCurrentPlyIndex(0);
      }
      return !prev;
    });
  }, [analysis, currentPlyIndex]);

  const handleFlipBoard = useCallback(() => {
    setOrientation((prev) => (prev === 'white' ? 'black' : 'white'));
  }, []);

  const handleLoadSample = useCallback(() => {
    setPgnInput(SAMPLE_PGN);
    setCurrentPlyIndex(0);
    void runAnalysis(SAMPLE_PGN);
  }, [runAnalysis]);

  const handleAnalyzeClick = useCallback(() => {
    setCurrentPlyIndex(0);
    void runAnalysis(pgnInput);
  }, [pgnInput, runAnalysis]);

  const rawEvent = analysis?.headers.Event?.trim();
  const eventLabel = rawEvent && rawEvent !== '?' ? rawEvent : undefined;
  const rawDate = analysis?.headers.Date?.trim();
  const dateLabel = rawDate && !rawDate.includes('?') ? rawDate : undefined;

  const gridColsClass =
    uiSettings.boardSide === 'right'
      ? uiSettings.boardSize === 'compact'
        ? 'lg:grid-cols-[minmax(340px,1fr)_480px]'
        : uiSettings.boardSize === 'large'
          ? 'lg:grid-cols-[minmax(340px,1fr)_672px]'
          : 'lg:grid-cols-[minmax(340px,1fr)_600px]'
      : uiSettings.boardSize === 'compact'
        ? 'lg:grid-cols-[480px_minmax(340px,1fr)]'
        : uiSettings.boardSize === 'large'
          ? 'lg:grid-cols-[672px_minmax(340px,1fr)]'
          : 'lg:grid-cols-[600px_minmax(340px,1fr)]';

  return (
    <div className="min-h-screen bg-[#161512] text-[#ECECE9] flex flex-col">
      {/* Compact Header */}
      <header className="border-b border-white/8 bg-[#1C1B18]">
        <div className="max-w-[1220px] mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              KnightSight
            </span>
            {(eventLabel || dateLabel) && (
              <div className="hidden sm:flex items-center gap-2 text-xs text-[#9C9990] truncate">
                <span aria-hidden="true">·</span>
                {eventLabel && <span className="truncate">{eventLabel}</span>}
                {eventLabel && dateLabel && <span aria-hidden="true">·</span>}
                {dateLabel && (
                  <span className="font-mono tabular-nums shrink-0">
                    {dateLabel}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline text-xs text-[#8E8B82] whitespace-nowrap mr-1">
              ← / → step · A arrow
            </span>
            <button
              type="button"
              onClick={handleLoadSample}
              className="px-3 py-1.5 rounded bg-[#2A2824] hover:bg-[#35322D] text-xs font-medium text-[#E4E1D8] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#81B64C]"
            >
              Sample Game
            </button>
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Customize UI"
              data-testid="customize-ui-button"
              className="px-3 py-1.5 rounded bg-[#2A2824] hover:bg-[#35322D] text-xs font-medium text-[#E4E1D8] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#81B64C]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#9ED168]" />
              <span>Customize</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Game Review Workspace */}
      <main className="flex-1 max-w-[1220px] w-full mx-auto px-4 sm:px-6 py-4 sm:py-5">
        {analysis ? (
          <div
            className={`grid grid-cols-1 ${gridColsClass} gap-5 items-start`}
            data-testid="workspace-grid"
            data-board-side={uiSettings.boardSide}
          >
            {/* Board Column */}
            <div
              className={
                uiSettings.boardSide === 'right' ? 'lg:order-2' : 'lg:order-1'
              }
            >
              <BoardPanel
                analysis={analysis}
                currentPlyIndex={currentPlyIndex}
                orientation={orientation}
                isPlaying={isPlaying}
                currentTopLine={currentTopLines[0]}
                uiSettings={uiSettings}
                onGoToPly={handleGoToPly}
                onTogglePlay={handleTogglePlay}
                onFlipBoard={handleFlipBoard}
                onToggleBestArrow={handleToggleBestArrow}
              />
            </div>

            {/* Analysis Panel Column */}
            <aside
              aria-label="Analysis details"
              className={`flex flex-col gap-3 w-full ${
                uiSettings.boardSide === 'right' ? 'lg:order-1' : 'lg:order-2'
              }`}
            >
              <PgnPanel
                pgnInput={pgnInput}
                isOpen={isPgnOpen}
                isAnalyzing={isAnalyzing}
                progress={progress}
                error={error}
                engineMode={engineMode}
                onToggleOpen={() => setIsPgnOpen((o) => !o)}
                onPgnChange={setPgnInput}
                onEngineModeChange={setEngineMode}
                onLoadSample={handleLoadSample}
                onAnalyze={handleAnalyzeClick}
              />

              {uiSettings.showCoachBox && (
                <CoachBox
                  analysis={analysis}
                  currentPlyIndex={currentPlyIndex}
                  isAnalyzing={isAnalyzing}
                />
              )}

              {uiSettings.showTopLines && (
                <TopLinesBanner
                  topLines={currentTopLines}
                  activePly={activePly}
                  engineSource={analysis.engineSource}
                  depth={analysis.depth}
                  isAnalyzing={isAnalyzing}
                />
              )}

              {uiSettings.showSummaryTable && (
                <MoveSummaryTable
                  white={analysis.white}
                  black={analysis.black}
                />
              )}

              <MoveList
                plies={analysis.plies}
                currentPlyIndex={currentPlyIndex}
                onSelectPly={handleGoToPly}
              />
            </aside>
          </div>
        ) : (
          <div className="rounded-md bg-[#22211E] border border-white/8 p-8 text-center">
            <p className="text-sm text-[#C8C5BC] mb-4">
              No valid chess game loaded.
            </p>
            <button
              type="button"
              onClick={handleLoadSample}
              className="px-4 py-2 rounded bg-[#81B64C] text-[#141510] text-xs font-bold"
            >
              Load Sample Game
            </button>
          </div>
        )}
      </main>

      <UiSettingsPanel
        isOpen={isSettingsOpen}
        settings={uiSettings}
        onChange={handleUiSettingsChange}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}
