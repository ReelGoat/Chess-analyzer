export type MoveClassification =
  | 'brilliant'
  | 'book'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface EngineLine {
  rank: 1 | 2;
  san: string;
  uci: string;
  from: string;
  to: string;
  /** Centipawn evaluation normalized to White's perspective (+ = White advantage, - = Black advantage). */
  cp: number;
  /** Mate in N moves normalized to White's perspective (+ = White mates, - = Black mates). */
  mate?: number;
  pvSan: string[];
  depth?: number;
}

export interface EcoOpening {
  eco: string;
  name: string;
}

export interface PlyAnalysis {
  /** 1-indexed ply number (1 = White's 1st move, 2 = Black's 1st move, ...) */
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  /** Evaluation before the played move, normalized to White's perspective. */
  evalBeforeCp?: number;
  /** Mate score before the played move, normalized to White's perspective. */
  evalBeforeMate?: number;
  /** Evaluation after the played move, normalized to White's perspective. */
  evalCp: number;
  /** Mate score after the played move, normalized to White's perspective. */
  evalMate?: number;
  /** Mover's win percentage (0–100) before the move. */
  winPercentBefore: number;
  /** Mover's win percentage (0–100) after the move. */
  winPercentAfter: number;
  /** Non-negative win percentage lost by the mover. */
  winPercentLoss: number;
  classification: MoveClassification;
  bestMoveSan: string;
  bestMoveUci: string;
  bestMoveFrom: string;
  bestMoveTo: string;
  /** Top 1–2 engine lines for the position BEFORE this move was played. */
  topLinesBefore: EngineLine[];
  /** Top 1–2 engine lines for the position AFTER this move was played. */
  topLinesAfter: EngineLine[];
  opening?: EcoOpening;
}

export type ClassificationCounts = Record<MoveClassification, number>;

export interface PlayerSummary {
  name: string;
  elo?: string;
  accuracy: number;
  counts: ClassificationCounts;
}

export interface GameAnalysisResult {
  headers: Record<string, string>;
  result: string;
  white: PlayerSummary;
  black: PlayerSummary;
  opening: EcoOpening;
  initialFen: string;
  initialEval: {
    cp: number;
    mate?: number;
    topLines: EngineLine[];
  };
  plies: PlyAnalysis[];
  engineSource: 'stockfish' | 'heuristic' | 'local-api';
  engineName?: string;
  depth: number;
}

export type EngineMode = 'browser' | 'local-api';

export interface AnalyzeOptions {
  mode?: EngineMode;
  depth?: number;
  localApiUrl?: string;
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number, statusText?: string) => void;
}
