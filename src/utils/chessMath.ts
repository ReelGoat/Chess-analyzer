import { Chess, Move } from 'chess.js';
import ecoDictionary from '../data/ecoOpenings.json';
import type {
  ClassificationCounts,
  EcoOpening,
  EngineLine,
  MoveClassification,
  PlyAnalysis,
} from '../types/chess';

export interface BoardArrow {
  startSquare: string;
  endSquare: string;
  color: string;
}

/**
 * Computes engine arrows for the chessboard when enabled:
 * - Green arrow for the missed best move if the played move was an inaccuracy, mistake, or blunder.
 * - Next best move arrow from the engine's top line for the current board position.
 */
export function computeEngineArrows(
  showBestMoveArrow: boolean,
  activePly: PlyAnalysis | undefined,
  currentTopLine: EngineLine | undefined,
  isMistakeClassification: boolean
): BoardArrow[] {
  if (!showBestMoveArrow) return [];

  const arrows: BoardArrow[] = [];
  let hasCorrectionArrow = false;

  if (
    activePly &&
    isMistakeClassification &&
    (activePly.bestMoveFrom !== activePly.from ||
      activePly.bestMoveTo !== activePly.to)
  ) {
    arrows.push({
      startSquare: activePly.bestMoveFrom,
      endSquare: activePly.bestMoveTo,
      color: 'rgba(129, 182, 76, 0.92)',
    });
    hasCorrectionArrow = true;
  }

  if (currentTopLine && currentTopLine.from && currentTopLine.to) {
    const duplicate = arrows.some(
      (a) =>
        a.startSquare === currentTopLine.from &&
        a.endSquare === currentTopLine.to
    );
    if (!duplicate) {
      arrows.push({
        startSquare: currentTopLine.from,
        endSquare: currentTopLine.to,
        color: hasCorrectionArrow
          ? 'rgba(56, 189, 248, 0.85)'
          : 'rgba(129, 182, 76, 0.92)',
      });
    }
  }

  return arrows;
}

const ECO_MAP = ecoDictionary as Record<string, EcoOpening>;

export const MATE_CP_EQUIVALENT = 10000;

/**
 * Normalizes a FEN string to `<board> <turn> <castling>` for ECO opening matching
 * regardless of halfmove clock, move number, or en-passant square differences.
 */
export function normalizeFenKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return `${parts[0] ?? ''} ${parts[1] ?? 'w'} ${parts[2] ?? '-'}`;
}

export function lookupEcoOpening(fen: string): EcoOpening | undefined {
  const key = normalizeFenKey(fen);
  return ECO_MAP[key];
}

/**
 * Converts centipawns (from a player's perspective) to Win Percentage (0–100)
 * using the Lichess sigmoid formula:
 * 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)
 */
export function cpToWinPercent(cp: number): number {
  const clamped = Math.max(-2000, Math.min(2000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Computes White's Win Percentage (0–100) from a White-normalized evaluation.
 */
export function evalToWhiteWinPercent(cp: number, mate?: number): number {
  if (mate !== undefined && mate !== 0) {
    return mate > 0 ? 100 : 0;
  }
  return cpToWinPercent(cp);
}

/**
 * Converts White-normalized evaluation to the mover's Win Percentage (0–100).
 */
export function evalToMoverWinPercent(
  cp: number,
  color: 'w' | 'b',
  mate?: number
): number {
  const whiteWin = evalToWhiteWinPercent(cp, mate);
  return color === 'w' ? whiteWin : 100 - whiteWin;
}

/**
 * Classifies a move based on Win Percentage Loss and book/best status.
 */
export function classifyWinPercentLoss(
  winPercentLoss: number,
  isBook: boolean,
  playedIsBest: boolean,
  isSacrifice = false,
  isMiss = false
): MoveClassification {
  if (isBook) return 'book';
  if (isSacrifice && (playedIsBest || winPercentLoss <= 2.0)) return 'brilliant';
  if (playedIsBest || winPercentLoss <= 0.5) return 'best';
  if (winPercentLoss <= 2.0) return 'excellent';
  if (winPercentLoss <= 5.0) return 'good';
  if (isMiss) return 'miss';
  if (winPercentLoss <= 10.0) return 'inaccuracy';
  if (winPercentLoss <= 20.0) return 'mistake';
  return 'blunder';
}

/**
 * Detects whether a non-book, sound top move involves a genuine piece sacrifice
 * (e.g., placing a minor piece, rook, or queen onto an attacked square for less
 * immediate material than it risks).
 */
export function isBrilliantSacrifice(
  fenBefore: string,
  moveUci: string,
  winPercentAfter: number,
  winPercentLoss: number,
  isBook: boolean
): boolean {
  if (isBook || winPercentLoss > 2.0 || winPercentAfter < 48) {
    return false;
  }
  if (moveUci.length < 4) return false;

  const chess = new Chess(fenBefore);
  const from = moveUci.slice(0, 2);
  const to = moveUci.slice(2, 4);
  const promotion = moveUci.length > 4 ? moveUci[4] : undefined;

  let executed: Move;
  try {
    executed = chess.move({ from, to, promotion });
  } catch {
    return false;
  }

  // Only consider non-pawn, non-king piece sacrifices
  if (executed.piece === 'p' || executed.piece === 'k') {
    return false;
  }

  const mover = executed.color;
  const movedValue = PIECE_VALUES[executed.piece] ?? 0;
  const capturedValue = executed.captured ? (PIECE_VALUES[executed.captured] ?? 0) : 0;

  // Check all legal opponent recaptures onto the destination square
  const legalRecaptures = chess
    .moves({ verbose: true })
    .filter((m) => m.to === executed.to);

  if (legalRecaptures.length === 0) {
    return false;
  }

  const minAttackerValue = Math.min(
    ...legalRecaptures.map((m) => PIECE_VALUES[m.piece] ?? 100)
  );
  const isDefended = chess.attackers(executed.to, mover).length > 0;
  const worstRecaptureCost = isDefended ? minAttackerValue : 0;
  const netSacrifice = movedValue - capturedValue - worstRecaptureCost;

  return netSacrifice >= 100;
}

/**
 * Converts per-move win percentage losses into a Chess.com-style 0–100 accuracy score.
 * Book moves count with 0 loss so standard openings don't penalize players.
 */
export function calculateAccuracy(winPercentLosses: number[]): number {
  if (winPercentLosses.length === 0) return 100;
  let sum = 0;
  for (const rawLoss of winPercentLosses) {
    const loss = Math.max(0, rawLoss);
    const moveAcc = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
    sum += Math.max(0, Math.min(100, moveAcc));
  }
  return Math.round((sum / winPercentLosses.length) * 10) / 10;
}

/**
 * Formats a White-normalized evaluation for the evaluation bar and engine lines.
 */
export function formatEvalLabel(cp: number, mate?: number): string {
  if (mate !== undefined && mate !== 0) {
    return mate > 0 ? `M${mate}` : `-M${Math.abs(mate)}`;
  }
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

/**
 * Maps a White-normalized evaluation to the White portion height (0–100%) on the eval bar.
 */
export function computeEvalBarWhitePercent(cp: number, mate?: number): number {
  if (mate !== undefined && mate !== 0) {
    return mate > 0 ? 100 : 0;
  }
  const winPct = cpToWinPercent(cp);
  return Math.max(4, Math.min(96, winPct));
}

export function createEmptyClassificationCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    book: 0,
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

/**
 * Normalizes a Stockfish UCI score (reported from side-to-move's perspective)
 * into White's perspective.
 */
export function normalizeScoreToWhite(
  score: number,
  sideToMove: 'w' | 'b'
): number {
  return sideToMove === 'w' ? score : -score;
}

/**
 * Converts a UCI move sequence into SAN moves starting from `fen`.
 */
export function uciLineToSan(fen: string, uciMoves: string[], maxMoves = 5): string[] {
  const chess = new Chess(fen);
  const sans: string[] = [];
  for (let i = 0; i < Math.min(uciMoves.length, maxMoves); i++) {
    const uci = uciMoves[i];
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    try {
      const move = chess.move({ from, to, promotion });
      if (!move) break;
      sans.push(move.san);
    } catch {
      break;
    }
  }
  return sans;
}

// ---------------------------------------------------------------------------
// Fast In-Browser Heuristic Alpha-Beta Fallback Evaluator
// Used when WebAssembly / Web Workers are blocked or unavailable, and in tests.
// ---------------------------------------------------------------------------

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0 -> rank 1 at index 7)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 27, 27, 10, 5, 5],
  [0, 0, 0, 24, 24, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -22, -22, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 12, 16, 16, 12, 0, -30],
  [-30, 5, 16, 22, 22, 16, 5, -30],
  [-30, 0, 16, 22, 22, 16, 0, -30],
  [-30, 5, 12, 16, 16, 12, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 8, 12, 12, 8, 0, -10],
  [-10, 6, 6, 12, 12, 6, 6, -10],
  [-10, 0, 12, 12, 12, 12, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 6, 0, 0, 0, 0, 6, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [8, 14, 14, 14, 14, 14, 14, 8],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 4, 8, 8, 4, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_MID_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

function getPstBonus(type: string, color: 'w' | 'b', row: number, col: number): number {
  const r = color === 'w' ? row : 7 - row;
  switch (type) {
    case 'p':
      return PAWN_PST[r][col];
    case 'n':
      return KNIGHT_PST[r][col];
    case 'b':
      return BISHOP_PST[r][col];
    case 'r':
      return ROOK_PST[r][col];
    case 'q':
      return QUEEN_PST[r][col];
    case 'k':
      return KING_MID_PST[r][col];
    default:
      return 0;
  }
}

/**
 * Static material + piece-square + tactical mobility evaluation from White's perspective.
 */
export function evaluateStaticWhiteCp(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -MATE_CP_EQUIVALENT : MATE_CP_EQUIVALENT;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const val = PIECE_VALUES[sq.type] + getPstBonus(sq.type, sq.color, r, c);
      if (sq.color === 'w') {
        score += val;
        if (sq.type === 'b') whiteBishops++;
      } else {
        score -= val;
        if (sq.type === 'b') blackBishops++;
      }
    }
  }

  if (whiteBishops >= 2) score += 30;
  if (blackBishops >= 2) score -= 30;

  // Mild check bonus
  if (chess.inCheck()) {
    score += chess.turn() === 'w' ? -25 : 25;
  }

  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const scoreMove = (m: Move): number => {
      let s = 0;
      if (m.captured) {
        s += 10 * (PIECE_VALUES[m.captured] ?? 100) - (PIECE_VALUES[m.piece] ?? 100);
      }
      if (m.promotion) {
        s += PIECE_VALUES[m.promotion] ?? 900;
      }
      if (m.san.includes('+')) s += 45;
      if (m.san.includes('#')) s += 50000;
      return s;
    };
    return scoreMove(b) - scoreMove(a);
  });
}

function alphaBetaWhite(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  plyFromRoot: number
): number {
  if (chess.isCheckmate()) {
    // Prefer faster mates
    return chess.turn() === 'w'
      ? -MATE_CP_EQUIVALENT + plyFromRoot
      : MATE_CP_EQUIVALENT - plyFromRoot;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }
  if (depth <= 0) {
    return evaluateStaticWhiteCp(chess);
  }

  const ordered = orderMoves(chess.moves({ verbose: true }));
  // At depth 1 (leaf reply scan), search all tactical replies (captures/checks/promotions)
  // plus top quiet moves so fallback stays sub-second per game without missing hung pieces.
  const moves =
    depth === 1
      ? ordered.filter(
          (m, idx) =>
            idx < 6 || m.captured || m.promotion || m.san.includes('+') || m.san.includes('#')
        )
      : ordered;
  const maximizing = chess.turn() === 'w';

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = alphaBetaWhite(chess, depth - 1, alpha, beta, plyFromRoot + 1);
      chess.undo();
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = alphaBetaWhite(chess, depth - 1, alpha, beta, plyFromRoot + 1);
      chess.undo();
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (alpha >= beta) break;
    }
    return best;
  }
}

function scoreToCpAndMate(whiteScore: number): { cp: number; mate?: number } {
  const abs = Math.abs(whiteScore);
  if (abs >= MATE_CP_EQUIVALENT - 100) {
    const pliesToMate = Math.max(1, MATE_CP_EQUIVALENT - abs);
    const mateMoves = Math.ceil(pliesToMate / 2);
    return {
      cp: whiteScore > 0 ? MATE_CP_EQUIVALENT : -MATE_CP_EQUIVALENT,
      mate: whiteScore > 0 ? mateMoves : -mateMoves,
    };
  }
  return { cp: Math.round(whiteScore) };
}

/**
 * Evaluates a position using an alpha-beta search with material + mobility + PST heuristics,
 * returning the White-normalized evaluation and top-2 engine lines.
 */
export function evaluatePositionHeuristic(
  fen: string,
  searchDepth = 2
): { cp: number; mate?: number; topLines: EngineLine[] } {
  const chess = new Chess(fen);

  if (chess.isGameOver()) {
    const staticScore = evaluateStaticWhiteCp(chess);
    return { ...scoreToCpAndMate(staticScore), topLines: [] };
  }

  const legalMoves = orderMoves(chess.moves({ verbose: true }));
  const isWhiteTurn = chess.turn() === 'w';

  const evaluated: Array<{
    move: Move;
    score: number;
    cp: number;
    mate?: number;
  }> = [];

  for (const m of legalMoves) {
    chess.move(m);
    const val = alphaBetaWhite(
      chess,
      Math.max(0, searchDepth - 1),
      -Infinity,
      Infinity,
      1
    );
    chess.undo();
    const parsed = scoreToCpAndMate(val);
    evaluated.push({ move: m, score: val, ...parsed });
  }

  evaluated.sort((a, b) => (isWhiteTurn ? b.score - a.score : a.score - b.score));

  const top = evaluated.slice(0, 2);
  const topLines: EngineLine[] = top.map((item, idx) => {
    const uci = `${item.move.from}${item.move.to}${item.move.promotion ?? ''}`;
    return {
      rank: (idx === 0 ? 1 : 2) as 1 | 2,
      san: item.move.san,
      uci,
      from: item.move.from,
      to: item.move.to,
      cp: item.cp,
      mate: item.mate,
      pvSan: [item.move.san],
    };
  });

  const best = top[0];
  return {
    cp: best ? best.cp : 0,
    mate: best?.mate,
    topLines,
  };
}
