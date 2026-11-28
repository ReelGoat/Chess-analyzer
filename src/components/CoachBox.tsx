import { GraduationCap } from 'lucide-react';
import type { GameAnalysisResult } from '../types/chess';
import { explainMoveAsCoach } from '../utils/moveCoach';

interface CoachBoxProps {
  analysis: GameAnalysisResult;
  currentPlyIndex: number;
  isAnalyzing: boolean;
}

export function CoachBox({
  analysis,
  currentPlyIndex,
  isAnalyzing,
}: CoachBoxProps) {
  const explanation = explainMoveAsCoach(analysis, currentPlyIndex);

  return (
    <section
      aria-label="Move Coach Explanation"
      className="rounded-md bg-[#22211E] border border-white/8 p-3 flex flex-col gap-1.5"
      data-testid="coach-box"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded bg-[#2C2A25] border border-white/10 flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <GraduationCap className="w-3.5 h-3.5 text-[#9ED168]" />
          </span>
          <span
            className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded font-mono text-[11px] font-bold shrink-0 ${explanation.badgeBg} ${explanation.badgeText}`}
          >
            {explanation.tag}
          </span>
          <h2
            className="text-xs font-semibold text-[#F2F2EE] truncate"
            data-testid="coach-headline"
          >
            {isAnalyzing && currentPlyIndex > 0
              ? 'Evaluating move...'
              : explanation.headline}
          </h2>
        </div>

        {explanation.bestAlternative && !isAnalyzing && (
          <span className="font-mono text-[11px] text-[#9ED168] shrink-0">
            Best: {explanation.bestAlternative}
          </span>
        )}
      </div>

      <p
        className="text-xs text-[#CFCBC2] leading-relaxed"
        data-testid="coach-body"
      >
        {isAnalyzing && currentPlyIndex > 0
          ? 'Waiting for Stockfish evaluation to explain this move.'
          : explanation.body}
      </p>
    </section>
  );
}
