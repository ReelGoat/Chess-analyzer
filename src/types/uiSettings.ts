export type BoardThemeId = 'green' | 'walnut' | 'slate' | 'charcoal';
export type BoardSizeId = 'compact' | 'standard' | 'large';
export type BoardSide = 'left' | 'right';

export interface BoardThemePreset {
  id: BoardThemeId;
  label: string;
  lightSquare: string;
  darkSquare: string;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardThemePreset> = {
  green: {
    id: 'green',
    label: 'Tournament Green',
    lightSquare: '#EBECD0',
    darkSquare: '#739552',
  },
  walnut: {
    id: 'walnut',
    label: 'Classic Walnut',
    lightSquare: '#F0D9B5',
    darkSquare: '#B58863',
  },
  slate: {
    id: 'slate',
    label: 'Arctic Slate',
    lightSquare: '#DEE3E6',
    darkSquare: '#8CA2AD',
  },
  charcoal: {
    id: 'charcoal',
    label: 'Midnight Stone',
    lightSquare: '#A6A49E',
    darkSquare: '#4A4843',
  },
};

export const BOARD_SIZE_PX: Record<BoardSizeId, number> = {
  compact: 480,
  standard: 600,
  large: 672,
};

export interface UiSettings {
  boardTheme: BoardThemeId;
  boardSize: BoardSizeId;
  boardSide: BoardSide;
  showBestMoveArrow: boolean;
  showBoardBadges: boolean;
  showCoachBox: boolean;
  showOpeningBox: boolean;
  showEvalBar: boolean;
  showCoordinates: boolean;
  showTopLines: boolean;
  showSummaryTable: boolean;
  soundEnabled: boolean;
  engineDepth: 14 | 16 | 18;
  animationMs: number;
}

export const DEFAULT_UI_SETTINGS: UiSettings = {
  boardTheme: 'green',
  boardSize: 'standard',
  boardSide: 'left',
  showBestMoveArrow: true,
  showBoardBadges: true,
  showCoachBox: true,
  showOpeningBox: true,
  showEvalBar: true,
  showCoordinates: true,
  showTopLines: true,
  showSummaryTable: true,
  soundEnabled: true,
  engineDepth: 16,
  animationMs: 160,
};

const STORAGE_KEY = 'knightsight_ui_settings_v1';

export function loadUiSettings(): UiSettings {
  if (typeof window === 'undefined') return DEFAULT_UI_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_UI_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UiSettings>;
    return {
      ...DEFAULT_UI_SETTINGS,
      ...parsed,
      boardTheme:
        parsed.boardTheme && parsed.boardTheme in BOARD_THEMES
          ? parsed.boardTheme
          : DEFAULT_UI_SETTINGS.boardTheme,
      boardSize:
        parsed.boardSize && parsed.boardSize in BOARD_SIZE_PX
          ? parsed.boardSize
          : DEFAULT_UI_SETTINGS.boardSize,
      boardSide:
        parsed.boardSide === 'right' ? 'right' : DEFAULT_UI_SETTINGS.boardSide,
      showOpeningBox:
        typeof parsed.showOpeningBox === 'boolean'
          ? parsed.showOpeningBox
          : DEFAULT_UI_SETTINGS.showOpeningBox,
    };
  } catch {
    return DEFAULT_UI_SETTINGS;
  }
}

export function saveUiSettings(settings: UiSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
