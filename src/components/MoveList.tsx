import { useEffect, useMemo, useRef } from 'react';
import type { PlyAnalysis } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/classificationMeta';

interface MoveListProps {
  plies: PlyAnalysis[];
  currentPlyIndex: number;
  onSelectPly: (plyIndex: number) => void;
}

interface MoveRow {
  moveNumber: number;
  white?: PlyAnalysis;
  black?: PlyAnalysis;
}

export function MoveList({
  plies,
  currentPlyIndex,
  onSelectPly,
}: MoveListProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const rows: MoveRow[] = useMemo(() => {
    const grouped: MoveRow[] = [];
    for (let i = 0; i < plies.length; i += 2) {
      grouped.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: plies[i],
        black: plies[i + 1],
      });
    }
    return grouped;
  }, [plies]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    const active = activeRef.current;
    if (!container || !active) return;

    const cRect = container.getBoundingClientRect();
    const aRect = active.getBoundingClientRect();
    if (aRect.top < cRect.top) {
      container.scrollTop -= cRect.top - aRect.top + 6;
    } else if (aRect.bottom > cRect.bottom) {
      container.scrollTop += aRect.bottom - cRect.bottom + 6;
    }
  }, [currentPlyIndex]);

  const renderMoveButton = (ply: PlyAnalysis | undefined) => {
    if (!ply) {
      return <div className="h-8" />;
    }

    const isSelected = currentPlyIndex === ply.ply;
    const meta = CLASSIFICATION_META[ply.classification];
    const showBadge =
      ply.classification === 'brilliant' ||
      ply.classification === 'best' ||
      ply.classification === 'inaccuracy' ||
      ply.classification === 'mistake' ||
      ply.classification === 'blunder' ||
      ply.classification === 'book';

    return (
      <button
        ref={isSelected ? activeRef : undefined}
        type="button"
        onClick={() => onSelectPly(ply.ply)}
        aria-current={isSelected ? 'step' : undefined}
        aria-label={`Move ${ply.moveNumber}${ply.color === 'w' ? '.' : '...'} ${ply.san}, ${meta.label}`}
        data-testid={`move-ply-${ply.ply}`}
        className={`w-full h-8 px-2 rounded flex items-center justify-between gap-1.5 text-left font-mono text-xs transition-colors focus-visible:outline-2 focus-visible:outline-[#81B64C] ${
          isSelected
            ? 'bg-[#3D3A34] text-white font-semibold ring-1 ring-white/20'
            : 'text-[#E4E1D8] hover:bg-white/[0.06]'
        }`}
      >
        <span className="truncate">{ply.san}</span>
        {showBadge && (
          <span
            className={`inline-flex items-center justify-center min-w-[20px] h-[18px] px-1 rounded text-[10px] font-bold shrink-0 ${meta.badgeBg} ${meta.badgeText}`}
            title={meta.label}
          >
            {meta.symbol}
          </span>
        )}
      </button>
    );
  };

  return (
    <section
      aria-label="Move list"
      className="rounded-md bg-[#22211E] border border-white/8 flex flex-col min-h-[160px] flex-1 overflow-hidden"
      data-testid="move-list"
    >
      <div className="grid grid-cols-[44px_1fr_1fr] items-center px-3 py-2 border-b border-white/8 text-[11px] font-medium text-[#8E8B82]">
        <span>#</span>
        <span>White</span>
        <span>Black</span>
      </div>

      <div
        ref={scrollContainerRef}
        className="chess-scroll overflow-y-auto flex-1 max-h-[190px] lg:max-h-[196px] px-1.5 py-1.5 divide-y divide-white/[0.04]"
      >
        {rows.map((row) => (
          <div
            key={row.moveNumber}
            className="grid grid-cols-[44px_1fr_1fr] items-center gap-1 py-0.5"
          >
            <span className="font-mono text-xs text-[#8E8B82] tabular-nums pl-2">
              {row.moveNumber}.
            </span>
            {renderMoveButton(row.white)}
            {renderMoveButton(row.black)}
          </div>
        ))}
      </div>
    </section>
  );
}
