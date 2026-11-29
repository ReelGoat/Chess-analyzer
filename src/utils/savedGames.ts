import { Chess } from 'chess.js';
import type { EcoOpening, GameAnalysisResult } from '../types/chess';
import type { ExplorationState } from './exploration';
import { getVisibleEcoOpening } from './openingGuide';

export type SavedGameSourceType = 'pgn' | 'free-play' | 'variation';
export type SavedGameResultFilter = 'all' | '1-0' | '0-1' | '1/2-1/2' | '*';

export interface SavedGameEntry {
  id: string;
  title: string;
  pgn: string;
  whiteName: string;
  whiteElo?: string;
  whiteAccuracy?: number;
  blackName: string;
  blackElo?: string;
  blackAccuracy?: number;
  result: string;
  opening: EcoOpening;
  moveCount: number;
  plyCount: number;
  sourceType: SavedGameSourceType;
  savedAt: string;
  cachedAnalysis?: GameAnalysisResult;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

export const SAVED_GAMES_STORAGE_KEY = 'knightsight_saved_games_v1';
const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MAX_SAVED_GAMES = 60;

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSavedGames(storage?: StorageLike | null): SavedGameEntry[] {
  const store = storage ?? getDefaultStorage();
  if (!store) return [];
  try {
    const raw = store.getItem(SAVED_GAMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedGameEntry =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.pgn === 'string' &&
          typeof item.title === 'string'
      )
      .sort(
        (a, b) =>
          new Date(b.savedAt || 0).getTime() - new Date(a.savedAt || 0).getTime()
      );
  } catch {
    return [];
  }
}

export function persistSavedGames(
  entries: SavedGameEntry[],
  storage?: StorageLike | null
): SavedGameEntry[] {
  const normalized = [...entries]
    .sort(
      (a, b) =>
        new Date(b.savedAt || 0).getTime() - new Date(a.savedAt || 0).getTime()
    )
    .slice(0, MAX_SAVED_GAMES);

  const store = storage ?? getDefaultStorage();
  if (!store) return normalized;

  try {
    store.setItem(SAVED_GAMES_STORAGE_KEY, JSON.stringify(normalized));
    return normalized;
  } catch {
    // Strip cachedAnalysis starting from oldest entries to fit browser storage quota
    const compacted = normalized.map((item) => ({ ...item }));
    for (let i = compacted.length - 1; i >= 0; i--) {
      if (compacted[i].cachedAnalysis) {
        delete compacted[i].cachedAnalysis;
        try {
          store.setItem(SAVED_GAMES_STORAGE_KEY, JSON.stringify(compacted));
          return compacted;
        } catch {
          // Keep stripping older cached analyses
        }
      }
    }
    return compacted;
  }
}

export function buildPgnFromMoves(
  initialFen: string,
  headers: Record<string, string>,
  sanMoves: string[],
  result = '*'
): string {
  const chess = new Chess(initialFen || STARTING_FEN);
  if (initialFen && initialFen !== STARTING_FEN) {
    chess.setHeader('SetUp', '1');
    chess.setHeader('FEN', initialFen);
  }
  for (const [k, v] of Object.entries(headers)) {
    if (v && k !== 'SetUp' && k !== 'FEN') {
      chess.setHeader(k, v);
    }
  }
  if (!headers.Result) {
    chess.setHeader('Result', result);
  }

  for (const san of sanMoves) {
    try {
      const moved = chess.move(san);
      if (!moved) break;
    } catch {
      break;
    }
  }
  return chess.pgn();
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `game_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function isPlaceholderName(name: string): boolean {
  const trimmed = name.trim();
  return !trimmed || trimmed === '?' || trimmed === 'White' || trimmed === 'Black';
}

export interface BuildSavedGameInput {
  analysis: GameAnalysisResult | null;
  exploration: ExplorationState | null;
  currentPlyIndex: number;
  pgnInput: string;
  isAnalyzing: boolean;
  customTitle?: string;
  existingId?: string | null;
  nowIso?: string;
}

export function buildSavedGameEntry(input: BuildSavedGameInput): SavedGameEntry | null {
  const {
    analysis,
    exploration,
    currentPlyIndex,
    pgnInput,
    isAnalyzing,
    customTitle,
    existingId,
    nowIso,
  } = input;

  const savedAt = nowIso ?? new Date().toISOString();

  // Check if user is in Free Play or actively exploring a divergent line
  const hasExplorationMoves = Boolean(exploration && exploration.activeStep > 0);
  const basePlies =
    analysis && exploration
      ? analysis.plies.slice(0, exploration.anchorPlyIndex)
      : [];
  const branchMoves =
    exploration && exploration.activeStep > 0
      ? exploration.moves.slice(0, exploration.activeStep)
      : [];

  const isFreePlay = !analysis && hasExplorationMoves;
  const divergedFromGame =
    Boolean(analysis && exploration && hasExplorationMoves) &&
    (() => {
      const effectiveUcis = [
        ...basePlies.map((p) => p.uci),
        ...branchMoves.map((m) => m.uci),
      ];
      if (effectiveUcis.length > analysis!.plies.length) return true;
      return effectiveUcis.some((u, i) => u !== analysis!.plies[i]?.uci);
    })();

  if (isFreePlay || divergedFromGame) {
    const sanMoves = [
      ...basePlies.map((p) => p.san),
      ...branchMoves.map((m) => m.san),
    ];
    if (sanMoves.length === 0) return null;

    const initialFen = analysis?.initialFen ?? STARTING_FEN;
    const whiteName = analysis?.white.name || 'White';
    const blackName = analysis?.black.name || 'Black';
    const dateTag = savedAt.slice(0, 10).replace(/-/g, '.');
    const lastStepFen = branchMoves[branchMoves.length - 1]?.fenAfter;
    const visibleOpening = getVisibleEcoOpening(
      analysis?.opening ?? { eco: '', name: '' },
      analysis?.plies ?? [],
      currentPlyIndex,
      lastStepFen,
      exploration
    );

    const pgn = buildPgnFromMoves(
      initialFen,
      {
        Event: isFreePlay ? 'KnightSight Free Play' : 'KnightSight Variation',
        Date: dateTag,
        White: whiteName,
        Black: blackName,
        ...(visibleOpening.eco && visibleOpening.eco !== '—'
          ? { ECO: visibleOpening.eco }
          : {}),
        ...(visibleOpening.name ? { Opening: visibleOpening.name } : {}),
        Result: '*',
      },
      sanMoves,
      '*'
    );

    const openingLabel = visibleOpening.name || 'Board Exploration';
    const defaultTitle = isFreePlay
      ? `Free Play · ${openingLabel}`
      : !isPlaceholderName(whiteName) || !isPlaceholderName(blackName)
        ? `${whiteName} vs ${blackName} (Variation)`
        : `Variation · ${openingLabel}`;

    return {
      id: existingId || generateId(),
      title: customTitle?.trim() || defaultTitle,
      pgn,
      whiteName,
      whiteElo: analysis?.white.elo,
      blackName,
      blackElo: analysis?.black.elo,
      result: '*',
      opening: visibleOpening.name
        ? visibleOpening
        : { eco: 'A00', name: 'Board Exploration' },
      moveCount: Math.ceil(sanMoves.length / 2),
      plyCount: sanMoves.length,
      sourceType: isFreePlay ? 'free-play' : 'variation',
      savedAt,
    };
  }

  if (!analysis || analysis.plies.length === 0) {
    return null;
  }

  const pgn =
    pgnInput.trim() ||
    buildPgnFromMoves(
      analysis.initialFen,
      analysis.headers,
      analysis.plies.map((p) => p.san),
      analysis.result
    );

  const hasNamedPlayers =
    !isPlaceholderName(analysis.white.name) ||
    !isPlaceholderName(analysis.black.name);
  const defaultTitle = hasNamedPlayers
    ? `${analysis.white.name} vs ${analysis.black.name}`
    : `${analysis.opening.eco} ${analysis.opening.name}`.trim();

  const includeCached = !isAnalyzing;

  return {
    id: existingId || generateId(),
    title: customTitle?.trim() || defaultTitle,
    pgn,
    whiteName: analysis.white.name,
    whiteElo: analysis.white.elo,
    whiteAccuracy: includeCached ? analysis.white.accuracy : undefined,
    blackName: analysis.black.name,
    blackElo: analysis.black.elo,
    blackAccuracy: includeCached ? analysis.black.accuracy : undefined,
    result: analysis.result,
    opening: analysis.opening,
    moveCount: Math.ceil(analysis.plies.length / 2),
    plyCount: analysis.plies.length,
    sourceType: 'pgn',
    savedAt,
    cachedAnalysis: includeCached ? analysis : undefined,
  };
}

export function upsertSavedGame(
  entries: SavedGameEntry[],
  nextEntry: SavedGameEntry
): SavedGameEntry[] {
  const existingIdx = entries.findIndex(
    (e) =>
      e.id === nextEntry.id ||
      (e.pgn.trim() === nextEntry.pgn.trim() && e.sourceType === nextEntry.sourceType)
  );

  if (existingIdx !== -1) {
    const existing = entries[existingIdx];
    const merged: SavedGameEntry = {
      ...nextEntry,
      id: existing.id,
      title:
        nextEntry.title && existing.title !== nextEntry.title && nextEntry.id === existing.id
          ? nextEntry.title
          : existing.title || nextEntry.title,
    };
    const updated = entries.filter((_, idx) => idx !== existingIdx);
    return [merged, ...updated];
  }

  return [nextEntry, ...entries];
}

export function renameSavedGame(
  entries: SavedGameEntry[],
  id: string,
  newTitle: string
): SavedGameEntry[] {
  const trimmed = newTitle.trim();
  if (!trimmed) return entries;
  return entries.map((e) => (e.id === id ? { ...e, title: trimmed } : e));
}

export function deleteSavedGame(
  entries: SavedGameEntry[],
  id: string
): SavedGameEntry[] {
  return entries.filter((e) => e.id !== id);
}

export function filterSavedGames(
  entries: SavedGameEntry[],
  query: string,
  resultFilter: SavedGameResultFilter = 'all'
): SavedGameEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (resultFilter !== 'all' && entry.result !== resultFilter) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      entry.title,
      entry.whiteName,
      entry.blackName,
      entry.opening.eco,
      entry.opening.name,
      entry.pgn,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function formatSavedDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function exportSavedGamesPgnBundle(entries: SavedGameEntry[]): string {
  return entries.map((e) => e.pgn.trim()).filter(Boolean).join('\n\n');
}
