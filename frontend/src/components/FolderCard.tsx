import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Film,
  Folder,
  MoreVertical,
  Trash2,
  Tv,
} from 'lucide-react';
import type { FolderGroup, MovieItem, WatchStatus } from '../types';

interface FolderCardProps {
  folder: FolderGroup;
  mode: WatchStatus;
  busyId: string | null;
  depth?: number;
  onToggleStatus: (item: MovieItem) => void;
  onDeleteItem: (item: MovieItem) => void;
  onDeleteFolder: (folder: FolderGroup) => void;
}

function countModeItems(folder: FolderGroup, mode: WatchStatus): number {
  const own = mode === 'pending' ? folder.pendingItems.length : folder.completedItems.length;
  return own + folder.subfolders.reduce((sum, child) => sum + countModeItems(child, mode), 0);
}

function normalizePosterUrl(rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  const cleaned = rawUrl.replace(/&amp;/g, '&').trim();
  try {
    const parsed = new URL(cleaned);
    if (parsed.hostname.includes('wikimedia.org')) {
      parsed.searchParams.delete('utm_source');
      parsed.searchParams.delete('utm_campaign');
      parsed.searchParams.delete('utm_content');
    }
    return parsed.toString();
  } catch {
    return cleaned;
  }
}

export const FolderCard: React.FC<FolderCardProps> = ({
  folder,
  mode,
  busyId,
  depth = 0,
  onToggleStatus,
  onDeleteItem,
  onDeleteFolder,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const cardRef = useRef<HTMLDivElement | null>(null);

  const items = mode === 'pending' ? folder.pendingItems : folder.completedItems;
  const visibleChildren = folder.subfolders.filter((sub) => countModeItems(sub, mode) > 0);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  if (items.length === 0 && visibleChildren.length === 0) {
    return null;
  }

  return (
    <article
      className={`folder-card ${depth > 0 ? 'is-subfolder' : ''}`}
      ref={cardRef}
    >
      {/* Folder Progress Bar at Top */}
      <div className="folder-top-progress">
        <div
          className="folder-top-progress-fill"
          style={{ width: `${folder.stats.percentage}%` }}
        />
      </div>

      <header className="folder-header" onClick={() => setExpanded((prev) => !prev)}>
        <div className="folder-title-group">
          <button
            type="button"
            className="collapse-btn"
            aria-label={expanded ? 'Collapse folder' : 'Expand folder'}
          >
            {expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
          </button>
          <div className="folder-icon-badge">
            <Folder size={18} />
          </div>
          <div>
            <h3 className="folder-name">{folder.name}</h3>
            <p className="folder-sub">
              {folder.stats.completed} of {folder.stats.total} watched · {countModeItems(folder, mode)} in{' '}
              {mode === 'pending' ? 'Ongoing' : 'Completed'}
            </p>
          </div>
        </div>

        <div className="folder-header-right">
          <div className="folder-progress-pill">
            <span className="folder-pct">{folder.stats.percentage}%</span>
            <div className="folder-mini-track">
              <div
                className="folder-mini-fill"
                style={{ width: `${folder.stats.percentage}%` }}
              />
            </div>
          </div>

          <div className="dots-menu-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="dots-btn"
              aria-label={`Folder actions for ${folder.name}`}
              aria-expanded={openMenuId === `folder:${folder.id}`}
              disabled={busyId === folder.id}
              onClick={() =>
                setOpenMenuId((cur) =>
                  cur === `folder:${folder.id}` ? null : `folder:${folder.id}`
                )
              }
            >
              <MoreVertical size={18} />
            </button>

            {openMenuId === `folder:${folder.id}` && (
              <div className="dots-dropdown" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-delete"
                  disabled={busyId === folder.id}
                  onClick={() => {
                    setOpenMenuId(null);
                    onDeleteFolder(folder);
                  }}
                >
                  <Trash2 size={15} />
                  Delete Folder
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {expanded && (
        <div className="folder-body">
          {items.length > 0 && (
            <ul className="checklist-tree">
              {items.map((item) => {
                const isBusy = busyId === item.id;
                const isChecked = item.status === 'completed';

                return (
                  <li key={item.id} className={`checklist-item ${isBusy ? 'is-busy' : ''}`}>
                    <span className="tree-branch" aria-hidden="true">
                      ├─
                    </span>

                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isChecked}
                      disabled={isBusy}
                      onClick={() => onToggleStatus(item)}
                      className={`watch-checkbox ${isChecked ? 'checked' : ''}`}
                      title={isChecked ? 'Mark as Ongoing' : 'Mark as Completed'}
                    >
                      {isChecked && <Check size={14} strokeWidth={3} />}
                    </button>

                    <div className="item-poster">
                      {(() => {
                        const safeSrc = normalizePosterUrl(item.imageUrl);
                        return safeSrc && !failedImages[item.id] ? (
                          <img
                            src={safeSrc}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                            }
                          />
                        ) : (
                          <div className="poster-fallback">
                            {item.mediaType === 'webseries' ? <Tv size={18} /> : <Film size={18} />}
                          </div>
                        );
                      })()}
                    </div>

                    <div className="item-info">
                      <div className="item-name-row">
                        <span className={`item-name ${isChecked ? 'is-done' : ''}`}>{item.name}</span>
                        <span className={`type-badge ${item.mediaType}`}>
                          {item.mediaType === 'webseries' ? 'Webseries' : 'Movie'}
                        </span>
                        {item.addedBy === 'ai' && (
                          <span className="ai-badge" title="Added via AI endpoint">
                            <Bot size={12} /> AI
                          </span>
                        )}
                      </div>
                      <span className="item-meta">
                        {isChecked && item.completedAt
                          ? `Watched ${new Date(item.completedAt).toLocaleDateString()}`
                          : `Added ${new Date(item.createdAt).toLocaleDateString()}`}
                      </span>
                    </div>

                    {/* 3-Dots Action Menu */}
                    <div className="dots-menu-wrap">
                      <button
                        type="button"
                        className="dots-btn"
                        aria-label={`Actions for ${item.name}`}
                        aria-expanded={openMenuId === item.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId((cur) => (cur === item.id ? null : item.id));
                        }}
                      >
                        <MoreVertical size={18} />
                      </button>

                      {openMenuId === item.id && (
                        <div className="dots-dropdown" role="menu">
                          <button
                            type="button"
                            role="menuitem"
                            className="dropdown-delete"
                            disabled={isBusy}
                            onClick={() => {
                              setOpenMenuId(null);
                              onDeleteItem(item);
                            }}
                          >
                            <Trash2 size={15} />
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {visibleChildren.length > 0 && (
            <div className="subfolders-stack">
              {visibleChildren.map((child) => (
                <FolderCard
                  key={child.id}
                  folder={child}
                  mode={mode}
                  busyId={busyId}
                  depth={depth + 1}
                  onToggleStatus={onToggleStatus}
                  onDeleteItem={onDeleteItem}
                  onDeleteFolder={onDeleteFolder}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
};
