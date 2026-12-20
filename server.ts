import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  API_CATEGORIES,
  API_DOC_SCOPES,
  API_ENDPOINTS,
  buildOpenApiSpec,
  getEndpointsByScope,
} from './src/data/apiDocsCatalog.ts';
import type { ApiDocScope } from './src/data/apiDocsCatalog.ts';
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
  parseBlogQueryFilters,
  parseQuakeQueryFilters,
  resolveWeatherLocationFromQuery,
  searchCitiesCached,
} from './server/quakemonService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getRequestOrigin(req: Request): string {
  const protoHeader = req.headers['x-forwarded-proto'];
  const rawProto =
    typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim().toLowerCase() : req.protocol;
  const proto = rawProto === 'https' ? 'https' : 'http';
  const rawHostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  const rawHost = Array.isArray(rawHostHeader) ? rawHostHeader[0] : rawHostHeader || '';
  const firstHost = rawHost.split(',')[0].trim();
  const safeHost = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(firstHost)
    ? firstHost
    : `localhost:${PORT}`;
  return `${proto}://${safeHost}`;
}

function sendSuccess(
  res: Response,
  source: string,
  data: unknown,
  maxAgeSeconds = 25
) {
  if (maxAgeSeconds > 0) {
    res.setHeader('Cache-Control', `public, max-age=${maxAgeSeconds}`);
  } else {
    res.setHeader('Cache-Control', 'no-store');
  }
  res.json({
    ok: true,
    source,
    fetchedAt: new Date().toISOString(),
    data,
  });
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  // Baseline security & CORS headers for public read-only API responses
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type, Cache-Control');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const handleScopedDocs = (scope: ApiDocScope) => (req: Request, res: Response) => {
    const scopeMeta = API_DOC_SCOPES.find((s) => s.id === scope) || API_DOC_SCOPES[0];
    if (req.accepts(['json', 'html']) === 'html') {
      res.redirect(302, scopeMeta.shareDocsPath);
      return;
    }
    const origin = getRequestOrigin(req);
    res.json({
      ok: true,
      scope,
      title: scopeMeta.title,
      description: scopeMeta.description,
      docsUiUrl: `${origin}${scopeMeta.shareDocsPath}`,
      openApiUrl: `${origin}${scopeMeta.openApiPath}`,
      endpoints: getEndpointsByScope(scope),
    });
  };

  // 1. API Index & Shareable Scoped Docs Routes
  app.get('/api', (req: Request, res: Response) => {
    const origin = getRequestOrigin(req);
    res.json({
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
  });

  app.get('/api/docs', handleScopedDocs('all'));
  app.get('/api/gempa', handleScopedDocs('gempa'));
  app.get('/api/gempa/docs', handleScopedDocs('gempa'));
  app.get('/api/docs/gempa', handleScopedDocs('gempa'));
  app.get('/api/cuaca', handleScopedDocs('cuaca'));
  app.get('/api/cuaca/docs', handleScopedDocs('cuaca'));
  app.get('/api/docs/cuaca', handleScopedDocs('cuaca'));

  app.get('/api/openapi.json', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildOpenApiSpec(getRequestOrigin(req), 'all'));
  });

  app.get('/api/gempa/openapi.json', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildOpenApiSpec(getRequestOrigin(req), 'gempa'));
  });

  app.get('/api/cuaca/openapi.json', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildOpenApiSpec(getRequestOrigin(req), 'cuaca'));
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      status: 'healthy',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // 2. Earthquake Endpoints (BMKG TEWS)
  app.get('/api/earthquakes/latest', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const latest = await getLatestEarthquake();
      sendSuccess(res, 'BMKG TEWS', enrichLatestEarthquake(latest), 25);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/earthquakes/recent', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = parseQuakeQueryFilters(req.query as Record<string, unknown>);
      const all = await getRecentEarthquakes();
      const filtered = filterEarthquakes(all, filters).map(enrichListEarthquake);
      sendSuccess(
        res,
        'BMKG TEWS',
        {
          total: all.length,
          count: filtered.length,
          filters,
          items: filtered,
        },
        25
      );
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/earthquakes/felt', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = parseQuakeQueryFilters(req.query as Record<string, unknown>);
      const all = await getFeltEarthquakes();
      const filtered = filterEarthquakes(all, filters).map(enrichListEarthquake);
      sendSuccess(
        res,
        'BMKG TEWS',
        {
          total: all.length,
          count: filtered.length,
          filters,
          items: filtered,
        },
        25
      );
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/earthquakes/summary', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const [latestRes, recentRes, feltRes] = await Promise.allSettled([
        getLatestEarthquake(),
        getRecentEarthquakes(),
        getFeltEarthquakes(),
      ]);

      if (latestRes.status === 'rejected') {
        throw latestRes.reason;
      }

      const recent = recentRes.status === 'fulfilled' ? recentRes.value.map(enrichListEarthquake) : [];
      const felt = feltRes.status === 'fulfilled' ? feltRes.value.map(enrichListEarthquake) : [];

      sendSuccess(
        res,
        'BMKG TEWS',
        {
          counts: {
            recent: recent.length,
            felt: felt.length,
          },
          latest: enrichLatestEarthquake(latestRes.value),
          recent,
          felt,
        },
        25
      );
    } catch (err) {
      next(err);
    }
  });

  // 3. Weather Endpoints (Open-Meteo)
  app.get('/api/weather/cities', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!q) {
        const presets = getPresetCitiesWithSlug();
        sendSuccess(
          res,
          'Quakemon Preset Cities',
          {
            mode: 'preset',
            count: presets.length,
            cities: presets,
          },
          300
        );
        return;
      }

      const cities = await searchCitiesCached(q);
      sendSuccess(
        res,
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
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/weather/forecast', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const location = resolveWeatherLocationFromQuery(req.query as Record<string, unknown>);
      const forecast = await getWeatherForecastCached(location);
      sendSuccess(res, 'Open-Meteo', forecast, 120);
    } catch (err) {
      next(err);
    }
  });

  // 4. Auto-Generated Blog & SEO Endpoints
  app.get('/api/blog/articles', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = parseBlogQueryFilters(req.query as Record<string, unknown>);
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

      sendSuccess(
        res,
        'Quakemon Blog Engine',
        {
          total: articles.length,
          count: filtered.length,
          filters,
          items: filtered,
        },
        25
      );
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/blog/articles/:slug', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawSlug = typeof req.params.slug === 'string' ? req.params.slug.trim() : '';
      if (!rawSlug || rawSlug.length > 120) {
        throw new ApiValidationError('Slug artikel tidak valid.');
      }

      const articles = await getBlogArticlesFromBmkg();
      const article = articles.find((a) => a.slug === rawSlug);
      if (!article) {
        res.status(404).json({
          ok: false,
          error: {
            code: 'ARTICLE_NOT_FOUND',
            message: `Artikel dengan slug "${rawSlug}" tidak ditemukan dalam feed BMKG aktif.`,
          },
        });
        return;
      }

      const origin = getRequestOrigin(req);
      const articleUrl = `${origin}/?artikel=${encodeURIComponent(article.slug)}`;
      sendSuccess(
        res,
        'Quakemon Blog Engine',
        {
          article,
          articleUrl,
          jsonLd: buildServerArticleJsonLd(article, articleUrl),
        },
        25
      );
    } catch (err) {
      next(err);
    }
  });

  // 5. Alerts Evaluation Endpoint
  app.get('/api/alerts', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const location = resolveWeatherLocationFromQuery(req.query as Record<string, unknown>);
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

      sendSuccess(
        res,
        'Quakemon Alert Engine',
        {
          weatherLocation: location,
          earthquakeAlert,
          weatherAlert,
        },
        25
      );
    } catch (err) {
      next(err);
    }
  });

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      ok: false,
      error: {
        code: 'ENDPOINT_NOT_FOUND',
        message: 'Endpoint API tidak ditemukan. Lihat daftar endpoint di /api atau /?tab=api.',
      },
    });
  });

  // API Error Handler
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    void _next;
    if (err instanceof ApiValidationError) {
      res.status(err.status).json({
        ok: false,
        error: {
          code: err.code,
          message: err.message,
        },
      });
      return;
    }

    const message = err instanceof Error ? err.message : 'Upstream service error';
    console.error('[Quakemon API Error]', message);
    res.status(502).json({
      ok: false,
      error: {
        code: 'UPSTREAM_ERROR',
        message: 'Gagal mengambil data dari layanan sumber (BMKG / Open-Meteo). Silakan coba lagi.',
      },
    });
  });

  // Frontend middleware / static serving
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Quakemon server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start Quakemon server:', err);
  process.exit(1);
});
