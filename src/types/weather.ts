export interface WeatherLocation {
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export interface CurrentWeather {
  time: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  precipitation: number;
  weatherCode: number;
  cloudCover: number;
  pressure: number;
  windSpeed: number;
  windDirection: number;
  isDay: boolean;
}

export interface HourlyForecastItem {
  time: string;
  hourLabel: string;
  temperature: number;
  precipitationProbability: number;
  weatherCode: number;
  isDay: boolean;
}

export interface DailyForecastItem {
  date: string;
  dayLabel: string;
  dateLabel: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  precipitationProbabilityMax: number;
}

export interface WeatherData {
  location: WeatherLocation;
  timezoneAbbreviation: string;
  current: CurrentWeather;
  hourly: HourlyForecastItem[];
  daily: DailyForecastItem[];
  fetchedAt: Date;
}

export const PRESET_CITIES: WeatherLocation[] = [
  { name: 'Jakarta', admin1: 'DKI Jakarta', country: 'Indonesia', latitude: -6.2088, longitude: 106.8456 },
  { name: 'Bandung', admin1: 'Jawa Barat', country: 'Indonesia', latitude: -6.9175, longitude: 107.6191 },
  { name: 'Surabaya', admin1: 'Jawa Timur', country: 'Indonesia', latitude: -7.2575, longitude: 112.7521 },
  { name: 'Yogyakarta', admin1: 'DI Yogyakarta', country: 'Indonesia', latitude: -7.7956, longitude: 110.3695 },
  { name: 'Denpasar', admin1: 'Bali', country: 'Indonesia', latitude: -8.6705, longitude: 115.2126 },
  { name: 'Medan', admin1: 'Sumatera Utara', country: 'Indonesia', latitude: 3.5952, longitude: 98.6722 },
  { name: 'Makassar', admin1: 'Sulawesi Selatan', country: 'Indonesia', latitude: -5.1477, longitude: 119.4327 },
];

export type WeatherIconKind =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'thunderstorm';

export function getWmoInfo(code: number): { label: string; icon: WeatherIconKind } {
  if (code === 0) return { label: 'Cerah', icon: 'clear' };
  if (code === 1) return { label: 'Cerah Berawan', icon: 'partly-cloudy' };
  if (code === 2) return { label: 'Berawan Sebagian', icon: 'partly-cloudy' };
  if (code === 3) return { label: 'Berawan', icon: 'cloudy' };
  if (code === 45 || code === 48) return { label: 'Berkabut', icon: 'fog' };
  if (code === 51 || code === 53 || code === 55 || code === 56 || code === 57) {
    return { label: 'Gerimis', icon: 'drizzle' };
  }
  if (code === 61 || code === 80) return { label: 'Hujan Ringan', icon: 'rain' };
  if (code === 63 || code === 81) return { label: 'Hujan Sedang', icon: 'rain' };
  if (code === 65 || code === 66 || code === 67 || code === 82) {
    return { label: 'Hujan Lebat', icon: 'heavy-rain' };
  }
  if (code === 95 || code === 96 || code === 99) {
    return { label: 'Badai Petir', icon: 'thunderstorm' };
  }
  return { label: 'Berawan', icon: 'cloudy' };
}

export function getWindCompass(degrees: number): string {
  const dirs = [
    'Utara',
    'Timur Laut',
    'Timur',
    'Tenggara',
    'Selatan',
    'Barat Daya',
    'Barat',
    'Barat Laut',
  ];
  const index = Math.round((((degrees % 360) + 360) % 360) / 45) % 8;
  return dirs[index];
}

export async function searchIndonesianCities(
  query: string,
  baseUrl = 'https://geocoding-api.open-meteo.com/v1/search'
): Promise<WeatherLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = `${baseUrl}?name=${encodeURIComponent(trimmed)}&count=8&language=id&format=json`;
  const fetchInit: RequestInit = { headers: { Accept: 'application/json' } };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    fetchInit.signal = AbortSignal.timeout(7000);
  }
  const res = await fetch(url, fetchInit);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('json')) {
    throw new Error('Unexpected non-JSON geocoding response');
  }

  const json = (await res.json()) as {
    results?: Array<{
      name: string;
      admin1?: string;
      country?: string;
      country_code?: string;
      latitude: number;
      longitude: number;
    }>;
  };

  const results = json.results || [];
  // Prioritize Indonesian locations first, then other results
  const sorted = [...results].sort((a, b) => {
    const aId = a.country_code === 'ID' ? 0 : 1;
    const bId = b.country_code === 'ID' ? 0 : 1;
    return aId - bId;
  });

  return sorted.slice(0, 6).map((item) => ({
    name: item.name,
    admin1: item.admin1,
    country: item.country,
    latitude: item.latitude,
    longitude: item.longitude,
  }));
}

export async function fetchWeatherForecast(
  location: WeatherLocation,
  baseUrl = 'https://api.open-meteo.com/v1/forecast'
): Promise<WeatherData> {
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'weather_code',
      'cloud_cover',
      'surface_pressure',
      'wind_speed_10m',
      'wind_direction_10m',
    ].join(','),
    hourly: ['temperature_2m', 'precipitation_probability', 'weather_code', 'is_day'].join(','),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_probability_max',
    ].join(','),
    timezone: 'auto',
    forecast_days: '5',
  });

  const fetchInit: RequestInit = { headers: { Accept: 'application/json' } };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    fetchInit.signal = AbortSignal.timeout(7000);
  }

  const res = await fetch(`${baseUrl}?${params.toString()}`, fetchInit);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('json')) {
    throw new Error('Unexpected non-JSON weather response');
  }

  const json = await res.json();
  const cur = json.current || {};

  const currentHourPrefix = typeof cur.time === 'string' ? cur.time.slice(0, 13) : '';
  const hourlyTimes: string[] = Array.isArray(json.hourly?.time) ? json.hourly.time : [];
  let startIndex = hourlyTimes.findIndex((t) => t.startsWith(currentHourPrefix));
  if (startIndex < 0) startIndex = 0;

  const hourly: HourlyForecastItem[] = hourlyTimes
    .slice(startIndex, startIndex + 12)
    .map((timeStr, offset) => {
      const idx = startIndex + offset;
      const hourPart = timeStr.slice(11, 16) || '--:--';
      return {
        time: timeStr,
        hourLabel: offset === 0 ? 'Saat ini' : hourPart,
        temperature: Math.round(json.hourly?.temperature_2m?.[idx] ?? 0),
        precipitationProbability: Math.round(
          json.hourly?.precipitation_probability?.[idx] ?? 0
        ),
        weatherCode: json.hourly?.weather_code?.[idx] ?? 0,
        isDay: (json.hourly?.is_day?.[idx] ?? 1) === 1,
      };
    });

  const dailyTimes: string[] = Array.isArray(json.daily?.time) ? json.daily.time : [];
  const daily: DailyForecastItem[] = dailyTimes.map((dateStr, idx) => {
    const parsedDate = new Date(`${dateStr}T12:00:00`);
    const dayLabel =
      idx === 0
        ? 'Hari ini'
        : parsedDate.toLocaleDateString('id-ID', { weekday: 'short' });
    const dateLabel = parsedDate.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
    });

    return {
      date: dateStr,
      dayLabel,
      dateLabel,
      weatherCode: json.daily?.weather_code?.[idx] ?? 0,
      tempMax: Math.round(json.daily?.temperature_2m_max?.[idx] ?? 0),
      tempMin: Math.round(json.daily?.temperature_2m_min?.[idx] ?? 0),
      precipitationProbabilityMax: Math.round(
        json.daily?.precipitation_probability_max?.[idx] ?? 0
      ),
    };
  });

  return {
    location,
    timezoneAbbreviation: json.timezone_abbreviation || 'WIB',
    current: {
      time: cur.time || '',
      temperature: Math.round(cur.temperature_2m ?? 0),
      apparentTemperature: Math.round(cur.apparent_temperature ?? 0),
      humidity: Math.round(cur.relative_humidity_2m ?? 0),
      precipitation: Number((cur.precipitation ?? 0).toFixed(1)),
      weatherCode: cur.weather_code ?? 0,
      cloudCover: Math.round(cur.cloud_cover ?? 0),
      pressure: Math.round(cur.surface_pressure ?? 0),
      windSpeed: Math.round(cur.wind_speed_10m ?? 0),
      windDirection: cur.wind_direction_10m ?? 0,
      isDay: (cur.is_day ?? 1) === 1,
    },
    hourly,
    daily,
    fetchedAt: new Date(),
  };
}
