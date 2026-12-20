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

async function fetchJsonFromSameOriginApi<T>(path: string, timeoutMs = 12000): Promise<T | null> {
  try {
    const res = await fetch(
      path,
      buildTimeoutInit(timeoutMs, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      })
    );
    if (!res.ok) return null;

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return null;
    }

    const json = (await res.json()) as ApiEnvelope<T>;
    if (!json || json.ok !== true || !json.data) {
      return null;
    }

    return json.data;
  } catch {
    return null;
  }
}

/** Resolves with the first promise that fulfils; rejects only when all reject. */
function firstSuccessful<T>(promises: Promise<T>[]): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let pending = promises.length;
    let lastError: unknown = new Error('No requests');
    if (pending === 0) reject(lastError);
    promises.forEach((p) =>
      p.then(resolve, (err) => {
        lastError = err;
        pending -= 1;
        if (pending === 0) reject(lastError);
      })
    );
  });
}

async function fetchLatestDirectFromBmkg(): Promise<EarthquakeData> {
  const jsonUrls = [
    'https://www.bmkg.go.id/publik/gempa',
    'https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json',
  ];

  let lastError: unknown = new Error('BMKG JSON endpoints unavailable');
  // Try both mirrors at once instead of waiting for one to time out first
  try {
    return await firstSuccessful(
      jsonUrls.map(async (url) => {
        const res = await fetch(url, buildTimeoutInit(10000));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: LatestEarthquakeResponse = await res.json();
        const normalized = normalizeLatestEarthquake(data.Infogempa?.gempa);
        if (!normalized) throw new Error('Empty BMKG response');
        return normalized;
      })
    );
  } catch (err) {
    lastError = err;
  }

  // Fallback to BMKG XML endpoint
  try {
    const xmlRes = await fetch('https://www.bmkg.go.id/publik/xml/gempa', buildTimeoutInit(10000));
    if (xmlRes.ok) {
      const xmlText = await xmlRes.text();
      const parsed = parseXMLData(xmlText);
      if (parsed) return parsed;
    }
  } catch (err) {
    lastError = err;
  }

  throw lastError;
}

async function fetchListDirectFromBmkg(urls: string[]): Promise<RecentEarthquake[]> {
  let lastError: unknown = new Error('BMKG list endpoints unavailable');
  for (const url of urls) {
    try {
      const res = await fetch(url, buildTimeoutInit(10000));
      if (!res.ok) {
        lastError = new Error(`HTTP ${res.status}`);
        continue;
      }
      const data: RecentEarthquakeData = await res.json();
      return data.Infogempa?.gempa?.slice(0, 15) || [];
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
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
  // 1. Prefer same-origin backend API (/api/earthquakes/summary) to avoid browser CORS/network blocks
  const apiData = await fetchJsonFromSameOriginApi<ApiEarthquakeSummary>(
    '/api/earthquakes/summary',
    20000
  );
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

  // 2. Graceful direct fallback to BMKG public endpoints (e.g., static-only hosting)
  const [latestResult, recentResult, feltResult] = await Promise.allSettled([
    fetchLatestDirectFromBmkg(),
    fetchListDirectFromBmkg([
      'https://www.bmkg.go.id/publik/gempa/m5',
      'https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json',
    ]),
    fetchListDirectFromBmkg([
      'https://www.bmkg.go.id/publik/gempa/dirasakan',
      'https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json',
    ]),
  ]);

  const recent = recentResult.status === 'fulfilled' ? recentResult.value : [];
  const felt = feltResult.status === 'fulfilled' ? feltResult.value : [];
  const latest =
    latestResult.status === 'fulfilled'
      ? latestResult.value
      : felt[0]
        ? promoteRecentToLatest(felt[0])
        : recent[0]
          ? promoteRecentToLatest(recent[0])
          : null;

  if (latest) {
    saveQuakeCache(latest, recent, felt);
    return {
      latest,
      recent,
      felt,
      hasRecent: recentResult.status === 'fulfilled',
      hasFelt: feltResult.status === 'fulfilled',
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

  throw latestResult.status === 'rejected'
    ? latestResult.reason
    : new Error('Gagal menghubungi API Quakemon maupun server BMKG.');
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

  // 2. Fallback to direct Open-Meteo request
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

  return searchIndonesianCities(trimmed);
}
