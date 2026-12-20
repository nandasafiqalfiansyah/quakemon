import {
  API_CATEGORIES,
  API_DOC_SCOPES,
  API_ENDPOINTS,
  buildOpenApiSpec,
  getEndpointsByScope,
} from '../../src/data/apiDocsCatalog.ts';
import type { ApiDocScope } from '../../src/data/apiDocsCatalog.ts';
import {
  ApiValidationError,
  buildServerArticleJsonLd,
  enrichLatestEarthquake,
  enrichListEarthquake,
  evaluateEarthquakeAlert,
  filterEarthquakes,
  getBlogArticlesFromBmkg,
  getFeltEarthquakes,
  getLatestEarthquake,
  getPresetCitiesWithSlug,
  getRecentEarthquakes,
  getWeatherForecastCached,
  promoteListItemToLatest,
  parseBlogQueryFilters,
  parseQuakeQueryFilters,
  resolveWeatherLocationFromQuery,
  searchCitiesCached,
} from '../../server/quakemonService.ts';

function jsonResponse(
  body: unknown,
  status = 200,
  cacheControl = 'no-store'
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Accept, Content-Type, Cache-Control',
    },
  });
}

function successResponse(
  source: string,
  data: unknown,
  maxAgeSeconds = 25,
  cdnCache = false
): Response {
  const cacheControl =
    maxAgeSeconds > 0 ? `public, max-age=${maxAgeSeconds}` : 'no-store';
  const res = jsonResponse(
    {
      ok: true,
      source,
      fetchedAt: new Date().toISOString(),
      data,
    },
    200,
    cacheControl
  );
  if (cdnCache && maxAgeSeconds > 0) {
    // Let Netlify's CDN answer most requests and keep serving the last good
    // response while it refreshes in the background, so a slow BMKG response
    // no longer reaches visitors directly.
    res.headers.set(
      'Netlify-CDN-Cache-Control',
      `public, durable, max-age=${maxAgeSeconds}, stale-while-revalidate=600`
    );
  }
  return res;
}

function normalizeApiPath(pathname: string): string {
  let normalized = pathname;
  if (normalized.startsWith('/.netlify/functions/api')) {
    const rest = normalized.slice('/.netlify/functions/api'.length);
    normalized = rest ? `/api${rest.startsWith('/') ? rest : `/${rest}`}` : '/api';
  }
  return normalized.replace(/\/+$/, '') || '/api';
}

function scopedDocsResponse(req: Request, origin: string, scope: ApiDocScope): Response {
  const scopeMeta = API_DOC_SCOPES.find((s) => s.id === scope) || API_DOC_SCOPES[0];
  const accept = req.headers.get('accept') || '';
  if (accept.includes('text/html')) {
    return Response.redirect(`${origin}${scopeMeta.shareDocsPath}`, 302);
  }
  return jsonResponse({
    ok: true,
    scope,
    title: scopeMeta.title,
    description: scopeMeta.description,
    docsUiUrl: `${origin}${scopeMeta.shareDocsPath}`,
    openApiUrl: `${origin}${scopeMeta.openApiPath}`,
    endpoints: getEndpointsByScope(scope),
  });
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Accept, Content-Type, Cache-Control',
      },
    });
  }

  if (req.method !== 'GET') {
    return jsonResponse(
      {
        ok: false,
        error: {
          code: 'METHOD_NOT_ALLOWED',
          message: 'Hanya metode GET yang didukung oleh API Quakemon.',
        },
      },
      405
    );
  }

  const url = new URL(req.url);
  const origin = url.origin;
  const apiPath = normalizeApiPath(url.pathname);
  const query: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    query[key] = value;
  });

  try {
    if (apiPath === '/api') {
      return jsonResponse({
        ok: true,
        name: 'Quakemon Public API',
        version: '1.0.0',
        docsUiUrl: `${origin}/?tab=api`,
        docsByFeature: {
          gempa: {
            docsUiUrl: `${origin}/?tab=api&doc=gempa`,
            docsRoute: `${origin}/api/gempa/docs`,
            openApiUrl: `${origin}/api/gempa/openapi.json`,
          },
          cuaca: {
            docsUiUrl: `${origin}/?tab=api&doc=cuaca`,
            docsRoute: `${origin}/api/cuaca/docs`,
            openApiUrl: `${origin}/api/cuaca/openapi.json`,
          },
        },
        openApiUrl: `${origin}/api/openapi.json`,
        categories: API_CATEGORIES,
        endpoints: API_ENDPOINTS.map((ep) => ({
          id: ep.id,
          category: ep.category,
          scopes: ep.scopes,
          method: ep.method,
          path: ep.path,
          summary: ep.summary,
          parameters: ep.parameters,
        })),
      });
    }

    if (apiPath === '/api/docs') {
      return scopedDocsResponse(req, origin, 'all');
    }

    if (apiPath === '/api/gempa' || apiPath === '/api/gempa/docs' || apiPath === '/api/docs/gempa') {
      return scopedDocsResponse(req, origin, 'gempa');
    }

    if (apiPath === '/api/cuaca' || apiPath === '/api/cuaca/docs' || apiPath === '/api/docs/cuaca') {
      return scopedDocsResponse(req, origin, 'cuaca');
    }

    if (apiPath === '/api/openapi.json') {
      return jsonResponse(buildOpenApiSpec(origin, 'all'));
    }

    if (apiPath === '/api/gempa/openapi.json') {
      return jsonResponse(buildOpenApiSpec(origin, 'gempa'));
    }

    if (apiPath === '/api/cuaca/openapi.json') {
      return jsonResponse(buildOpenApiSpec(origin, 'cuaca'));
    }

    if (apiPath === '/api/health') {
      return jsonResponse({
        ok: true,
        status: 'healthy',
        runtime: 'netlify-functions',
        timestamp: new Date().toISOString(),
      });
    }

    if (apiPath === '/api/earthquakes/latest') {
      const latest = await getLatestEarthquake();
      return successResponse('BMKG TEWS', enrichLatestEarthquake(latest), 25, true);
    }

    if (apiPath === '/api/earthquakes/recent') {
      const filters = parseQuakeQueryFilters(query);
      const all = await getRecentEarthquakes();
      const filtered = filterEarthquakes(all, filters).map(enrichListEarthquake);
      return successResponse(
        'BMKG TEWS',
        { total: all.length, count: filtered.length, filters, items: filtered },
        25,
        true
      );
    }

    if (apiPath === '/api/earthquakes/felt') {
      const filters = parseQuakeQueryFilters(query);
      const all = await getFeltEarthquakes();
      const filtered = filterEarthquakes(all, filters).map(enrichListEarthquake);
      return successResponse(
        'BMKG TEWS',
        { total: all.length, count: filtered.length, filters, items: filtered },
        25,
        true
      );
    }

    if (apiPath === '/api/earthquakes/summary') {
      const [latestRes, recentRes, feltRes] = await Promise.allSettled([
        getLatestEarthquake(),
        getRecentEarthquakes(),
        getFeltEarthquakes(),
      ]);

      const recentRaw = recentRes.status === 'fulfilled' ? recentRes.value : [];
      const feltRaw = feltRes.status === 'fulfilled' ? feltRes.value : [];

      let latestValue;
      if (latestRes.status === 'fulfilled') {
        latestValue = latestRes.value;
      } else if (feltRaw[0] || recentRaw[0]) {
        // Latest endpoint is down: use the newest felt/recent quake instead of failing
        latestValue = promoteListItemToLatest(feltRaw[0] || recentRaw[0]);
      } else {
        throw latestRes.reason;
      }

      const recent = recentRaw.map(enrichListEarthquake);
      const felt = feltRaw.map(enrichListEarthquake);

      return successResponse(
        'BMKG TEWS',
        {
          counts: { recent: recent.length, felt: felt.length },
          latest: enrichLatestEarthquake(latestValue),
          recent,
          felt,
        },
        25,
        true
      );
    }

    if (apiPath === '/api/weather/cities') {
      const q = (query.q || '').trim();
      if (!q) {
        const presets = getPresetCitiesWithSlug();
        return successResponse(
          'Quakemon Preset Cities',
          { mode: 'preset', count: presets.length, cities: presets },
          300
        );
      }

      const cities = await searchCitiesCached(q);
      return successResponse(
        'Open-Meteo Geocoding',
        {
          mode: 'search',
          query: q,
          count: cities.length,
          cities: cities.map((c) => ({
            slug: c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            ...c,
          })),
        },
        300
      );
    }

    if (apiPath === '/api/weather/forecast') {
      const location = resolveWeatherLocationFromQuery(query);
      const forecast = await getWeatherForecastCached(location);
      return successResponse('Open-Meteo', forecast, 120);
    }

    if (apiPath === '/api/blog/articles') {
      const filters = parseBlogQueryFilters(query);
      const articles = await getBlogArticlesFromBmkg();
      const qLower = filters.q.toLowerCase();

      const filtered = articles
        .filter((item) => {
          if (filters.category && item.category !== filters.category) return false;
          if (!qLower) return true;
          const haystack = [
            item.title,
            item.region,
            item.shortRegion,
            item.excerpt,
            item.dirasakan || '',
            item.keywords.join(' '),
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(qLower);
        })
        .slice(0, filters.limit);

      return successResponse(
        'Quakemon Blog Engine',
        { total: articles.length, count: filtered.length, filters, items: filtered },
        25
      );
    }

    if (apiPath.startsWith('/api/blog/articles/')) {
      const rawSlug = decodeURIComponent(apiPath.slice('/api/blog/articles/'.length)).trim();
      if (!rawSlug || rawSlug.length > 120) {
        throw new ApiValidationError('Slug artikel tidak valid.');
      }

      const articles = await getBlogArticlesFromBmkg();
      const article = articles.find((a) => a.slug === rawSlug);
      if (!article) {
        return jsonResponse(
          {
            ok: false,
            error: {
              code: 'ARTICLE_NOT_FOUND',
              message: `Artikel dengan slug "${rawSlug}" tidak ditemukan dalam feed BMKG aktif.`,
            },
          },
          404
        );
      }

      const articleUrl = `${origin}/?artikel=${encodeURIComponent(article.slug)}`;
      return successResponse(
        'Quakemon Blog Engine',
        {
          article,
          articleUrl,
          jsonLd: buildServerArticleJsonLd(article, articleUrl),
        },
        25
      );
    }

    if (apiPath === '/api/alerts') {
      const location = resolveWeatherLocationFromQuery(query);
      const [latestRes, feltRes, weatherRes] = await Promise.allSettled([
        getLatestEarthquake(),
        getFeltEarthquakes(),
        getWeatherForecastCached(location),
      ]);

      const latest = latestRes.status === 'fulfilled' ? latestRes.value : null;
      const felt = feltRes.status === 'fulfilled' ? feltRes.value : [];
      const earthquakeAlert = evaluateEarthquakeAlert(latest, felt);
      const weatherAlert =
        weatherRes.status === 'fulfilled' ? weatherRes.value.alert : null;

      return successResponse(
        'Quakemon Alert Engine',
        { weatherLocation: location, earthquakeAlert, weatherAlert },
        25
      );
    }

    return jsonResponse(
      {
        ok: false,
        error: {
          code: 'ENDPOINT_NOT_FOUND',
          message: 'Endpoint API tidak ditemukan. Lihat daftar endpoint di /api atau /?tab=api.',
        },
      },
      404
    );
  } catch (err) {
    if (err instanceof ApiValidationError) {
      return jsonResponse(
        {
          ok: false,
          error: {
            code: err.code,
            message: err.message,
          },
        },
        err.status
      );
    }

    const message = err instanceof Error ? err.message : 'Upstream service error';
    console.error('[Quakemon Netlify API Error]', message);
    return jsonResponse(
      {
        ok: false,
        error: {
          code: 'UPSTREAM_ERROR',
          message: 'Gagal mengambil data dari layanan sumber (BMKG / Open-Meteo). Silakan coba lagi.',
        },
      },
      502
    );
  }
}

export const config = {
  path: ['/api', '/api/*'],
};
