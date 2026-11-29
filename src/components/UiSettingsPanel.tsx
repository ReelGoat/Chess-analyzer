import { useEffect } from 'react';
import { RotateCcw, X } from 'lucide-react';
import {
  BOARD_THEMES,
  DEFAULT_UI_SETTINGS,
  type BoardSide,
  type BoardSizeId,
  type BoardThemeId,
  type UiSettings,
} from '../types/uiSettings';

interface UiSettingsPanelProps {
  isOpen: boolean;
  settings: UiSettings;
  onChange: (next: UiSettings) => void;
  onClose: () => void;
}

export function UiSettingsPanel({
  isOpen,
  settings,
  onChange,
  onClose,
}: UiSettingsPanelProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const update = <K extends keyof UiSettings>(key: K, value: UiSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const toggleRows: Array<{
    key:
      | 'showBestMoveArrow'
      | 'showBoardBadges'
      | 'showCoachBox'
      | 'showOpeningBox'
      | 'soundEnabled'
      | 'showEvalBar'
      | 'showCoordinates'
      | 'showTopLines'
      | 'showSummaryTable';
    label: string;
    description: string;
  }> = [
    {
      key: 'showBestMoveArrow',
      label: 'Engine Best Move Arrow',
      description: 'Draw engine best-move arrows directly on the chessboard',
    },
    {
      key: 'showBoardBadges',
      label: 'Board Move Logos',
      description: 'Show Brilliant, Best, Inaccuracy, Miss & Blunder icons on pieces',
    },
    {
      key: 'showCoachBox',
      label: 'Move Coach Explanation',
      description: 'Chess.com-style Coach explaining why each move works or fails',
    },
    {
      key: 'showOpeningBox',
      label: 'Opening & Defense Guide',
      description: 'Display opening name, defense name, and who the setup suits',
    },
    {
      key: 'soundEnabled',
      label: 'Classic Move Sounds',
      description: 'Play wooden piece tap, capture, castle, and check sounds',
    },
    {
      key: 'showEvalBar',
      label: 'Evaluation Bar',
      description: 'Show vertical centipawn advantage bar beside the board',
    },
    {
      key: 'showCoordinates',
      label: 'Board Coordinates',
      description: 'Display file (a–h) and rank (1–8) labels on squares',
    },
    {
      key: 'showTopLines',
      label: 'Engine Top Lines',
      description: 'Show top-2 SAN continuations and move verdict banner',
    },
    {
      key: 'showSummaryTable',
      label: 'Move Quality Summary',
      description: 'Show accuracy breakdown table for White and Black',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-end p-4 sm:p-6 bg-black/55"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Customize interface"
      data-testid="ui-settings-dialog"
    >
      <div
        className="w-full max-w-[380px] mt-10 rounded-lg bg-[#22211E] border border-white/12 shadow-2xl p-4 flex flex-col gap-4 max-h-[calc(100vh-5rem)] overflow-y-auto chess-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/8">
          <h2 className="font-display text-base font-semibold text-white">
            Customize Interface
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChange(DEFAULT_UI_SETTINGS)}
              className="px-2.5 py-1.5 rounded text-xs font-medium text-[#B8B4AA] hover:text-white hover:bg-white/[0.06] flex items-center gap-1 transition-colors whitespace-nowrap"
              data-testid="reset-ui-settings"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close customize panel"
              className="w-8 h-8 rounded flex items-center justify-center text-[#B8B4AA] hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Board Theme */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-[#C8C5BC]">
            Board Theme
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
              const theme = BOARD_THEMES[id];
              const active = settings.boardTheme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => update('boardTheme', id)}
                  aria-pressed={active}
                  data-testid={`theme-option-${id}`}
                  className={`flex items-center gap-2.5 px-2.5 py-2 rounded text-left text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-[#2E2C27] border-[#81B64C] text-white'
                      : 'bg-[#1A1916] border-white/8 text-[#C8C5BC] hover:border-white/20'
                  }`}
                >
                  <span
                    className="grid grid-cols-2 w-5 h-5 rounded-[3px] overflow-hidden shrink-0 border border-white/15"
                    aria-hidden="true"
                  >
                    <span style={{ backgroundColor: theme.lightSquare }} />
                    <span style={{ backgroundColor: theme.darkSquare }} />
                    <span style={{ backgroundColor: theme.darkSquare }} />
                    <span style={{ backgroundColor: theme.lightSquare }} />
                  </span>
                  <span className="truncate">{theme.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Board Size */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-[#C8C5BC]">
            Board Size (Desktop)
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded bg-[#181714] border border-white/8">
            {(
              [
                ['compact', 'Compact'],
                ['standard', 'Standard'],
                ['large', 'Large'],
              ] as Array<[BoardSizeId, string]>
            ).map(([id, label]) => {
              const active = settings.boardSize === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => update('boardSize', id)}
                  aria-pressed={active}
                  data-testid={`board-size-${id}`}
                  className={`py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#33312B] text-white'
                      : 'text-[#9C9990] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Workspace Side */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-[#C8C5BC]">
            Board Placement
          </span>
          <div className="grid grid-cols-2 gap-1 p-1 rounded bg-[#181714] border border-white/8">
            {(
              [
                ['left', 'Board Left'],
                ['right', 'Board Right'],
              ] as Array<[BoardSide, string]>
            ).map(([side, label]) => {
              const active = settings.boardSide === side;
              return (
                <button
                  key={side}
                  type="button"
                  onClick={() => update('boardSide', side)}
                  aria-pressed={active}
                  data-testid={`board-side-${side}`}
                  className={`py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#33312B] text-white'
                      : 'text-[#9C9990] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Engine Search Depth */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-[#C8C5BC]">
            Stockfish 19 NNUE Depth
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded bg-[#181714] border border-white/8">
            {(
              [
                [14, 'Fast (d14)'],
                [16, 'Deep (d16)'],
                [18, 'Master (d18)'],
              ] as Array<[14 | 16 | 18, string]>
            ).map(([depthVal, label]) => {
              const active = settings.engineDepth === depthVal;
              return (
                <button
                  key={depthVal}
                  type="button"
                  onClick={() => update('engineDepth', depthVal)}
                  aria-pressed={active}
                  data-testid={`engine-depth-${depthVal}`}
                  className={`py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#33312B] text-white'
                      : 'text-[#9C9990] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Piece Animation Speed */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-[#C8C5BC]">
            Move Animation
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded bg-[#181714] border border-white/8">
            {[
              { ms: 0, label: 'Instant' },
              { ms: 160, label: 'Snappy' },
              { ms: 300, label: 'Smooth' },
            ].map((opt) => {
              const active = settings.animationMs === opt.ms;
              return (
                <button
                  key={opt.ms}
                  type="button"
                  onClick={() => update('animationMs', opt.ms)}
                  aria-pressed={active}
                  className={`py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#33312B] text-white'
                      : 'text-[#9C9990] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Visibility Toggles */}
        <div className="flex flex-col gap-2 pt-1 border-t border-white/8">
          <span className="text-xs font-semibold text-[#C8C5BC]">
            Visible Elements
          </span>
          <div className="flex flex-col divide-y divide-white/6">
            {toggleRows.map((item) => {
              const checked = settings[item.key];
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#ECECE9]">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[#8E8B82] leading-snug">
                      {item.description}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={item.label}
                    data-testid={`switch-${item.key}`}
                    onClick={() => update(item.key, !checked)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-[#81B64C] ${
                      checked ? 'bg-[#81B64C]' : 'bg-[#383530]'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        checked ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
