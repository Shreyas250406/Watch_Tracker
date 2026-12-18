const DIRECT_IMAGE_EXT = /\.(?:jpe?g|png|webp|gif|avif)(?:[?#].*)?$/i;

function extractMetaImage(html: string, baseUrl: string): string | null {
  const patterns = [
    /<meta[^>]+(?:property|name)=["'](?:og:image|og:image:secure_url|twitter:image|twitter:image:src)["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|og:image:secure_url|twitter:image|twitter:image:src)["']/i,
  ];

  for (const regex of patterns) {
    const match = html.match(regex);
    if (match?.[1]) {
      try {
        return new URL(match[1].trim(), baseUrl).toString();
      } catch {
        return match[1].trim();
      }
    }
  }
  return null;
}

/**
 * Resolves either a direct image URL or a movie/series webpage link
 * (IMDb, Wikipedia, TMDB, or any OpenGraph page) into a direct poster image URL.
 */
export async function resolveImageUrl(rawUrl: string): Promise<string> {
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error(`Invalid URL "${trimmed}": must start with http:// or https://`);
  }

  // Fast path: obvious direct image URL
  if (DIRECT_IMAGE_EXT.test(trimmed) && !trimmed.includes('wikipedia.org/wiki/File:')) {
    return trimmed;
  }

  // 1. IMDb title URL -> official IMDb public suggestion JSON
  const imdbMatch = trimmed.match(/imdb\.com\/(?:[a-z]{2}\/)?title\/(tt\d+)/i);
  if (imdbMatch?.[1]) {
    const ttId = imdbMatch[1].toLowerCase();
    const firstChar = ttId[0];
    const res = await fetch(`https://v3.sg.media-imdb.com/suggestion/${firstChar}/${ttId}.json`, {
      headers: { 'User-Agent': 'CineTrack/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        d?: Array<{ id?: string; i?: { imageUrl?: string } }>;
      };
      const exact = data.d?.find((entry) => entry.id?.toLowerCase() === ttId);
      const poster = exact?.i?.imageUrl || data.d?.[0]?.i?.imageUrl;
      if (poster) return poster;
    }
    throw new Error(`Could not find poster image for IMDb link "${trimmed}".`);
  }

  // 2. Wikipedia article URL -> Wikipedia REST summary API
  const wikiMatch = trimmed.match(/([a-z-]+)\.wikipedia\.org\/wiki\/([^#?]+)/i);
  if (wikiMatch?.[1] && wikiMatch?.[2]) {
    const lang = wikiMatch[1];
    const slug = wikiMatch[2];
    const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
      headers: { 'User-Agent': 'CineTrack/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        originalimage?: { source?: string };
        thumbnail?: { source?: string };
      };
      const poster = data.originalimage?.source || data.thumbnail?.source;
      if (poster) {
        try {
          const parsed = new URL(poster.replace(/&amp;/g, '&'));
          if (parsed.hostname.includes('wikimedia.org')) {
            parsed.searchParams.delete('utm_source');
            parsed.searchParams.delete('utm_campaign');
            parsed.searchParams.delete('utm_content');
          }
          return parsed.toString();
        } catch {
          return poster;
        }
      }
    }
  }

  // 3. Generic webpage (TMDB, Letterboxd, etc.) or direct image without extension
  const pageRes = await fetch(trimmed, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; CineTrack/1.0)',
      Accept: 'text/html,application/xhtml+xml,image/*;q=0.9',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(6000),
  });

  if (!pageRes.ok) {
    throw new Error(`Could not fetch "${trimmed}" (HTTP ${pageRes.status}).`);
  }

  const contentType = (pageRes.headers.get('content-type') || '').toLowerCase();
  if (contentType.startsWith('image/')) {
    return pageRes.url || trimmed;
  }

  const html = await pageRes.text();
  const ogImage = extractMetaImage(html, pageRes.url || trimmed);
  if (ogImage) {
    return ogImage;
  }

  throw new Error(`No poster image (og:image) found on webpage "${trimmed}".`);
}
