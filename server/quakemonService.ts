import { getStore } from '@netlify/blobs';
import type { Store } from '@netlify/blobs';
import {
  formatDateTime,
  getGoogleMapsUrl,
  getMagnitudeMeta,
  getShakemapUrl,
  isTsunamiWarning,
  normalizeLatestEarthquake,
  parseCoordinates,
  splitDepthValue,
} from '../src/types/earthquake.ts';
import type {
  EarthquakeData,
  LatestEarthquakeResponse,
  MagnitudeLevel,
  RecentEarthquake,
  RecentEarthquakeData,
} from '../src/types/earthquake.ts';
import {
  PRESET_CITIES,
  fetchWeatherForecast,
  getWindCompass,
  getWmoInfo,
  searchIndonesianCities,
} from '../src/types/weather.ts';
import type { WeatherData, WeatherLocation } from '../src/types/weather.ts';
import { generateBmkgBlogArticles } from '../src/utils/seoBlog.ts';
import type { BlogArticle, BlogCategory } from '../src/utils/seoBlog.ts';
import { evaluateWeatherAlert } from '../src/utils/notifications.ts';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  staleUntil: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    return null;
  }
  return entry.value as T;
}

function getStaleCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.staleUntil) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T, ttlMs: number, staleMs = 15 * 60_000): T {
  const now = Date.now();
  cache.set(key, { value, expiresAt: now + ttlMs, staleUntil: now + staleMs });
  return value;
}

const BMKG_TTL_MS = 25_000;
const WEATHER_TTL_MS = 120_000;
const GEO_TTL_MS = 300_000;

const BMKG_LATEST_JSON_URLS = [
  'https://www.bmkg.go.id/publik/gempa',
  'https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json',
];
const BMKG_LATEST_XML_URLS = [
  'https://www.bmkg.go.id/publik/xml/gempa',
  'https://data.bmkg.go.id/DataMKG/TEWS/autogempa.xml',
];
const BMKG_RECENT_JSON_URLS = [
  'https://www.bmkg.go.id/publik/gempa/m5',
  'https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json',
];
const BMKG_FELT_JSON_URLS = [
  'https://www.bmkg.go.id/publik/gempa/dirasakan',
  'https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json',
];

// Each BMKG endpoint gets this long; all mirrors are raced in parallel so the
// whole lookup stays well under the browser's API timeout.
const UPSTREAM_TIMEOUT_MS = 7_000;

const UPSTREAM_HEADERS = {
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
  'User-Agent':
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

// ---------------------------------------------------------------------------
// Last-known-good persistence (Netlify Blobs)
// The in-memory cache is lost on every cold start, so a fresh function
// instance had nothing to fall back on when BMKG was slow. We keep the last
// successful BMKG payloads in Blobs and serve them when every mirror fails.
// ---------------------------------------------------------------------------
const LKG_STORE_NAME = 'bmkg-last-known-good';
const lastPersisted = new Map<string, string>();
let lkgStorePromise: Promise<Store | null> | null = null;

function getLkgStore(): Promise<Store | null> {
  if (!lkgStorePromise) {
    lkgStorePromise = Promise.resolve()
      .then(() => getStore(LKG_STORE_NAME) as Store)
      .catch(() => null); // Not running on Netlify (e.g. local express server)
  }
  return lkgStorePromise;
}

async function persistLastKnownGood<T>(key: string, value: T): Promise<void> {
  try {
    const serialized = JSON.stringify(value);
    if (lastPersisted.get(key) === serialized) return;
    const store = await getLkgStore();
    if (!store) return;
    await store.setJSON(key, { value, savedAt: new Date().toISOString() });
    lastPersisted.set(key, serialized);
  } catch {
    // Persistence is best-effort only
  }
}

async function readLastKnownGood<T>(key: string): Promise<T | null> {
  try {
    const store = await getLkgStore();
    if (!store) return null;
    const entry = (await store.get(key, { type: 'json' })) as { value?: T } | null;
    return entry?.value ?? null;
  } catch {
    return null;
  }
}

async function withFallbacks<T>(
  key: string,
  fetchFresh: () => Promise<T>
): Promise<T> {
  const cached = getCached<T>(key);
  if (cached) return cached;

  try {
    const fresh = await fetchFresh();
    setCached(key, fresh, BMKG_TTL_MS);
    await persistLastKnownGood(key, fresh);
    return fresh;
  } catch (err) {
    const stale = getStaleCached<T>(key);
    if (stale) return stale;
    const persisted = await readLastKnownGood<T>(key);
    if (persisted) {
      // Keep it briefly in memory so we don't hammer Blobs during an outage
      setCached(key, persisted, 10_000);
      return persisted;
    }
    throw err;
  }
}

export class ApiValidationError extends Error {
  status = 400;
  code = 'INVALID_PARAMETER';
}

function decodeBasicXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseBmkgAutogempaXml(xmlText: string): EarthquakeData | null {
  const gempaMatch = xmlText.match(/<gempa>([\s\S]*?)<\/gempa>/i);
  if (!gempaMatch) return null;
  const block = gempaMatch[1];

  const getTag = (tag: string): string => {
    const match = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'));
    return match ? decodeBasicXmlEntities(match[1].trim()) : '';
  };

  const coordinates = getTag('coordinates');
  return {
    Tanggal: getTag('Tanggal'),
    Jam: getTag('Jam'),
    DateTime: getTag('DateTime'),
    coordinates,
    Lintang: getTag('Lintang'),
    Bujur: getTag('Bujur'),
    Magnitude: getTag('Magnitude'),
    Kedalaman: getTag('Kedalaman'),
    Wilayah: getTag('Wilayah'),
    Potensi: getTag('Potensi'),
    Dirasakan: getTag('Dirasakan'),
    Shakemap: getTag('Shakemap'),
  };
}

/**
 * Races every mirror in parallel and resolves with the first one that returns
 * a usable value. Previously mirrors were tried one after another with a 10s
 * timeout each, which could take 20-40s when BMKG was slow.
 */
async function raceUpstream<T>(
  urls: string[],
  label: string,
  parse: (res: Response) => Promise<T | null>,
  accept = UPSTREAM_HEADERS.Accept
): Promise<T> {
  const controllers = urls.map(() => new AbortController());
  try {
    return await Promise.any(
      urls.map(async (url, i) => {
        const timer = setTimeout(() => controllers[i].abort(), UPSTREAM_TIMEOUT_MS);
        try {
          const res = await fetch(url, {
            headers: { ...UPSTREAM_HEADERS, Accept: accept },
            signal: controllers[i].signal,
          });
          if (!res.ok) throw new Error(`${label} (${url}) returned HTTP ${res.status}`);
          const parsed = await parse(res);
          if (parsed == null) throw new Error(`${label} (${url}) returned no usable data`);
          return parsed;
        } finally {
          clearTimeout(timer);
        }
      })
    );
  } catch (err) {
    const reasons = err instanceof AggregateError ? err.errors : [err];
    const message = reasons
      .map((r) => (r instanceof Error ? r.message : String(r)))
      .join('; ');
    console.error(`[Quakemon] All ${label} endpoints failed: ${message}`);
    throw new Error(`All ${label} endpoints failed`);
  } finally {
    // Cancel the slower mirrors once we have an answer
    controllers.forEach((c) => c.abort());
  }
}

async function fetchLatestFresh(): Promise<EarthquakeData> {
  const fromJson = raceUpstream<EarthquakeData>(BMKG_LATEST_JSON_URLS, 'BMKG gempa JSON', async (res) => {
    const data = (await res.json()) as LatestEarthquakeResponse;
    return normalizeLatestEarthquake(data.Infogempa?.gempa);
  });
  const fromXml = raceUpstream<EarthquakeData>(
    BMKG_LATEST_XML_URLS,
    'BMKG gempa XML',
    async (res) => {
      const parsed = parseBmkgAutogempaXml(await res.text());
      return parsed && parsed.Magnitude && parsed.Wilayah ? parsed : null;
    },
    'application/xml, text/xml, */*'
  );
  // Swallow the loser's rejection to avoid unhandled-rejection noise
  fromJson.catch(() => undefined);
  fromXml.catch(() => undefined);
  return Promise.any([fromJson, fromXml]).catch(() => {
    throw new Error('BMKG latest earthquake endpoints failed');
  });
}

async function fetchListFresh(urls: string[], label: string): Promise<RecentEarthquake[]> {
  return raceUpstream<RecentEarthquake[]>(urls, label, async (res) => {
    const data = (await res.json()) as RecentEarthquakeData;
    const items = data.Infogempa?.gempa;
    return Array.isArray(items) && items.length > 0 ? items.slice(0, 15) : null;
  });
}

export async function getLatestEarthquake(): Promise<EarthquakeData> {
  return withFallbacks('bmkg:latest', fetchLatestFresh);
}

export async function getRecentEarthquakes(): Promise<RecentEarthquake[]> {
  return withFallbacks('bmkg:recent', () => fetchListFresh(BMKG_RECENT_JSON_URLS, 'BMKG m5'));
}

export async function getFeltEarthquakes(): Promise<RecentEarthquake[]> {
  return withFallbacks('bmkg:felt', () =>
    fetchListFresh(BMKG_FELT_JSON_URLS, 'BMKG dirasakan')
  );
}

/** Builds a "latest" record from a list item when the latest endpoint is down. */
export function promoteListItemToLatest(item: RecentEarthquake): EarthquakeData {
  return {
    Tanggal: item.Tanggal || '',
    Jam: item.Jam || '',
    DateTime: item.DateTime || '',
    coordinates: item.Coordinates || '',
    Lintang: item.Lintang || '',
    Bujur: item.Bujur || '',
    Magnitude: item.Magnitude || '',
    Kedalaman: item.Kedalaman || '',
    Wilayah: item.Wilayah || '',
    Potensi: item.Potensi || 'Tidak terdapat informasi potensi tsunami.',
    Dirasakan: item.Dirasakan || '',
    Shakemap: '',
  };
}

export function enrichLatestEarthquake(eq: EarthquakeData) {
  const meta = getMagnitudeMeta(eq.Magnitude);
  const dateTime = formatDateTime(eq.Tanggal, eq.Jam, eq.DateTime);
  const depthDetail = splitDepthValue(eq.Kedalaman);
  const coordinatesParsed = parseCoordinates(eq.coordinates);

  return {
    ...eq,
    magnitudeMeta: {
      level: meta.level,
      label: meta.label,
      shortLabel: meta.shortLabel,
    },
    depthDetail,
    coordinatesParsed,
    dateTime,
    tsunamiWarning: isTsunamiWarning(eq.Potensi),
    shakemapUrl: getShakemapUrl(eq.Shakemap),
    mapsUrl: getGoogleMapsUrl(eq.coordinates),
  };
}

export function enrichListEarthquake(eq: RecentEarthquake) {
  const meta = getMagnitudeMeta(eq.Magnitude);
  const dateTime = formatDateTime(eq.Tanggal, eq.Jam, eq.DateTime);
  const depthDetail = splitDepthValue(eq.Kedalaman);
  const coordinatesParsed = parseCoordinates(eq.Coordinates);

  return {
    ...eq,
    magnitudeMeta: {
      level: meta.level,
      label: meta.label,
      shortLabel: meta.shortLabel,
    },
    depthDetail,
    coordinatesParsed,
    dateTime,
    tsunamiWarning: isTsunamiWarning(eq.Potensi),
    mapsUrl: getGoogleMapsUrl(eq.Coordinates),
  };
}

export function parseQuakeQueryFilters(query: Record<string, unknown>) {
  const rawLevel = typeof query.level === 'string' ? query.level.trim().toLowerCase() : 'all';
  const validLevels = ['all', 'light', 'moderate', 'strong'];
  if (!validLevels.includes(rawLevel)) {
    throw new ApiValidationError(
      'Parameter "level" harus salah satu dari: all, light, moderate, strong.'
    );
  }
  const level = rawLevel as 'all' | MagnitudeLevel;

  const rawQ = typeof query.q === 'string' ? query.q.trim() : '';
  if (rawQ.length > 100) {
    throw new ApiValidationError('Parameter "q" maksimal 100 karakter.');
  }

  let limit = 15;
  if (query.limit !== undefined && query.limit !== '') {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 15) {
      throw new ApiValidationError('Parameter "limit" harus berupa bilangan bulat antara 1 dan 15.');
    }
    limit = parsedLimit;
  }

  return { level, q: rawQ, limit };
}

export function filterEarthquakes(
  list: RecentEarthquake[],
  filters: { level: 'all' | MagnitudeLevel; q: string; limit: number }
) {
  const normalizedQ = filters.q.toLowerCase();
  return list
    .filter((item) => {
      if (filters.level !== 'all') {
        const meta = getMagnitudeMeta(item.Magnitude);
        if (meta.level !== filters.level) return false;
      }
      if (!normalizedQ) return true;
      const haystack = [item.Wilayah, item.Dirasakan || '', item.Tanggal, item.Potensi || '']
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQ);
    })
    .slice(0, filters.limit);
}

export function getPresetCitiesWithSlug() {
  return PRESET_CITIES.map((city) => ({
    slug: city.name.toLowerCase(),
    ...city,
  }));
}

export async function searchCitiesCached(q: string) {
  const trimmed = q.trim();
  if (trimmed.length < 2) {
    throw new ApiValidationError('Parameter "q" minimal 2 karakter untuk pencarian kota.');
  }
  if (trimmed.length > 80) {
    throw new ApiValidationError('Parameter "q" maksimal 80 karakter.');
  }

  const key = `geo:${trimmed.toLowerCase()}`;
  const cached = getCached<WeatherLocation[]>(key);
  if (cached) return cached;

  const results = await searchIndonesianCities(trimmed);
  return setCached(key, results, GEO_TTL_MS);
}

export function resolveWeatherLocationFromQuery(query: Record<string, unknown>): WeatherLocation {
  const hasLat = query.lat !== undefined && query.lat !== '';
  const hasLon = query.lon !== undefined && query.lon !== '';

  if (hasLat !== hasLon) {
    throw new ApiValidationError('Parameter "lat" dan "lon" harus diberikan secara berpasangan.');
  }

  if (hasLat && hasLon) {
    const lat = Number(query.lat);
    const lon = Number(query.lon);
    if (Number.isNaN(lat) || lat < -90 || lat > 90) {
      throw new ApiValidationError('Parameter "lat" harus berupa angka antara -90 dan 90.');
    }
    if (Number.isNaN(lon) || lon < -180 || lon > 180) {
      throw new ApiValidationError('Parameter "lon" harus berupa angka antara -180 dan 180.');
    }
    const rawName = typeof query.name === 'string' ? query.name.trim() : '';
    if (rawName.length > 80) {
      throw new ApiValidationError('Parameter "name" maksimal 80 karakter.');
    }
    return {
      name: rawName || 'Lokasi Kustom',
      admin1: `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
      latitude: lat,
      longitude: lon,
    };
  }

  const cityQuery = typeof query.city === 'string' ? query.city.trim().toLowerCase() : '';
  if (!cityQuery) {
    return PRESET_CITIES[0];
  }

  const matched = PRESET_CITIES.find(
    (c) => c.name.toLowerCase() === cityQuery || c.name.toLowerCase().includes(cityQuery)
  );
  if (!matched) {
    throw new ApiValidationError(
      `Kota preset "${cityQuery}" tidak ditemukan. Pilihan tersedia: ${PRESET_CITIES.map((c) =>
        c.name.toLowerCase()
      ).join(', ')}.`
    );
  }
  return matched;
}

export async function getWeatherForecastCached(location: WeatherLocation) {
  const key = `weather:${location.latitude.toFixed(3)},${location.longitude.toFixed(3)}`;
  let weather = getCached<WeatherData>(key);
  if (!weather) {
    weather = await fetchWeatherForecast(location);
    setCached(key, weather, WEATHER_TTL_MS);
  }

  const wmo = getWmoInfo(weather.current.weatherCode);
  const alert = evaluateWeatherAlert(weather);

  return {
    location: weather.location,
    timezoneAbbreviation: weather.timezoneAbbreviation,
    current: {
      ...weather.current,
      conditionLabel: wmo.label,
      icon: wmo.icon,
      windCompass: getWindCompass(weather.current.windDirection),
    },
    hourly: weather.hourly.map((slot) => {
      const slotInfo = getWmoInfo(slot.weatherCode);
      return {
        ...slot,
        conditionLabel: slotInfo.label,
        icon: slotInfo.icon,
      };
    }),
    daily: weather.daily.map((day) => {
      const dayInfo = getWmoInfo(day.weatherCode);
      return {
        ...day,
        conditionLabel: dayInfo.label,
        icon: dayInfo.icon,
      };
    }),
    alert,
    fetchedAt: weather.fetchedAt.toISOString(),
  };
}

export async function getBlogArticlesFromBmkg(): Promise<BlogArticle[]> {
  const [latestResult, recentResult, feltResult] = await Promise.allSettled([
    getLatestEarthquake(),
    getRecentEarthquakes(),
    getFeltEarthquakes(),
  ]);

  const latest = latestResult.status === 'fulfilled' ? latestResult.value : null;
  const recent = recentResult.status === 'fulfilled' ? recentResult.value : [];
  const felt = feltResult.status === 'fulfilled' ? feltResult.value : [];

  if (!latest && recent.length === 0 && felt.length === 0) {
    throw new Error('Tidak ada feed BMKG yang tersedia saat ini.');
  }

  return generateBmkgBlogArticles(latest, recent, felt);
}

export function parseBlogQueryFilters(query: Record<string, unknown>) {
  const rawCategory = typeof query.category === 'string' ? query.category.trim() : '';
  const validCategories: BlogCategory[] = ['Gempa Terkini', 'Gempa M≥5.0', 'Gempa Dirasakan'];
  if (rawCategory && !validCategories.includes(rawCategory as BlogCategory)) {
    throw new ApiValidationError(
      `Parameter "category" harus salah satu dari: ${validCategories.join(', ')}.`
    );
  }

  const rawQ = typeof query.q === 'string' ? query.q.trim() : '';
  if (rawQ.length > 100) {
    throw new ApiValidationError('Parameter "q" maksimal 100 karakter.');
  }

  let limit = 30;
  if (query.limit !== undefined && query.limit !== '') {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
      throw new ApiValidationError('Parameter "limit" harus berupa bilangan bulat antara 1 dan 50.');
    }
    limit = parsedLimit;
  }

  return { category: rawCategory as BlogCategory | '', q: rawQ, limit };
}

export function buildServerArticleJsonLd(article: BlogArticle, articleUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'NewsArticle',
        headline: article.title,
        description: article.metaDescription,
        datePublished: article.publishedIso,
        dateModified: article.publishedIso,
        inLanguage: 'id-ID',
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': articleUrl,
        },
        author: {
          '@type': 'Organization',
          name: 'Quakemon (Data BMKG)',
        },
        publisher: {
          '@type': 'Organization',
          name: 'Quakemon',
        },
        keywords: article.keywords.join(', '),
        ...(article.shakemapUrl ? { image: [article.shakemapUrl] } : {}),
        isBasedOn: 'https://www.bmkg.go.id/publik/gempa',
      },
      {
        '@type': 'FAQPage',
        mainEntity: article.faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
    ],
  };
}

export function evaluateEarthquakeAlert(
  latest: EarthquakeData | null,
  felt: RecentEarthquake[]
) {
  const newestFelt = felt[0];
  if (newestFelt) {
    return {
      type: 'felt-quake',
      magnitude: newestFelt.Magnitude,
      title: `Gempa Dirasakan · M ${newestFelt.Magnitude}`,
      body: `${newestFelt.Wilayah}${newestFelt.Dirasakan ? ` (${newestFelt.Dirasakan})` : ''}`,
      dateTime: newestFelt.DateTime,
    };
  }
  if (latest && parseFloat(latest.Magnitude) >= 5.0) {
    return {
      type: 'strong-quake',
      magnitude: latest.Magnitude,
      title: `Gempa Terbaru · M ${latest.Magnitude}`,
      body: `${latest.Wilayah} · ${latest.Potensi}`,
      dateTime: latest.DateTime,
    };
  }
  return null;
}
