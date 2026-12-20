import {
  EarthquakeData,
  LatestEarthquakeResponse,
  RecentEarthquake,
  RecentEarthquakeData,
  formatDateTime,
  getGoogleMapsUrl,
  getMagnitudeMeta,
  getShakemapUrl,
  isTsunamiWarning,
  normalizeLatestEarthquake,
  parseCoordinates,
  parseXMLData,
  splitDepthValue,
} from '../types/earthquake';
import {
  PRESET_CITIES,
  WeatherData,
  WeatherLocation,
  fetchWeatherForecast,
  getWindCompass,
  getWmoInfo,
  searchIndonesianCities,
} from '../types/weather';
import { ApiDocScope, buildOpenApiSpec } from '../data/apiDocsCatalog';
import { generateBmkgBlogArticles } from './seoBlog';
import { evaluateWeatherAlert } from './notifications';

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
  const attempt = async (credentials: RequestCredentials): Promise<T | null> => {
    const res = await fetch(
      url,
      buildTimeoutInit(timeoutMs, {
        credentials,
        cache: sameOrigin ? 'no-store' : 'default',
        headers: { Accept: 'application/json' },
      })
    );
    if (!res.ok) return null;

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('json')) {
      return null;
    }

    return (await res.json()) as T;
  };

  try {
    return await attempt(sameOrigin ? 'same-origin' : 'omit');
  } catch {
    if (sameOrigin) {
      try {
        return await attempt('omit');
      } catch {
        return null;
      }
    }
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
    const data = await fetchJsonSafely<LatestEarthquakeResponse>(url, 7500, false);
    const normalized = normalizeLatestEarthquake(data?.Infogempa?.gempa);
    if (normalized) return normalized;
  }

  for (const xmlUrl of xmlUrls) {
    try {
      const res = await fetch(xmlUrl, buildTimeoutInit(7500, { credentials: 'omit' }));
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
    const data = await fetchJsonSafely<RecentEarthquakeData>(url, 7500, false);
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

function enrichLatestClient(latest: EarthquakeData) {
  const magMeta = getMagnitudeMeta(latest.Magnitude);
  return {
    ...latest,
    magnitudeMeta: {
      level: magMeta.level,
      label: magMeta.label,
      shortLabel: magMeta.shortLabel,
    },
    depthDetail: splitDepthValue(latest.Kedalaman),
    coordinatesParsed: parseCoordinates(latest.coordinates),
    dateTime: formatDateTime(latest.Tanggal, latest.Jam, latest.DateTime),
    tsunamiWarning: isTsunamiWarning(latest.Potensi),
    shakemapUrl: getShakemapUrl(latest.Shakemap),
    mapsUrl: getGoogleMapsUrl(latest.coordinates),
  };
}

function enrichListItemClient(item: RecentEarthquake) {
  const magMeta = getMagnitudeMeta(item.Magnitude);
  return {
    ...item,
    magnitudeMeta: {
      level: magMeta.level,
      label: magMeta.label,
      shortLabel: magMeta.shortLabel,
    },
    depthDetail: splitDepthValue(item.Kedalaman),
    coordinatesParsed: parseCoordinates(item.Coordinates),
    dateTime: formatDateTime(item.Tanggal, item.Jam, item.DateTime),
    tsunamiWarning: isTsunamiWarning(item.Potensi),
    mapsUrl: getGoogleMapsUrl(item.Coordinates),
  };
}

function filterEarthquakesClient(
  items: RecentEarthquake[],
  params: Record<string, string>
) {
  const rawLevel = (params.level || 'all').trim().toLowerCase();
  const level =
    rawLevel === 'light' || rawLevel === 'moderate' || rawLevel === 'strong'
      ? rawLevel
      : 'all';
  const q = (params.q || '').trim().slice(0, 80);
  const parsedLimit = parseInt(params.limit || '15', 10);
  const limit = Number.isFinite(parsedLimit)
    ? Math.max(1, Math.min(15, parsedLimit))
    : 15;

  const qLower = q.toLowerCase();
  const filtered = items
    .filter((item) => {
      if (level !== 'all' && getMagnitudeMeta(item.Magnitude).level !== level) {
        return false;
      }
      if (!qLower) return true;
      return `${item.Wilayah} ${item.Tanggal} ${item.Potensi || ''} ${item.Dirasakan || ''}`
        .toLowerCase()
        .includes(qLower);
    })
    .slice(0, limit);

  return { filters: { level, q, limit }, filtered };
}

function resolveLocationClient(params: Record<string, string>): WeatherLocation {
  const latStr = (params.lat || '').trim();
  const lonStr = (params.lon || '').trim();
  if (latStr && lonStr) {
    const lat = Number(latStr);
    const lon = Number(lonStr);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      lat >= -90 &&
      lat <= 90 &&
      lon >= -180 &&
      lon <= 180
    ) {
      return {
        name: (params.name || 'Lokasi Kustom').trim().slice(0, 60) || 'Lokasi Kustom',
        latitude: lat,
        longitude: lon,
      };
    }
  }

  const cityKey = (params.city || 'jakarta').trim().toLowerCase();
  const found = PRESET_CITIES.find(
    (c) =>
      c.name.toLowerCase() === cityKey ||
      c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') === cityKey
  );
  return found || PRESET_CITIES[0];
}

export interface ApiFallbackResult {
  status: number;
  body: unknown;
}

export async function executeApiEndpointFallback(
  endpointId: string,
  params: Record<string, string>,
  origin: string,
  docScope: ApiDocScope
): Promise<ApiFallbackResult> {
  const nowIso = new Date().toISOString();

  if (endpointId === 'system-health') {
    return {
      status: 200,
      body: {
        ok: true,
        status: 'healthy',
        runtime: 'client-fallback',
        timestamp: nowIso,
      },
    };
  }

  if (endpointId === 'system-openapi') {
    return {
      status: 200,
      body: buildOpenApiSpec(origin, docScope),
    };
  }

  if (endpointId === 'weather-cities') {
    const q = (params.q || '').trim();
    if (!q) {
      const cities = PRESET_CITIES.map((c) => ({
        slug: c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        ...c,
      }));
      return {
        status: 200,
        body: {
          ok: true,
          source: 'Quakemon Preset Cities',
          fetchedAt: nowIso,
          data: { mode: 'preset', count: cities.length, cities },
        },
      };
    }

    const cities = await searchCitiesClient(q);
    return {
      status: 200,
      body: {
        ok: true,
        source: 'Open-Meteo Geocoding',
        fetchedAt: nowIso,
        data: {
          mode: 'search',
          query: q,
          count: cities.length,
          cities: cities.map((c) => ({
            slug: c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            ...c,
          })),
        },
      },
    };
  }

  if (endpointId === 'weather-forecast') {
    const location = resolveLocationClient(params);
    const weather = await fetchWeatherClient(location);
    const curInfo = getWmoInfo(weather.current.weatherCode);
    const alert = evaluateWeatherAlert(weather);
    return {
      status: 200,
      body: {
        ok: true,
        source: 'Open-Meteo',
        fetchedAt: nowIso,
        data: {
          location: weather.location,
          timezoneAbbreviation: weather.timezoneAbbreviation,
          fetchedAt: weather.fetchedAt.toISOString(),
          current: {
            ...weather.current,
            conditionLabel: curInfo.label,
            icon: curInfo.icon,
            windCompass: getWindCompass(weather.current.windDirection),
          },
          hourly: weather.hourly.map((h) => ({
            ...h,
            conditionLabel: getWmoInfo(h.weatherCode).label,
            icon: getWmoInfo(h.weatherCode).icon,
          })),
          daily: weather.daily.map((d) => ({
            ...d,
            conditionLabel: getWmoInfo(d.weatherCode).label,
            icon: getWmoInfo(d.weatherCode).icon,
          })),
          alert,
        },
      },
    };
  }

  const summary = await fetchEarthquakeSummaryClient();

  if (endpointId === 'earthquakes-latest') {
    if (!summary.latest) {
      throw new Error('Data gempa terbaru tidak tersedia.');
    }
    return {
      status: 200,
      body: {
        ok: true,
        source: 'BMKG TEWS',
        fetchedAt: nowIso,
        data: enrichLatestClient(summary.latest),
      },
    };
  }

  if (endpointId === 'earthquakes-recent') {
    const { filters, filtered } = filterEarthquakesClient(summary.recent, params);
    return {
      status: 200,
      body: {
        ok: true,
        source: 'BMKG TEWS',
        fetchedAt: nowIso,
        data: {
          total: summary.recent.length,
          count: filtered.length,
          filters,
          items: filtered.map(enrichListItemClient),
        },
      },
    };
  }

  if (endpointId === 'earthquakes-felt') {
    const { filters, filtered } = filterEarthquakesClient(summary.felt, params);
    return {
      status: 200,
      body: {
        ok: true,
        source: 'BMKG TEWS',
        fetchedAt: nowIso,
        data: {
          total: summary.felt.length,
          count: filtered.length,
          filters,
          items: filtered.map(enrichListItemClient),
        },
      },
    };
  }

  if (endpointId === 'earthquakes-summary') {
    const recent = summary.recent.map(enrichListItemClient);
    const felt = summary.felt.map(enrichListItemClient);
    return {
      status: 200,
      body: {
        ok: true,
        source: 'BMKG TEWS',
        fetchedAt: nowIso,
        data: {
          counts: { recent: recent.length, felt: felt.length },
          latest: summary.latest ? enrichLatestClient(summary.latest) : null,
          recent,
          felt,
        },
      },
    };
  }

  if (endpointId === 'blog-articles' || endpointId === 'blog-article-detail') {
    const articles = generateBmkgBlogArticles(summary.latest, summary.recent, summary.felt);
    if (endpointId === 'blog-article-detail') {
      const rawSlug = (params.slug || '').trim();
      const matched = articles.find((a) => a.slug === rawSlug) || articles[0];
      if (!matched) {
        return {
          status: 404,
          body: {
            ok: false,
            error: {
              code: 'ARTICLE_NOT_FOUND',
              message: `Artikel dengan slug "${rawSlug}" tidak ditemukan dalam feed BMKG aktif.`,
            },
          },
        };
      }
      const articleUrl = `${origin}/?artikel=${encodeURIComponent(matched.slug)}`;
      return {
        status: 200,
        body: {
          ok: true,
          source: 'Quakemon Blog Engine',
          fetchedAt: nowIso,
          data: {
            article: matched,
            articleUrl,
          },
        },
      };
    }

    const category = (params.category || '').trim();
    const qLower = (params.q || '').trim().toLowerCase();
    const parsedLimit = parseInt(params.limit || '30', 10);
    const limit = Number.isFinite(parsedLimit)
      ? Math.max(1, Math.min(50, parsedLimit))
      : 30;
    const filtered = articles
      .filter((item) => {
        if (category && item.category !== category) return false;
        if (!qLower) return true;
        return `${item.title} ${item.region} ${item.shortRegion} ${item.excerpt} ${item.dirasakan || ''}`
          .toLowerCase()
          .includes(qLower);
      })
      .slice(0, limit);

    return {
      status: 200,
      body: {
        ok: true,
        source: 'Quakemon Blog Engine',
        fetchedAt: nowIso,
        data: {
          total: articles.length,
          count: filtered.length,
          filters: { category, q: (params.q || '').trim(), limit },
          items: filtered,
        },
      },
    };
  }

  if (endpointId === 'alerts-evaluate') {
    const location = resolveLocationClient(params);
    let weatherAlert = null;
    try {
      const weather = await fetchWeatherClient(location);
      weatherAlert = evaluateWeatherAlert(weather);
    } catch {
      weatherAlert = null;
    }

    const latestFelt = summary.felt[0];
    const latest = summary.latest;
    let earthquakeAlert = null;
    if (latest && isTsunamiWarning(latest.Potensi)) {
      earthquakeAlert = {
        type: 'tsunami',
        title: `PERINGATAN TSUNAMI · M ${latest.Magnitude}`,
        body: `${latest.Wilayah} (${latest.Kedalaman}). ${latest.Potensi}`,
        dateTime: latest.DateTime,
      };
    } else if (latestFelt) {
      earthquakeAlert = {
        type: 'felt-quake',
        title: `Gempa Dirasakan · M ${latestFelt.Magnitude}`,
        body: `${latestFelt.Wilayah}${latestFelt.Dirasakan ? ` (${latestFelt.Dirasakan})` : ''}`,
        dateTime: latestFelt.DateTime,
      };
    }

    return {
      status: 200,
      body: {
        ok: true,
        source: 'Quakemon Alert Engine',
        fetchedAt: nowIso,
        data: {
          weatherLocation: location,
          earthquakeAlert,
          weatherAlert,
        },
      },
    };
  }

  throw new Error('Endpoint fallback tidak tersedia.');
}
