import type { MoveClassification } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/classificationMeta';

interface ClassificationBadgeProps {
  classification: MoveClassification;
  variant?: 'inline' | 'board';
}

function BadgeGlyph({
  classification,
  sizeClass,
}: {
  classification: MoveClassification;
  sizeClass: string;
}) {
  switch (classification) {
    case 'best':
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} fill="currentColor" aria-hidden="true">
          <path d="M12 2.5l2.85 5.78 6.38.93-4.61 4.5 1.09 6.35L12 17.06l-5.71 3 1.09-6.35-4.61-4.5 6.38-.93L12 2.5z" />
        </svg>
      );
    case 'good':
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      );
    case 'book':
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </svg>
      );
    case 'miss':
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      );
    default:
      return <span>{CLASSIFICATION_META[classification].symbol}</span>;
  }
}

export function ClassificationBadge({
  classification,
  variant = 'inline',
}: ClassificationBadgeProps) {
  const meta = CLASSIFICATION_META[classification];

  if (variant === 'board') {
    const darkText =
      classification === 'inaccuracy' ? 'text-[#181714]' : 'text-white';
    return (
      <span
        className={`inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-[#161512] shadow-[0_2px_6px_rgba(0,0,0,0.65)] font-mono text-[11px] sm:text-xs font-extrabold leading-none select-none ${darkText}`}
        style={{ backgroundColor: meta.solidBg }}
        title={meta.label}
        data-testid={`board-move-badge-${classification}`}
      >
        <BadgeGlyph classification={classification} sizeClass="w-3.5 h-3.5" />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded font-mono text-[10px] font-bold shrink-0 ${meta.badgeBg} ${meta.badgeText}`}
      title={meta.label}
    >
      <BadgeGlyph classification={classification} sizeClass="w-3 h-3" />
    </span>
  );
}
