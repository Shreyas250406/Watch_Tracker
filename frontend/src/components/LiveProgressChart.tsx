import React from 'react';
import { CheckCircle2, Clock, Film, FolderKanban } from 'lucide-react';
import type { FolderGroup, ProgressStats } from '../types';

interface LiveProgressChartProps {
  stats: ProgressStats;
  folders: FolderGroup[];
}

export const LiveProgressChart: React.FC<LiveProgressChartProps> = ({ stats, folders }) => {
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.min(100, Math.max(0, stats.percentage));
  const strokeDashoffset = circumference - (clampedPct / 100) * circumference;

  const rootFolders = folders.filter((f) => f.parentId === null);
  const activeFolders = rootFolders.filter((f) => f.stats.total > 0);

  return (
    <section className="progress-hero" aria-label="Live completion progress chart">
      <div className="progress-donut-wrap">
        <svg className="progress-donut" viewBox="0 0 144 144" role="img" aria-label={`${clampedPct}% completed`}>
          <defs>
            <linearGradient id="progressGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#34d399" />
            </linearGradient>
          </defs>
          <circle className="donut-track" cx="72" cy="72" r={radius} fill="none" />
          <circle
            className="donut-fill"
            cx="72"
            cy="72"
            r={radius}
            fill="none"
            stroke="url(#progressGrad)"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>
        <div className="donut-center">
          <span className="donut-pct">{clampedPct}%</span>
          <span className="donut-label">Watched</span>
        </div>
      </div>

      <div className="progress-details">
        <div className="progress-heading-row">
          <div>
            <span className="live-pill">
              <span className="live-dot" />
              LIVE PROGRESS
            </span>
            <h2>Watchlist Completion</h2>
          </div>
          <span className="progress-ratio">
            {stats.completed} / {stats.total} titles
          </span>
        </div>

        <div className="master-bar-track" aria-hidden="true">
          <div className="master-bar-fill" style={{ width: `${clampedPct}%` }} />
        </div>

        <div className="stat-cards">
          <div className="stat-card">
            <Clock size={16} className="stat-icon ongoing" />
            <div>
              <div className="stat-value">{stats.pending}</div>
              <div className="stat-name">Ongoing</div>
            </div>
          </div>
          <div className="stat-card">
            <CheckCircle2 size={16} className="stat-icon completed" />
            <div>
              <div className="stat-value">{stats.completed}</div>
              <div className="stat-name">Completed</div>
            </div>
          </div>
          <div className="stat-card">
            <Film size={16} className="stat-icon total" />
            <div>
              <div className="stat-value">{stats.total}</div>
              <div className="stat-name">Total Titles</div>
            </div>
          </div>
          <div className="stat-card">
            <FolderKanban size={16} className="stat-icon folders" />
            <div>
              <div className="stat-value">{rootFolders.length}</div>
              <div className="stat-name">Folders</div>
            </div>
          </div>
        </div>

        {activeFolders.length > 0 && (
          <div className="mini-folder-bars">
            {activeFolders.map((folder) => (
              <div key={folder.id} className="mini-folder-pill">
                <div className="mini-folder-meta">
                  <span>{folder.name}</span>
                  <span>{folder.stats.percentage}%</span>
                </div>
                <div className="mini-bar-track">
                  <div className="mini-bar-fill" style={{ width: `${folder.stats.percentage}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
