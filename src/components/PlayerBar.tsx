import type { EcoOpening, PlayerSummary } from '../types/chess';

interface PlayerBarProps {
  side: 'w' | 'b';
  player: PlayerSummary;
  isTurn: boolean;
  opening?: EcoOpening;
  showOpeningBadge?: boolean;
  resultBadge?: string;
  hasGame?: boolean;
}

export function PlayerBar({
  side,
  player,
  isTurn,
  opening,
  showOpeningBadge = false,
  resultBadge,
  hasGame = true,
}: PlayerBarProps) {
  const isWhite = side === 'w';

  return (
    <div
      className="flex items-center justify-between gap-3 px-3 py-2 rounded-md bg-[#22211E] border border-white/8"
      data-testid={isWhite ? 'player-bar-white' : 'player-bar-black'}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`w-4 h-4 rounded-[3px] shrink-0 border ${
            isWhite
              ? 'bg-[#EFECE4] border-white/40'
              : 'bg-[#2E2C28] border-white/25'
          } ${isTurn ? 'ring-2 ring-[#81B64C]/80' : ''}`}
          aria-hidden="true"
        />
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="font-display font-semibold text-sm sm:text-[15px] text-[#F2F2EE] truncate">
            {player.name}
          </span>
          {player.elo && (
            <span className="font-mono text-xs text-[#9C9990] tabular-nums shrink-0">
              ({player.elo})
            </span>
          )}
          {resultBadge && (
            <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-white/8 text-[#D8D5CC] shrink-0 tabular-nums">
              {resultBadge}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {showOpeningBadge && opening && opening.name && (
          <div
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#2B2925] border border-white/10 max-w-[240px]"
            title={`${opening.eco}: ${opening.name}`}
            data-testid="eco-badge"
          >
            <span className="font-mono text-[11px] font-semibold text-[#D5A47D] shrink-0">
              {opening.eco}
            </span>
            <span className="text-xs text-[#CFCBC2] truncate">
              {opening.name}
            </span>
          </div>
        )}

        {hasGame && (
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-bold tabular-nums shrink-0 ${
              isWhite
                ? 'bg-[#EFECE4] text-[#181714]'
                : 'bg-[#32302B] text-[#F2F2EE] border border-white/15'
            }`}
            title={`${isWhite ? 'White' : 'Black'} Accuracy`}
            data-testid={isWhite ? 'accuracy-white' : 'accuracy-black'}
          >
            <span>{player.accuracy.toFixed(1)}%</span>
          </div>
        )}
      </div>
    </div>
  );
}
