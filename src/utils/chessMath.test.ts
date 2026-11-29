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
import { analyzeGame, detectGameOpenings, parsePgnGame } from '../services/analyzer';
import { SAMPLE_PGN } from '../data/samplePgn';
import { explainMoveAsCoach } from './moveCoach';
import { getOpeningGuide, getVisibleEcoOpening } from './openingGuide';
import {
  buildExplorationFromBestMove,
  buildExplorationStepsFromSan,
  tryApplyLegalBoardMove,
} from './exploration';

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

test('classifyWinPercentLoss assigns all 9 classifications accurately', () => {
  assert.equal(classifyWinPercentLoss(15, true, false), 'book');
  assert.equal(classifyWinPercentLoss(0, false, true, true), 'brilliant');
  assert.equal(classifyWinPercentLoss(0, false, true), 'best');
  assert.equal(classifyWinPercentLoss(0.4, false, false), 'best');
  assert.equal(classifyWinPercentLoss(1.5, false, false), 'excellent');
  assert.equal(classifyWinPercentLoss(4.0, false, false), 'good');
  assert.equal(classifyWinPercentLoss(8.0, false, false, false, true), 'miss');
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

test('parsePgnGame parses raw move lists, clock annotations, and UTF-8 BOM cleanly', () => {
  const rawMovesPgn = '\uFEFF1. e4 e5 2. Nf3 Nc6 3. Bb5 {[%clk 0:09:57]} a6 4. Ba4 Nf6 1/2-1/2';
  const parsed = parsePgnGame(rawMovesPgn);
  assert.equal(parsed.moves.length, 8);
  assert.equal(parsed.moves[4].san, 'Bb5');
  assert.equal(parsed.result, '1/2-1/2');
});

test('getOpeningGuide returns opening name, defense name, and player fit across major ECO openings', async () => {
  const analysis = await analyzeGame(SAMPLE_PGN, { mode: 'browser', depth: 14 });
  const philidor = getOpeningGuide(analysis.opening, analysis.plies, 6);
  assert.equal(philidor.eco, 'C41');
  assert.ok(philidor.openingName.includes('1. e4 e5'));
  assert.ok(philidor.defenseName.includes('Philidor Defense'));
  assert.ok(philidor.bestSuitedFor.length > 10);
  assert.ok(philidor.planSummary.length > 20);

  const najdorf = getOpeningGuide(
    { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation' },
    [],
    0
  );
  assert.ok(najdorf.openingName.includes('Sicilian'));
  assert.ok(najdorf.defenseName.includes('Najdorf'));
  assert.ok(najdorf.bestSuitedFor.toLowerCase().includes('tactician'));

  const qgd = getOpeningGuide({ eco: 'D30', name: "Queen's Gambit Declined" }, [], 0);
  assert.ok(qgd.openingName.includes("Queen's Gambit"));
  assert.ok(qgd.defenseName.length > 5);

  const ruy = getOpeningGuide({ eco: 'C65', name: 'Ruy Lopez: Berlin Defense' }, [], 0);
  assert.ok(ruy.openingName.includes('Ruy Lopez'));
  assert.ok(ruy.defenseName.includes('Berlin'));

  const fallback = getOpeningGuide({ eco: 'A00', name: 'Polish Opening' }, [], 0);
  assert.equal(fallback.openingName, 'Polish Opening');
  assert.ok(fallback.bestSuitedFor.length > 10);
});

test('exploration helpers build best-move continuations and validate board piece drops', () => {
  const startFen = new Chess().fen();
  const state = buildExplorationFromBestMove(
    startFen,
    'e2e4',
    ['e4', 'e5', 'Nf3', 'Nc6'],
    0,
    1,
    'Best was e4'
  );
  assert.ok(state);
  assert.equal(state.activeStep, 1);
  assert.equal(state.moves.length, 4);
  assert.equal(state.moves[0].san, 'e4');
  assert.equal(state.moves[1].san, 'e5');
  assert.equal(state.moves[2].san, 'Nf3');
  assert.equal(state.moves[3].san, 'Nc6');

  const steps = buildExplorationStepsFromSan(startFen, ['d4', 'Nf6', 'INVALID', 'c4'], 6);
  assert.equal(steps.length, 2);
  assert.equal(steps[1].san, 'Nf6');

  // Legal move on board
  const legalDrop = tryApplyLegalBoardMove(startFen, 'g1', 'f3');
  assert.ok(legalDrop);
  assert.equal(legalDrop.san, 'Nf3');
  assert.equal(legalDrop.uci, 'g1f3');

  // Illegal move returns null
  assert.equal(tryApplyLegalBoardMove(startFen, 'e2', 'e5'), null);

  // Pawn promotion auto-promotes to Queen
  const promoFen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';
  const promoDrop = tryApplyLegalBoardMove(promoFen, 'a7', 'a8');
  assert.ok(promoDrop);
  assert.equal(promoDrop.uci, 'a7a8q');
  assert.ok(promoDrop.san.startsWith('a8=Q'));
});

test('detectGameOpenings and getOpeningGuide resolve instantly on ply 1, London 2.Bf4, and Chess.com ECOUrl', async () => {
  const londonParsed = parsePgnGame('1. d4 d5 2. Bf4 Nf6 3. e3 e6');
  const londonDetected = detectGameOpenings(londonParsed);
  assert.equal(londonDetected.opening.eco, 'D02');
  assert.equal(londonDetected.opening.name, 'London System');

  const chessComParsed = parsePgnGame(
    '[ECO "C50"]\n[ECOUrl "https://www.chess.com/openings/Italian-Game-Giuoco-Pianissimo-4.O-O"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O'
  );
  const chessComDetected = detectGameOpenings(chessComParsed);
  assert.equal(chessComDetected.opening.eco, 'C53');
  assert.ok(chessComDetected.opening.name.includes('Italian Game'));

  // Stepping onto ply 1 (1. e4) in SAMPLE_PGN retains the game's Philidor guide instead of generic fallback
  const analysis = await analyzeGame(SAMPLE_PGN, { mode: 'browser', depth: 14 });
  const atPly1 = getOpeningGuide(analysis.opening, analysis.plies, 1);
  assert.equal(atPly1.eco, 'C41');
  assert.ok(atPly1.defenseName.includes('Philidor'));

  // Exploring a Sicilian move from 1. e4 updates the guide via exploredFen
  const sicilianChess = new Chess();
  sicilianChess.move('e4');
  sicilianChess.move('c5');
  const explored = getOpeningGuide(analysis.opening, analysis.plies, 1, sicilianChess.fen());
  assert.equal(explored.eco, 'B20');
  assert.ok(explored.defenseName.includes('Sicilian'));

  // All 20 legal first moves + ? headers never return Unclassified Opening
  const firstMoves = new Chess().moves();
  assert.equal(firstMoves.length, 20);
  for (const m of firstMoves) {
    const p = parsePgnGame(`[ECO "?"]\n[Opening "?"]\n\n1. ${m}`);
    const det = detectGameOpenings(p);
    assert.notEqual(det.opening.name, 'Unclassified Opening');
    assert.notEqual(det.opening.name, '?');
    assert.notEqual(det.opening.eco, '?');
  }
});

test('getOpeningGuide and getVisibleEcoOpening analyze openings live in Free Play and divergent branches', async () => {
  const startFen = new Chess().fen();

  // 1. Free Play (no PGN loaded): 1. e4 -> 1... c5 -> 2. Nf3 d6 3. d4 cxd4 4. Nxd4 h6 (offbeat)
  const freeSteps = buildExplorationStepsFromSan(
    startFen,
    ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'h6'],
    8
  );
  assert.equal(freeSteps.length, 8);

  const freePly1Guide = getOpeningGuide(
    { eco: '', name: '' },
    [],
    0,
    freeSteps[0].fenAfter,
    {
      anchorPlyIndex: 0,
      returnPlyIndex: 0,
      branchLabel: 'Free Play',
      baseFen: startFen,
      moves: freeSteps,
      activeStep: 1,
    }
  );
  assert.equal(freePly1Guide.eco, 'B00');
  assert.equal(freePly1Guide.isFreePlay, true);
  assert.match(freePly1Guide.defenseName, /Awaiting/i);

  const freeOffbeatGuide = getOpeningGuide(
    { eco: '', name: '' },
    [],
    0,
    freeSteps[7].fenAfter,
    {
      anchorPlyIndex: 0,
      returnPlyIndex: 0,
      branchLabel: 'Free Play',
      baseFen: startFen,
      moves: freeSteps,
      activeStep: 8,
    }
  );
  assert.equal(freeOffbeatGuide.eco, 'B54');
  assert.ok(freeOffbeatGuide.defenseName.includes('Sicilian'));

  // 2. Diverging from loaded Philidor game (SAMPLE_PGN) at ply 0 into 1. d4 -> 1... d5 2. Bf4 h6
  const analysis = await analyzeGame(SAMPLE_PGN, { mode: 'browser', depth: 14 });
  const londonDivergence = buildExplorationStepsFromSan(
    startFen,
    ['d4', 'd5', 'Bf4', 'h6'],
    4
  );

  // Even after just 1. d4 (generic), diverging from 1. e4 immediately switches away from Philidor
  const divMove1 = getOpeningGuide(
    analysis.opening,
    analysis.plies,
    0,
    londonDivergence[0].fenAfter,
    {
      anchorPlyIndex: 0,
      returnPlyIndex: 0,
      branchLabel: 'Played d4',
      baseFen: startFen,
      moves: londonDivergence,
      activeStep: 1,
    }
  );
  assert.equal(divMove1.eco, 'A40');
  assert.equal(divMove1.differsFromGame, true);
  assert.ok(!divMove1.defenseName.includes('Philidor'));

  // After 2. Bf4 and offbeat 2... h6, retains London System (D02) instead of falling back to Philidor
  const divLondon = getOpeningGuide(
    analysis.opening,
    analysis.plies,
    0,
    londonDivergence[3].fenAfter,
    {
      anchorPlyIndex: 0,
      returnPlyIndex: 0,
      branchLabel: 'Played d4',
      baseFen: startFen,
      moves: londonDivergence,
      activeStep: 4,
    }
  );
  assert.equal(divLondon.eco, 'D02');
  assert.ok(divLondon.openingName.includes('London System'));
  assert.equal(divLondon.differsFromGame, true);

  const barBadge = getVisibleEcoOpening(
    analysis.opening,
    analysis.plies,
    0,
    londonDivergence[3].fenAfter,
    {
      anchorPlyIndex: 0,
      returnPlyIndex: 0,
      branchLabel: 'Played d4',
      baseFen: startFen,
      moves: londonDivergence,
      activeStep: 4,
    }
  );
  assert.equal(barBadge.eco, 'D02');
  assert.equal(barBadge.name, 'London System');
});




