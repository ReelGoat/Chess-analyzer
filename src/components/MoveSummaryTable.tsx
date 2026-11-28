import type { PlayerSummary } from '../types/chess';
import { CLASSIFICATION_META, SUMMARY_ORDER } from '../utils/classificationMeta';

interface MoveSummaryTableProps {
  white: PlayerSummary;
  black: PlayerSummary;
}

export function MoveSummaryTable({ white, black }: MoveSummaryTableProps) {
  return (
    <section
      aria-label="Move quality summary"
      className="rounded-md bg-[#22211E] border border-white/8 p-3"
      data-testid="move-summary-table"
    >
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-xs font-semibold text-[#C8C5BC] tracking-wide">
          Move Quality Summary
        </h2>
        <span className="font-mono text-[11px] text-[#8E8B82] tabular-nums">
          Book: {white.counts.book + black.counts.book}
        </span>
      </div>

      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="text-[#8E8B82] border-b border-white/8">
            <th className="py-1.5 text-left font-medium">Classification</th>
            <th className="py-1.5 text-right font-medium w-16">White</th>
            <th className="py-1.5 text-right font-medium w-16">Black</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/6">
          {SUMMARY_ORDER.map((key) => {
            const meta = CLASSIFICATION_META[key];
            return (
              <tr key={key} className="hover:bg-white/[0.02]">
                <td className="py-1.5 pr-2">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 rounded font-mono text-[11px] font-bold shrink-0 ${meta.badgeBg} ${meta.badgeText}`}
                    >
                      {meta.symbol}
                    </span>
                    <span className="text-[#E4E1D8] font-medium">
                      {meta.label}
                    </span>
                  </span>
                </td>
                <td
                  className="py-1.5 text-right font-mono font-semibold text-[#F2F2EE] tabular-nums"
                  data-testid={`summary-white-${key}`}
                >
                  {white.counts[key]}
                </td>
                <td
                  className="py-1.5 text-right font-mono font-semibold text-[#F2F2EE] tabular-nums"
                  data-testid={`summary-black-${key}`}
                >
                  {black.counts[key]}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
