import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { analyzeGame } from '../services/analyzer';
import { SAMPLE_PGN } from '../data/samplePgn';
import { buildExplorationStepsFromSan } from './exploration';
import {
  buildSavedGameEntry,
  deleteSavedGame,
  exportSavedGamesPgnBundle,
  filterSavedGames,
  loadSavedGames,
  persistSavedGames,
  renameSavedGame,
  upsertSavedGame,
  type StorageLike,
} from './savedGames';

function createMemoryStorage(quotaChars = Infinity): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      if (value.length > quotaChars) {
        throw new Error('QuotaExceededError');
      }
      map.set(key, value);
    },
  };
}

test('saved games CRUD, search, filter, PGN export, and quota-safe caching work cleanly', async () => {
  const storage = createMemoryStorage();
  assert.deepEqual(loadSavedGames(storage), []);

  const analysis = await analyzeGame(SAMPLE_PGN, { mode: 'browser', depth: 14 });
  const entry = buildSavedGameEntry({
    analysis,
    exploration: null,
    currentPlyIndex: 0,
    pgnInput: SAMPLE_PGN,
    isAnalyzing: false,
    nowIso: '2026-11-29T11:10:00.000Z',
  });
  assert.ok(entry);
  assert.equal(entry.sourceType, 'pgn');
  assert.equal(entry.title, 'Paul Morphy vs Duke Karl / Count Isouard');
  assert.equal(entry.opening.eco, 'C41');
  assert.equal(entry.moveCount, 17);
  assert.ok(entry.cachedAnalysis);

  // Free Play save builds valid PGN from board moves
  const startFen = new Chess().fen();
  const freeMoves = buildExplorationStepsFromSan(startFen, ['d4', 'd5', 'Bf4'], 3);
  const freeEntry = buildSavedGameEntry({
    analysis: null,
    exploration: {
      anchorPlyIndex: 0,
      returnPlyIndex: 0,
      branchLabel: 'Free Play',
      baseFen: startFen,
      moves: freeMoves,
      activeStep: 3,
    },
    currentPlyIndex: 0,
    pgnInput: '',
    isAnalyzing: false,
    nowIso: '2026-11-29T11:12:00.000Z',
  });
  assert.ok(freeEntry);
  assert.equal(freeEntry.sourceType, 'free-play');
  assert.equal(freeEntry.opening.eco, 'D02');
  assert.ok(freeEntry.pgn.includes('Bf4'));

  let list = upsertSavedGame([], entry);
  list = upsertSavedGame(list, freeEntry);
  persistSavedGames(list, storage);

  const loaded = loadSavedGames(storage);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].id, freeEntry.id); // Sorted newest first

  // Rename
  list = renameSavedGame(loaded, freeEntry.id, 'My London Prep');
  persistSavedGames(list, storage);
  assert.equal(loadSavedGames(storage)[0].title, 'My London Prep');

  // Filter by search and result
  assert.equal(filterSavedGames(list, 'morphy', 'all').length, 1);
  assert.equal(filterSavedGames(list, 'london', 'all').length, 1);
  assert.equal(filterSavedGames(list, '', '1-0').length, 1);
  assert.equal(filterSavedGames(list, '', '0-1').length, 0);

  // Export PGN bundle
  const bundle = exportSavedGamesPgnBundle(list);
  assert.ok(bundle.includes('Paul Morphy'));
  assert.ok(bundle.includes('Bf4'));

  // Delete
  list = deleteSavedGame(list, entry.id);
  persistSavedGames(list, storage);
  assert.equal(loadSavedGames(storage).length, 1);
});

test('persistSavedGames strips oldest cachedAnalysis when storage quota is tight', async () => {
  const analysis = await analyzeGame(SAMPLE_PGN, { mode: 'browser', depth: 14 });
  const e1 = buildSavedGameEntry({
    analysis,
    exploration: null,
    currentPlyIndex: 0,
    pgnInput: SAMPLE_PGN,
    isAnalyzing: false,
    customTitle: 'Game 1',
    nowIso: '2026-11-29T10:00:00.000Z',
  })!;
  const e2 = buildSavedGameEntry({
    analysis,
    exploration: null,
    currentPlyIndex: 0,
    pgnInput: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6',
    isAnalyzing: false,
    customTitle: 'Game 2',
    nowIso: '2026-11-29T11:00:00.000Z',
  })!;

  const fullLen = JSON.stringify([e2, e1]).length;
  // Set quota smaller than two cached analyses, larger than stripped
  const tightStorage = createMemoryStorage(Math.floor(fullLen * 0.75));
  const saved = persistSavedGames([e2, e1], tightStorage);
  assert.equal(saved.length, 2);
  assert.equal(saved[1].cachedAnalysis, undefined);
  assert.equal(loadSavedGames(tightStorage).length, 2);
});
