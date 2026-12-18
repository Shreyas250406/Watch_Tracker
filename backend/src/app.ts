import './env.js';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import multer from 'multer';
import {
  addMovie,
  deleteFolder,
  deleteMovie,
  ensureFolder,
  getWatchlistOverview,
  updateMovieStatus,
  type MovieItem,
  type WatchStatus,
} from './services/watchlistService.js';
import { buildOpenApiSpec } from './openapi.js';
import { runSupabaseSetup } from './scripts/setupSupabase.js';
import { resolveImageUrl } from './services/imageResolver.js';
import { BUCKET_NAME, SUPABASE_URL } from './supabase.js';

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

function checkAiAuth(req: Request, res: Response, next: NextFunction) {
  const configuredKey = process.env.AI_API_KEY?.trim();
  if (!configuredKey) {
    return next();
  }
  const headerKey = req.header('x-api-key');
  const authHeader = req.header('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

  if (headerKey === configuredKey || bearerToken === configuredKey) {
    return next();
  }
  return res.status(401).json({ error: 'Unauthorized: invalid or missing AI API key' });
}

app.get('/api/health', async (_req: Request, res: Response) => {
  try {
    const overview = await getWatchlistOverview();
    res.json({
      ok: !overview.setupRequired,
      setupRequired: overview.setupRequired,
      setupMessage: overview.setupMessage,
      supabaseUrl: SUPABASE_URL,
      bucket: BUCKET_NAME,
      stats: overview.stats,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.get('/api/watchlist', async (_req: Request, res: Response) => {
  try {
    const overview = await getWatchlistOverview();
    res.json(overview);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/folders', async (req: Request, res: Response) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const parentId =
      typeof req.body?.parentId === 'string' && req.body.parentId.trim()
        ? req.body.parentId.trim()
        : null;
    if (!name) {
      return res.status(400).json({ error: 'Folder name is required' });
    }
    const folder = await ensureFolder(name, parentId);
    res.status(201).json({ folder });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/folders/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const result = await deleteFolder(id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/movies', upload.single('image'), async (req: Request, res: Response) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return res.status(400).json({ error: 'Movie or webseries name is required' });
    }

    const folderName = typeof req.body?.folder === 'string' ? req.body.folder : 'General';
    const mediaType =
      typeof req.body?.mediaType === 'string'
        ? req.body.mediaType
        : typeof req.body?.type === 'string'
          ? req.body.type
          : 'movie';
    const rawImageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : null;

    if (!req.file && !rawImageUrl) {
      return res.status(400).json({ error: 'A movie or webseries image (file upload or imageUrl) is required' });
    }

    const imageUrl = !req.file && rawImageUrl ? await resolveImageUrl(rawImageUrl) : rawImageUrl;

    const result = await addMovie({
      name,
      folderName,
      mediaType,
      imageFile: req.file,
      imageUrl,
      addedBy: 'user',
    });

    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.patch('/api/movies/:id/status', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const status = req.body?.status;
    if (status !== 'pending' && status !== 'completed') {
      return res.status(400).json({ error: 'status must be "pending" or "completed"' });
    }
    const item = await updateMovieStatus(id, status as WatchStatus);
    const overview = await getWatchlistOverview();
    res.json({ item, stats: overview.stats });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/movies/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const result = await deleteMovie(id);
    const overview = await getWatchlistOverview();
    res.json({ ...result, stats: overview.stats });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * Read-only list of existing folders for ChatGPT / Gemini so folders are only created when not already present.
 */
app.get('/api/ai/folders', checkAiAuth, async (_req: Request, res: Response) => {
  try {
    const overview = await getWatchlistOverview();
    res.json({
      folders: overview.flatFolders.map((f) => ({
        name: f.name,
        path: f.fullPath,
        stats: f.stats,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * AI Add-Only Endpoint (for ChatGPT Actions / Gemini Function Calling)
 * Strictly adds new pending items to folders; never updates, completes, or deletes existing items.
 */
app.post('/api/ai/movies', checkAiAuth, async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const defaultFolder =
      typeof body.folder === 'string' && body.folder.trim() ? body.folder.trim() : 'General';
    const defaultType =
      typeof body.type === 'string'
        ? body.type
        : typeof body.mediaType === 'string'
          ? body.mediaType
          : 'movie';

    type RawAiEntry =
      | string
      | {
          name?: unknown;
          title?: unknown;
          folder?: unknown;
          type?: unknown;
          mediaType?: unknown;
          imageUrl?: unknown;
        };

    const rawEntries: RawAiEntry[] = [];
    if (Array.isArray(body.movies)) rawEntries.push(...body.movies);
    if (Array.isArray(body.items)) rawEntries.push(...body.items);
    if (Array.isArray(body.checklist)) rawEntries.push(...body.checklist);

    if (rawEntries.length === 0 && (typeof body.name === 'string' || typeof body.title === 'string')) {
      rawEntries.push({
        name: body.name || body.title,
        folder: defaultFolder,
        type: defaultType,
        imageUrl: body.imageUrl,
      });
    }

    if (rawEntries.length === 0) {
      return res.status(400).json({
        error:
          'Provide either `name` or a non-empty `movies` / `items` array. Example: { "folder": "Marvel", "movies": ["Iron Man", "Thor"] }',
      });
    }

    const normalizedEntries: {
      name: string;
      folderName: string;
      mediaType: string;
      imageUrl: string;
    }[] = [];

    for (const entry of rawEntries) {
      if (typeof entry === 'string') {
        const clean = entry.trim();
        if (!clean) continue;
        const fallbackUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
        if (!fallbackUrl || !/^https?:\/\//i.test(fallbackUrl)) {
          return res.status(400).json({
            error: `A valid http(s) imageUrl is required for "${clean}".`,
          });
        }
        normalizedEntries.push({
          name: clean,
          folderName: defaultFolder,
          mediaType: defaultType,
          imageUrl: fallbackUrl,
        });
      } else if (entry && typeof entry === 'object') {
        const title =
          typeof entry.name === 'string'
            ? entry.name.trim()
            : typeof entry.title === 'string'
              ? entry.title.trim()
              : '';
        if (!title) continue;
        const entryImageUrl =
          typeof entry.imageUrl === 'string'
            ? entry.imageUrl.trim()
            : typeof body.imageUrl === 'string'
              ? body.imageUrl.trim()
              : '';
        if (!entryImageUrl || !/^https?:\/\//i.test(entryImageUrl)) {
          return res.status(400).json({
            error: `A valid http(s) imageUrl is required for "${title}".`,
          });
        }
        normalizedEntries.push({
          name: title,
          folderName:
            typeof entry.folder === 'string' && entry.folder.trim() ? entry.folder : defaultFolder,
          mediaType:
            typeof entry.type === 'string'
              ? entry.type
              : typeof entry.mediaType === 'string'
                ? entry.mediaType
                : defaultType,
          imageUrl: entryImageUrl,
        });
      }
    }

    if (normalizedEntries.length === 0) {
      return res.status(400).json({ error: 'No valid movie or webseries entries found.' });
    }

    const resolvedCache = new Map<string, string>();
    const getResolvedPoster = async (rawUrl: string): Promise<string> => {
      const cached = resolvedCache.get(rawUrl);
      if (cached) return cached;
      const resolved = await resolveImageUrl(rawUrl);
      resolvedCache.set(rawUrl, resolved);
      return resolved;
    };

    const added: MovieItem[] = [];
    const skipped: MovieItem[] = [];

    for (const entry of normalizedEntries) {
      const resolvedImageUrl = await getResolvedPoster(entry.imageUrl);
      const result = await addMovie({
        name: entry.name,
        folderName: entry.folderName,
        mediaType: entry.mediaType,
        imageUrl: resolvedImageUrl,
        addedBy: 'ai',
        skipIfExists: true,
      });
      if (result.skipped) skipped.push(result.item);
      else added.push(result.item);
    }

    const overview = await getWatchlistOverview();
    res.status(201).json({
      message: `Added ${added.length} item(s)${skipped.length ? `, skipped ${skipped.length} duplicate(s)` : ''}.`,
      addedCount: added.length,
      skippedCount: skipped.length,
      added,
      skipped,
      stats: overview.stats,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/ai/openapi.json', (req: Request, res: Response) => {
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.get('host') || 'watch-tracker.vercel.app';
  const serverUrl = `${protocol}://${host}`;
  res.json(buildOpenApiSpec(serverUrl));
});

app.post('/api/setup/supabase', async (_req: Request, res: Response) => {
  try {
    const result = await runSupabaseSetup();
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(400).json({ error: err.message || 'Bad request' });
});

export default app;
export { app };
