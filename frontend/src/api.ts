import type { WatchlistOverview, WatchStatus } from './types';

const API_BASE = '/api';

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchWatchlist(): Promise<WatchlistOverview> {
  const res = await fetch(`${API_BASE}/watchlist`);
  return handleJson<WatchlistOverview>(res);
}

export async function createFolder(name: string, parentId?: string | null): Promise<void> {
  const res = await fetch(`${API_BASE}/folders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, parentId: parentId || null }),
  });
  await handleJson(res);
}

export async function addMovieForm(payload: {
  name: string;
  folder: string;
  mediaType: 'movie' | 'webseries';
  imageFile?: File | null;
  imageUrl?: string;
}): Promise<void> {
  const form = new FormData();
  form.append('name', payload.name);
  form.append('folder', payload.folder);
  form.append('mediaType', payload.mediaType);
  if (payload.imageFile) {
    form.append('image', payload.imageFile);
  } else if (payload.imageUrl?.trim()) {
    form.append('imageUrl', payload.imageUrl.trim());
  }

  const res = await fetch(`${API_BASE}/movies`, {
    method: 'POST',
    body: form,
  });
  await handleJson(res);
}

export async function toggleMovieStatus(id: string, status: WatchStatus): Promise<void> {
  const res = await fetch(`${API_BASE}/movies/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  await handleJson(res);
}

export async function deleteMovieItem(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/movies/${id}`, {
    method: 'DELETE',
  });
  await handleJson(res);
}

export async function deleteFolderItem(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/folders/${id}`, {
    method: 'DELETE',
  });
  await handleJson(res);
}

export async function importAiChecklistJson(
  payload: unknown
): Promise<{ message: string; addedCount: number; skippedCount: number }> {
  const res = await fetch(`${API_BASE}/ai/movies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<{ message: string; addedCount: number; skippedCount: number }>(res);
}
