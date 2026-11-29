import React, { useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import {
  MagnitudeLevel,
  RecentEarthquake,
  formatDateTime,
  getGoogleMapsUrl,
  getMagnitudeMeta,
  isTsunamiWarning,
} from '../types/earthquake';

interface QuakeListViewProps {
  title: string;
  description: string;
  earthquakes: RecentEarthquake[];
  showDirasakan?: boolean;
  includeLightFilter?: boolean;
  emptyMessage: string;
}

type FilterOption = 'all' | MagnitudeLevel;

export const QuakeListView: React.FC<QuakeListViewProps> = ({
  title,
  description,
  earthquakes,
  showDirasakan = false,
  includeLightFilter = true,
  emptyMessage,
}) => {
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<FilterOption>('all');

  const filterButtons: { id: FilterOption; label: string }[] = includeLightFilter
    ? [
        { id: 'all', label: 'Semua' },
        { id: 'light', label: 'Ringan' },
        { id: 'moderate', label: 'Sedang' },
        { id: 'strong', label: 'Kuat' },
      ]
    : [
        { id: 'all', label: 'Semua' },
        { id: 'moderate', label: 'Sedang' },
        { id: 'strong', label: 'Kuat' },
      ];

  const filteredEarthquakes = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return earthquakes.filter((item) => {
      const meta = getMagnitudeMeta(item.Magnitude);
      if (levelFilter !== 'all' && meta.level !== levelFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = [
        item.Wilayah,
        item.Dirasakan || '',
        item.Tanggal,
        item.Potensi,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [earthquakes, levelFilter, query]);

  const hasActiveFilter = query.trim().length > 0 || levelFilter !== 'all';

  return (
    <section aria-label={title} className="space-y-5">
      {/* Section Header & Minimal Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-baseline gap-3">
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-50 tracking-tight">
              {title}
            </h1>
            <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
              {filteredEarthquakes.length} dari {earthquakes.length}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {description}
          </p>
        </div>

        {/* Search & Magnitude Segmented Filter */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative">
            <Search
              className="h-4 w-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari wilayah..."
              aria-label="Cari wilayah gempa"
              className="w-full sm:w-56 pl-9 pr-8 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-400 dark:focus:border-slate-600 transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter klasifikasi magnitudo"
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-lg"
          >
            {filterButtons.map((btn) => {
              const active = levelFilter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setLevelFilter(btn.id)}
                  className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Flat Hairline-Divided List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filteredEarthquakes.length > 0 ? (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredEarthquakes.map((earthquake, index) => {
              const meta = getMagnitudeMeta(earthquake.Magnitude);
              const dateTime = formatDateTime(
                earthquake.Tanggal,
                earthquake.Jam,
                earthquake.DateTime
              );
              const mapsUrl = getGoogleMapsUrl(earthquake.Coordinates);
              const tsunamiRisk = isTsunamiWarning(earthquake.Potensi);

              return (
                <li
                  key={`${earthquake.DateTime}-${index}`}
                  className="px-5 sm:px-6 py-4 sm:py-5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-6">
                    {/* Magnitude Column */}
                    <div className="flex sm:flex-col items-baseline sm:items-start justify-between sm:justify-start sm:w-24 shrink-0">
                      <div className="flex items-baseline gap-1">
                        <span
                          className={`font-mono tabular-nums text-xl sm:text-2xl font-semibold tracking-tight ${meta.textClass}`}
                        >
                          {earthquake.Magnitude}
                        </span>
                        <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
                          M
                        </span>
                      </div>
                      <span className={`text-xs font-medium ${meta.textClass}`}>
                        {meta.shortLabel}
                      </span>
                    </div>

                    {/* Main Details Column */}
                    <div className="flex-1 min-w-0">
                      <h2 className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100 leading-snug">
                        {earthquake.Wilayah}
                      </h2>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span>{dateTime.wib}</span>
                        <span aria-hidden="true">·</span>
                        <span>Kedalaman {earthquake.Kedalaman}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {earthquake.Lintang}, {earthquake.Bujur}
                        </span>
                      </div>

                      {earthquake.Potensi && (
                        <p
                          className={`mt-2 text-xs leading-relaxed ${
                            tsunamiRisk
                              ? 'font-semibold text-red-700 dark:text-red-400'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {earthquake.Potensi}
                        </p>
                      )}

                      {showDirasakan && earthquake.Dirasakan && (
                        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            Dirasakan:{' '}
                          </span>
                          {earthquake.Dirasakan}
                        </p>
                      )}
                    </div>

                    {/* Map Link Affordance */}
                    {mapsUrl && (
                      <div className="sm:pt-0.5 shrink-0">
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white transition-colors whitespace-nowrap"
                          aria-label={`Buka lokasi ${earthquake.Wilayah} di peta`}
                        >
                          <span>Peta</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {hasActiveFilter ? 'Tidak ada gempa yang cocok dengan filter.' : emptyMessage}
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setLevelFilter('all');
                }}
                className="mt-4 px-4 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
              >
                Reset filter
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
