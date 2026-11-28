import { Chess } from 'chess.js';
import type { GameAnalysisResult, PlyAnalysis } from '../types/chess';
import { formatEvalLabel } from './chessMath';
import { CLASSIFICATION_META } from './classificationMeta';

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

export interface CoachExplanation {
  headline: string;
  body: string;
  tag: string;
  toneColor: string;
  badgeBg: string;
  badgeText: string;
  bestAlternative?: string;
}

function getMoverLabel(color: 'w' | 'b'): string {
  return color === 'w' ? 'White' : 'Black';
}

function getOpponentLabel(color: 'w' | 'b'): string {
  return color === 'w' ? 'Black' : 'White';
}

function getPlayedMoveDetails(ply: PlyAnalysis) {
  const before = new Chess(ply.fenBefore);
  const after = new Chess(ply.fenAfter);
  let movedPiece = 'piece';
  let capturedPiece: string | undefined;
  let isCastle = false;
  let isPromotion = false;

  try {
    const m = before.move({
      from: ply.from,
      to: ply.to,
      promotion: ply.uci.length > 4 ? ply.uci[4] : undefined,
    });
    if (m) {
      movedPiece = PIECE_NAMES[m.piece] ?? 'piece';
      capturedPiece = m.captured ? PIECE_NAMES[m.captured] : undefined;
      isCastle = m.flags.includes('k') || m.flags.includes('q');
      isPromotion = Boolean(m.promotion);
    }
  } catch {
    // Fallback to SAN inspection
  }

  const givesCheck = after.inCheck();
  const givesMate = after.isCheckmate();
  const isDraw = after.isDraw() || after.isStalemate();
  const bestReply = ply.topLinesAfter[0];
  const bestMissedLine = ply.topLinesBefore[0];

  // Check if moved piece is left undefended & attacked
  const moverColor = ply.color;
  const oppColor = moverColor === 'w' ? 'b' : 'w';
  const oppAttackers = after.attackers(ply.to as never, oppColor);
  const ownDefenders = after.attackers(ply.to as never, moverColor);
  const isMovedPieceHanging = oppAttackers.length > 0 && ownDefenders.length === 0;

  return {
    movedPiece,
    capturedPiece,
    isCastle,
    isPromotion,
    givesCheck,
    givesMate,
    isDraw,
    bestReply,
    bestMissedLine,
    isMovedPieceHanging,
  };
}

/**
 * Generates a concise, chess-grounded coach explanation for the starting position
 * or any analyzed ply in the game.
 */
export function explainMoveAsCoach(
  analysis: GameAnalysisResult,
  plyIndex: number
): CoachExplanation {
  if (plyIndex <= 0 || !analysis.plies[plyIndex - 1]) {
    return {
      headline: `${analysis.opening.eco} · ${analysis.opening.name}`,
      body: `Game review ready for ${analysis.white.name} (${analysis.white.accuracy.toFixed(1)}%) vs ${analysis.black.name} (${analysis.black.accuracy.toFixed(1)}%). Step forward with the arrow keys or click any move to inspect why each decision worked or went wrong.`,
      tag: 'Review',
      toneColor: '#81B64C',
      badgeBg: 'bg-[#81B64C]/20',
      badgeText: 'text-[#9ED168]',
    };
  }

  const ply = analysis.plies[plyIndex - 1];
  const meta = CLASSIFICATION_META[ply.classification];
  const details = getPlayedMoveDetails(ply);
  const mover = getMoverLabel(ply.color);
  const opponent = getOpponentLabel(ply.color);
  const evalAfterText = formatEvalLabel(ply.evalCp, ply.evalMate);
  const moveLabel = `${ply.moveNumber}${ply.color === 'w' ? '.' : '...'} ${ply.san}`;

  // Detect if this inaccuracy/mistake/blunder was specifically a "Miss"
  // (mover already had a big winning edge or forced mate and failed to convert)
  const missedMate =
    ply.topLinesBefore[0]?.mate !== undefined &&
    ((ply.color === 'w' && (ply.topLinesBefore[0]?.mate ?? 0) > 0) ||
      (ply.color === 'b' && (ply.topLinesBefore[0]?.mate ?? 0) < 0)) &&
    !details.givesMate;

  const isMiss =
    (ply.classification === 'inaccuracy' ||
      ply.classification === 'mistake' ||
      ply.classification === 'blunder') &&
    (missedMate || (ply.winPercentBefore >= 75 && ply.winPercentAfter >= 50));

  const bestContinuation =
    details.bestMissedLine && details.bestMissedLine.pvSan.length > 1
      ? details.bestMissedLine.pvSan.slice(0, 3).join(' ')
      : ply.bestMoveSan;

  if (ply.classification === 'book') {
    const openingName = ply.opening?.name ?? analysis.opening.name;
    const openingEco = ply.opening?.eco ?? analysis.opening.eco;
    return {
      headline: `${moveLabel} is a book move`,
      body: `Standard opening theory in the ${openingName} (${openingEco}), keeping piece development and central control balanced (${evalAfterText}).`,
      tag: meta.symbol,
      toneColor: meta.color,
      badgeBg: meta.badgeBg,
      badgeText: meta.badgeText,
    };
  }

  if (ply.classification === 'brilliant') {
    const nextThreat = details.bestReply?.pvSan.slice(0, 2).join(' ');
    const purposeClause = details.givesCheck
      ? `delivers check and disrupts ${opponent}'s coordination`
      : details.capturedPiece
        ? `removes a key ${details.capturedPiece} and opens tactical lines`
        : `creates immediate tactical threats against ${opponent}'s position`;

    const followUp =
      ply.evalMate && Math.abs(ply.evalMate) <= 3
        ? ` It forces a winning mating attack (${evalAfterText}).`
        : nextThreat
          ? ` Even after ${nextThreat}, ${mover} keeps a commanding ${evalAfterText} advantage.`
          : ` ${mover} maintains a strong ${evalAfterText} evaluation.`;

    return {
      headline: `${moveLabel} is brilliant!`,
      body: `A sound ${details.movedPiece} sacrifice that ${purposeClause}.${followUp}`,
      tag: meta.symbol,
      toneColor: meta.color,
      badgeBg: meta.badgeBg,
      badgeText: meta.badgeText,
    };
  }

  if (ply.classification === 'best') {
    if (details.givesMate) {
      return {
        headline: `${moveLabel} delivers checkmate`,
        body: `${mover} finishes the game cleanly with ${ply.san}, leaving ${opponent}'s king with no legal escape.`,
        tag: meta.symbol,
        toneColor: meta.color,
        badgeBg: meta.badgeBg,
        badgeText: meta.badgeText,
      };
    }

    const actionClause = details.isCastle
      ? `Castles the king to safety and brings the rook into the game`
      : details.isPromotion
        ? `Promotes a pawn to seize decisive material`
        : details.capturedPiece && details.givesCheck
          ? `Captures the ${details.capturedPiece} with check, keeping full initiative`
          : details.capturedPiece
            ? `Wins the ${details.capturedPiece} cleanly without conceding counterplay`
            : details.givesCheck
              ? `Delivers a strong check that restricts ${opponent}'s options`
              : `Finds the engine's #1 choice, improving piece activity and control`;

    return {
      headline: `${moveLabel} is the best move`,
      body: `${actionClause}. Evaluation stands at ${evalAfterText}.`,
      tag: meta.symbol,
      toneColor: meta.color,
      badgeBg: meta.badgeBg,
      badgeText: meta.badgeText,
    };
  }

  if (ply.classification === 'excellent' || ply.classification === 'good') {
    const qualityWord = ply.classification === 'excellent' ? 'strong' : 'solid';
    const action = details.isCastle
      ? `gets the king out of the center`
      : details.capturedPiece
        ? `trades off the ${details.capturedPiece}`
        : details.givesCheck
          ? `forces ${opponent} to respond to check`
          : `keeps the position cohesive`;

    const altNote =
      ply.bestMoveSan !== ply.san
        ? ` The engine slightly preferred ${ply.bestMoveSan}.`
        : '';

    return {
      headline: `${moveLabel} is ${ply.classification}`,
      body: `A ${qualityWord} practical move that ${action} (${evalAfterText}).${altNote}`,
      tag: meta.symbol,
      toneColor: meta.color,
      badgeBg: meta.badgeBg,
      badgeText: meta.badgeText,
      bestAlternative: ply.bestMoveSan !== ply.san ? ply.bestMoveSan : undefined,
    };
  }

  // Inaccuracy, Mistake, or Blunder (plus Miss phrasing when applicable)
  const lossPct = Math.round(ply.winPercentLoss);
  const replySan = details.bestReply?.san;
  const oppThreatClause =
    ply.evalMate !== undefined &&
    ((ply.color === 'w' && ply.evalMate < 0) ||
      (ply.color === 'b' && ply.evalMate > 0))
      ? `This allows a forced checkmate (${evalAfterText}).`
      : replySan && details.bestReply?.san.includes('x')
        ? `${opponent} can punish this immediately with ${replySan} (${evalAfterText}).`
        : details.isMovedPieceHanging
          ? `The ${details.movedPiece} on ${ply.to} is left undefended${replySan ? ` and ${opponent} can follow up with ${replySan}` : ''} (${evalAfterText}).`
          : replySan
            ? `${opponent} gains ground with ${replySan}, shifting the evaluation to ${evalAfterText}.`
            : `The position shifts to ${evalAfterText}.`;

  if (isMiss) {
    const missReason = missedMate
      ? `${mover} missed a forced checkmate with ${bestContinuation}.`
      : `${mover} missed a much sharper continuation with ${bestContinuation}, letting ${opponent} stay in the game.`;

    return {
      headline: `${moveLabel} is a miss`,
      body: `${missReason} ${oppThreatClause}`,
      tag: meta.symbol,
      toneColor: meta.color,
      badgeBg: meta.badgeBg,
      badgeText: meta.badgeText,
      bestAlternative: ply.bestMoveSan,
    };
  }

  const severityLabel =
    ply.classification === 'blunder'
      ? 'a blunder'
      : ply.classification === 'mistake'
        ? 'a mistake'
        : 'an inaccuracy';

  const bestHint =
    ply.bestMoveSan !== ply.san
      ? ` Playing ${bestContinuation} was much stronger.`
      : '';

  return {
    headline: `${moveLabel} is ${severityLabel}`,
    body: `${oppThreatClause} This costs about ${lossPct}% winning chances.${bestHint}`,
    tag: meta.symbol,
    toneColor: meta.color,
    badgeBg: meta.badgeBg,
    badgeText: meta.badgeText,
    bestAlternative: ply.bestMoveSan !== ply.san ? ply.bestMoveSan : undefined,
  };
}
