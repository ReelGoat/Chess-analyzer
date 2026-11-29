import { Chess } from 'chess.js';

export interface ExplorationStep {
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
}

export interface ExplorationState {
  anchorPlyIndex: number;
  returnPlyIndex: number;
  branchLabel: string;
  baseFen: string;
  moves: ExplorationStep[];
  activeStep: number;
}

/**
 * Converts a sequence of SAN moves starting from `baseFen` into full ExplorationSteps.
 */
export function buildExplorationStepsFromSan(
  baseFen: string,
  sanMoves: string[],
  maxMoves = 6
): ExplorationStep[] {
  const chess = new Chess(baseFen);
  const steps: ExplorationStep[] = [];

  for (let i = 0; i < Math.min(sanMoves.length, maxMoves); i++) {
    const san = sanMoves[i];
    if (!san) break;
    const fenBefore = chess.fen();
    try {
      const moved = chess.move(san);
      if (!moved) break;
      steps.push({
        san: moved.san,
        uci: `${moved.from}${moved.to}${moved.promotion ?? ''}`,
        from: moved.from,
        to: moved.to,
        fenBefore,
        fenAfter: chess.fen(),
      });
    } catch {
      break;
    }
  }

  return steps;
}

/**
 * Converts a single UCI move (`from`+`to`+optional promotion) plus optional continuation SANs.
 */
export function buildExplorationFromBestMove(
  baseFen: string,
  bestMoveUci: string,
  pvSan: string[],
  anchorPlyIndex: number,
  returnPlyIndex: number,
  branchLabel: string
): ExplorationState | null {
  const chess = new Chess(baseFen);
  if (bestMoveUci.length < 4) return null;

  const from = bestMoveUci.slice(0, 2);
  const to = bestMoveUci.slice(2, 4);
  const promotion = bestMoveUci.length > 4 ? bestMoveUci[4] : undefined;

  let firstMove;
  try {
    firstMove = chess.move({ from, to, promotion });
  } catch {
    return null;
  }
  if (!firstMove) return null;

  const firstStep: ExplorationStep = {
    san: firstMove.san,
    uci: `${firstMove.from}${firstMove.to}${firstMove.promotion ?? ''}`,
    from: firstMove.from,
    to: firstMove.to,
    fenBefore: baseFen,
    fenAfter: chess.fen(),
  };

  // Skip pvSan[0] if it matches firstMove.san
  const tailSans =
    pvSan[0] === firstMove.san ? pvSan.slice(1) : pvSan;
  const tailSteps = buildExplorationStepsFromSan(firstStep.fenAfter, tailSans, 5);

  return {
    anchorPlyIndex,
    returnPlyIndex,
    branchLabel,
    baseFen,
    moves: [firstStep, ...tailSteps],
    activeStep: 1,
  };
}

/**
 * Attempts a legal board drag move from `currentFen` (auto-promoting pawns to Queen).
 */
export function tryApplyLegalBoardMove(
  currentFen: string,
  sourceSquare: string,
  targetSquare: string
): ExplorationStep | null {
  const chess = new Chess(currentFen);
  const piece = chess.get(sourceSquare as never);
  if (!piece) return null;

  const isPromotion =
    piece.type === 'p' &&
    ((piece.color === 'w' && targetSquare[1] === '8') ||
      (piece.color === 'b' && targetSquare[1] === '1'));

  try {
    const moved = chess.move({
      from: sourceSquare,
      to: targetSquare,
      promotion: isPromotion ? 'q' : undefined,
    });
    if (!moved) return null;
    return {
      san: moved.san,
      uci: `${moved.from}${moved.to}${moved.promotion ?? ''}`,
      from: moved.from,
      to: moved.to,
      fenBefore: currentFen,
      fenAfter: chess.fen(),
    };
  } catch {
    return null;
  }
}
