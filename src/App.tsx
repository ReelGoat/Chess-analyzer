import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ClipboardPaste,
  FolderOpen,
  History,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BoardPanel,
  type ExplorationBoardOverride,
} from './components/BoardPanel';
import { CoachBox } from './components/CoachBox';
import { MoveList } from './components/MoveList';
import { MoveSummaryTable } from './components/MoveSummaryTable';
import { OpeningInfoBox } from './components/OpeningInfoBox';
import { PgnPanel } from './components/PgnPanel';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { SavedGamesDrawer } from './components/SavedGamesDrawer';
import { TopLinesBanner } from './components/TopLinesBanner';
import { UiSettingsPanel } from './components/UiSettingsPanel';
import {
  analyzeGame,
  detectGameOpenings,
  evaluatePositionLive,
  parsePgnGame,
  type LivePositionEvalResult,
} from './services/analyzer';
import type { EngineLine, GameAnalysisResult } from './types/chess';
import {
  loadUiSettings,
  saveUiSettings,
  type UiSettings,
} from './types/uiSettings';
import { createEmptyClassificationCounts } from './utils/chessMath';
import { playChessMoveSound } from './utils/chessSounds';
import {
  buildExplorationFromBestMove,
  buildExplorationStepsFromSan,
  tryApplyLegalBoardMove,
  type ExplorationState,
} from './utils/exploration';
import {
  buildSavedGameEntry,
  deleteSavedGame,
  formatSavedDate,
  loadSavedGames,
  persistSavedGames,
  renameSavedGame,
  upsertSavedGame,
  type SavedGameEntry,
} from './utils/savedGames';

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const EMPTY_BOARD_ANALYSIS: GameAnalysisResult = {
  headers: {},
  result: '*',
  white: {
    name: 'White',
    accuracy: 0,
    counts: createEmptyClassificationCounts(),
  },
  black: {
    name: 'Black',
    accuracy: 0,
    counts: createEmptyClassificationCounts(),
  },
  opening: {
    eco: '',
    name: '',
  },
  initialFen: STARTING_FEN,
  initialEval: { cp: 20, topLines: [] },
  plies: [],
  engineSource: 'stockfish',
  depth: 14,
};

function createSkeletonAnalysis(pgnText: string): GameAnalysisResult | null {
  try {
    const parsed = parsePgnGame(pgnText);
    const { opening, lastBookPly, plyOpenings } = detectGameOpenings(parsed);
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
      opening,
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
        classification: m.ply <= lastBookPly ? 'book' : 'good',
        bestMoveSan: m.san,
        bestMoveUci: m.uci,
        bestMoveFrom: m.from,
        bestMoveTo: m.to,
        topLinesBefore: [],
        topLinesAfter: [],
        opening: plyOpenings.get(m.ply),
      })),
      engineSource: 'stockfish',
      depth: 16,
    };
  } catch {
    return null;
  }
}

export default function App() {
  const [pgnInput, setPgnInput] = useState<string>('');
  const [isPgnOpen, setIsPgnOpen] = useState<boolean>(true);
  const [uiSettings, setUiSettings] = useState<UiSettings>(() =>
    loadUiSettings()
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<GameAnalysisResult | null>(null);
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
  const [exploration, setExploration] = useState<ExplorationState | null>(null);
  const [liveEval, setLiveEval] = useState<LivePositionEvalResult | null>(null);
  const [isEvaluatingLive, setIsEvaluatingLive] = useState<boolean>(false);
  const [savedGames, setSavedGames] = useState<SavedGameEntry[]>(() =>
    loadSavedGames()
  );
  const [isSavedLogOpen, setIsSavedLogOpen] = useState<boolean>(false);
  const [activeSavedGameId, setActiveSavedGameId] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState<boolean>(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const liveEvalAbortRef = useRef<AbortController | null>(null);
  const liveEvalCacheRef = useRef<Map<string, LivePositionEvalResult>>(new Map());
  const savedFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSavedGameIdRef = useRef<string | null>(null);
  const lastSoundPlyRef = useRef<{ ply: number; pliesLen: number }>({
    ply: 0,
    pliesLen: 0,
  });

  useEffect(() => {
    activeSavedGameIdRef.current = activeSavedGameId;
  }, [activeSavedGameId]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      liveEvalAbortRef.current?.abort();
      if (savedFeedbackTimerRef.current) {
        clearTimeout(savedFeedbackTimerRef.current);
      }
    };
  }, []);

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

  const handleToggleSound = useCallback(() => {
    setUiSettings((prev) => {
      const next = { ...prev, soundEnabled: !prev.soundEnabled };
      saveUiSettings(next);
      return next;
    });
  }, []);

  const runAnalysis = useCallback(
    async (textToAnalyze: string, linkedSavedId: string | null = null) => {
      abortControllerRef.current?.abort();
      liveEvalAbortRef.current?.abort();
      liveEvalCacheRef.current.clear();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setActiveSavedGameId(linkedSavedId);
      setJustSaved(false);
      setIsPlaying(false);
      setExploration(null);
      setLiveEval(null);
      setIsEvaluatingLive(false);
      setError(null);

      try {
        parsePgnGame(textToAnalyze);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid PGN input.');
        setIsPgnOpen(true);
        setIsAnalyzing(false);
        return;
      }

      const skeleton = createSkeletonAnalysis(textToAnalyze);
      if (skeleton) {
        lastSoundPlyRef.current = { ply: 0, pliesLen: skeleton.plies.length };
        setAnalysis(skeleton);
        setCurrentPlyIndex(0);
        setIsPgnOpen(false);
      }

      setIsAnalyzing(true);
      setProgress({
        completed: 0,
        total: 1,
        statusText: 'Loading Stockfish 19 NNUE engine...',
      });

      try {
        const result = await analyzeGame(textToAnalyze, {
          mode: 'browser',
          depth: uiSettings.engineDepth,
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

          // If this game is already saved in the log, enrich it with final accuracies & cached analysis
          const targetId = linkedSavedId ?? activeSavedGameIdRef.current;
          setSavedGames((prev) => {
            const trimmedPgn = textToAnalyze.trim();
            const matchIdx = prev.findIndex(
              (item) =>
                (targetId && item.id === targetId) ||
                (item.sourceType === 'pgn' && item.pgn.trim() === trimmedPgn)
            );
            if (matchIdx === -1) return prev;
            const next = prev.map((item, idx) =>
              idx === matchIdx
                ? {
                    ...item,
                    whiteAccuracy: result.white.accuracy,
                    blackAccuracy: result.black.accuracy,
                    opening: result.opening,
                    cachedAnalysis: result,
                  }
                : item
            );
            return persistSavedGames(next);
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Failed to analyze the PGN game.'
        );
        setIsPgnOpen(true);
      } finally {
        if (abortControllerRef.current === controller) {
          setIsAnalyzing(false);
        }
      }
    },
    [uiSettings.engineDepth]
  );

  // Global paste listener so pasting a PGN anywhere on the page loads & analyzes it
  useEffect(() => {
    const onWindowPaste = (e: ClipboardEvent) => {
      if (isSettingsOpen || isSavedLogOpen) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'textarea' || tag === 'input' || tag === 'select') {
        return;
      }
      const pasted = e.clipboardData?.getData('text') ?? '';
      if (!pasted.trim()) return;
      try {
        parsePgnGame(pasted);
        e.preventDefault();
        setPgnInput(pasted);
        void runAnalysis(pasted);
      } catch {
        // Ignore arbitrary non-PGN text pasted outside the textarea
      }
    };

    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [isSettingsOpen, isSavedLogOpen, runAnalysis]);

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

  const activeExplorationStep = useMemo(() => {
    if (!exploration || exploration.activeStep <= 0) return undefined;
    return exploration.moves[exploration.activeStep - 1];
  }, [exploration]);

  const exploredFen = useMemo(() => {
    if (!exploration) return undefined;
    return activeExplorationStep
      ? activeExplorationStep.fenAfter
      : exploration.baseFen;
  }, [exploration, activeExplorationStep]);

  // Live Stockfish 19 NNUE evaluation whenever user steps or plays inside an explored line
  useEffect(() => {
    liveEvalAbortRef.current?.abort();
    if (!exploredFen) {
      setLiveEval(null);
      setIsEvaluatingLive(false);
      return;
    }

    const cacheKey = `${exploredFen}|d${uiSettings.engineDepth}`;
    const cached = liveEvalCacheRef.current.get(cacheKey);
    if (cached) {
      setLiveEval(cached);
      setIsEvaluatingLive(false);
      return;
    }

    const controller = new AbortController();
    liveEvalAbortRef.current = controller;
    setIsEvaluatingLive(true);

    evaluatePositionLive(exploredFen, uiSettings.engineDepth, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        liveEvalCacheRef.current.set(cacheKey, res);
        setLiveEval(res);
        setIsEvaluatingLive(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setIsEvaluatingLive(false);
      });

    return () => {
      controller.abort();
    };
  }, [exploredFen, uiSettings.engineDepth]);

  const activePly = useMemo(() => {
    if (!analysis || currentPlyIndex === 0) return undefined;
    return analysis.plies[currentPlyIndex - 1];
  }, [analysis, currentPlyIndex]);

  const currentTopLines = useMemo(() => {
    if (!analysis) return [];
    if (currentPlyIndex === 0) return analysis.initialEval.topLines;
    return activePly?.topLinesAfter ?? [];
  }, [analysis, currentPlyIndex, activePly]);

  const handleExitExploration = useCallback(() => {
    liveEvalAbortRef.current?.abort();
    if (exploration) {
      lastSoundPlyRef.current = {
        ply: exploration.returnPlyIndex,
        pliesLen: analysis?.plies.length ?? 0,
      };
      setCurrentPlyIndex(exploration.returnPlyIndex);
    }
    setExploration(null);
    setLiveEval(null);
    setIsEvaluatingLive(false);
  }, [exploration, analysis]);

  const handleGoToExplorationStep = useCallback(
    (step: number) => {
      if (!exploration) return;
      const clamped = Math.max(0, Math.min(exploration.moves.length, step));
      if (clamped !== exploration.activeStep && clamped > 0 && uiSettings.soundEnabled) {
        const moved = exploration.moves[clamped - 1];
        if (moved) playChessMoveSound(moved.san);
      }
      setExploration({ ...exploration, activeStep: clamped });
    },
    [exploration, uiSettings.soundEnabled]
  );

  const handleStepExploration = useCallback(
    (delta: number) => {
      if (!exploration) return;
      handleGoToExplorationStep(exploration.activeStep + delta);
    },
    [exploration, handleGoToExplorationStep]
  );

  // Keyboard navigation (Left/Right arrows, Home/End, Space, Escape, F, A, M)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'textarea' || tag === 'input' || tag === 'select') {
        return;
      }
      if (isSettingsOpen || isSavedLogOpen) return;
      if (!analysis && !exploration) return;

      if (exploration) {
        if (e.key === 'Escape') {
          e.preventDefault();
          handleExitExploration();
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleStepExploration(-1);
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleStepExploration(1);
          return;
        }
        if (e.key === 'Home') {
          e.preventDefault();
          handleGoToExplorationStep(0);
          return;
        }
        if (e.key === 'End') {
          e.preventDefault();
          handleGoToExplorationStep(exploration.moves.length);
          return;
        }
      }

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setOrientation((prev) => (prev === 'white' ? 'black' : 'white'));
        return;
      }
      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleToggleBestArrow();
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleSound();
        return;
      }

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
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    analysis,
    currentPlyIndex,
    isSettingsOpen,
    isSavedLogOpen,
    exploration,
    handleExitExploration,
    handleStepExploration,
    handleGoToExplorationStep,
    handleToggleBestArrow,
    handleToggleSound,
  ]);

  // Play classic wooden piece sound whenever stepping onto a game move
  useEffect(() => {
    if (!analysis || exploration) {
      if (!analysis) lastSoundPlyRef.current = { ply: 0, pliesLen: 0 };
      return;
    }
    const prev = lastSoundPlyRef.current;
    const plyChanged = prev.ply !== currentPlyIndex || prev.pliesLen !== analysis.plies.length;
    lastSoundPlyRef.current = {
      ply: currentPlyIndex,
      pliesLen: analysis.plies.length,
    };
    if (!plyChanged || currentPlyIndex <= 0 || !uiSettings.soundEnabled) {
      return;
    }
    const movedPly = analysis.plies[currentPlyIndex - 1];
    if (movedPly) {
      playChessMoveSound(movedPly.san);
    }
  }, [analysis, exploration, currentPlyIndex, uiSettings.soundEnabled]);

  const handleGoToPly = useCallback((plyIndex: number) => {
    liveEvalAbortRef.current?.abort();
    setExploration(null);
    setLiveEval(null);
    setIsEvaluatingLive(false);
    setIsPlaying(false);
    setCurrentPlyIndex(plyIndex);
  }, []);

  const handleTryBestMove = useCallback(() => {
    if (!analysis || !activePly) return;
    setIsPlaying(false);
    const bestLine = activePly.topLinesBefore[0];
    const pvSan =
      bestLine && bestLine.uci === activePly.bestMoveUci
        ? bestLine.pvSan
        : [activePly.bestMoveSan];
    const next = buildExplorationFromBestMove(
      activePly.fenBefore,
      activePly.bestMoveUci,
      pvSan,
      activePly.ply - 1,
      currentPlyIndex,
      `Best was ${activePly.bestMoveSan}`
    );
    if (!next) return;
    setCurrentPlyIndex(Math.max(0, activePly.ply - 1));
    setExploration(next);
    if (uiSettings.soundEnabled && next.moves[0]) {
      playChessMoveSound(next.moves[0].san);
    }
  }, [analysis, activePly, currentPlyIndex, uiSettings.soundEnabled]);

  const handleTryTopLine = useCallback(
    (line: EngineLine, upToMoveIndex = 0) => {
      if (!analysis && !exploration) return;
      setIsPlaying(false);

      if (exploration && exploredFen) {
        const prefix = exploration.moves.slice(0, exploration.activeStep);
        const pvMoves = line.pvSan.length > 0 ? line.pvSan : [line.san];
        const added = buildExplorationStepsFromSan(exploredFen, pvMoves, 6);
        if (added.length === 0) return;
        const targetStep = Math.min(
          prefix.length + added.length,
          prefix.length + 1 + upToMoveIndex
        );
        setExploration({
          ...exploration,
          moves: [...prefix, ...added],
          activeStep: targetStep,
        });
        const landed = added[Math.min(upToMoveIndex, added.length - 1)];
        if (uiSettings.soundEnabled && landed) {
          playChessMoveSound(landed.san);
        }
        return;
      }

      if (!analysis) return;
      const baseFen = activePly ? activePly.fenAfter : analysis.initialFen;
      const next = buildExplorationFromBestMove(
        baseFen,
        line.uci,
        line.pvSan,
        currentPlyIndex,
        currentPlyIndex,
        `Engine line ${line.san}`
      );
      if (!next) return;
      const targetStep = Math.min(next.moves.length, upToMoveIndex + 1);
      setExploration({ ...next, activeStep: targetStep });
      const landed = next.moves[targetStep - 1];
      if (uiSettings.soundEnabled && landed) {
        playChessMoveSound(landed.san);
      }
    },
    [
      analysis,
      exploration,
      exploredFen,
      activePly,
      currentPlyIndex,
      uiSettings.soundEnabled,
    ]
  );

  const handlePieceDropMove = useCallback(
    (sourceSquare: string, targetSquare: string): boolean => {
      const currentFen =
        exploredFen ??
        (activePly
          ? activePly.fenAfter
          : (analysis?.initialFen ?? STARTING_FEN));
      const step = tryApplyLegalBoardMove(currentFen, sourceSquare, targetSquare);
      if (!step) return false;

      setIsPlaying(false);
      if (exploration) {
        const prefix = exploration.moves.slice(0, exploration.activeStep);
        setExploration({
          ...exploration,
          branchLabel:
            prefix.length === 0
              ? analysis
                ? `Played ${step.san}`
                : 'Free Play'
              : exploration.branchLabel,
          moves: [...prefix, step],
          activeStep: prefix.length + 1,
        });
      } else {
        setExploration({
          anchorPlyIndex: analysis ? currentPlyIndex : 0,
          returnPlyIndex: analysis ? currentPlyIndex : 0,
          branchLabel: analysis ? `Played ${step.san}` : 'Free Play',
          baseFen: currentFen,
          moves: [step],
          activeStep: 1,
        });
      }

      if (uiSettings.soundEnabled) {
        playChessMoveSound(step.san);
      }
      return true;
    },
    [analysis, exploredFen, activePly, exploration, currentPlyIndex, uiSettings.soundEnabled]
  );

  const handleTogglePlay = useCallback(() => {
    if (!analysis || exploration) return;
    setIsPlaying((prev) => {
      if (!prev && currentPlyIndex >= analysis.plies.length) {
        setCurrentPlyIndex(0);
      }
      return !prev;
    });
  }, [analysis, exploration, currentPlyIndex]);

  const handleFlipBoard = useCallback(() => {
    setOrientation((prev) => (prev === 'white' ? 'black' : 'white'));
  }, []);

  const handleClear = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    liveEvalAbortRef.current?.abort();
    liveEvalAbortRef.current = null;
    liveEvalCacheRef.current.clear();
    setActiveSavedGameId(null);
    setJustSaved(false);
    setIsPlaying(false);
    setIsAnalyzing(false);
    setExploration(null);
    setLiveEval(null);
    setIsEvaluatingLive(false);
    setPgnInput('');
    setAnalysis(null);
    setCurrentPlyIndex(0);
    setError(null);
    setIsPgnOpen(true);
  }, []);

  const canSaveCurrentGame =
    Boolean(analysis) || Boolean(exploration && exploration.activeStep > 0);

  const handleSaveCurrentGame = useCallback(() => {
    const isExploringBranch = Boolean(exploration && exploration.activeStep > 0);
    const entry = buildSavedGameEntry({
      analysis,
      exploration,
      currentPlyIndex,
      pgnInput,
      isAnalyzing,
      existingId: isExploringBranch ? undefined : activeSavedGameId,
    });
    if (!entry) return;

    setSavedGames((prev) => {
      const next = upsertSavedGame(prev, entry);
      const persisted = persistSavedGames(next);
      return persisted;
    });

    setActiveSavedGameId(entry.id);
    setJustSaved(true);
    if (savedFeedbackTimerRef.current) {
      clearTimeout(savedFeedbackTimerRef.current);
    }
    savedFeedbackTimerRef.current = setTimeout(() => {
      setJustSaved(false);
    }, 2200);
  }, [
    analysis,
    exploration,
    currentPlyIndex,
    pgnInput,
    isAnalyzing,
    activeSavedGameId,
  ]);

  const handleLoadSavedGame = useCallback(
    (entry: SavedGameEntry) => {
      setIsSavedLogOpen(false);
      setPgnInput(entry.pgn);

      if (entry.cachedAnalysis) {
        abortControllerRef.current?.abort();
        abortControllerRef.current = null;
        liveEvalAbortRef.current?.abort();
        liveEvalAbortRef.current = null;
        liveEvalCacheRef.current.clear();

        lastSoundPlyRef.current = {
          ply: 0,
          pliesLen: entry.cachedAnalysis.plies.length,
        };
        setActiveSavedGameId(entry.id);
        setJustSaved(false);
        setIsPlaying(false);
        setIsAnalyzing(false);
        setExploration(null);
        setLiveEval(null);
        setIsEvaluatingLive(false);
        setError(null);
        setAnalysis(entry.cachedAnalysis);
        setCurrentPlyIndex(0);
        setIsPgnOpen(false);
        return;
      }

      void runAnalysis(entry.pgn, entry.id);
    },
    [runAnalysis]
  );

  const handleRenameSavedGame = useCallback((id: string, newTitle: string) => {
    setSavedGames((prev) => persistSavedGames(renameSavedGame(prev, id, newTitle)));
  }, []);

  const handleDeleteSavedGame = useCallback((id: string) => {
    setSavedGames((prev) => persistSavedGames(deleteSavedGame(prev, id)));
    setActiveSavedGameId((prev) => (prev === id ? null : prev));
  }, []);

  const handlePastePgn = useCallback(
    (pastedPgn: string) => {
      void runAnalysis(pastedPgn);
    },
    [runAnalysis]
  );

  const handleAnalyzeClick = useCallback(() => {
    void runAnalysis(pgnInput);
  }, [pgnInput, runAnalysis]);

  const explorationOverride: ExplorationBoardOverride | null = useMemo(() => {
    if (!exploration || !exploredFen) return null;
    const fallbackCp = activePly
      ? activePly.evalCp
      : analysis?.initialEval.cp ?? 20;
    const fallbackMate = activePly
      ? activePly.evalMate
      : analysis?.initialEval.mate;
    return {
      fen: exploredFen,
      from: activeExplorationStep?.from,
      to: activeExplorationStep?.to,
      evalCp: liveEval ? liveEval.cp : fallbackCp,
      evalMate: liveEval ? liveEval.mate : fallbackMate,
      topLine: liveEval?.topLines[0],
      branchLabel: exploration.branchLabel,
      activeStep: exploration.activeStep,
      totalSteps: exploration.moves.length,
    };
  }, [
    exploration,
    exploredFen,
    activeExplorationStep,
    liveEval,
    activePly,
    analysis,
  ]);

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

  const displayedAnalysis = analysis ?? EMPTY_BOARD_ANALYSIS;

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

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {(analysis || exploration) && (
              <span className="hidden lg:inline text-xs text-[#8E8B82] whitespace-nowrap mr-1">
                ← / → step · A arrow
              </span>
            )}
            {canSaveCurrentGame && (
              <button
                type="button"
                onClick={handleSaveCurrentGame}
                aria-label={justSaved ? 'Saved to log' : 'Save game'}
                data-testid="save-game-btn"
                className={`px-2.5 sm:px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#81B64C] ${
                  justSaved
                    ? 'bg-[#81B64C]/25 border border-[#81B64C]/50 text-[#B8F07A]'
                    : 'bg-[#2A2824] hover:bg-[#35322D] text-[#E4E1D8]'
                }`}
              >
                {justSaved ? (
                  <BookmarkCheck className="w-3.5 h-3.5 text-[#9ED168]" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5 text-[#9ED168]" />
                )}
                <span className="hidden sm:inline">
                  {justSaved ? 'Saved' : 'Save Game'}
                </span>
                <span className="sm:hidden">{justSaved ? 'Saved' : 'Save'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsSavedLogOpen(true)}
              aria-label={`Saved Games Log (${savedGames.length})`}
              data-testid="open-saved-log-btn"
              className="px-2.5 sm:px-3 py-1.5 rounded bg-[#2A2824] hover:bg-[#35322D] text-xs font-medium text-[#E4E1D8] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#81B64C]"
            >
              <History className="w-3.5 h-3.5 text-[#D5A47D]" />
              <span className="hidden sm:inline">
                Saved Log
                {savedGames.length > 0 ? ` (${savedGames.length})` : ''}
              </span>
              {savedGames.length > 0 && (
                <span className="sm:hidden font-mono tabular-nums">
                  {savedGames.length}
                </span>
              )}
            </button>
            {(analysis || exploration) && (
              <button
                type="button"
                onClick={handleClear}
                aria-label={analysis ? 'New Game' : 'Reset Board'}
                data-testid="new-game-button"
                className="px-2.5 sm:px-3 py-1.5 rounded bg-[#2A2824] hover:bg-[#35322D] text-xs font-medium text-[#E4E1D8] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#81B64C]"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#9C9990]" />
                <span className="hidden sm:inline">
                  {analysis ? 'New Game' : 'Reset Board'}
                </span>
              </button>
            )}
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Customize UI"
              data-testid="customize-ui-button"
              className="px-2.5 sm:px-3 py-1.5 rounded bg-[#2A2824] hover:bg-[#35322D] text-xs font-medium text-[#E4E1D8] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#81B64C]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#9ED168]" />
              <span className="hidden sm:inline">Customize</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Game Review Workspace */}
      <main className="flex-1 max-w-[1220px] w-full mx-auto px-4 sm:px-6 py-4 sm:py-5">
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
              analysis={displayedAnalysis}
              currentPlyIndex={analysis ? currentPlyIndex : 0}
              orientation={orientation}
              isPlaying={isPlaying}
              currentTopLine={analysis ? currentTopLines[0] : undefined}
              uiSettings={uiSettings}
              explorationOverride={explorationOverride}
              exploration={exploration}
              onGoToPly={handleGoToPly}
              onTogglePlay={handleTogglePlay}
              onFlipBoard={handleFlipBoard}
              onToggleBestArrow={handleToggleBestArrow}
              onToggleSound={handleToggleSound}
              onPieceDropMove={handlePieceDropMove}
              onStepExploration={handleStepExploration}
              onGoToExplorationStep={handleGoToExplorationStep}
              onExitExploration={handleExitExploration}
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
              engineDepth={uiSettings.engineDepth}
              progress={progress}
              error={error}
              onToggleOpen={() => setIsPgnOpen((o) => !o)}
              onPgnChange={setPgnInput}
              onPastePgn={handlePastePgn}
              onClear={handleClear}
              onAnalyze={handleAnalyzeClick}
            />

            {analysis || exploration ? (
              <>
                {uiSettings.showCoachBox && (
                  <CoachBox
                    analysis={displayedAnalysis}
                    currentPlyIndex={analysis ? currentPlyIndex : 0}
                    isAnalyzing={isAnalyzing}
                    currentTopLine={analysis ? currentTopLines[0] : undefined}
                    exploration={exploration}
                    isEvaluatingLive={isEvaluatingLive}
                    liveTopLines={liveEval?.topLines ?? []}
                    onTryBestMove={analysis ? handleTryBestMove : undefined}
                    onTryTopLine={handleTryTopLine}
                    onStepExploration={handleStepExploration}
                    onGoToExplorationStep={handleGoToExplorationStep}
                    onExitExploration={handleExitExploration}
                  />
                )}

                {uiSettings.showOpeningBox && (
                  <OpeningInfoBox
                    opening={displayedAnalysis.opening}
                    plies={displayedAnalysis.plies}
                    currentPlyIndex={analysis ? currentPlyIndex : 0}
                    exploredFen={exploredFen}
                    exploration={exploration}
                  />
                )}

                {uiSettings.showTopLines && (
                  <TopLinesBanner
                    topLines={
                      exploration ? (liveEval?.topLines ?? []) : currentTopLines
                    }
                    activePly={analysis ? activePly : undefined}
                    engineSource={
                      exploration
                        ? (liveEval?.engineSource ?? displayedAnalysis.engineSource)
                        : displayedAnalysis.engineSource
                    }
                    engineName={
                      exploration
                        ? (liveEval?.engineName ?? displayedAnalysis.engineName)
                        : displayedAnalysis.engineName
                    }
                    depth={
                      exploration
                        ? (liveEval?.depth ?? uiSettings.engineDepth)
                        : displayedAnalysis.depth
                    }
                    isAnalyzing={exploration ? isEvaluatingLive : isAnalyzing}
                    isExploring={Boolean(exploration)}
                    onPlayEngineLine={handleTryTopLine}
                    onTryBestMove={analysis ? handleTryBestMove : undefined}
                  />
                )}

                {analysis && uiSettings.showSummaryTable && (
                  <MoveSummaryTable
                    white={analysis.white}
                    black={analysis.black}
                  />
                )}

                {analysis && (
                  <MoveList
                    plies={analysis.plies}
                    currentPlyIndex={currentPlyIndex}
                    onSelectPly={handleGoToPly}
                  />
                )}
              </>
            ) : (
              <>
                <section
                  aria-label="Get Started"
                  data-testid="empty-review-prompt"
                  className="rounded-md bg-[#22211E] border border-white/8 p-5 flex flex-col gap-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-7 h-7 rounded bg-[#2C2A25] border border-white/10 flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <ClipboardPaste className="w-4 h-4 text-[#9ED168]" />
                    </span>
                    <h2 className="text-sm font-semibold text-[#F2F2EE]">
                      Paste a PGN to analyze a game
                    </h2>
                  </div>
                  <p className="text-xs text-[#B8B4AA] leading-relaxed">
                    Paste any game PGN into the box above—or anywhere on this
                    page—to load the game immediately. Built-in Stockfish 19
                    NNUE evaluates every move right in your browser with move
                    logos and Coach explanations.
                  </p>
                </section>

                {savedGames.length > 0 && (
                  <section
                    aria-label="Recent Saved Games"
                    data-testid="saved-games-preview"
                    className="rounded-md bg-[#22211E] border border-white/8 p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <History className="w-3.5 h-3.5 text-[#D5A47D]" />
                        <h2 className="text-xs font-semibold text-[#C8C5BC] tracking-wide">
                          Saved Games Log
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsSavedLogOpen(true)}
                        className="text-[11px] font-medium text-[#9ED168] hover:text-[#B8F07A] transition-colors"
                      >
                        View all ({savedGames.length})
                      </button>
                    </div>

                    <div className="flex flex-col divide-y divide-white/6 rounded bg-[#1B1A17] border border-white/6 overflow-hidden">
                      {savedGames.slice(0, 3).map((entry) => (
                        <div
                          key={entry.id}
                          className="px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-[#F2F2EE] truncate">
                              {entry.title}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-[#9C9990] truncate">
                              <span className="font-mono text-[#D5A47D] shrink-0">
                                {entry.opening.eco}
                              </span>
                              <span className="truncate">
                                {entry.opening.name}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0">
                                {formatSavedDate(entry.savedAt)}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleLoadSavedGame(entry)}
                            className="h-7 px-2.5 rounded bg-[#2A2824] hover:bg-[#35322D] text-[11px] font-medium text-[#A8E36B] flex items-center gap-1 shrink-0 transition-colors"
                          >
                            <FolderOpen className="w-3 h-3" />
                            <span>Load</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </aside>
        </div>
      </main>

      <SavedGamesDrawer
        isOpen={isSavedLogOpen}
        entries={savedGames}
        activeSavedGameId={activeSavedGameId}
        onLoadGame={handleLoadSavedGame}
        onRenameGame={handleRenameSavedGame}
        onDeleteGame={handleDeleteSavedGame}
        onClose={() => setIsSavedLogOpen(false)}
      />

      <UiSettingsPanel
        isOpen={isSettingsOpen}
        settings={uiSettings}
        onChange={handleUiSettingsChange}
        onClose={() => setIsSettingsOpen(false)}
      />

      <OfflineIndicator />
    </div>
  );
}
