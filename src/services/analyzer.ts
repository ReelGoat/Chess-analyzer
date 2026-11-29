import { Chess } from 'chess.js';
import type {
  AnalyzeOptions,
  EcoOpening,
  EngineLine,
  GameAnalysisResult,
  PlyAnalysis,
} from '../types/chess';
import {
  calculateAccuracy,
  classifyWinPercentLoss,
  createEmptyClassificationCounts,
  evalToMoverWinPercent,
  evaluatePositionHeuristic,
  evaluateStaticWhiteCp,
  isBrilliantSacrifice,
  lookupEcoOpening,
  MATE_CP_EQUIVALENT,
  normalizeScoreToWhite,
  uciLineToSan,
} from '../utils/chessMath';

export const DEFAULT_LOCAL_API_URL = 'http://localhost:8000/analyze';
export const DEFAULT_ANALYSIS_DEPTH = 16;

export interface ParsedPgnGame {
  headers: Record<string, string>;
  initialFen: string;
  result: string;
  moves: Array<{
    ply: number;
    moveNumber: number;
    color: 'w' | 'b';
    san: string;
    uci: string;
    from: string;
    to: string;
    fenBefore: string;
    fenAfter: string;
  }>;
}

/**
 * Parses a PGN string using chess.js and extracts headers plus every ply's
 * before/after FEN, SAN, and UCI coordinates.
 */
export function parsePgnGame(pgnText: string): ParsedPgnGame {
  const trimmed = pgnText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    throw new Error('PGN input is empty. Paste a valid PGN game to analyze.');
  }

  const parser = new Chess();
  try {
    parser.loadPgn(trimmed, { strict: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid PGN syntax';
    throw new Error(`Could not parse PGN: ${message}`);
  }

  const verboseHistory = parser.history({ verbose: true });
  if (verboseHistory.length === 0) {
    throw new Error('No moves found in PGN. Check the move list format.');
  }

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(parser.getHeaders())) {
    if (v !== undefined) headers[k] = String(v);
  }

  const initialFen = headers.FEN || new Chess().fen();
  const replay = new Chess(initialFen);

  const moves: ParsedPgnGame['moves'] = [];
  for (let i = 0; i < verboseHistory.length; i++) {
    const histMove = verboseHistory[i];
    const fenBefore = replay.fen();
    const color = replay.turn();
    const moveNumber = Math.floor(i / 2) + 1;
    const executed = replay.move({
      from: histMove.from,
      to: histMove.to,
      promotion: histMove.promotion,
    });
    if (!executed) {
      throw new Error(`Illegal move encountered at ply ${i + 1}: ${histMove.san}`);
    }
    const fenAfter = replay.fen();
    const uci = `${executed.from}${executed.to}${executed.promotion ?? ''}`;
    moves.push({
      ply: i + 1,
      moveNumber,
      color,
      san: executed.san,
      uci,
      from: executed.from,
      to: executed.to,
      fenBefore,
      fenAfter,
    });
  }

  const result =
    headers.Result ||
    (replay.isCheckmate()
      ? replay.turn() === 'w'
        ? '0-1'
        : '1-0'
      : replay.isDraw()
        ? '1/2-1/2'
        : '*');

  return {
    headers,
    initialFen,
    result,
    moves,
  };
}

interface RawPositionEval {
  cp: number;
  mate?: number;
  topLines: EngineLine[];
}

interface UciEngineHandle {
  evaluate: (fen: string, depth: number, signal?: AbortSignal) => Promise<RawPositionEval>;
  dispose: () => void;
}

function parseUciInfoLine(
  line: string,
  fen: string,
  sideToMove: 'w' | 'b'
): { depth: number; multipv: number; engineLine: EngineLine } | null {
  if (!line.startsWith('info ') || !line.includes(' pv ') || !line.includes(' score ')) {
    return null;
  }
  if (/\b(lowerbound|upperbound)\b/.test(line)) {
    return null;
  }

  const depthMatch = line.match(/\bdepth\s+(\d+)/);
  const multipvMatch = line.match(/\bmultipv\s+(\d+)/);
  const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
  const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
  const pvMatch = line.match(/\bpv\s+(.+)$/);

  if (!pvMatch || (!cpMatch && !mateMatch)) return null;

  const depth = depthMatch ? Number(depthMatch[1]) : 1;
  const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;
  if (multipv > 2) return null;

  const pvMoves = pvMatch[1].trim().split(/\s+/);
  const firstUci = pvMoves[0];
  if (!firstUci || firstUci.length < 4) return null;

  const pvSan = uciLineToSan(fen, pvMoves, 5);
  const firstSan = pvSan[0] ?? firstUci;

  let cp = 0;
  let mate: number | undefined;
  if (mateMatch) {
    const rawMate = Number(mateMatch[1]);
    mate = normalizeScoreToWhite(rawMate, sideToMove);
    cp = mate > 0 ? MATE_CP_EQUIVALENT : -MATE_CP_EQUIVALENT;
  } else if (cpMatch) {
    cp = normalizeScoreToWhite(Number(cpMatch[1]), sideToMove);
  }

  return {
    depth,
    multipv,
    engineLine: {
      rank: (multipv === 2 ? 2 : 1) as 1 | 2,
      san: firstSan,
      uci: firstUci,
      from: firstUci.slice(0, 2),
      to: firstUci.slice(2, 4),
      cp,
      mate,
      pvSan,
      depth,
    },
  };
}

/**
 * Attempts to spawn a stockfish.js Web Worker and initialize UCI MultiPV 2.
 * Returns null if Web Workers or Stockfish fail in the current runtime.
 */
async function createStockfishWorkerHandle(): Promise<UciEngineHandle | null> {
  if (typeof Worker === 'undefined' || typeof window === 'undefined') {
    return null;
  }

  const wasmSupported =
    typeof WebAssembly === 'object' &&
    typeof WebAssembly.validate === 'function' &&
    WebAssembly.validate(Uint8Array.of(0x0, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00));

  const baseUrl =
    (typeof import.meta !== 'undefined' &&
      (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  const workerPaths = wasmSupported
    ? [
        `${normalizedBase}stockfish/stockfish-19-lite-single.js`,
        `${normalizedBase}stockfish/stockfish-19-asm.js`,
      ]
    : [`${normalizedBase}stockfish/stockfish-19-asm.js`];

  for (const workerUrl of workerPaths) {
    const handle = await tryInitWorker(workerUrl);
    if (handle) return handle;
  }

  return null;
}

function tryInitWorker(workerUrl: string): Promise<UciEngineHandle | null> {
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(workerUrl);
    } catch {
      resolve(null);
      return;
    }

    let settled = false;
    let currentListener: ((msg: string) => void) | null = null;

    const initTimeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        worker.terminate();
        resolve(null);
      }
    }, 10000);

    worker.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(initTimeout);
        worker.terminate();
        resolve(null);
      }
    };

    worker.onmessage = (event: MessageEvent) => {
      const msg = String(event.data ?? '').trim();
      if (!settled && msg === 'uciok') {
        worker.postMessage('setoption name Hash value 32');
        worker.postMessage('setoption name MultiPV value 2');
        worker.postMessage('isready');
        return;
      }
      if (!settled && msg === 'readyok') {
        settled = true;
        clearTimeout(initTimeout);
        worker.postMessage('ucinewgame');
        resolve(buildWorkerHandle());
        return;
      }
      if (currentListener) {
        currentListener(msg);
      }
    };

    try {
      worker.postMessage('uci');
    } catch {
      settled = true;
      clearTimeout(initTimeout);
      worker.terminate();
      resolve(null);
    }

    function buildWorkerHandle(): UciEngineHandle {
      return {
        evaluate(fen: string, depth: number, signal?: AbortSignal): Promise<RawPositionEval> {
          const chess = new Chess(fen);
          if (chess.isGameOver()) {
            const score = evaluateStaticWhiteCp(chess);
            const mate = chess.isCheckmate()
              ? chess.turn() === 'w'
                ? -1
                : 1
              : undefined;
            return Promise.resolve({
              cp: mate ? (mate > 0 ? MATE_CP_EQUIVALENT : -MATE_CP_EQUIVALENT) : score,
              mate,
              topLines: [],
            });
          }

          const sideToMove = chess.turn();
          return new Promise((res, rej) => {
            let maxDepthSeen = 0;
            const linesByRank = new Map<number, { depth: number; line: EngineLine }>();
            let done = false;

            const cleanup = () => {
              currentListener = null;
              clearTimeout(softStopTimer);
              clearTimeout(hardTimeoutTimer);
              signal?.removeEventListener('abort', onAbort);
            };

            const finish = () => {
              if (done) return;
              done = true;
              cleanup();

              const ranked = Array.from(linesByRank.values())
                .sort((a, b) => a.line.rank - b.line.rank)
                .map((x) => x.line);

              if (ranked.length === 0) {
                // Fallback to deterministic heuristic if Stockfish produced no lines
                res(evaluatePositionHeuristic(fen, 2));
                return;
              }

              res({
                cp: ranked[0].cp,
                mate: ranked[0].mate,
                topLines: ranked,
              });
            };

            const onAbort = () => {
              if (done) return;
              done = true;
              cleanup();
              try {
                worker.postMessage('stop');
              } catch {
                // ignore
              }
              rej(new DOMException('Analysis aborted', 'AbortError'));
            };

            signal?.addEventListener('abort', onAbort, { once: true });

            // Scale per-position Stockfish 19 NNUE search budget to target depth
            const softStopMs = depth >= 18 ? 1200 : depth >= 16 ? 700 : 420;
            const hardTimeoutMs = softStopMs + 1100;

            const softStopTimer = setTimeout(() => {
              if (!done) {
                try {
                  worker.postMessage('stop');
                } catch {
                  finish();
                }
              }
            }, softStopMs);

            const hardTimeoutTimer = setTimeout(() => {
              finish();
            }, hardTimeoutMs);

            currentListener = (msg: string) => {
              if (msg.startsWith('info ')) {
                const parsed = parseUciInfoLine(msg, fen, sideToMove);
                if (parsed) {
                  if (parsed.depth >= maxDepthSeen) {
                    maxDepthSeen = parsed.depth;
                  }
                  const existing = linesByRank.get(parsed.multipv);
                  if (!existing || parsed.depth >= existing.depth) {
                    linesByRank.set(parsed.multipv, {
                      depth: parsed.depth,
                      line: parsed.engineLine,
                    });
                  }
                }
              } else if (msg.startsWith('bestmove ')) {
                finish();
              }
            };

            worker.postMessage(`position fen ${fen}`);
            worker.postMessage(`go depth ${depth}`);
          });
        },
        dispose() {
          currentListener = null;
          worker.terminate();
        },
      };
    }
  });
}

/**
 * Calls a local HTTP Stockfish backend at `http://localhost:8000/analyze` when requested.
 */
async function analyzeViaLocalApi(
  pgnText: string,
  options: AnalyzeOptions
): Promise<GameAnalysisResult> {
  const url = options.localApiUrl ?? DEFAULT_LOCAL_API_URL;
  const depth = options.depth ?? DEFAULT_ANALYSIS_DEPTH;
  options.onProgress?.(0, 1, 'Connecting to local Stockfish server...');

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pgn: pgnText, depth }),
    signal: options.signal,
  });

  if (!response.ok) {
    throw new Error(
      `Local Stockfish API returned ${response.status} (${response.statusText}). Switch to Browser Engine or start ${url}.`
    );
  }

  const data = (await response.json()) as GameAnalysisResult;
  options.onProgress?.(1, 1, 'Complete');
  return {
    ...data,
    engineSource: 'local-api',
  };
}

/**
 * Main entry point for analyzing a PGN game.
 * Supports switching between Local Stockfish HTTP API and In-Browser evaluation
 * (Stockfish Web Worker at depth 14 with chess.js heuristic fallback).
 */
export async function analyzeGame(
  pgnText: string,
  options: AnalyzeOptions = {}
): Promise<GameAnalysisResult> {
  const mode = options.mode ?? 'browser';
  const depth = options.depth ?? DEFAULT_ANALYSIS_DEPTH;

  if (mode === 'local-api') {
    return analyzeViaLocalApi(pgnText, options);
  }

  const parsed = parsePgnGame(pgnText);
  const fensToEval = [parsed.initialFen, ...parsed.moves.map((m) => m.fenAfter)];
  const totalPositions = fensToEval.length;

  options.onProgress?.(0, totalPositions, 'Initializing Stockfish 19 NNUE...');

  const workerHandle = await createStockfishWorkerHandle();
  const engineSource: 'stockfish' | 'heuristic' = workerHandle ? 'stockfish' : 'heuristic';
  const evalCache = new Map<string, RawPositionEval>();

  const yieldToUi = () =>
    new Promise<void>((resolve) => {
      if (typeof setTimeout === 'function') {
        setTimeout(resolve, 0);
      } else {
        resolve();
      }
    });

  try {
    for (let i = 0; i < totalPositions; i++) {
      if (options.signal?.aborted) {
        throw new DOMException('Analysis aborted', 'AbortError');
      }

      const fen = fensToEval[i];
      if (!evalCache.has(fen)) {
        if (workerHandle) {
          const result = await workerHandle.evaluate(fen, depth, options.signal);
          evalCache.set(fen, result);
        } else {
          evalCache.set(fen, evaluatePositionHeuristic(fen, 2));
          if (i % 4 === 0) await yieldToUi();
        }
      }

      options.onProgress?.(
        i + 1,
        totalPositions,
        workerHandle
          ? `Stockfish 19 NNUE · ply ${i}/${totalPositions - 1} (d${depth})`
          : `Evaluating ply ${i}/${totalPositions - 1}`
      );
    }
  } finally {
    workerHandle?.dispose();
  }

  return buildGameAnalysisResult(parsed, evalCache, engineSource, depth);
}

export interface LivePositionEvalResult {
  cp: number;
  mate?: number;
  topLines: EngineLine[];
  engineSource: 'stockfish' | 'heuristic';
  engineName: string;
  depth: number;
}

let sharedLiveWorkerPromise: Promise<UciEngineHandle | null> | null = null;
let liveEvalQueue: Promise<void> = Promise.resolve();

function getSharedLiveWorker(): Promise<UciEngineHandle | null> {
  if (!sharedLiveWorkerPromise) {
    sharedLiveWorkerPromise = createStockfishWorkerHandle();
  }
  return sharedLiveWorkerPromise;
}

/**
 * Evaluates a single board FEN for interactive variation exploration using a
 * lazily-cached Stockfish 19 NNUE worker (or heuristic fallback if workers are unavailable).
 */
export function evaluatePositionLive(
  fen: string,
  depth = DEFAULT_ANALYSIS_DEPTH,
  signal?: AbortSignal
): Promise<LivePositionEvalResult> {
  const chess = new Chess(fen);
  if (chess.isGameOver()) {
    const terminal = evaluatePositionHeuristic(fen, 1);
    return Promise.resolve({
      ...terminal,
      engineSource: 'heuristic',
      engineName: 'Terminal Position',
      depth: 1,
    });
  }

  const run = async (): Promise<LivePositionEvalResult> => {
    if (signal?.aborted) {
      throw new DOMException('Analysis aborted', 'AbortError');
    }

    const handle = await getSharedLiveWorker();
    if (signal?.aborted) {
      throw new DOMException('Analysis aborted', 'AbortError');
    }

    if (!handle) {
      const heuristic = evaluatePositionHeuristic(fen, 2);
      return {
        ...heuristic,
        engineSource: 'heuristic',
        engineName: 'Browser Tactical Engine',
        depth: 2,
      };
    }

    try {
      const result = await handle.evaluate(fen, depth, signal);
      return {
        ...result,
        engineSource: 'stockfish',
        engineName: 'Stockfish 19 NNUE',
        depth: result.topLines[0]?.depth ?? depth,
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      // Dispose broken worker so next request spawns a clean instance
      handle.dispose();
      sharedLiveWorkerPromise = null;
      const heuristic = evaluatePositionHeuristic(fen, 2);
      return {
        ...heuristic,
        engineSource: 'heuristic',
        engineName: 'Browser Tactical Engine',
        depth: 2,
      };
    }
  };

  const chained = liveEvalQueue.then(run, run);
  liveEvalQueue = chained.then(
    () => undefined,
    () => undefined
  );
  return chained;
}

const GENERIC_OPENING_ECOS = new Set(['A00', 'A40', 'B00', 'C20', 'C40', 'D00']);

function cleanPgnHeader(val?: string): string | undefined {
  const trimmed = val?.trim();
  if (!trimmed || trimmed === '?' || trimmed === '-') return undefined;
  return trimmed;
}

function parseOpeningFromEcoUrl(ecoUrl?: string): string | undefined {
  if (!ecoUrl) return undefined;
  const idx = ecoUrl.indexOf('/openings/');
  if (idx === -1) return undefined;
  const slug = ecoUrl.slice(idx + '/openings/'.length).split(/[?#]/)[0];
  if (!slug) return undefined;
  const cleanSlug = slug.replace(/-\d+\.{1,3}[A-Za-z0-9+#=-].*$/, '');
  const words = cleanSlug.replace(/[-_]+/g, ' ').trim();
  return words || undefined;
}

function inferOpeningFromFirstMove(parsed: ParsedPgnGame): EcoOpening {
  const w1 = parsed.moves[0]?.san;
  if (w1 === 'e4') return { eco: 'B00', name: "King's Pawn Opening" };
  if (w1 === 'd4') return { eco: 'A40', name: "Queen's Pawn Game" };
  if (w1 === 'c4') return { eco: 'A10', name: 'English Opening' };
  if (w1 === 'Nf3') return { eco: 'A04', name: 'Reti Opening' };
  if (w1 === 'f4') return { eco: 'A02', name: 'Bird Opening' };
  if (w1 === 'b3') return { eco: 'A01', name: 'Nimzo-Larsen Attack' };
  if (w1 === 'g3') return { eco: 'A00', name: 'Hungarian Opening' };
  if (w1 === 'b4') return { eco: 'A00', name: 'Sokolsky Opening' };
  if (w1 === 'Nc3') return { eco: 'A00', name: 'Van Geet Opening' };
  if (w1 === 'e3') return { eco: 'A00', name: "Van't Kruijs Opening" };
  if (w1 === 'd3') return { eco: 'A00', name: 'Mieses Opening' };
  if (w1 === 'c3') return { eco: 'A00', name: 'Saragossa Opening' };
  if (w1) return { eco: 'A00', name: `Irregular Opening (1. ${w1})` };
  return { eco: 'A00', name: 'Starting Position' };
}

/**
 * Synchronously resolves the game's ECO opening and per-ply ECO milestones
 * using normalized FEN matching plus PGN Opening / ECOUrl headers.
 */
export function detectGameOpenings(parsed: ParsedPgnGame): {
  opening: EcoOpening;
  lastBookPly: number;
  plyOpenings: Map<number, EcoOpening>;
} {
  let detectedOpening: EcoOpening | undefined = lookupEcoOpening(parsed.initialFen);
  let lastBookPly = 0;
  const plyOpenings = new Map<number, EcoOpening>();

  for (const m of parsed.moves) {
    const match = lookupEcoOpening(m.fenAfter);
    if (match) {
      detectedOpening = match;
      lastBookPly = m.ply;
      plyOpenings.set(m.ply, match);
    }
  }

  const headerOpening =
    cleanPgnHeader(parsed.headers.Opening) ||
    parseOpeningFromEcoUrl(parsed.headers.ECOUrl);
  const headerEco = cleanPgnHeader(parsed.headers.ECO);

  const isCustomStartingFen =
    Boolean(parsed.headers.FEN) &&
    !parsed.initialFen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR ');

  let opening: EcoOpening;
  if (
    headerOpening &&
    (!detectedOpening || GENERIC_OPENING_ECOS.has(detectedOpening.eco))
  ) {
    opening = {
      eco: headerEco || detectedOpening?.eco || 'A00',
      name: headerOpening,
    };
  } else if (detectedOpening) {
    opening = detectedOpening;
  } else if (isCustomStartingFen) {
    opening = {
      eco: headerEco || 'A00',
      name: headerOpening || 'Custom Position',
    };
  } else {
    opening = inferOpeningFromFirstMove(parsed);
    if (headerEco) opening = { ...opening, eco: headerEco };
  }

  return { opening, lastBookPly, plyOpenings };
}

/**
 * Pure assembly function converting parsed PGN moves + position evaluations
 * into move classifications, accuracy scores, ECO tags, and player summaries.
 */
export function buildGameAnalysisResult(
  parsed: ParsedPgnGame,
  evalByFen: Map<string, RawPositionEval>,
  engineSource: 'stockfish' | 'heuristic' | 'local-api',
  depth: number
): GameAnalysisResult {
  const initialEval = evalByFen.get(parsed.initialFen) ?? {
    cp: 20,
    topLines: [],
  };

  const { opening, lastBookPly, plyOpenings } = detectGameOpenings(parsed);

  const whiteCounts = createEmptyClassificationCounts();
  const blackCounts = createEmptyClassificationCounts();
  const whiteLosses: number[] = [];
  const blackLosses: number[] = [];

  const plies: PlyAnalysis[] = parsed.moves.map((m) => {
    const evalBefore = evalByFen.get(m.fenBefore) ?? initialEval;
    const evalAfter = evalByFen.get(m.fenAfter) ?? { cp: 0, topLines: [] };

    const winPercentBefore = evalToMoverWinPercent(
      evalBefore.cp,
      m.color,
      evalBefore.mate
    );
    const winPercentAfter = evalToMoverWinPercent(
      evalAfter.cp,
      m.color,
      evalAfter.mate
    );

    const bestLine = evalBefore.topLines[0];
    const bestMoveUci = bestLine?.uci ?? m.uci;
    const bestMoveSan = bestLine?.san ?? m.san;
    const bestMoveFrom = bestLine?.from ?? m.from;
    const bestMoveTo = bestLine?.to ?? m.to;

    const playedIsBest = bestMoveUci === m.uci;
    const rawLoss = playedIsBest ? 0 : Math.max(0, winPercentBefore - winPercentAfter);
    const isBook = m.ply <= lastBookPly;
    const isSacrifice = isBrilliantSacrifice(
      m.fenBefore,
      m.uci,
      winPercentAfter,
      rawLoss,
      isBook
    );

    const missedMate =
      evalBefore.mate !== undefined &&
      ((m.color === 'w' && evalBefore.mate > 0) ||
        (m.color === 'b' && evalBefore.mate < 0)) &&
      !(evalAfter.mate !== undefined &&
        ((m.color === 'w' && evalAfter.mate > 0) ||
          (m.color === 'b' && evalAfter.mate < 0)));
    const isMiss =
      !isBook &&
      !playedIsBest &&
      rawLoss > 5.0 &&
      (missedMate || (winPercentBefore >= 75 && winPercentAfter >= 50));

    const classification = classifyWinPercentLoss(
      rawLoss,
      isBook,
      playedIsBest,
      isSacrifice,
      isMiss
    );

    if (m.color === 'w') {
      whiteCounts[classification]++;
      whiteLosses.push(isBook ? 0 : rawLoss);
    } else {
      blackCounts[classification]++;
      blackLosses.push(isBook ? 0 : rawLoss);
    }

    return {
      ply: m.ply,
      moveNumber: m.moveNumber,
      color: m.color,
      san: m.san,
      uci: m.uci,
      from: m.from,
      to: m.to,
      fenBefore: m.fenBefore,
      fenAfter: m.fenAfter,
      evalBeforeCp: evalBefore.cp,
      evalBeforeMate: evalBefore.mate,
      evalCp: evalAfter.cp,
      evalMate: evalAfter.mate,
      winPercentBefore,
      winPercentAfter,
      winPercentLoss: isBook ? 0 : rawLoss,
      classification,
      bestMoveSan,
      bestMoveUci,
      bestMoveFrom,
      bestMoveTo,
      topLinesBefore: evalBefore.topLines,
      topLinesAfter: evalAfter.topLines,
      opening: plyOpenings.get(m.ply),
    };
  });

  const reachedDepths = plies
    .map((p) => p.topLinesBefore[0]?.depth ?? 0)
    .filter((d) => d > 0);
  const effectiveDepth =
    reachedDepths.length > 0
      ? Math.round(
          reachedDepths.reduce((acc, d) => acc + d, 0) / reachedDepths.length
        )
      : depth;

  return {
    headers: parsed.headers,
    result: parsed.result,
    white: {
      name: parsed.headers.White || 'White',
      elo: parsed.headers.WhiteElo,
      accuracy: calculateAccuracy(whiteLosses),
      counts: whiteCounts,
    },
    black: {
      name: parsed.headers.Black || 'Black',
      elo: parsed.headers.BlackElo,
      accuracy: calculateAccuracy(blackLosses),
      counts: blackCounts,
    },
    opening,
    initialFen: parsed.initialFen,
    initialEval,
    plies,
    engineSource,
    engineName:
      engineSource === 'stockfish'
        ? 'Stockfish 19 NNUE'
        : engineSource === 'local-api'
          ? 'Local Stockfish API'
          : 'Browser Tactical Engine',
    depth: engineSource === 'stockfish' ? Math.max(1, effectiveDepth) : depth,
  };
}
