export type MediaType = 'movie' | 'webseries';
export type WatchStatus = 'pending' | 'completed';

export interface MovieItem {
  id: string;
  name: string;
  folderId: string;
  folderName: string;
  folderPath: string;
  mediaType: MediaType;
  status: WatchStatus;
  imageUrl: string | null;
  imagePath: string | null;
  addedBy: 'user' | 'ai';
  completedAt: string | null;
  createdAt: string;
}

export interface ProgressStats {
  total: number;
  completed: number;
  pending: number;
  percentage: number;
}

export interface FolderGroup {
  id: string;
  name: string;
  parentId: string | null;
  fullPath: string;
  createdAt: string;
  stats: ProgressStats;
  pendingItems: MovieItem[];
  completedItems: MovieItem[];
  subfolders: FolderGroup[];
}

export interface FlatFolderOption {
  id: string;
  name: string;
  fullPath: string;
  parentId: string | null;
  stats: ProgressStats;
}

export interface WatchlistOverview {
  setupRequired: boolean;
  setupMessage?: string;
  stats: ProgressStats;
  folderCount: number;
  folders: FolderGroup[];
  flatFolders: FlatFolderOption[];
}
