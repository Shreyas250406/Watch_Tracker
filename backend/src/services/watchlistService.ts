import path from 'node:path';
import { BUCKET_NAME, isTableMissingError, supabase } from '../supabase.js';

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

interface DbFolderRow {
  id: string;
  name: string;
  parent_id: string | null;
  created_at: string;
}

interface DbMovieRow {
  id: string;
  name: string;
  folder_id: string;
  media_type: MediaType;
  status: WatchStatus;
  image_url: string | null;
  image_path: string | null;
  added_by: 'user' | 'ai';
  completed_at: string | null;
  created_at: string;
}

function calcStats(completed: number, total: number): ProgressStats {
  const pending = Math.max(0, total - completed);
  const percentage = total === 0 ? 0 : Math.round((completed / total) * 1000) / 10;
  return { total, completed, pending, percentage };
}

function normalizeMediaType(input?: string): MediaType {
  const v = (input || 'movie').trim().toLowerCase();
  if (v === 'webseries' || v === 'web series' || v === 'series' || v === 'show' || v === 'tv') {
    return 'webseries';
  }
  return 'movie';
}

function sanitizeFileName(filename: string): string {
  const ext = path.extname(filename).toLowerCase() || '.jpg';
  const base = path.basename(filename, ext).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'poster';
  return `${base}${ext}`;
}

function parseFolderSegments(rawPath?: string): string[] {
  const cleaned = (rawPath || '')
    .split(/[/>|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned : ['General'];
}

function computeTreeStats(node: FolderGroup): ProgressStats {
  let completed = node.completedItems.length;
  let total = node.pendingItems.length + node.completedItems.length;

  for (const child of node.subfolders) {
    const childStats = computeTreeStats(child);
    completed += childStats.completed;
    total += childStats.total;
  }

  node.stats = calcStats(completed, total);
  return node.stats;
}

export async function getWatchlistOverview(): Promise<WatchlistOverview> {
  const { data: foldersData, error: foldersErr } = await supabase
    .from('folders')
    .select('id, name, parent_id, created_at')
    .order('name', { ascending: true });

  if (foldersErr) {
    if (isTableMissingError(foldersErr)) {
      return {
        setupRequired: true,
        setupMessage:
          'Supabase tables (folders, movies) are not created yet. Run `npm run setup:supabase` with SUPABASE_ACCESS_TOKEN or execute backend/supabase/schema.sql in your Supabase SQL Editor.',
        stats: calcStats(0, 0),
        folderCount: 0,
        folders: [],
        flatFolders: [],
      };
    }
    throw new Error(`Failed to fetch folders: ${foldersErr.message}`);
  }

  const { data: moviesData, error: moviesErr } = await supabase
    .from('movies')
    .select('id, name, folder_id, media_type, status, image_url, image_path, added_by, completed_at, created_at')
    .order('created_at', { ascending: false });

  if (moviesErr) {
    if (isTableMissingError(moviesErr)) {
      return {
        setupRequired: true,
        setupMessage:
          'Supabase table "movies" is not created yet. Execute backend/supabase/schema.sql in your Supabase SQL Editor or run `npm run setup:supabase`.',
        stats: calcStats(0, 0),
        folderCount: 0,
        folders: [],
        flatFolders: [],
      };
    }
    throw new Error(`Failed to fetch movies: ${moviesErr.message}`);
  }

  const folderRows = (foldersData || []) as DbFolderRow[];
  const movieRows = (moviesData || []) as DbMovieRow[];

  const rowById = new Map<string, DbFolderRow>();
  for (const f of folderRows) {
    rowById.set(f.id, f);
  }

  const getPath = (folderId: string): string => {
    const parts: string[] = [];
    const seen = new Set<string>();
    let cur: DbFolderRow | undefined = rowById.get(folderId);
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      parts.unshift(cur.name);
      cur = cur.parent_id ? rowById.get(cur.parent_id) : undefined;
    }
    return parts.join(' / ');
  };

  const nodeMap = new Map<string, FolderGroup>();
  for (const f of folderRows) {
    nodeMap.set(f.id, {
      id: f.id,
      name: f.name,
      parentId: f.parent_id,
      fullPath: getPath(f.id),
      createdAt: f.created_at,
      stats: calcStats(0, 0),
      pendingItems: [],
      completedItems: [],
      subfolders: [],
    });
  }

  let totalCompleted = 0;
  for (const m of movieRows) {
    const group = nodeMap.get(m.folder_id);
    if (!group) continue;
    const item: MovieItem = {
      id: m.id,
      name: m.name,
      folderId: m.folder_id,
      folderName: group.name,
      folderPath: group.fullPath,
      mediaType: m.media_type,
      status: m.status,
      imageUrl: m.image_url,
      imagePath: m.image_path,
      addedBy: m.added_by,
      completedAt: m.completed_at,
      createdAt: m.created_at,
    };
    if (m.status === 'completed') {
      totalCompleted += 1;
      group.completedItems.push(item);
    } else {
      group.pendingItems.push(item);
    }
  }

  const rootFolders: FolderGroup[] = [];
  for (const node of nodeMap.values()) {
    if (node.parentId && nodeMap.has(node.parentId)) {
      nodeMap.get(node.parentId)!.subfolders.push(node);
    } else {
      rootFolders.push(node);
    }
  }

  for (const root of rootFolders) {
    computeTreeStats(root);
  }

  const flatFolders: FlatFolderOption[] = Array.from(nodeMap.values())
    .sort((a, b) => a.fullPath.localeCompare(b.fullPath))
    .map((n) => ({
      id: n.id,
      name: n.name,
      fullPath: n.fullPath,
      parentId: n.parentId,
      stats: n.stats,
    }));

  return {
    setupRequired: false,
    stats: calcStats(totalCompleted, movieRows.length),
    folderCount: nodeMap.size,
    folders: rootFolders,
    flatFolders,
  };
}

async function ensureSingleFolder(name: string, parentId: string | null): Promise<DbFolderRow> {
  let query = supabase
    .from('folders')
    .select('id, name, parent_id, created_at')
    .ilike('name', name);

  query = parentId ? query.eq('parent_id', parentId) : query.is('parent_id', null);

  const { data: existing, error: findErr } = await query.limit(1);
  if (findErr) {
    throw new Error(`Failed to look up folder "${name}": ${findErr.message}`);
  }
  if (existing && existing.length > 0) {
    return existing[0] as DbFolderRow;
  }

  const { data: created, error: insertErr } = await supabase
    .from('folders')
    .insert({ name, parent_id: parentId })
    .select('id, name, parent_id, created_at')
    .single();

  if (insertErr) {
    let retryQuery = supabase
      .from('folders')
      .select('id, name, parent_id, created_at')
      .ilike('name', name);
    retryQuery = parentId ? retryQuery.eq('parent_id', parentId) : retryQuery.is('parent_id', null);
    const { data: retry } = await retryQuery.limit(1);
    if (retry && retry.length > 0) {
      return retry[0] as DbFolderRow;
    }
    throw new Error(`Failed to create folder "${name}": ${insertErr.message}`);
  }

  return created as DbFolderRow;
}

export async function ensureFolder(rawPath?: string, explicitParentId?: string | null): Promise<DbFolderRow> {
  const segments = parseFolderSegments(rawPath);
  let currentParentId: string | null = explicitParentId || null;
  let currentFolder: DbFolderRow | null = null;

  for (const segment of segments) {
    currentFolder = await ensureSingleFolder(segment, currentParentId);
    currentParentId = currentFolder.id;
  }

  return currentFolder!;
}

export async function uploadPosterToStorage(
  file: Express.Multer.File
): Promise<{ imageUrl: string; imagePath: string }> {
  const objectPath = `posters/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${sanitizeFileName(file.originalname)}`;

  const { error: uploadErr } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(objectPath, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });

  if (uploadErr) {
    throw new Error(`Supabase Storage upload failed: ${uploadErr.message}`);
  }

  const { data: publicData } = supabase.storage.from(BUCKET_NAME).getPublicUrl(objectPath);
  return {
    imageUrl: publicData.publicUrl,
    imagePath: objectPath,
  };
}

export interface AddMovieInput {
  name: string;
  folderName?: string;
  parentFolderId?: string | null;
  mediaType?: string;
  imageFile?: Express.Multer.File;
  imageUrl?: string | null;
  addedBy?: 'user' | 'ai';
  skipIfExists?: boolean;
}

export async function addMovie(
  input: AddMovieInput
): Promise<{ item: MovieItem; skipped: boolean }> {
  const cleanName = input.name.trim();
  if (!cleanName) {
    throw new Error('Movie or webseries name is required');
  }

  const folder = await ensureFolder(input.folderName, input.parentFolderId);
  const mediaType = normalizeMediaType(input.mediaType);
  const addedBy = input.addedBy || 'user';

  if (input.skipIfExists) {
    const { data: dup, error: dupErr } = await supabase
      .from('movies')
      .select('id, name, folder_id, media_type, status, image_url, image_path, added_by, completed_at, created_at')
      .eq('folder_id', folder.id)
      .ilike('name', cleanName)
      .limit(1);

    if (!dupErr && dup && dup.length > 0) {
      const existing = dup[0] as DbMovieRow;
      return {
        skipped: true,
        item: {
          id: existing.id,
          name: existing.name,
          folderId: existing.folder_id,
          folderName: folder.name,
          folderPath: input.folderName?.trim() || folder.name,
          mediaType: existing.media_type,
          status: existing.status,
          imageUrl: existing.image_url,
          imagePath: existing.image_path,
          addedBy: existing.added_by,
          completedAt: existing.completed_at,
          createdAt: existing.created_at,
        },
      };
    }
  }

  let finalImageUrl: string | null = input.imageUrl?.trim() || null;
  let finalImagePath: string | null = null;

  if (input.imageFile) {
    const uploaded = await uploadPosterToStorage(input.imageFile);
    finalImageUrl = uploaded.imageUrl;
    finalImagePath = uploaded.imagePath;
  }

  const { data: inserted, error: insertErr } = await supabase
    .from('movies')
    .insert({
      name: cleanName,
      folder_id: folder.id,
      media_type: mediaType,
      status: 'pending',
      image_url: finalImageUrl,
      image_path: finalImagePath,
      added_by: addedBy,
    })
    .select('id, name, folder_id, media_type, status, image_url, image_path, added_by, completed_at, created_at')
    .single();

  if (insertErr) {
    throw new Error(`Failed to add "${cleanName}": ${insertErr.message}`);
  }

  const row = inserted as DbMovieRow;
  return {
    skipped: false,
    item: {
      id: row.id,
      name: row.name,
      folderId: row.folder_id,
      folderName: folder.name,
      folderPath: input.folderName?.trim() || folder.name,
      mediaType: row.media_type,
      status: row.status,
      imageUrl: row.image_url,
      imagePath: row.image_path,
      addedBy: row.added_by,
      completedAt: row.completed_at,
      createdAt: row.created_at,
    },
  };
}

export async function updateMovieStatus(id: string, status: WatchStatus): Promise<MovieItem> {
  const completedAt = status === 'completed' ? new Date().toISOString() : null;

  const { data: updated, error } = await supabase
    .from('movies')
    .update({ status, completed_at: completedAt })
    .eq('id', id)
    .select('id, name, folder_id, media_type, status, image_url, image_path, added_by, completed_at, created_at')
    .single();

  if (error || !updated) {
    throw new Error(error?.message || 'Movie not found');
  }

  const row = updated as DbMovieRow;
  const { data: folder } = await supabase
    .from('folders')
    .select('name')
    .eq('id', row.folder_id)
    .single();

  return {
    id: row.id,
    name: row.name,
    folderId: row.folder_id,
    folderName: folder?.name || 'General',
    folderPath: folder?.name || 'General',
    mediaType: row.media_type,
    status: row.status,
    imageUrl: row.image_url,
    imagePath: row.image_path,
    addedBy: row.added_by,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

export async function deleteMovie(id: string): Promise<{ id: string; deletedImagePath: string | null }> {
  const { data: existing, error: fetchErr } = await supabase
    .from('movies')
    .select('id, image_path')
    .eq('id', id)
    .single();

  if (fetchErr || !existing) {
    throw new Error('Movie not found');
  }

  const imagePath = (existing as { id: string; image_path: string | null }).image_path;

  if (imagePath) {
    const { error: storageErr } = await supabase.storage.from(BUCKET_NAME).remove([imagePath]);
    if (storageErr) {
      console.warn(`Warning: could not remove image "${imagePath}" from storage:`, storageErr.message);
    }
  }

  const { error: deleteErr } = await supabase.from('movies').delete().eq('id', id);
  if (deleteErr) {
    throw new Error(`Failed to delete movie: ${deleteErr.message}`);
  }

  return { id, deletedImagePath: imagePath };
}

export async function deleteFolder(id: string): Promise<{ id: string }> {
  const { data: allFolders } = await supabase.from('folders').select('id, parent_id');
  const folderIds = new Set<string>([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of (allFolders || []) as { id: string; parent_id: string | null }[]) {
      if (f.parent_id && folderIds.has(f.parent_id) && !folderIds.has(f.id)) {
        folderIds.add(f.id);
        changed = true;
      }
    }
  }

  const { data: moviesInFolders } = await supabase
    .from('movies')
    .select('image_path')
    .in('folder_id', Array.from(folderIds));

  const paths = (moviesInFolders || [])
    .map((m) => (m as { image_path: string | null }).image_path)
    .filter((p): p is string => Boolean(p));

  if (paths.length > 0) {
    await supabase.storage.from(BUCKET_NAME).remove(paths);
  }

  const { error } = await supabase.from('folders').delete().eq('id', id);
  if (error) {
    throw new Error(`Failed to delete folder: ${error.message}`);
  }

  return { id };
}
