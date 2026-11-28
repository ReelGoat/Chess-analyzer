import { computeEvalBarWhitePercent, formatEvalLabel } from '../utils/chessMath';

interface EvalBarProps {
  evalCp: number;
  evalMate?: number;
  orientation: 'white' | 'black';
}

export function EvalBar({ evalCp, evalMate, orientation }: EvalBarProps) {
  const whitePercent = computeEvalBarWhitePercent(evalCp, evalMate);
  const label = formatEvalLabel(evalCp, evalMate);
  const whiteWinning =
    evalMate !== undefined && evalMate !== 0 ? evalMate > 0 : evalCp >= 0;

  // When orientation is 'white', White sits at bottom and Black at top.
  // When flipped to 'black', White sits at top and Black at bottom.
  const whiteAtBottom = orientation === 'white';

  return (
    <div
      className="relative w-7 sm:w-8 shrink-0 rounded-[4px] overflow-hidden border border-white/10 bg-[#2C2A26] select-none flex flex-col"
      aria-label={`Evaluation bar: ${label}`}
      data-testid="eval-bar"
      data-eval={label}
    >
      {/* Black section */}
      {whiteAtBottom ? (
        <div
          className="w-full bg-[#2C2A26] transition-[height] duration-300 ease-out relative"
          style={{ height: `${100 - whitePercent}%` }}
        >
          {!whiteWinning && (
            <span className="absolute top-1.5 inset-x-0 text-center font-mono text-[10px] font-bold leading-none text-[#ECECE9] tabular-nums">
              {label}
            </span>
          )}
        </div>
      ) : (
        <div
          className="w-full bg-[#EFECE4] transition-[height] duration-300 ease-out relative"
          style={{ height: `${whitePercent}%` }}
        >
          {whiteWinning && (
            <span className="absolute top-1.5 inset-x-0 text-center font-mono text-[10px] font-bold leading-none text-[#1D1C19] tabular-nums">
              {label}
            </span>
          )}
        </div>
      )}

      {/* Opposite section fills remaining space */}
      {whiteAtBottom ? (
        <div
          className="w-full bg-[#EFECE4] flex-1 transition-[height] duration-300 ease-out relative"
        >
          {whiteWinning && (
            <span className="absolute bottom-1.5 inset-x-0 text-center font-mono text-[10px] font-bold leading-none text-[#1D1C19] tabular-nums">
              {label}
            </span>
          )}
        </div>
      ) : (
        <div
          className="w-full bg-[#2C2A26] flex-1 transition-[height] duration-300 ease-out relative"
        >
          {!whiteWinning && (
            <span className="absolute bottom-1.5 inset-x-0 text-center font-mono text-[10px] font-bold leading-none text-[#ECECE9] tabular-nums">
              {label}
            </span>
          )}
        </div>
      )}

      {/* Subtle midpoint tick */}
      <div
        className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/25"
        aria-hidden="true"
      />
    </div>
  );
}
