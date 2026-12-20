import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Maximize2,
  ShieldCheck,
  X,
  ImageOff,
} from 'lucide-react';
import {
  EarthquakeData,
  formatDateTime,
  getGoogleMapsUrl,
  getMagnitudeMeta,
  getShakemapCandidates,
  isTsunamiWarning,
  parseCoordinates,
  splitDepthValue,
} from '../types/earthquake';

interface LatestQuakeViewProps {
  earthquake: EarthquakeData;
}

export function LatestQuakeSkeleton() {
  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch animate-pulse"
      aria-label="Memuat data gempa terbaru"
    >
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-8">
        <div className="space-y-6">
          <div className="h-4 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
          <div className="flex items-baseline gap-8">
            <div className="h-14 w-36 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-10 w-24 bg-slate-100 dark:bg-slate-800/80 rounded" />
          </div>
          <div className="space-y-2.5">
            <div className="h-7 w-11/12 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-5 w-64 bg-slate-100 dark:bg-slate-800/80 rounded" />
          </div>
        </div>
        <div className="border-t border-slate-200 dark:border-slate-800 pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="h-3.5 w-24 bg-slate-100 dark:bg-slate-800/80 rounded" />
            <div className="h-5 w-44 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-4 w-36 bg-slate-100 dark:bg-slate-800/80 rounded" />
          </div>
          <div className="space-y-2">
            <div className="h-3.5 w-24 bg-slate-100 dark:bg-slate-800/80 rounded" />
            <div className="h-5 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-4 w-28 bg-slate-100 dark:bg-slate-800/80 rounded" />
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
          <div className="h-4 w-20 bg-slate-100 dark:bg-slate-800/80 rounded" />
        </div>
        <div className="flex-1 min-h-[300px] bg-slate-50 dark:bg-slate-950/60 p-6 flex items-center justify-center">
          <div className="w-full h-64 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export const LatestQuakeView: React.FC<LatestQuakeViewProps> = ({ earthquake }) => {
  const [shakemapIndex, setShakemapIndex] = useState(0);
  const [imageError, setImageError] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const magnitudeMeta = getMagnitudeMeta(earthquake.Magnitude);
  const dateTime = formatDateTime(earthquake.Tanggal, earthquake.Jam, earthquake.DateTime);
  const shakemapCandidates = getShakemapCandidates(earthquake.Shakemap);
  const shakemapUrl = shakemapCandidates[shakemapIndex] || null;
  const coords = parseCoordinates(earthquake.coordinates);
  const mapsUrl = getGoogleMapsUrl(earthquake.coordinates);
  const depth = splitDepthValue(earthquake.Kedalaman);
  const tsunamiRisk = isTsunamiWarning(earthquake.Potensi);

  useEffect(() => {
    setShakemapIndex(0);
    setImageError(false);
  }, [earthquake.Shakemap]);

  const handleShakemapError = () => {
    if (shakemapIndex + 1 < shakemapCandidates.length) {
      setShakemapIndex((idx) => idx + 1);
    } else {
      setImageError(true);
    }
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxOpen]);

  return (
    <>
      <section
        aria-label="Informasi Gempa Terbaru"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* Left: Primary Earthquake Telemetry Card */}
        <article className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            {/* Quiet Kicker Metadata */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Gempa Terbaru</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${magnitudeMeta.textClass}`}>
                {magnitudeMeta.label}
              </span>
            </div>

            {/* Dominant Telemetry Readout */}
            <div className="mt-5 flex flex-wrap items-baseline gap-x-10 gap-y-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Magnitudo</p>
                <div className="flex items-baseline gap-1.5">
                  <span
                    className={`font-mono tabular-nums text-5xl sm:text-6xl font-semibold tracking-tight leading-none ${magnitudeMeta.textClass}`}
                  >
                    {earthquake.Magnitude}
                  </span>
                  <span className="font-mono text-sm text-slate-400 dark:text-slate-500">M</span>
                </div>
              </div>

              <div className="border-l border-slate-200 dark:border-slate-800 pl-6 sm:pl-8">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Kedalaman</p>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 leading-none">
                    {depth.value}
                  </span>
                  {depth.unit && (
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {depth.unit}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Primary Location Heading */}
            <h1 className="mt-6 text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-50 leading-snug text-balance">
              {earthquake.Wilayah}
            </h1>

            {/* Tsunami Potential Status (Explicit icon + text, never hue-only) */}
            <div
              className={`mt-4 inline-flex items-start gap-2 text-sm font-medium ${
                tsunamiRisk
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tsunamiRisk ? (
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
              ) : (
                <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>{earthquake.Potensi}</span>
            </div>
          </div>

          {/* Structured Specification Grid */}
          <dl className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Waktu Kejadian</dt>
              <dd className="mt-1 font-mono tabular-nums text-sm font-medium text-slate-900 dark:text-slate-100">
                {dateTime.wib}
              </dd>
              {dateTime.utc && (
                <dd className="mt-0.5 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                  {dateTime.utc}
                </dd>
              )}
            </div>

            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Koordinat Episenter</dt>
              <dd className="mt-1 font-mono tabular-nums text-sm font-medium text-slate-900 dark:text-slate-100">
                {earthquake.Lintang} · {earthquake.Bujur}
              </dd>
              <dd className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                {coords.lat && coords.lng && (
                  <span className="font-mono tabular-nums">
                    {coords.lat}, {coords.lng}
                  </span>
                )}
                {mapsUrl && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white underline underline-offset-4 transition-colors"
                    >
                      <span>Buka Peta</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </>
                )}
              </dd>
            </div>

            {earthquake.Dirasakan && (
              <div className="sm:col-span-2 pt-4 border-t border-slate-100 dark:border-slate-800/80">
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Wilayah Dirasakan (Skala MMI)
                </dt>
                <dd className="mt-1 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {earthquake.Dirasakan}
                </dd>
              </div>
            )}
          </dl>
        </article>

        {/* Right: Shakemap Panel */}
        <aside className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              Peta Guncangan
            </h2>
            {shakemapUrl && !imageError && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Perbesar</span>
                </button>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  /
                </span>
                <a
                  href={shakemapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Asli</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>

          <div className="flex-1 bg-slate-50 dark:bg-slate-950/60 p-4 flex items-center justify-center min-h-[280px]">
            {shakemapUrl && !imageError ? (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="group relative w-full h-full flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100 rounded-lg"
                aria-label="Perbesar peta guncangan BMKG"
              >
                <img
                  src={shakemapUrl}
                  alt={`Peta guncangan gempa M ${earthquake.Magnitude} di ${earthquake.Wilayah}`}
                  referrerPolicy="no-referrer"
                  onError={handleShakemapError}
                  className="w-full max-h-[380px] lg:max-h-[420px] object-contain rounded-lg transition-opacity duration-200 group-hover:opacity-95"
                />
              </button>
            ) : (
              <div className="flex flex-col items-center justify-center text-center px-6 py-10">
                <ImageOff className="h-8 w-8 text-slate-400 dark:text-slate-600 mb-3" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Peta guncangan belum tersedia
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                  BMKG belum menerbitkan gambar shakemap untuk kejadian ini.
                </p>
              </div>
            )}
          </div>
        </aside>
      </section>

      {/* Lightbox Modal for Shakemap */}
      {lightboxOpen && shakemapUrl && !imageError && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Peta Guncangan Gempa"
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative max-w-3xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Peta Guncangan · M {earthquake.Magnitude}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {earthquake.Wilayah}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
                aria-label="Tutup pratinjau peta guncangan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
              <img
                src={shakemapUrl}
                alt={`Peta guncangan penuh gempa M ${earthquake.Magnitude}`}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
