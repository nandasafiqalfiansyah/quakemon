import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  LocateFixed,
  Moon,
  RefreshCw,
  Search,
  Sun,
  X,
} from 'lucide-react';
import {
  PRESET_CITIES,
  WeatherData,
  WeatherIconKind,
  WeatherLocation,
  getWindCompass,
  getWmoInfo,
} from '../types/weather';
import { fetchWeatherClient, searchCitiesClient } from '../utils/clientApi';

interface WeatherViewProps {
  refreshSignal: number;
  onUpdated?: (date: Date) => void;
  onWeatherLoaded?: (data: WeatherData) => void;
}

const STORAGE_KEY = 'quakemon_weather_location';

function WeatherGlyph({
  kind,
  isDay = true,
  className = 'h-5 w-5',
}: {
  kind: WeatherIconKind;
  isDay?: boolean;
  className?: string;
}) {
  switch (kind) {
    case 'clear':
      return isDay ? (
        <Sun className={`${className} text-amber-500 dark:text-amber-400`} />
      ) : (
        <Moon className={`${className} text-slate-400 dark:text-slate-300`} />
      );
    case 'partly-cloudy':
      return <CloudSun className={`${className} text-amber-500 dark:text-amber-400`} />;
    case 'cloudy':
      return <Cloud className={`${className} text-slate-500 dark:text-slate-400`} />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-500 dark:text-slate-400`} />;
    case 'drizzle':
      return <CloudDrizzle className={`${className} text-sky-600 dark:text-sky-400`} />;
    case 'rain':
    case 'heavy-rain':
      return <CloudRain className={`${className} text-blue-600 dark:text-blue-400`} />;
    case 'thunderstorm':
      return <CloudLightning className={`${className} text-amber-600 dark:text-amber-400`} />;
  }
}

function WeatherSkeleton() {
  return (
    <div className="w-full min-w-0 space-y-5 sm:space-y-6 animate-pulse" aria-label="Memuat data cuaca">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch min-w-0">
        <div className="lg:col-span-7 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 lg:p-8 flex flex-col justify-between gap-6 sm:gap-8">
          <div className="space-y-5">
            <div className="h-4 w-44 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
              <div className="h-14 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="space-y-2">
                <div className="h-5 w-36 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-4 w-28 bg-slate-100 dark:bg-slate-800/80 rounded" />
              </div>
            </div>
          </div>
          <div className="border-t border-slate-200 dark:border-slate-800 pt-5 sm:pt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="h-3.5 w-16 bg-slate-100 dark:bg-slate-800/80 rounded" />
                <div className="h-5 w-20 bg-slate-200 dark:bg-slate-800 rounded" />
              </div>
            ))}
          </div>
        </div>
        <div className="lg:col-span-5 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-9 w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
          ))}
        </div>
      </div>
      <div className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
        <div className="h-4 w-40 bg-slate-200 dark:bg-slate-800 rounded mb-4" />
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-20 bg-slate-100 dark:bg-slate-800/70 rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}

export const WeatherView: React.FC<WeatherViewProps> = ({
  refreshSignal,
  onUpdated,
  onWeatherLoaded,
}) => {
  const [selectedLocation, setSelectedLocation] = useState<WeatherLocation>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as WeatherLocation;
        if (parsed && typeof parsed.latitude === 'number' && typeof parsed.longitude === 'number') {
          return parsed;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return PRESET_CITIES[0];
  });

  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // City search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<WeatherLocation[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const searchContainerRef = useRef<HTMLDivElement>(null);

  const loadWeather = useCallback(
    async (loc: WeatherLocation) => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchWeatherClient(loc);
        setWeather(data);
        onUpdated?.(data.fetchedAt);
        onWeatherLoaded?.(data);
      } catch (err) {
        console.error('Error fetching weather:', err);
        setError('Gagal mengambil data prakiraan cuaca. Silakan coba lagi.');
      } finally {
        setLoading(false);
      }
    },
    [onUpdated, onWeatherLoaded]
  );

  useEffect(() => {
    loadWeather(selectedLocation);
  }, [selectedLocation, refreshSignal, loadWeather]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selectedLocation));
    } catch {
      // Ignore storage errors
    }
  }, [selectedLocation]);

  // Debounced city search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchCitiesClient(trimmed);
        if (!cancelled) {
          setSearchResults(results);
          setDropdownOpen(true);
        }
      } catch (err) {
        console.warn('City search failed:', err);
        if (!cancelled) {
          setSearchResults([]);
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  // Close search dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectCity = (loc: WeatherLocation) => {
    setSelectedLocation(loc);
    setSearchQuery('');
    setSearchResults([]);
    setDropdownOpen(false);
    setGpsError(null);
  };

  const handleUseMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setGpsError('Browser tidak mendukung deteksi lokasi.');
      return;
    }

    setLocatingGps(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setSelectedLocation({
          name: 'Lokasi Anda',
          admin1: `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`,
          latitude,
          longitude,
        });
        setLocatingGps(false);
      },
      () => {
        setGpsError('Izin lokasi ditolak atau tidak tersedia.');
        setLocatingGps(false);
      },
      { timeout: 8000 }
    );
  };

  const currentInfo = weather ? getWmoInfo(weather.current.weatherCode) : null;

  return (
    <section aria-label="Prakiraan Cuaca" className="w-full min-w-0 space-y-5 sm:space-y-6">
      {/* Location Selector Bar */}
      <div className="space-y-3 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          {/* City Search Input */}
          <div ref={searchContainerRef} className="relative w-full sm:flex-1 sm:max-w-sm min-w-0">
            <Search
              className="h-4 w-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => {
                if (searchResults.length > 0) setDropdownOpen(true);
              }}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kota di Indonesia..."
              aria-label="Cari kota untuk melihat cuaca"
              className="w-full pl-9 pr-8 py-2.5 sm:py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-400 dark:focus:border-slate-600 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setDropdownOpen(false);
                }}
                aria-label="Hapus pencarian kota"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {/* Autocomplete Dropdown */}
            {dropdownOpen && (searchResults.length > 0 || isSearching) && (
              <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-lg overflow-hidden max-h-72 overflow-y-auto">
                {isSearching ? (
                  <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                    Mencari kota...
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {searchResults.map((city, idx) => (
                      <li key={`${city.name}-${city.latitude}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => handleSelectCity(city)}
                          className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-baseline justify-between gap-3 min-w-0"
                        >
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {city.name}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {[city.admin1, city.country].filter(Boolean).join(', ')}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* GPS Locate Button */}
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={locatingGps}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 py-2.5 sm:py-2 text-xs font-medium bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <LocateFixed className={`h-3.5 w-3.5 ${locatingGps ? 'animate-spin' : ''}`} />
            <span>{locatingGps ? 'Mendeteksi...' : 'Lokasi Saya'}</span>
          </button>
        </div>

        {/* Responsive Quick-City Selector (horizontal scroll on mobile, unboxed wrap on sm+) */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 text-xs min-w-0">
          <span className="text-slate-400 dark:text-slate-500 shrink-0">Kota cepat:</span>
          <div className="flex items-center gap-1.5 sm:gap-x-3 sm:gap-y-1.5 overflow-x-auto sm:overflow-visible sm:flex-wrap pb-1 sm:pb-0 min-w-0">
            {PRESET_CITIES.map((city, index) => {
              const isSelected =
                selectedLocation.name === city.name &&
                Math.abs(selectedLocation.latitude - city.latitude) < 0.05;
              return (
                <React.Fragment key={city.name}>
                  {index > 0 && (
                    <span
                      className="hidden sm:inline text-slate-300 dark:text-slate-700"
                      aria-hidden="true"
                    >
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSelectCity(city)}
                    className={`transition-colors whitespace-nowrap shrink-0 px-2.5 py-1 rounded-md border sm:border-0 sm:px-0 sm:py-0 sm:rounded-none ${
                      isSelected
                        ? 'font-semibold bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100 sm:bg-transparent sm:dark:bg-transparent sm:text-slate-950 sm:dark:text-white sm:underline sm:underline-offset-4'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white sm:bg-transparent sm:dark:bg-transparent'
                    }`}
                  >
                    {city.name}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {gpsError && (
          <p className="text-xs text-red-600 dark:text-red-400">{gpsError}</p>
        )}
      </div>

      {/* Main Content States */}
      {loading && !weather ? (
        <WeatherSkeleton />
      ) : error && !weather ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{error}</p>
          <button
            type="button"
            onClick={() => loadWeather(selectedLocation)}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : weather && currentInfo ? (
        <>
          {/* Balanced 2-Column Split: Current Conditions + 5-Day Forecast */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch min-w-0">
            {/* Left: Current Weather Readout */}
            <article className="lg:col-span-7 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 lg:p-8 flex flex-col justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>Cuaca Saat Ini</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {weather.location.latitude.toFixed(2)}, {weather.location.longitude.toFixed(2)}
                  </span>
                </div>

                <h1 className="mt-2 text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-50 tracking-tight text-balance break-words">
                  {weather.location.name}
                  {weather.location.admin1 ? (
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      , {weather.location.admin1}
                    </span>
                  ) : null}
                </h1>

                {/* Dominant Temperature + Condition (stacked cleanly on mobile, side-by-side on sm+) */}
                <div className="mt-5 sm:mt-6 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
                  <div className="flex items-start gap-1 shrink-0">
                    <span className="font-mono tabular-nums text-5xl sm:text-6xl font-semibold tracking-tight leading-none text-slate-950 dark:text-white">
                      {weather.current.temperature}
                    </span>
                    <span className="font-mono text-xl text-slate-400 dark:text-slate-500 mt-1">
                      °C
                    </span>
                  </div>

                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 sm:pt-0 sm:border-t-0 sm:border-l sm:border-slate-200 sm:dark:border-slate-800 sm:pl-6 flex items-center gap-3.5 min-w-0">
                    <WeatherGlyph
                      kind={currentInfo.icon}
                      isDay={weather.current.isDay}
                      className="h-9 w-9 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {currentInfo.label}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                        Terasa {weather.current.apparentTemperature}°C · Awan{' '}
                        {weather.current.cloudCover}%
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Structured Meteorology Metrics */}
              <dl className="mt-6 sm:mt-8 pt-5 sm:pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6">
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Kelembapan</dt>
                  <dd className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-slate-100">
                    {weather.current.humidity}
                    <span className="text-xs font-normal text-slate-400 ml-1">%</span>
                  </dd>
                </div>

                <div className="min-w-0">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Angin</dt>
                  <dd className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-slate-100">
                    {weather.current.windSpeed}
                    <span className="text-xs font-normal text-slate-400 ml-1">km/j</span>
                  </dd>
                  <dd className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {getWindCompass(weather.current.windDirection)}
                  </dd>
                </div>

                <div className="min-w-0">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Curah Hujan</dt>
                  <dd className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-slate-100">
                    {weather.current.precipitation}
                    <span className="text-xs font-normal text-slate-400 ml-1">mm</span>
                  </dd>
                </div>

                <div className="min-w-0">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Tekanan</dt>
                  <dd className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-slate-100">
                    {weather.current.pressure}
                    <span className="text-xs font-normal text-slate-400 ml-1">hPa</span>
                  </dd>
                </div>
              </dl>
            </article>

            {/* Right: 5-Day Forecast */}
            <aside className="lg:col-span-5 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Prakiraan 5 Hari
                </h2>
                <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                  Min / Maks
                </span>
              </div>

              <ul className="flex-1 divide-y divide-slate-100 dark:divide-slate-800/80">
                {weather.daily.map((day) => {
                  const dayInfo = getWmoInfo(day.weatherCode);
                  return (
                    <li
                      key={day.date}
                      className="px-4 sm:px-5 py-3 sm:py-3.5 grid grid-cols-[4.5rem_1fr_auto] sm:grid-cols-[5.5rem_1fr_auto] items-center gap-2.5 sm:gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100 leading-tight truncate">
                          {day.dayLabel}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {day.dateLabel}
                        </p>
                      </div>

                      <div className="min-w-0 flex items-center gap-2">
                        <WeatherGlyph kind={dayInfo.icon} className="h-4 w-4 shrink-0" />
                        <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          {dayInfo.label}
                        </span>
                      </div>

                      <div className="flex items-center justify-end gap-2 sm:gap-3 shrink-0 font-mono tabular-nums whitespace-nowrap">
                        {day.precipitationProbabilityMax > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] sm:text-xs text-sky-600 dark:text-sky-400">
                            <Droplets className="h-3 w-3 shrink-0" />
                            {day.precipitationProbabilityMax}%
                          </span>
                        )}
                        <span className="text-xs text-slate-900 dark:text-slate-100 font-medium min-w-[3.5rem] text-right">
                          <span className="text-slate-400 dark:text-slate-500 font-normal">
                            {day.tempMin}°
                          </span>{' '}
                          / {day.tempMax}°
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </aside>
          </div>

          {/* 12-Hour Horizontal Strip */}
          {weather.hourly.length > 0 && (
            <div className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Prakiraan Per Jam
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  12 jam ke depan
                </span>
              </div>

              <div className="w-full overflow-x-auto snap-x snap-mandatory">
                <ul className="flex divide-x divide-slate-100 dark:divide-slate-800/80 min-w-max">
                  {weather.hourly.map((slot, idx) => {
                    const slotInfo = getWmoInfo(slot.weatherCode);
                    return (
                      <li
                        key={slot.time}
                        className={`snap-start w-20 sm:w-24 px-2.5 sm:px-3 py-3.5 sm:py-4 flex flex-col items-center text-center gap-1.5 sm:gap-2 ${
                          idx === 0 ? 'bg-slate-50/80 dark:bg-slate-800/30' : ''
                        }`}
                      >
                        <span
                          className={`text-xs font-mono tabular-nums whitespace-nowrap ${
                            idx === 0
                              ? 'font-semibold text-slate-900 dark:text-white'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {slot.hourLabel}
                        </span>
                        <WeatherGlyph
                          kind={slotInfo.icon}
                          isDay={slot.isDay}
                          className="h-5 w-5"
                        />
                        <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {slot.temperature}°
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-sky-600 dark:text-sky-400">
                          {slot.precipitationProbability}%
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
};
