import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clapperboard,
  Clock,
  FolderPlus,
  PlusCircle,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  createFolder,
  deleteFolderItem,
  deleteMovieItem,
  fetchWatchlist,
  toggleMovieStatus,
} from './api';
import { AddMovieTab } from './components/AddMovieTab';
import { AiConnectModal } from './components/AiConnectModal';
import { FolderCard } from './components/FolderCard';
import { LiveProgressChart } from './components/LiveProgressChart';
import type { FolderGroup, MovieItem, WatchlistOverview } from './types';

type ActiveTab = 'ongoing' | 'completed' | 'add';

function filterFolderTree(
  folder: FolderGroup,
  query: string,
  tab: 'ongoing' | 'completed'
): FolderGroup | null {
  const folderMatch = !query || folder.name.toLowerCase().includes(query);
  const matchedSubfolders = folder.subfolders
    .map((sub) => filterFolderTree(sub, folderMatch ? '' : query, tab))
    .filter((sub): sub is FolderGroup => sub !== null);

  const pendingItems = folderMatch
    ? folder.pendingItems
    : folder.pendingItems.filter((i) => i.name.toLowerCase().includes(query));
  const completedItems = folderMatch
    ? folder.completedItems
    : folder.completedItems.filter((i) => i.name.toLowerCase().includes(query));

  const hasVisibleOwn =
    tab === 'ongoing' ? pendingItems.length > 0 : completedItems.length > 0;

  if (!hasVisibleOwn && matchedSubfolders.length === 0) {
    return null;
  }

  return {
    ...folder,
    pendingItems,
    completedItems,
    subfolders: matchedSubfolders,
  };
}

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('ongoing');
  const [overview, setOverview] = useState<WatchlistOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const inFlightRef = useRef(false);

  const loadData = useCallback(async (silent = false) => {
    if (silent && inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      if (!silent) setLoading(true);
      const data = await fetchWatchlist();
      setOverview(data);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      inFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadData(true);
      }
    }, 20000);
    return () => clearInterval(timer);
  }, [loadData]);

  const handleToggleStatus = async (item: MovieItem) => {
    const nextStatus = item.status === 'completed' ? 'pending' : 'completed';
    try {
      setBusyId(item.id);
      await toggleMovieStatus(item.id, nextStatus);
      await loadData(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteItem = async (item: MovieItem) => {
    try {
      setBusyId(item.id);
      await deleteMovieItem(item.id);
      await loadData(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteFolder = async (folder: FolderGroup) => {
    try {
      setBusyId(folder.id);
      await deleteFolderItem(folder.id);
      await loadData(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    try {
      setCreatingFolder(true);
      await createFolder(trimmed);
      setNewFolderName('');
      setShowNewFolderInput(false);
      await loadData(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCreatingFolder(false);
    }
  };

  const stats = overview?.stats || { total: 0, completed: 0, pending: 0, percentage: 0 };
  const folders = overview?.folders || [];
  const flatFolders = overview?.flatFolders || [];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredFolders =
    activeTab === 'add'
      ? folders
      : folders
          .map((folder) => filterFolderTree(folder, normalizedQuery, activeTab))
          .filter((folder): folder is FolderGroup => folder !== null);

  return (
    <div className="app-shell">
      <div className="ambient-glow glow-1" />
      <div className="ambient-glow glow-2" />

      <header className="topbar">
        <div className="brand">
          <div className="brand-logo">
            <Clapperboard size={22} />
          </div>
          <div>
            <h1>CineTrack</h1>
            <p>Movie & Webseries Checklist</p>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="ghost-btn"
            onClick={() => setAiModalOpen(true)}
          >
            <Bot size={16} />
            AI API Endpoint
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => loadData(false)}
            title="Refresh watchlist"
            aria-label="Refresh watchlist"
          >
            <RefreshCw size={17} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </header>

      <main className="main-container">
        {overview?.setupRequired && (
          <div className="setup-banner" role="alert">
            <AlertTriangle size={20} />
            <div>
              <strong>Supabase Schema Setup Required</strong>
              <p>{overview.setupMessage}</p>
            </div>
          </div>
        )}

        {error && (
          <div className="alert-banner error" role="alert">
            {error}
          </div>
        )}

        {/* Live Progress Chart shown on top of Ongoing & Completed tabs */}
        {activeTab !== 'add' && (
          <LiveProgressChart stats={stats} folders={folders} />
        )}

        {/* Navigation Tabs */}
        <div className="tabs-toolbar">
          <nav className="tabs-nav" aria-label="Watchlist views">
            <button
              type="button"
              className={`tab-btn ${activeTab === 'ongoing' ? 'active' : ''}`}
              onClick={() => setActiveTab('ongoing')}
            >
              <Clock size={16} />
              Ongoing
              <span className="tab-count">{stats.pending}</span>
            </button>

            <button
              type="button"
              className={`tab-btn ${activeTab === 'completed' ? 'active' : ''}`}
              onClick={() => setActiveTab('completed')}
            >
              <CheckCircle2 size={16} />
              Completed
              <span className="tab-count">{stats.completed}</span>
            </button>

            <button
              type="button"
              className={`tab-btn ${activeTab === 'add' ? 'active' : ''}`}
              onClick={() => setActiveTab('add')}
            >
              <PlusCircle size={16} />
              Add Movie
            </button>
          </nav>

          {activeTab !== 'add' && (
            <div className="toolbar-controls">
              <div className="search-box">
                <Search size={15} />
                <input
                  type="search"
                  placeholder="Search folders or titles..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <button
                type="button"
                className="ghost-btn"
                onClick={() => setShowNewFolderInput((v) => !v)}
              >
                <FolderPlus size={16} />
                New Folder
              </button>
            </div>
          )}
        </div>

        {showNewFolderInput && activeTab !== 'add' && (
          <form className="new-folder-bar" onSubmit={handleCreateFolder}>
            <input
              type="text"
              className="text-input"
              placeholder="Folder or nested path (e.g. Marvel or Marvel / Phase 1)..."
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              autoFocus
            />
            <button type="submit" className="primary-btn" disabled={creatingFolder}>
              {creatingFolder ? 'Creating...' : 'Create Folder'}
            </button>
          </form>
        )}

        {/* Tab Body */}
        {activeTab === 'add' ? (
          <AddMovieTab
            folders={flatFolders}
            onAdded={() => loadData(true)}
            onSwitchToOngoing={() => setActiveTab('ongoing')}
          />
        ) : loading && !overview ? (
          <div className="empty-state">
            <RefreshCw size={28} className="spin" />
            <p>Loading your watchlist from Supabase...</p>
          </div>
        ) : filteredFolders.length === 0 ? (
          <div className="empty-state">
            {activeTab === 'ongoing' ? <Clock size={34} /> : <CheckCircle2 size={34} />}
            <h3>
              {normalizedQuery
                ? 'No matching folders or titles'
                : activeTab === 'ongoing'
                  ? 'No ongoing movies or webseries'
                  : 'No completed movies or webseries yet'}
            </h3>
            <p>
              {activeTab === 'ongoing'
                ? 'Add a movie in the "Add Movie" tab or let ChatGPT / Gemini send a checklist via the AI API.'
                : 'Check off items in the Ongoing tab as you finish watching them!'}
            </p>
            {activeTab === 'ongoing' && (
              <button
                type="button"
                className="primary-btn"
                onClick={() => setActiveTab('add')}
              >
                <PlusCircle size={17} /> Add Movie
              </button>
            )}
          </div>
        ) : (
          <section className="folders-grid" aria-label="Folder checklists">
            {filteredFolders.map((folder) => (
              <FolderCard
                key={folder.id}
                folder={folder}
                mode={activeTab === 'ongoing' ? 'pending' : 'completed'}
                busyId={busyId}
                onToggleStatus={handleToggleStatus}
                onDeleteItem={handleDeleteItem}
                onDeleteFolder={handleDeleteFolder}
              />
            ))}
          </section>
        )}
      </main>

      <AiConnectModal
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        onImported={() => loadData(true)}
      />
    </div>
  );
}

export default App;
