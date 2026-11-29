import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  FolderOpen,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  exportSavedGamesPgnBundle,
  filterSavedGames,
  formatSavedDate,
  type SavedGameEntry,
  type SavedGameResultFilter,
} from '../utils/savedGames';

interface SavedGamesDrawerProps {
  isOpen: boolean;
  entries: SavedGameEntry[];
  activeSavedGameId: string | null;
  onLoadGame: (entry: SavedGameEntry) => void;
  onRenameGame: (id: string, newTitle: string) => void;
  onDeleteGame: (id: string) => void;
  onClose: () => void;
}

function formatResultLabel(result: string): string {
  if (result === '1/2-1/2') return '½-½';
  return result || '*';
}

export function SavedGamesDrawer({
  isOpen,
  entries,
  activeSavedGameId,
  onLoadGame,
  onRenameGame,
  onDeleteGame,
  onClose,
}: SavedGamesDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [resultFilter, setResultFilter] = useState<SavedGameResultFilter>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEditingId(null);
      setConfirmDeleteId(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (editingId) {
          setEditingId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, editingId, onClose]);

  const filteredEntries = useMemo(
    () => filterSavedGames(entries, searchQuery, resultFilter),
    [entries, searchQuery, resultFilter]
  );

  if (!isOpen) return null;

  const handleCopyPgn = async (entry: SavedGameEntry) => {
    try {
      await navigator.clipboard.writeText(entry.pgn);
      setCopiedId(entry.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === entry.id ? null : prev));
      }, 1500);
    } catch {
      // Ignore clipboard denials in restricted contexts
    }
  };

  const handleDownloadAll = () => {
    const bundle = exportSavedGamesPgnBundle(filteredEntries);
    if (!bundle) return;
    const blob = new Blob([bundle], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `knightsight-saved-games-${new Date().toISOString().slice(0, 10)}.pgn`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const startRename = (entry: SavedGameEntry) => {
    setEditingId(entry.id);
    setEditingTitle(entry.title);
    setConfirmDeleteId(null);
  };

  const submitRename = (id: string) => {
    if (editingTitle.trim()) {
      onRenameGame(id, editingTitle.trim());
    }
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-end p-4 sm:p-6 bg-black/55"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Saved Games Log"
      data-testid="saved-games-dialog"
    >
      <div
        className="w-full max-w-[460px] mt-10 rounded-lg bg-[#22211E] border border-white/12 shadow-2xl p-4 flex flex-col gap-3 max-h-[calc(100vh-5rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/8 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Bookmark className="w-4 h-4 text-[#9ED168] shrink-0" />
            <h2 className="font-display text-base font-semibold text-white truncate">
              Saved Games Log
            </h2>
            <span
              className="font-mono text-xs text-[#9C9990] tabular-nums shrink-0"
              data-testid="saved-games-count"
            >
              ({entries.length})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved games log"
            className="w-8 h-8 rounded flex items-center justify-center text-[#B8B4AA] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Filter */}
        {entries.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[#8E8B82] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="saved-games-search" className="sr-only">
                Search saved games
              </label>
              <input
                id="saved-games-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search player, opening, ECO..."
                data-testid="saved-games-search"
                className="w-full h-8 pl-8 pr-2.5 rounded bg-[#161512] border border-white/10 focus:border-[#81B64C] focus:outline-none text-xs text-[#ECECE9] placeholder:text-[#7D7970]"
              />
            </div>

            <label htmlFor="saved-games-result-filter" className="sr-only">
              Filter by result
            </label>
            <select
              id="saved-games-result-filter"
              value={resultFilter}
              onChange={(e) =>
                setResultFilter(e.target.value as SavedGameResultFilter)
              }
              data-testid="saved-games-filter"
              className="h-8 px-2 rounded bg-[#161512] border border-white/10 focus:border-[#81B64C] focus:outline-none text-xs text-[#E4E1D8] shrink-0"
            >
              <option value="all">All results</option>
              <option value="1-0">White wins (1-0)</option>
              <option value="0-1">Black wins (0-1)</option>
              <option value="1/2-1/2">Draws (½-½)</option>
              <option value="*">Unfinished (*)</option>
            </select>
          </div>
        )}

        {/* Saved Games List */}
        <div
          className="flex-1 min-h-0 overflow-y-auto chess-scroll flex flex-col gap-2 pr-0.5"
          data-testid="saved-games-list"
        >
          {entries.length === 0 ? (
            <div
              className="rounded bg-[#1B1A17] border border-white/8 p-5 text-center flex flex-col items-center gap-2"
              data-testid="saved-games-empty"
            >
              <Bookmark className="w-5 h-5 text-[#7D7970]" />
              <div className="text-xs font-semibold text-[#E4E1D8]">
                No saved games yet
              </div>
              <p className="text-xs text-[#9C9990] leading-relaxed max-w-[300px]">
                Analyze any PGN or play moves on the board, then click{' '}
                <span className="text-[#ECECE9] font-medium">Save Game</span> to
                store it locally in this log.
              </p>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="rounded bg-[#1B1A17] border border-white/8 p-4 text-center text-xs text-[#9C9990]">
              No saved games match your search or filter.
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const isActive = entry.id === activeSavedGameId;
              const isEditing = entry.id === editingId;
              const isConfirmingDelete = entry.id === confirmDeleteId;
              const isCopied = entry.id === copiedId;

              return (
                <article
                  key={entry.id}
                  data-testid={`saved-game-item-${entry.id}`}
                  className={`rounded bg-[#1B1A17] border p-3 flex flex-col gap-2 transition-colors ${
                    isActive
                      ? 'border-[#81B64C]/55 bg-[#20231C]'
                      : 'border-white/8 hover:border-white/15'
                  }`}
                >
                  {/* Title + Result + Date */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            submitRename(entry.id);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            aria-label="Rename saved game"
                            data-testid="rename-saved-game-input"
                            autoFocus
                            className="flex-1 min-w-0 h-7 px-2 rounded bg-[#161512] border border-[#81B64C] text-xs text-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="h-7 px-2 rounded bg-[#81B64C] text-[#141510] text-xs font-semibold shrink-0"
                            data-testid="rename-saved-game-save"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="h-7 px-2 rounded bg-[#2B2925] text-[#C8C5BC] text-xs shrink-0"
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          <h3
                            className="text-xs sm:text-[13px] font-semibold text-[#F2F2EE] truncate"
                            data-testid="saved-game-title"
                          >
                            {entry.title}
                          </h3>
                          {entry.sourceType !== 'pgn' && (
                            <span className="px-1.5 py-0.5 rounded bg-[#2B2925] border border-white/10 text-[10px] font-medium text-[#CFCBC2] shrink-0">
                              {entry.sourceType === 'free-play'
                                ? 'Free Play'
                                : 'Variation'}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-white/8 text-[#E4E1D8] tabular-nums">
                        {formatResultLabel(entry.result)}
                      </span>
                    </div>
                  </div>

                  {/* Players, Accuracy, Opening & Timestamp */}
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-[#B8B4AA]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate">
                        {entry.whiteName}
                        {entry.whiteAccuracy !== undefined && (
                          <span className="font-mono text-[#EFECE4] ml-1">
                            ({entry.whiteAccuracy.toFixed(1)}%)
                          </span>
                        )}
                      </span>
                      <span className="text-[#7D7970]">vs</span>
                      <span className="truncate">
                        {entry.blackName}
                        {entry.blackAccuracy !== undefined && (
                          <span className="font-mono text-[#EFECE4] ml-1">
                            ({entry.blackAccuracy.toFixed(1)}%)
                          </span>
                        )}
                      </span>
                    </div>
                    <span className="font-mono text-[#8E8B82] tabular-nums shrink-0">
                      {entry.moveCount} {entry.moveCount === 1 ? 'move' : 'moves'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono font-semibold text-[#D5A47D] shrink-0">
                        {entry.opening.eco}
                      </span>
                      <span className="text-[#CFCBC2] truncate">
                        {entry.opening.name}
                      </span>
                    </div>
                    <span className="text-[#7D7970] shrink-0 tabular-nums">
                      {formatSavedDate(entry.savedAt)}
                    </span>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/6">
                    <button
                      type="button"
                      onClick={() => onLoadGame(entry)}
                      data-testid={`load-saved-game-${entry.id}`}
                      className="h-7 px-2.5 rounded bg-[#81B64C]/20 hover:bg-[#81B64C]/30 border border-[#81B64C]/40 text-xs font-semibold text-[#A8E36B] flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>{isActive ? 'Reload' : 'Load Game'}</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleCopyPgn(entry)}
                        aria-label={`Copy PGN for ${entry.title}`}
                        title="Copy PGN"
                        className="h-7 px-2 rounded bg-[#262420] hover:bg-[#32302B] text-[11px] text-[#C8C5BC] hover:text-white flex items-center gap-1 transition-colors"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3 text-[#9ED168]" />
                            <span className="text-[#9ED168]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>PGN</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => startRename(entry)}
                        aria-label={`Rename ${entry.title}`}
                        title="Rename"
                        data-testid={`rename-saved-game-btn-${entry.id}`}
                        className="h-7 w-7 rounded bg-[#262420] hover:bg-[#32302B] text-[#B8B4AA] hover:text-white flex items-center justify-center transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>

                      {isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteGame(entry.id);
                            setConfirmDeleteId(null);
                          }}
                          data-testid={`confirm-delete-saved-game-${entry.id}`}
                          className="h-7 px-2 rounded bg-[#CA3431] hover:bg-[#DC3D3A] text-[11px] font-semibold text-white transition-colors"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(entry.id)}
                          aria-label={`Delete ${entry.title}`}
                          title="Delete"
                          data-testid={`delete-saved-game-btn-${entry.id}`}
                          className="h-7 w-7 rounded bg-[#262420] hover:bg-[#CA3431]/25 text-[#B8B4AA] hover:text-[#F49A98] flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Footer */}
        {entries.length > 0 && (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/8 text-[11px] text-[#8E8B82] shrink-0">
            <span>Saved locally in this browser</span>
            <button
              type="button"
              onClick={handleDownloadAll}
              disabled={filteredEntries.length === 0}
              data-testid="export-all-saved-pgn"
              className="h-7 px-2.5 rounded bg-[#2B2925] hover:bg-[#36332D] disabled:opacity-40 text-xs font-medium text-[#E4E1D8] flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#9ED168]" />
              <span>Export .pgn</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
