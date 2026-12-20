import {
  EarthquakeData,
  LatestEarthquakeResponse,
  RecentEarthquake,
  RecentEarthquakeData,
  normalizeLatestEarthquake,
  parseXMLData,
} from '../types/earthquake';
import {
  WeatherData,
  WeatherLocation,
  fetchWeatherForecast,
  searchIndonesianCities,
} from '../types/weather';

interface ApiEnvelope<T> {
  ok?: boolean;
  data?: T;
}

interface ApiEarthquakeSummary {
  latest?: EarthquakeData;
  recent?: RecentEarthquake[];
  felt?: RecentEarthquake[];
}

interface ApiWeatherForecastPayload {
  location: WeatherLocation;
  timezoneAbbreviation: string;
  current: WeatherData['current'];
  hourly: WeatherData['hourly'];
  daily: WeatherData['daily'];
  fetchedAt?: string;
}

interface ApiWeatherCitiesPayload {
  cities?: WeatherLocation[];
}

const QUAKE_CACHE_KEY = 'quakemon_last_quake_summary_v1';

interface StoredQuakeSummary {
  latest: EarthquakeData;
  recent: RecentEarthquake[];
  felt: RecentEarthquake[];
  savedAt: string;
}

function saveQuakeCache(latest: EarthquakeData, recent: RecentEarthquake[], felt: RecentEarthquake[]) {
  try {
    const payload: StoredQuakeSummary = {
      latest,
      recent,
      felt,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(QUAKE_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function loadQuakeCache(): StoredQuakeSummary | null {
  try {
    const raw = localStorage.getItem(QUAKE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredQuakeSummary>;
    if (!parsed.latest || !parsed.latest.Magnitude || !parsed.latest.Wilayah) return null;
    return {
      latest: parsed.latest,
      recent: Array.isArray(parsed.recent) ? parsed.recent : [],
      felt: Array.isArray(parsed.felt) ? parsed.felt : [],
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    return null;
  }
}

function buildTimeoutInit(timeoutMs: number, extra: RequestInit = {}): RequestInit {
  const init: RequestInit = { ...extra };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    init.signal = AbortSignal.timeout(timeoutMs);
  }
  return init;
}

async function fetchJsonSafely<T>(url: string, timeoutMs = 8000, sameOrigin = false): Promise<T | null> {
  try {
    const res = await fetch(
      url,
      buildTimeoutInit(timeoutMs, {
        ...(sameOrigin ? { credentials: 'same-origin' as const } : {}),
        headers: { Accept: 'application/json' },
      })
    );
    if (!res.ok) return null;

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('json')) {
      return null;
    }

    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchJsonFromSameOriginApi<T>(path: string, timeoutMs = 8500): Promise<T | null> {
  const json = await fetchJsonSafely<ApiEnvelope<T>>(path, timeoutMs, true);
  if (!json || json.ok !== true || !json.data) {
    return null;
  }
  return json.data;
}

async function fetchLatestFromUrls(jsonUrls: string[], xmlUrls: string[]): Promise<EarthquakeData | null> {
  for (const url of jsonUrls) {
    const isSameOrigin = url.startsWith('/');
    const data = await fetchJsonSafely<LatestEarthquakeResponse>(url, 7500, isSameOrigin);
    const normalized = normalizeLatestEarthquake(data?.Infogempa?.gempa);
    if (normalized) return normalized;
  }

  for (const xmlUrl of xmlUrls) {
    try {
      const res = await fetch(
        xmlUrl,
        buildTimeoutInit(7500, xmlUrl.startsWith('/') ? { credentials: 'same-origin' } : {})
      );
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || '';
      const text = await res.text();
      if (contentType.includes('text/html') || text.trimStart().startsWith('<!doctype html')) {
        continue;
      }
      const parsed = parseXMLData(text);
      if (parsed) return parsed;
    } catch {
      // Try next XML URL
    }
  }

  return null;
}

async function fetchListFromUrls(urls: string[]): Promise<RecentEarthquake[] | null> {
  for (const url of urls) {
    const isSameOrigin = url.startsWith('/');
    const data = await fetchJsonSafely<RecentEarthquakeData>(url, 7500, isSameOrigin);
    if (data?.Infogempa && Array.isArray(data.Infogempa.gempa)) {
      return data.Infogempa.gempa.slice(0, 15);
    }
  }
  return null;
}

function promoteRecentToLatest(item: RecentEarthquake): EarthquakeData {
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

export interface EarthquakeSummaryClientResult {
  latest: EarthquakeData | null;
  recent: RecentEarthquake[];
  felt: RecentEarthquake[];
  hasRecent: boolean;
  hasFelt: boolean;
  fromCache?: boolean;
}

export async function fetchEarthquakeSummaryClient(): Promise<EarthquakeSummaryClientResult> {
  // 1. Same-origin backend API (/api/earthquakes/summary -> Node server.ts or Netlify Function api.mts)
  const apiData = await fetchJsonFromSameOriginApi<ApiEarthquakeSummary>('/api/earthquakes/summary');
  if (apiData?.latest) {
    const normalizedLatest = normalizeLatestEarthquake(apiData.latest);
    if (normalizedLatest) {
      const recent = Array.isArray(apiData.recent) ? apiData.recent : [];
      const felt = Array.isArray(apiData.felt) ? apiData.felt : [];
      saveQuakeCache(normalizedLatest, recent, felt);
      return {
        latest: normalizedLatest,
        recent,
        felt,
        hasRecent: Array.isArray(apiData.recent),
        hasFelt: Array.isArray(apiData.felt),
      };
    }
  }

  // 2. Netlify CDN Edge Reverse Proxy (/bmkg-proxy/*) + Direct BMKG fallback (JSON & XML)
  const [latestRes, recentRes, feltRes] = await Promise.all([
    fetchLatestFromUrls(
      [
        '/bmkg-proxy/gempa',
        'https://www.bmkg.go.id/publik/gempa',
        'https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json',
      ],
      ['/bmkg-proxy/xml', 'https://www.bmkg.go.id/publik/xml/gempa']
    ),
    fetchListFromUrls([
      '/bmkg-proxy/m5',
      'https://www.bmkg.go.id/publik/gempa/m5',
      'https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json',
    ]),
    fetchListFromUrls([
      '/bmkg-proxy/dirasakan',
      'https://www.bmkg.go.id/publik/gempa/dirasakan',
      'https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json',
    ]),
  ]);

  const recent = recentRes ?? [];
  const felt = feltRes ?? [];
  const latest =
    latestRes ||
    (felt[0] ? promoteRecentToLatest(felt[0]) : null) ||
    (recent[0] ? promoteRecentToLatest(recent[0]) : null);

  if (latest) {
    saveQuakeCache(latest, recent, felt);
    return {
      latest,
      recent,
      felt,
      hasRecent: recentRes !== null,
      hasFelt: feltRes !== null,
    };
  }

  // 3. Last-resort localStorage fallback if user has loaded data previously
  const cached = loadQuakeCache();
  if (cached) {
    return {
      latest: cached.latest,
      recent: cached.recent,
      felt: cached.felt,
      hasRecent: cached.recent.length > 0,
      hasFelt: cached.felt.length > 0,
      fromCache: true,
    };
  }

  throw new Error('Gagal menghubungi API Quakemon maupun server BMKG.');
}

export async function fetchWeatherClient(location: WeatherLocation): Promise<WeatherData> {
  // 1. Prefer same-origin backend API (/api/weather/forecast)
  const params = new URLSearchParams({
    lat: String(location.latitude),
    lon: String(location.longitude),
    name: location.name,
  });

  const apiData = await fetchJsonFromSameOriginApi<ApiWeatherForecastPayload>(
    `/api/weather/forecast?${params.toString()}`
  );

  if (apiData?.current && Array.isArray(apiData.hourly) && Array.isArray(apiData.daily)) {
    const fetchedDate = apiData.fetchedAt ? new Date(apiData.fetchedAt) : new Date();
    return {
      location: {
        ...apiData.location,
        name: location.name,
        admin1: location.admin1 || apiData.location.admin1,
        country: location.country || apiData.location.country,
      },
      timezoneAbbreviation: apiData.timezoneAbbreviation || 'WIB',
      current: apiData.current,
      hourly: apiData.hourly,
      daily: apiData.daily,
      fetchedAt: Number.isNaN(fetchedDate.getTime()) ? new Date() : fetchedDate,
    };
  }

  // 2. Try Netlify CDN Edge Proxy (/openmeteo-proxy/forecast)
  try {
    return await fetchWeatherForecast(location, '/openmeteo-proxy/forecast');
  } catch {
    // Fall through to direct Open-Meteo
  }

  // 3. Direct Open-Meteo request
  return fetchWeatherForecast(location);
}

export async function searchCitiesClient(query: string): Promise<WeatherLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const apiData = await fetchJsonFromSameOriginApi<ApiWeatherCitiesPayload>(
    `/api/weather/cities?q=${encodeURIComponent(trimmed)}`
  );
  if (apiData && Array.isArray(apiData.cities)) {
    return apiData.cities;
  }

  try {
    return await searchIndonesianCities(trimmed, '/openmeteo-proxy/search');
  } catch {
    // Fall through to direct Open-Meteo
  }

  return searchIndonesianCities(trimmed);
}
