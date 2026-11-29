import type { MoveClassification } from '../types/chess';

export interface ClassificationVisual {
  key: MoveClassification;
  label: string;
  symbol: string;
  color: string;
  badgeBg: string;
  badgeText: string;
  solidBg: string;
  showBestMoveArrow: boolean;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationVisual> = {
  brilliant: {
    key: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    color: '#26C2A3',
    badgeBg: 'bg-[#26C2A3]/22',
    badgeText: 'text-[#3DE0BE]',
    solidBg: '#1BACA6',
    showBestMoveArrow: false,
  },
  book: {
    key: 'book',
    label: 'Book',
    symbol: 'B',
    color: '#D5A47D',
    badgeBg: 'bg-[#D5A47D]/18',
    badgeText: 'text-[#E3B997]',
    solidBg: '#A88865',
    showBestMoveArrow: false,
  },
  best: {
    key: 'best',
    label: 'Best',
    symbol: '★',
    color: '#81B64C',
    badgeBg: 'bg-[#81B64C]/22',
    badgeText: 'text-[#9ED168]',
    solidBg: '#81B64C',
    showBestMoveArrow: false,
  },
  excellent: {
    key: 'excellent',
    label: 'Excellent',
    symbol: '!',
    color: '#96BC4B',
    badgeBg: 'bg-[#96BC4B]/18',
    badgeText: 'text-[#ADD262]',
    solidBg: '#8AA84B',
    showBestMoveArrow: false,
  },
  good: {
    key: 'good',
    label: 'Good',
    symbol: '✓',
    color: '#8FA89B',
    badgeBg: 'bg-[#8FA89B]/18',
    badgeText: 'text-[#AFC4B9]',
    solidBg: '#7E998B',
    showBestMoveArrow: false,
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#F7C631',
    badgeBg: 'bg-[#F7C631]/20',
    badgeText: 'text-[#F9D258]',
    solidBg: '#E6B422',
    showBestMoveArrow: true,
  },
  mistake: {
    key: 'mistake',
    label: 'Mistake',
    symbol: '?',
    color: '#E6912C',
    badgeBg: 'bg-[#E6912C]/22',
    badgeText: 'text-[#F2A54A]',
    solidBg: '#E6912C',
    showBestMoveArrow: true,
  },
  miss: {
    key: 'miss',
    label: 'Miss',
    symbol: '✕',
    color: '#FA412D',
    badgeBg: 'bg-[#FA412D]/22',
    badgeText: 'text-[#FF6B5B]',
    solidBg: '#E84535',
    showBestMoveArrow: true,
  },
  blunder: {
    key: 'blunder',
    label: 'Blunder',
    symbol: '??',
    color: '#CA3431',
    badgeBg: 'bg-[#CA3431]/25',
    badgeText: 'text-[#EE5D59]',
    solidBg: '#CA3431',
    showBestMoveArrow: true,
  },
};

export const SUMMARY_ORDER: MoveClassification[] = [
  'brilliant',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];
