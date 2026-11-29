import { BookOpen } from 'lucide-react';
import type { EcoOpening, PlyAnalysis } from '../types/chess';
import type { ExplorationState } from '../utils/exploration';
import { getOpeningGuide } from '../utils/openingGuide';

interface OpeningInfoBoxProps {
  opening: EcoOpening;
  plies: PlyAnalysis[];
  currentPlyIndex: number;
  exploredFen?: string;
  exploration?: ExplorationState | null;
}

export function OpeningInfoBox({
  opening,
  plies,
  currentPlyIndex,
  exploredFen,
  exploration,
}: OpeningInfoBoxProps) {
  const guide = getOpeningGuide(
    opening,
    plies,
    currentPlyIndex,
    exploredFen,
    exploration
  );

  return (
    <section
      aria-label="Opening and Defense Guide"
      className="rounded-md bg-[#22211E] border border-white/8 p-3 flex flex-col gap-2"
      data-testid="opening-info-box"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-3.5 h-3.5 text-[#D5A47D] shrink-0" />
          <h2 className="text-xs font-semibold text-[#C8C5BC] tracking-wide">
            Opening &amp; Defense
          </h2>
          {guide.differsFromGame && (
            <span
              className="px-1.5 py-0.5 rounded bg-[#81B64C]/20 border border-[#81B64C]/35 text-[10px] font-semibold text-[#A8E36B] shrink-0"
              data-testid="opening-variation-badge"
            >
              Variation
            </span>
          )}
          {guide.isFreePlay && (
            <span
              className="px-1.5 py-0.5 rounded bg-[#2E2C27] border border-white/10 text-[10px] font-medium text-[#CFCBC2] shrink-0"
              data-testid="opening-freeplay-badge"
            >
              Free Play
            </span>
          )}
        </div>
        <span className="font-mono text-[11px] font-semibold text-[#D5A47D] tabular-nums shrink-0">
          {guide.eco === '—' ? 'Setup' : `ECO ${guide.eco}`}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div className="rounded bg-[#1B1A17] border border-white/6 px-2.5 py-1.5 min-w-0">
          <div className="text-[10px] font-medium text-[#8E8B82]">Opening</div>
          <div
            className="font-medium text-[#F2F2EE] leading-snug"
            data-testid="opening-name-value"
          >
            {guide.openingName}
          </div>
        </div>

        <div className="rounded bg-[#1B1A17] border border-white/6 px-2.5 py-1.5 min-w-0">
          <div className="text-[10px] font-medium text-[#8E8B82]">Defense</div>
          <div
            className="font-medium text-[#F2F2EE] leading-snug"
            data-testid="defense-name-value"
          >
            {guide.defenseName}
          </div>
        </div>
      </div>

      <div className="text-xs leading-relaxed text-[#CFCBC2]">
        <span className="font-semibold text-[#9ED168]">Best suited for: </span>
        <span>{guide.bestSuitedFor}.</span>{' '}
        <span className="text-[#A8A49B]">{guide.planSummary}</span>
      </div>
    </section>
  );
}
