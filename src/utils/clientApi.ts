import {
  EarthquakeData,
  LatestEarthquakeResponse,
  RecentEarthquake,
  RecentEarthquakeData,
  normalizeLatestEarthquake,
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

async function fetchJsonFromSameOriginApi<T>(path: string, timeoutMs = 9000): Promise<T | null> {
  try {
    const init: RequestInit = {
      headers: { Accept: 'application/json' },
    };
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      init.signal = AbortSignal.timeout(timeoutMs);
    }

    const res = await fetch(path, init);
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

export interface EarthquakeSummaryClientResult {
  latest: EarthquakeData | null;
  recent: RecentEarthquake[];
  felt: RecentEarthquake[];
  hasRecent: boolean;
  hasFelt: boolean;
}

export async function fetchEarthquakeSummaryClient(): Promise<EarthquakeSummaryClientResult> {
  // 1. Prefer same-origin backend API (/api/earthquakes/summary) to avoid browser CORS/network blocks
  const apiData = await fetchJsonFromSameOriginApi<ApiEarthquakeSummary>('/api/earthquakes/summary');
  if (apiData?.latest) {
    const normalizedLatest = normalizeLatestEarthquake(apiData.latest);
    if (normalizedLatest) {
      return {
        latest: normalizedLatest,
        recent: Array.isArray(apiData.recent) ? apiData.recent : [],
        felt: Array.isArray(apiData.felt) ? apiData.felt : [],
        hasRecent: Array.isArray(apiData.recent),
        hasFelt: Array.isArray(apiData.felt),
      };
    }
  }

  // 2. Graceful direct fallback to BMKG public endpoints (e.g., static-only hosting)
  const [latestResult, recentResult, feltResult] = await Promise.allSettled([
    fetch('https://www.bmkg.go.id/publik/gempa').then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: LatestEarthquakeResponse = await res.json();
      return normalizeLatestEarthquake(data.Infogempa?.gempa);
    }),
    fetch('https://www.bmkg.go.id/publik/gempa/m5').then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: RecentEarthquakeData = await res.json();
      return data.Infogempa?.gempa?.slice(0, 15) || [];
    }),
    fetch('https://www.bmkg.go.id/publik/gempa/dirasakan').then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: RecentEarthquakeData = await res.json();
      return data.Infogempa?.gempa?.slice(0, 15) || [];
    }),
  ]);

  if (latestResult.status === 'rejected') {
    throw latestResult.reason;
  }

  return {
    latest: latestResult.value,
    recent: recentResult.status === 'fulfilled' ? recentResult.value : [],
    felt: feltResult.status === 'fulfilled' ? feltResult.value : [],
    hasRecent: recentResult.status === 'fulfilled',
    hasFelt: feltResult.status === 'fulfilled',
  };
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
