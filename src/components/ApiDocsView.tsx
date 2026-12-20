import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileCode2,
  Play,
  Share2,
  Terminal,
} from 'lucide-react';
import {
  API_CATEGORIES,
  API_DOC_SCOPES,
  ApiCategoryId,
  ApiDocScope,
  ApiEndpointDoc,
  getEndpointsByScope,
} from '../data/apiDocsCatalog';
import { executeApiEndpointFallback } from '../utils/clientApi';

type FilterCategory = 'all' | ApiCategoryId;
type SnippetTab = 'curl' | 'fetch';

interface ApiDocsViewProps {
  docScope: ApiDocScope;
  onChangeDocScope: (scope: ApiDocScope) => void;
}

function buildExampleUrl(
  origin: string,
  endpoint: ApiEndpointDoc,
  paramValues: Record<string, string>
): string {
  let path = endpoint.path;
  const queryParams = new URLSearchParams();

  for (const param of endpoint.parameters) {
    const val = (paramValues[param.name] ?? '').trim();
    if (param.in === 'path') {
      const replacement = val || param.example || 'slug-artikel';
      path = path.replace(`{${param.name}}`, encodeURIComponent(replacement));
    } else if (val) {
      queryParams.set(param.name, val);
    }
  }

  const qs = queryParams.toString();
  return `${origin}${path}${qs ? `?${qs}` : ''}`;
}

function getInitialParamValues(endpoint: ApiEndpointDoc): Record<string, string> {
  const initial: Record<string, string> = {};
  for (const param of endpoint.parameters) {
    initial[param.name] = param.example ?? param.defaultValue ?? '';
  }
  return initial;
}

export const ApiDocsView: React.FC<ApiDocsViewProps> = ({
  docScope,
  onChangeDocScope,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>('all');
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>('');
  const [paramValuesByEndpoint, setParamValuesByEndpoint] = useState<
    Record<string, Record<string, string>>
  >({});
  const [snippetTab, setSnippetTab] = useState<SnippetTab>('curl');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [testing, setTesting] = useState(false);
  const [liveResult, setLiveResult] = useState<{
    endpointId: string;
    url: string;
    status: number;
    durationMs: number;
    body: string;
    sourceMode: 'live' | 'fallback';
  } | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const activeScopeMeta = useMemo(() => {
    return API_DOC_SCOPES.find((s) => s.id === docScope) || API_DOC_SCOPES[0];
  }, [docScope]);

  const scopedEndpoints = useMemo(() => {
    return getEndpointsByScope(docScope);
  }, [docScope]);

  const scopedCategories = useMemo(() => {
    const used = new Set(scopedEndpoints.map((ep) => ep.category));
    return API_CATEGORIES.filter((cat) => used.has(cat.id));
  }, [scopedEndpoints]);

  useEffect(() => {
    setSelectedCategory('all');
    setLiveError(null);
  }, [docScope]);

  const filteredEndpoints = useMemo(() => {
    if (selectedCategory === 'all') return scopedEndpoints;
    return scopedEndpoints.filter((ep) => ep.category === selectedCategory);
  }, [scopedEndpoints, selectedCategory]);

  const activeEndpoint = useMemo(() => {
    return (
      filteredEndpoints.find((ep) => ep.id === selectedEndpointId) ||
      filteredEndpoints[0] ||
      scopedEndpoints[0]
    );
  }, [filteredEndpoints, selectedEndpointId, scopedEndpoints]);

  const activeParamValues = useMemo(() => {
    return paramValuesByEndpoint[activeEndpoint.id] ?? getInitialParamValues(activeEndpoint);
  }, [activeEndpoint, paramValuesByEndpoint]);

  const fullRequestUrl = useMemo(() => {
    return buildExampleUrl(origin, activeEndpoint, activeParamValues);
  }, [origin, activeEndpoint, activeParamValues]);

  const relativeRequestUrl = useMemo(() => {
    return buildExampleUrl('', activeEndpoint, activeParamValues);
  }, [activeEndpoint, activeParamValues]);

  const shareableDocsUrl = `${origin}${activeScopeMeta.shareDocsPath}`;
  const curlSnippet = `curl -s "${fullRequestUrl}"`;
  const fetchSnippet = `const res = await fetch("${fullRequestUrl}");\nconst json = await res.json();\nconsole.log(json);`;

  const handleParamChange = (paramName: string, value: string) => {
    setParamValuesByEndpoint((prev) => ({
      ...prev,
      [activeEndpoint.id]: {
        ...(prev[activeEndpoint.id] ?? getInitialParamValues(activeEndpoint)),
        [paramName]: value,
      },
    }));
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const handleRunTest = async () => {
    setTesting(true);
    setLiveError(null);
    const start = performance.now();

    const tryLiveApi = async (credentials: RequestCredentials) => {
      const init: RequestInit = {
        credentials,
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      };
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        init.signal = AbortSignal.timeout(9000);
      }
      const res = await fetch(relativeRequestUrl, init);
      const contentType = res.headers.get('content-type') || '';
      const text = await res.text();
      if (!contentType.toLowerCase().includes('json') && text.trim().startsWith('<')) {
        return null;
      }
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // Keep raw text if not JSON
      }
      return { status: res.status, body: formatted };
    };

    try {
      let livePayload: { status: number; body: string } | null = null;

      try {
        livePayload = await tryLiveApi('same-origin');
      } catch {
        // Retry once without credentials/cookies (bypasses strict browser cookie/SW quirks)
        await new Promise((resolve) => setTimeout(resolve, 250));
        try {
          livePayload = await tryLiveApi('omit');
        } catch {
          livePayload = null;
        }
      }

      if (livePayload) {
        setLiveResult({
          endpointId: activeEndpoint.id,
          url: fullRequestUrl,
          status: livePayload.status,
          durationMs: Math.round(performance.now() - start),
          body: livePayload.body,
          sourceMode: 'live',
        });
        return;
      }

      // Automatic live client fallback (Netlify Edge Proxy -> direct BMKG / Open-Meteo -> cache)
      const fallback = await executeApiEndpointFallback(
        activeEndpoint.id,
        activeParamValues,
        origin,
        docScope
      );
      setLiveResult({
        endpointId: activeEndpoint.id,
        url: fullRequestUrl,
        status: fallback.status,
        durationMs: Math.round(performance.now() - start),
        body: JSON.stringify(fallback.body, null, 2),
        sourceMode: 'fallback',
      });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      setLiveError(
        rawMsg === 'Failed to fetch'
          ? 'Tidak dapat terhubung ke API maupun layanan sumber. Periksa koneksi internet Anda atau coba buka URL endpoint langsung di tab baru.'
          : rawMsg || 'Gagal menghubungi server API.'
      );
    } finally {
      setTesting(false);
    }
  };

  const activeLiveResult =
    liveResult && liveResult.endpointId === activeEndpoint.id ? liveResult : null;

  return (
    <section aria-label="Dokumentasi REST API Quakemon" className="w-full min-w-0 space-y-6">
      {/* Header & Shareable Scope Switcher */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-slate-500 dark:text-slate-400">
              <span>REST JSON API</span>
              <span aria-hidden="true">·</span>
              <span>OpenAPI 3.0.3</span>
              <span aria-hidden="true">·</span>
              <span>{activeScopeMeta.label}</span>
            </div>
            <h1 className="mt-1.5 text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-50 tracking-tight">
              {activeScopeMeta.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              {activeScopeMeta.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopy('share-doc', shareableDocsUrl)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              {copiedKey === 'share-doc' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Link Disalin</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span>Bagikan {activeScopeMeta.label}</span>
                </>
              )}
            </button>

            <a
              href={activeScopeMeta.openApiPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white rounded-lg transition-colors whitespace-nowrap"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              <span>OpenAPI JSON</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Dedicated Shareable Doc Scope Tabs (Semua / API Gempa / API Cuaca) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div
            role="tablist"
            aria-label="Pilih dokumentasi API per fitur"
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-lg w-full sm:w-auto"
          >
            {API_DOC_SCOPES.map((scope) => {
              const active = docScope === scope.id;
              return (
                <button
                  key={scope.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeDocScope(scope.id)}
                  className={`flex-1 sm:flex-initial px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {scope.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 min-w-0">
            <span className="shrink-0">URL:</span>
            <code className="truncate text-slate-700 dark:text-slate-300">
              {activeScopeMeta.shareDocsPath}
            </code>
          </div>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap min-w-0">
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('all');
          }}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            selectedCategory === 'all'
              ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          Semua ({scopedEndpoints.length})
        </button>

        {scopedCategories.map((cat) => {
          const count = scopedEndpoints.filter((ep) => ep.category === cat.id).length;
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.id);
                const first = scopedEndpoints.find((ep) => ep.category === cat.id);
                if (first) setSelectedEndpointId(first.id);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* 2-Column Layout: Endpoint Navigator + Interactive Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
        {/* Left: Endpoint List */}
        <aside className="lg:col-span-4 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Daftar Endpoint
            </h2>
            <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
              {filteredEndpoints.length} rute
            </span>
          </div>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[340px] lg:max-h-[680px] overflow-y-auto">
            {filteredEndpoints.map((ep) => {
              const active = ep.id === activeEndpoint.id;
              return (
                <li key={ep.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEndpointId(ep.id);
                      setLiveError(null);
                    }}
                    className={`w-full text-left px-4 sm:px-5 py-3.5 transition-colors block min-w-0 ${
                      active
                        ? 'bg-slate-50 dark:bg-slate-800/60 border-l-2 border-slate-900 dark:border-slate-100'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {ep.method}
                      </span>
                      <span className="font-mono text-xs text-slate-900 dark:text-slate-100 truncate">
                        {ep.path}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {ep.summary}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Right: Active Endpoint Reference & Live Tester */}
        <article className="lg:col-span-8 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-6">
          {/* Endpoint Header */}
          <div className="min-w-0 space-y-2 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {activeEndpoint.categoryLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span>Sumber: {activeEndpoint.source}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Cache {activeEndpoint.cacheTtlSeconds}d
              </span>
            </div>

            <h2 className="text-lg sm:text-xl font-semibold text-slate-950 dark:text-white">
              {activeEndpoint.summary}
            </h2>

            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0 overflow-x-auto">
                <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  {activeEndpoint.method}
                </span>
                <code className="font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 break-all">
                  {activeEndpoint.path}
                </code>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <a
                  href={fullRequestUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Buka</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy(`path-${activeEndpoint.id}`, fullRequestUrl)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white"
                >
                  {copiedKey === `path-${activeEndpoint.id}` ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Salin URL</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed pt-1">
              {activeEndpoint.description}
            </p>
          </div>

          {/* Parameters & Interactive Tester */}
          <div className="space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Parameter &amp; Uji Coba Langsung
              </h3>
              <button
                type="button"
                onClick={handleRunTest}
                disabled={testing}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white disabled:opacity-60 transition-colors"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{testing ? 'Memuat...' : 'Jalankan Request'}</span>
              </button>
            </div>

            {activeEndpoint.parameters.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                {activeEndpoint.parameters.map((param) => {
                  const val = activeParamValues[param.name] ?? '';
                  return (
                    <div
                      key={param.name}
                      className="p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-start bg-white dark:bg-slate-900"
                    >
                      <div className="sm:col-span-7 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {param.name}
                          </code>
                          <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                            {param.in} · {param.type}
                          </span>
                          {param.required && (
                            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              wajib
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {param.description}
                        </p>
                      </div>

                      <div className="sm:col-span-5 min-w-0">
                        {param.enumValues ? (
                          <select
                            aria-label={`Nilai parameter ${param.name}`}
                            value={val}
                            onChange={(e) => handleParamChange(param.name, e.target.value)}
                            className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-400 dark:focus:border-slate-600"
                          >
                            <option value="">(kosong / default)</option>
                            {param.enumValues.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            aria-label={`Nilai parameter ${param.name}`}
                            value={val}
                            onChange={(e) => handleParamChange(param.name, e.target.value)}
                            placeholder={param.example ? `Contoh: ${param.example}` : 'Opsional'}
                            className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 dark:focus:border-slate-600"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Endpoint ini tidak memerlukan parameter query maupun path.
              </p>
            )}

            {/* Live Test Output */}
            {liveError && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-400"
              >
                {liveError}
              </div>
            )}

            {activeLiveResult && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5 font-mono tabular-nums min-w-0">
                    <span
                      className={`font-semibold ${
                        activeLiveResult.status >= 200 && activeLiveResult.status < 300
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      HTTP {activeLiveResult.status}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {activeLiveResult.durationMs} ms
                    </span>
                    {activeLiveResult.sourceMode === 'fallback' && (
                      <>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="text-amber-700 dark:text-amber-400">
                          Fallback langsung
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('live-json', activeLiveResult.body)}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white"
                  >
                    {copiedKey === 'live-json' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin JSON</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-4 text-[11px] sm:text-xs font-mono text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 overflow-x-auto max-h-80 leading-relaxed">
                  {activeLiveResult.body}
                </pre>
              </div>
            )}
          </div>

          {/* Code Examples */}
          <div className="space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSnippetTab('curl')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    snippetTab === 'curl'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  cURL
                </button>
                <button
                  type="button"
                  onClick={() => setSnippetTab('fetch')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    snippetTab === 'fetch'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  JavaScript fetch
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  handleCopy('snippet', snippetTab === 'curl' ? curlSnippet : fetchSnippet)
                }
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white"
              >
                {copiedKey === 'snippet' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Terminal className="h-3.5 w-3.5" />
                    <span>Salin kode</span>
                  </>
                )}
              </button>
            </div>

            <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 border border-slate-800 font-mono text-[11px] sm:text-xs overflow-x-auto leading-relaxed">
              {snippetTab === 'curl' ? curlSnippet : fetchSnippet}
            </pre>
          </div>

          {/* Example Schema Response */}
          <div className="space-y-2 min-w-0">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Contoh Respons JSON
            </h3>
            <pre className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] sm:text-xs text-slate-800 dark:text-slate-200 overflow-x-auto max-h-72 leading-relaxed">
              {JSON.stringify(activeEndpoint.exampleResponse, null, 2)}
            </pre>
          </div>
        </article>
      </div>
    </section>
  );
};
