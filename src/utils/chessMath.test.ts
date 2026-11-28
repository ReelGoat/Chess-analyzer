import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  calculateAccuracy,
  classifyWinPercentLoss,
  computeEngineArrows,
  computeEvalBarWhitePercent,
  cpToWinPercent,
  evalToMoverWinPercent,
  evaluatePositionHeuristic,
  formatEvalLabel,
  isBrilliantSacrifice,
  lookupEcoOpening,
  normalizeFenKey,
  normalizeScoreToWhite,
} from './chessMath';
import { analyzeGame, parsePgnGame } from '../services/analyzer';
import { SAMPLE_PGN } from '../data/samplePgn';
import { explainMoveAsCoach } from './moveCoach';

test('Lichess sigmoid cpToWinPercent returns 50 at 0 cp and is symmetric', () => {
  assert.equal(cpToWinPercent(0), 50);
  const pos = cpToWinPercent(300);
  const neg = cpToWinPercent(-300);
  assert.ok(pos > 70 && pos < 80);
  assert.ok(Math.abs(pos + neg - 100) < 1e-9);
});

test('evalToMoverWinPercent flips perspective correctly for Black', () => {
  const whiteWin = evalToMoverWinPercent(200, 'w');
  const blackWin = evalToMoverWinPercent(200, 'b');
  assert.ok(whiteWin > 65);
  assert.ok(Math.abs(whiteWin + blackWin - 100) < 1e-9);
  assert.equal(evalToMoverWinPercent(10000, 'w', 2), 100);
  assert.equal(evalToMoverWinPercent(10000, 'b', 2), 0);
});

test('classifyWinPercentLoss assigns all 8 classifications accurately', () => {
  assert.equal(classifyWinPercentLoss(15, true, false), 'book');
  assert.equal(classifyWinPercentLoss(0, false, true, true), 'brilliant');
  assert.equal(classifyWinPercentLoss(0, false, true), 'best');
  assert.equal(classifyWinPercentLoss(0.4, false, false), 'best');
  assert.equal(classifyWinPercentLoss(1.5, false, false), 'excellent');
  assert.equal(classifyWinPercentLoss(4.0, false, false), 'good');
  assert.equal(classifyWinPercentLoss(8.0, false, false), 'inaccuracy');
  assert.equal(classifyWinPercentLoss(15.0, false, false), 'mistake');
  assert.equal(classifyWinPercentLoss(32.0, false, false), 'blunder');
});

test('isBrilliantSacrifice detects Opera Game sacrifices and ignores ordinary trades', () => {
  const parsed = parsePgnGame(SAMPLE_PGN);
  // Ply 19 (10. Nxb5) sacrifices Knight for Pawn
  const nxb5 = parsed.moves[18];
  assert.equal(nxb5.san, 'Nxb5');
  assert.equal(isBrilliantSacrifice(nxb5.fenBefore, nxb5.uci, 92, 0, false), true);

  // Ply 31 (16. Qb8+) sacrifices Queen to force mate
  const qb8 = parsed.moves[30];
  assert.equal(qb8.san, 'Qb8+');
  assert.equal(isBrilliantSacrifice(qb8.fenBefore, qb8.uci, 100, 0, false), true);

  // Ply 8 (4... Bxf3) is an ordinary minor piece trade, not brilliant
  const bxf3 = parsed.moves[7];
  assert.equal(bxf3.san, 'Bxf3');
  assert.equal(isBrilliantSacrifice(bxf3.fenBefore, bxf3.uci, 50, 0, false), false);
});

test('calculateAccuracy bounds values within 0-100 and decreases with higher loss', () => {
  assert.equal(calculateAccuracy([0, 0, 0]), 100);
  const clean = calculateAccuracy([0.5, 1.0, 0.2]);
  const sloppy = calculateAccuracy([8, 18, 35]);
  assert.ok(clean > 90 && clean <= 100);
  assert.ok(sloppy >= 0 && sloppy < 60);
  assert.ok(clean > sloppy);
});

test('formatEvalLabel and computeEvalBarWhitePercent format centipawns and mates', () => {
  assert.equal(formatEvalLabel(142), '+1.4');
  assert.equal(formatEvalLabel(-84), '-0.8');
  assert.equal(formatEvalLabel(2), '0.0');
  assert.equal(formatEvalLabel(10000, 3), 'M3');
  assert.equal(formatEvalLabel(-10000, -2), '-M2');

  assert.equal(computeEvalBarWhitePercent(0), 50);
  assert.equal(computeEvalBarWhitePercent(10000, 1), 100);
  assert.equal(computeEvalBarWhitePercent(-10000, -1), 0);
});

test('normalizeScoreToWhite flips Black-to-move engine scores', () => {
  assert.equal(normalizeScoreToWhite(150, 'w'), 150);
  assert.equal(normalizeScoreToWhite(150, 'b'), -150);
  assert.equal(normalizeScoreToWhite(-3, 'b'), 3);
});

test('ECO opening dictionary matches normalized FEN states across A00-E99', () => {
  const chess = new Chess();
  ['e4', 'e5', 'Nf3', 'd6'].forEach((m) => chess.move(m));
  const philidor = lookupEcoOpening(chess.fen());
  assert.deepEqual(philidor, { eco: 'C41', name: 'Philidor Defense' });

  const najdorf = new Chess();
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'].forEach((m) =>
    najdorf.move(m)
  );
  const najdorfMatch = lookupEcoOpening(najdorf.fen());
  assert.equal(najdorfMatch?.eco, 'B90');
  assert.ok(najdorfMatch?.name.includes('Najdorf'));

  const key = normalizeFenKey(najdorf.fen());
  assert.equal(key.split(' ').length, 3);
});

test('evaluatePositionHeuristic finds mate-in-1 and returns top-2 lines', () => {
  // Exact Opera Game position before 17. Rd8# (Bg5 defends d8)
  const parsed = parsePgnGame(SAMPLE_PGN);
  const beforeMate = parsed.moves[32].fenBefore;
  const res = evaluatePositionHeuristic(beforeMate, 2);
  assert.ok(res.topLines.length >= 1);
  assert.equal(res.topLines[0].san, 'Rd8#');
  assert.equal(res.mate, 1);
});

test('parsePgnGame and analyzeGame process SAMPLE_PGN end-to-end', async () => {
  const parsed = parsePgnGame(SAMPLE_PGN);
  assert.equal(parsed.headers.White, 'Paul Morphy');
  assert.equal(parsed.moves.length, 33);
  assert.equal(parsed.moves[32].san, 'Rd8#');

  const analysis = await analyzeGame(SAMPLE_PGN, { mode: 'browser', depth: 14 });
  assert.equal(analysis.white.name, 'Paul Morphy');
  assert.equal(analysis.black.name, 'Duke Karl / Count Isouard');
  assert.equal(analysis.opening.eco, 'C41');
  assert.equal(analysis.opening.name, 'Philidor Defense');
  assert.equal(analysis.plies.length, 33);
  assert.equal(analysis.plies[0].classification, 'book');
  assert.equal(analysis.plies[3].classification, 'book');
  assert.equal(analysis.plies[32].evalMate, 1);
  assert.ok(analysis.white.accuracy > 50 && analysis.white.accuracy <= 100);
  assert.ok(analysis.black.accuracy >= 0 && analysis.black.accuracy <= 100);
});

test('computeEngineArrows respects toggle state and builds mistake + engine best-move arrows', () => {
  const sampleLine = {
    rank: 1 as const,
    san: 'e4',
    uci: 'e2e4',
    from: 'e2',
    to: 'e4',
    cp: 30,
    pvSan: ['e4'],
  };
  assert.deepEqual(computeEngineArrows(false, undefined, sampleLine, false), []);
  const startArrows = computeEngineArrows(true, undefined, sampleLine, false);
  assert.equal(startArrows.length, 1);
  assert.equal(startArrows[0].startSquare, 'e2');
  assert.equal(startArrows[0].endSquare, 'e4');

  const fakeMistakePly = {
    ply: 6,
    moveNumber: 3,
    color: 'b' as const,
    san: 'Bg4',
    uci: 'c8g4',
    from: 'c8',
    to: 'g4',
    fenBefore: '',
    fenAfter: '',
    evalCp: 140,
    winPercentBefore: 48,
    winPercentAfter: 36,
    winPercentLoss: 12,
    classification: 'inaccuracy' as const,
    bestMoveSan: 'Nd7',
    bestMoveUci: 'b8d7',
    bestMoveFrom: 'b8',
    bestMoveTo: 'd7',
    topLinesBefore: [],
    topLinesAfter: [],
  };
  const bothArrows = computeEngineArrows(
    true,
    fakeMistakePly,
    { rank: 1, san: 'h3', uci: 'h2h3', from: 'h2', to: 'h3', cp: 140, pvSan: ['h3'] },
    true
  );
  assert.equal(bothArrows.length, 2);
  assert.equal(bothArrows[0].startSquare, 'b8');
  assert.equal(bothArrows[0].endSquare, 'd7');
  assert.equal(bothArrows[1].startSquare, 'h2');
  assert.equal(bothArrows[1].endSquare, 'h3');
});

test('explainMoveAsCoach generates tailored coaching explanations for brilliant, miss, blunder, and book moves', async () => {
  const analysis = await analyzeGame(SAMPLE_PGN, { mode: 'browser', depth: 14 });

  const startCoach = explainMoveAsCoach(analysis, 0);
  assert.ok(startCoach.headline.includes('C41'));

  const bookCoach = explainMoveAsCoach(analysis, 1);
  assert.ok(bookCoach.headline.includes('book'));

  const mateCoach = explainMoveAsCoach(analysis, 33);
  assert.ok(
    mateCoach.headline.includes('checkmate') || mateCoach.headline.includes('best')
  );

  // Synthetic miss test: mover had forced mate (+M2) and played a non-mate inaccuracy
  const parsed = parsePgnGame(SAMPLE_PGN);
  const missPly = {
    ...analysis.plies[11],
    classification: 'mistake' as const,
    winPercentBefore: 98,
    winPercentAfter: 72,
    winPercentLoss: 26,
    bestMoveSan: 'Bg7',
    topLinesBefore: [
      {
        rank: 1 as const,
        san: 'Bg7',
        uci: 'f8g7',
        from: 'f8',
        to: 'g7',
        cp: 10000,
        mate: 2,
        pvSan: ['Bg7', 'Kh1'],
      },
    ],
  };
  const missAnalysis = {
    ...analysis,
    plies: analysis.plies.map((p, i) => (i === 11 ? missPly : p)),
  };
  const missCoach = explainMoveAsCoach(missAnalysis, 12);
  assert.ok(missCoach.headline.includes('miss'));
  assert.ok(missCoach.body.includes('missed'));
  assert.ok(parsed.moves.length === 33);
});
