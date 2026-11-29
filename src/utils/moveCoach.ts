import { Chess } from 'chess.js';
import type {
  GameAnalysisResult,
  MoveClassification,
  PlyAnalysis,
} from '../types/chess';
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

const PIECE_WORTH: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

export interface CoachExplanation {
  headline: string;
  body: string;
  followUpLine?: string;
  evalShift?: string;
  classification?: MoveClassification;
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

function findHangingTarget(
  fenAfter: string,
  moverColor: 'w' | 'b',
  movedSquare: string
): { piece: string; square: string; isMovedSquare: boolean } | undefined {
  const after = new Chess(fenAfter);
  const oppColor = moverColor === 'w' ? 'b' : 'w';
  const board = after.board();

  let bestVictim:
    | { piece: string; square: string; worth: number; isMovedSquare: boolean }
    | undefined;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq || sq.color !== moverColor || sq.type === 'k' || sq.type === 'p') {
        continue;
      }
      const attackers = after.attackers(sq.square as never, oppColor);
      if (attackers.length === 0) continue;

      const defenders = after.attackers(sq.square as never, moverColor);
      const isUndefended = defenders.length === 0;

      // Also check if attacked by a strictly cheaper piece
      const minAttackerWorth = Math.min(
        ...attackers.map((attSq) => {
          const att = after.get(attSq as never);
          return att ? (PIECE_WORTH[att.type] ?? 10) : 10;
        })
      );
      const attackedByCheaper = minAttackerWorth < (PIECE_WORTH[sq.type] ?? 0);

      if (isUndefended || attackedByCheaper) {
        const worth = PIECE_WORTH[sq.type] ?? 0;
        if (!bestVictim || worth > bestVictim.worth) {
          bestVictim = {
            piece: PIECE_NAMES[sq.type] ?? 'piece',
            square: sq.square,
            worth,
            isMovedSquare: sq.square === movedSquare,
          };
        }
      }
    }
  }

  return bestVictim
    ? {
        piece: bestVictim.piece,
        square: bestVictim.square,
        isMovedSquare: bestVictim.isMovedSquare,
      }
    : undefined;
}

function describeReplyTactic(
  fenAfter: string,
  replyUci: string | undefined,
  replySan: string | undefined
): {
  capturedPiece?: string;
  capturedSquare?: string;
  givesCheck: boolean;
  givesMate: boolean;
  forkTargets: string[];
} {
  if (!replyUci || replyUci.length < 4) {
    return {
      givesCheck: Boolean(replySan?.includes('+')),
      givesMate: Boolean(replySan?.includes('#')),
      forkTargets: [],
    };
  }
  const sim = new Chess(fenAfter);
  try {
    const move = sim.move({
      from: replyUci.slice(0, 2),
      to: replyUci.slice(2, 4),
      promotion: replyUci.length > 4 ? replyUci[4] : undefined,
    });
    if (!move) {
      return {
        givesCheck: false,
        givesMate: false,
        forkTargets: [],
      };
    }

    const oppColor = sim.turn();
    const attackerColor = move.color;
    const forkTargets: string[] = [];

    // Check high-value opponent pieces attacked after this reply
    const board = sim.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = board[r][c];
        if (!sq || sq.color !== oppColor || sq.type === 'p') continue;
        const attackers = sim.attackers(sq.square as never, attackerColor);
        if (attackers.includes(move.to as never)) {
          if (
            sq.type === 'k' ||
            sq.type === 'q' ||
            sq.type === 'r' ||
            sim.attackers(sq.square as never, oppColor).length === 0
          ) {
            forkTargets.push(`${PIECE_NAMES[sq.type]} on ${sq.square}`);
          }
        }
      }
    }

    return {
      capturedPiece: move.captured ? PIECE_NAMES[move.captured] : undefined,
      capturedSquare: move.captured ? move.to : undefined,
      givesCheck: sim.inCheck(),
      givesMate: sim.isCheckmate(),
      forkTargets: forkTargets.length >= 2 ? forkTargets.slice(0, 2) : [],
    };
  } catch {
    return {
      givesCheck: Boolean(replySan?.includes('+')),
      givesMate: Boolean(replySan?.includes('#')),
      forkTargets: [],
    };
  }
}

function getPlayedMoveDetails(ply: PlyAnalysis) {
  const before = new Chess(ply.fenBefore);
  const after = new Chess(ply.fenAfter);
  let movedPiece = 'piece';
  let capturedPiece: string | undefined;
  let isCastle = false;
  let isPromotion = false;
  let developedMinor = false;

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
      const startRank = m.color === 'w' ? '1' : '8';
      developedMinor =
        (m.piece === 'n' || m.piece === 'b') && m.from[1] === startRank;
    }
  } catch {
    // Fallback to SAN inspection
  }

  const givesCheck = after.inCheck();
  const givesMate = after.isCheckmate();
  const bestReply = ply.topLinesAfter[0];
  const bestMissedLine = ply.topLinesBefore[0];
  const hangingTarget = findHangingTarget(ply.fenAfter, ply.color, ply.to);
  const replyTactic = describeReplyTactic(
    ply.fenAfter,
    bestReply?.uci,
    bestReply?.san
  );

  return {
    movedPiece,
    capturedPiece,
    isCastle,
    isPromotion,
    developedMinor,
    givesCheck,
    givesMate,
    bestReply,
    bestMissedLine,
    hangingTarget,
    replyTactic,
  };
}

/**
 * Generates a Chess.com-style coach explanation detailing WHY a move is
 * brilliant, best, excellent, good, book, an inaccuracy, a mistake, a miss, or a blunder.
 */
export function explainMoveAsCoach(
  analysis: GameAnalysisResult,
  plyIndex: number
): CoachExplanation {
  if (plyIndex <= 0 || !analysis.plies[plyIndex - 1]) {
    return {
      headline: `${analysis.opening.eco} · ${analysis.opening.name}`,
      body: `Game review complete for ${analysis.white.name} (${analysis.white.accuracy.toFixed(1)}%) vs ${analysis.black.name} (${analysis.black.accuracy.toFixed(1)}%). Step through the moves to see why each key moment worked or went wrong.`,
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
  const evalBeforeText =
    ply.evalBeforeCp !== undefined
      ? formatEvalLabel(ply.evalBeforeCp, ply.evalBeforeMate)
      : undefined;
  const evalShift =
    evalBeforeText && evalBeforeText !== evalAfterText
      ? `${evalBeforeText} → ${evalAfterText}`
      : evalAfterText;
  const moveLabel = `${ply.moveNumber}${ply.color === 'w' ? '.' : '...'} ${ply.san}`;

  const missedMate =
    ply.topLinesBefore[0]?.mate !== undefined &&
    ((ply.color === 'w' && (ply.topLinesBefore[0]?.mate ?? 0) > 0) ||
      (ply.color === 'b' && (ply.topLinesBefore[0]?.mate ?? 0) < 0)) &&
    !details.givesMate;

  const isMiss =
    ply.classification === 'miss' ||
    ((ply.classification === 'inaccuracy' ||
      ply.classification === 'mistake' ||
      ply.classification === 'blunder') &&
      (missedMate || (ply.winPercentBefore >= 75 && ply.winPercentAfter >= 50)));

  const bestContinuation =
    details.bestMissedLine && details.bestMissedLine.pvSan.length > 1
      ? details.bestMissedLine.pvSan.slice(0, 4).join(' ')
      : ply.bestMoveSan;

  if (ply.classification === 'book') {
    const openingName = ply.opening?.name ?? analysis.opening.name;
    const openingEco = ply.opening?.eco ?? analysis.opening.eco;
    return {
      headline: `${moveLabel} is a book move`,
      body: `This follows established opening theory in the ${openingName} (${openingEco}), fighting for the center and keeping development smooth.`,
      followUpLine: details.bestReply
        ? `Main reply: ${details.bestReply.pvSan.slice(0, 3).join(' ')}`
        : undefined,
      evalShift: evalAfterText,
      classification: ply.classification,
      tag: meta.symbol,
      toneColor: meta.color,
      badgeBg: meta.badgeBg,
      badgeText: meta.badgeText,
    };
  }

  if (ply.classification === 'brilliant') {
    const sacrificeDetail = details.capturedPiece
      ? `sacrifices the ${details.movedPiece} for a ${details.capturedPiece}`
      : `offers the ${details.movedPiece} on ${ply.to}`;

    const whyClause = details.givesCheck
      ? `to drag ${opponent}'s king into tactical danger with check`
      : `to open key lines and seize a decisive initiative`;

    const followUp =
      ply.evalMate && Math.abs(ply.evalMate) <= 4
        ? ` Accepting or declining both lead to a forced mate (${evalAfterText}).`
        : details.bestReply?.pvSan.length
          ? ` After ${details.bestReply.pvSan.slice(0, 3).join(' ')}, ${mover} keeps a winning attack.`
          : ` ${mover} maintains complete control (${evalAfterText}).`;

    return {
      headline: `${moveLabel} is brilliant!`,
      body: `${mover} ${sacrificeDetail} ${whyClause}.${followUp}`,
      followUpLine: details.bestReply
        ? `Expected line: ${details.bestReply.pvSan.slice(0, 4).join(' ')}`
        : undefined,
      evalShift,
      classification: ply.classification,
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
        body: `${mover} seals the game with ${ply.san}, leaving ${opponent}'s king with no legal squares or blocks.`,
        evalShift: evalAfterText,
        classification: ply.classification,
        tag: meta.symbol,
        toneColor: meta.color,
        badgeBg: meta.badgeBg,
        badgeText: meta.badgeText,
      };
    }

    const whyBest = details.isCastle
      ? `Tucks the king safely away and connects the rooks at the right moment.`
      : details.isPromotion
        ? `Promotes the pawn to create an overwhelming material advantage.`
        : details.capturedPiece && details.givesCheck
          ? `Wins the ${details.capturedPiece} with check, keeping ${opponent} on the defensive.`
          : details.capturedPiece
            ? `Captures the ${details.capturedPiece} cleanly while keeping all pieces coordinated.`
            : details.givesCheck
              ? `Delivers a forcing check that disrupts ${opponent}'s king and piece harmony.`
              : details.developedMinor
                ? `Develops the ${details.movedPiece} to an active square while contesting key central squares.`
                : `Finds the strongest move in the position, maximizing piece activity and pressure.`;

    return {
      headline: `${moveLabel} is the best move`,
      body: whyBest,
      followUpLine: details.bestReply
        ? `Best reply: ${details.bestReply.pvSan.slice(0, 4).join(' ')}`
        : undefined,
      evalShift,
      classification: ply.classification,
      tag: meta.symbol,
      toneColor: meta.color,
      badgeBg: meta.badgeBg,
      badgeText: meta.badgeText,
    };
  }

  if (ply.classification === 'excellent' || ply.classification === 'good') {
    const whyGood = details.isCastle
      ? `Secures king safety and activates the rook.`
      : details.capturedPiece
        ? `Completes a sound ${details.capturedPiece} trade without weakening the structure.`
        : details.givesCheck
          ? `Keeps initiative by forcing ${opponent} to answer check.`
          : details.developedMinor
            ? `Brings another piece into play cleanly.`
            : `Maintains solid piece coordination and keeps the game balanced.`;

    const altNote =
      ply.bestMoveSan !== ply.san
        ? ` ${ply.bestMoveSan} was slightly sharper.`
        : '';

    return {
      headline: `${moveLabel} is ${ply.classification}`,
      body: `${whyGood}${altNote}`,
      followUpLine:
        ply.bestMoveSan !== ply.san
          ? `Engine #1: ${bestContinuation}`
          : undefined,
      evalShift,
      classification: ply.classification,
      tag: meta.symbol,
      toneColor: meta.color,
      badgeBg: meta.badgeBg,
      badgeText: meta.badgeText,
      bestAlternative: ply.bestMoveSan !== ply.san ? ply.bestMoveSan : undefined,
    };
  }

  // Build concrete tactical explanation for Inaccuracy / Mistake / Miss / Blunder
  const replySan = details.bestReply?.san;
  const replyTactic = details.replyTactic;

  let whyPunished: string;
  if (
    ply.evalMate !== undefined &&
    ((ply.color === 'w' && ply.evalMate < 0) ||
      (ply.color === 'b' && ply.evalMate > 0))
  ) {
    whyPunished = `This opens the king to a forced checkmate (${evalAfterText}) starting with ${replySan ?? 'an immediate attack'}.`;
  } else if (replyTactic.forkTargets.length >= 2 && replySan) {
    whyPunished = `This allows ${replySan}, a double attack targeting the ${replyTactic.forkTargets[0]} and ${replyTactic.forkTargets[1]}.`;
  } else if (replySan && replyTactic.capturedPiece) {
    whyPunished = `This leaves the ${replyTactic.capturedPiece} on ${replyTactic.capturedSquare} vulnerable to ${replySan}${replyTactic.givesCheck ? ' with check' : ''}, losing material.`;
  } else if (details.hangingTarget) {
    const targetPhrase = details.hangingTarget.isMovedSquare
      ? `places the ${details.hangingTarget.piece} on ${details.hangingTarget.square} where it can be attacked`
      : `leaves the ${details.hangingTarget.piece} on ${details.hangingTarget.square} undefended`;
    whyPunished = `This ${targetPhrase}${replySan ? `, letting ${opponent} seize the initiative with ${replySan}` : ''}.`;
  } else if (replySan) {
    whyPunished = `${opponent} can immediately exploit this with ${replySan}${replyTactic.givesCheck ? ' with check' : ''}, taking control of key squares.`;
  } else {
    whyPunished = `This weakens ${mover}'s coordination and surrenders advantage (${evalAfterText}).`;
  }

  if (isMiss) {
    const missLead = missedMate
      ? `${mover} missed a forced checkmate with ${ply.bestMoveSan}!`
      : `${mover} missed a much stronger winning idea with ${ply.bestMoveSan}.`;

    return {
      headline: `${moveLabel} is a miss`,
      body: `${missLead} ${whyPunished}`,
      followUpLine: `Missed line: ${bestContinuation}`,
      evalShift,
      classification: 'miss',
      tag: CLASSIFICATION_META.miss.symbol,
      toneColor: CLASSIFICATION_META.miss.color,
      badgeBg: CLASSIFICATION_META.miss.badgeBg,
      badgeText: CLASSIFICATION_META.miss.badgeText,
      bestAlternative: ply.bestMoveSan,
    };
  }

  const severityLabel =
    ply.classification === 'blunder'
      ? 'a blunder'
      : ply.classification === 'mistake'
        ? 'a mistake'
        : 'an inaccuracy';

  const lossPct = Math.round(ply.winPercentLoss);
  const whyBetter =
    ply.bestMoveSan !== ply.san
      ? ` ${ply.bestMoveSan} was stronger to keep the position protected (cost ${lossPct}% win chances).`
      : '';

  return {
    headline: `${moveLabel} is ${severityLabel}`,
    body: `${whyPunished}${whyBetter}`,
    followUpLine:
      ply.bestMoveSan !== ply.san
        ? `Best: ${bestContinuation}${details.bestReply ? ` · Refutation: ${details.bestReply.pvSan.slice(0, 3).join(' ')}` : ''}`
        : undefined,
    evalShift,
    classification: ply.classification,
    tag: meta.symbol,
    toneColor: meta.color,
    badgeBg: meta.badgeBg,
    badgeText: meta.badgeText,
    bestAlternative: ply.bestMoveSan !== ply.san ? ply.bestMoveSan : undefined,
  };
}
