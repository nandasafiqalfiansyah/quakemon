export type ApiCategoryId = 'earthquakes' | 'weather' | 'blog' | 'alerts' | 'system';
export type ApiDocScope = 'all' | 'gempa' | 'cuaca';

export interface ApiParamDoc {
  name: string;
  in: 'query' | 'path';
  type: 'string' | 'number' | 'integer';
  required: boolean;
  defaultValue?: string;
  example?: string;
  enumValues?: string[];
  description: string;
}

export interface ApiEndpointDoc {
  id: string;
  category: ApiCategoryId;
  categoryLabel: string;
  scopes: ('gempa' | 'cuaca')[];
  method: 'GET';
  path: string;
  summary: string;
  description: string;
  source: string;
  cacheTtlSeconds: number;
  parameters: ApiParamDoc[];
  exampleResponse: Record<string, unknown>;
}

export const API_DOC_SCOPES: {
  id: ApiDocScope;
  label: string;
  title: string;
  description: string;
  openApiPath: string;
  shareDocsPath: string;
}[] = [
  {
    id: 'all',
    label: 'Semua API',
    title: 'Dokumentasi REST API Lengkap Quakemon',
    description:
      'Seluruh endpoint Quakemon untuk gempa bumi BMKG, prakiraan cuaca Open-Meteo, blog gempa otomatis, dan peringatan dini.',
    openApiPath: '/api/openapi.json',
    shareDocsPath: '/?tab=api',
  },
  {
    id: 'gempa',
    label: 'API Gempa',
    title: 'Dokumentasi API Gempa Bumi (BMKG) — Quakemon',
    description:
      'Dokumentasi khusus endpoint gempa bumi BMKG TEWS (terbaru, M≥5.0, dirasakan), artikel blog gempa otomatis, dan peringatan gempa.',
    openApiPath: '/api/gempa/openapi.json',
    shareDocsPath: '/?tab=api&doc=gempa',
  },
  {
    id: 'cuaca',
    label: 'API Cuaca',
    title: 'Dokumentasi API Prakiraan Cuaca — Quakemon',
    description:
      'Dokumentasi khusus endpoint prakiraan cuaca real-time, per jam, 5 hari, pencarian kota Indonesia, dan peringatan cuaca ekstrem.',
    openApiPath: '/api/cuaca/openapi.json',
    shareDocsPath: '/?tab=api&doc=cuaca',
  },
];

export const API_CATEGORIES: { id: ApiCategoryId; label: string }[] = [
  { id: 'earthquakes', label: 'Gempa Bumi (BMKG)' },
  { id: 'weather', label: 'Prakiraan Cuaca' },
  { id: 'blog', label: 'Blog & SEO Gempa' },
  { id: 'alerts', label: 'Peringatan Dini' },
  { id: 'system', label: 'Sistem & OpenAPI' },
];

export const API_ENDPOINTS: ApiEndpointDoc[] = [
  {
    id: 'earthquakes-latest',
    category: 'earthquakes',
    categoryLabel: 'Gempa Bumi (BMKG)',
    scopes: ['gempa'],
    method: 'GET',
    path: '/api/earthquakes/latest',
    summary: 'Gempa Bumi Terbaru',
    description:
      'Mengambil data gempa bumi terbaru dari BMKG (autogempa.xml) beserta metadata magnitudo, klasifikasi kedalaman, status potensi tsunami, koordinat peta, dan URL shakemap resmi.',
    source: 'BMKG TEWS (autogempa.xml)',
    cacheTtlSeconds: 25,
    parameters: [],
    exampleResponse: {
      ok: true,
      source: 'BMKG TEWS',
      fetchedAt: '2026-11-29T05:00:00.000Z',
      data: {
        Tanggal: '29 Nov 2026',
        Jam: '11:42:10 WIB',
        DateTime: '2026-11-29T04:42:10+00:00',
        Magnitude: '5.2',
        Kedalaman: '10 km',
        Wilayah: '42 km TimurLaut SARMI-PAPUA',
        Potensi: 'Tidak berpotensi tsunami',
        tsunamiWarning: false,
        magnitudeMeta: { level: 'moderate', label: 'Gempa Sedang', shortLabel: 'Sedang' },
        shakemapUrl: 'https://data.bmkg.go.id/DataMKG/TEWS/20261129114210.mmi.jpg',
        mapsUrl: 'https://www.google.com/maps?q=-1.75,138.95',
      },
    },
  },
  {
    id: 'earthquakes-recent',
    category: 'earthquakes',
    categoryLabel: 'Gempa Bumi (BMKG)',
    scopes: ['gempa'],
    method: 'GET',
    path: '/api/earthquakes/recent',
    summary: 'Daftar Gempa M≥5.0 Terbaru',
    description:
      'Mengembalikan hingga 15 gempa bumi terkini dengan magnitudo ≥ 5.0 dari BMKG. Mendukung filter tingkat magnitudo, pencarian wilayah, dan batas jumlah data.',
    source: 'BMKG TEWS (gempaterkini.json)',
    cacheTtlSeconds: 25,
    parameters: [
      {
        name: 'level',
        in: 'query',
        type: 'string',
        required: false,
        defaultValue: 'all',
        example: 'moderate',
        enumValues: ['all', 'light', 'moderate', 'strong'],
        description: 'Filter klasifikasi magnitudo: all, light (<5.0), moderate (5.0-5.9), strong (≥6.0).',
      },
      {
        name: 'q',
        in: 'query',
        type: 'string',
        required: false,
        example: 'Maluku',
        description: 'Kata kunci pencarian wilayah, tanggal, atau status potensi tsunami.',
      },
      {
        name: 'limit',
        in: 'query',
        type: 'integer',
        required: false,
        defaultValue: '15',
        example: '5',
        description: 'Jumlah maksimal item yang dikembalikan (1 sampai 15).',
      },
    ],
    exampleResponse: {
      ok: true,
      source: 'BMKG TEWS',
      fetchedAt: '2026-11-29T05:00:00.000Z',
      data: {
        total: 15,
        count: 5,
        filters: { level: 'all', q: '', limit: 5 },
        items: [
          {
            Tanggal: '29 Nov 2026',
            Jam: '09:15:22 WIB',
            Magnitude: '5.4',
            Kedalaman: '12 km',
            Wilayah: '110 km BaratLaut HALMAHERABARAT-MALUT',
            Potensi: 'Tidak berpotensi tsunami',
            tsunamiWarning: false,
          },
        ],
      },
    },
  },
  {
    id: 'earthquakes-felt',
    category: 'earthquakes',
    categoryLabel: 'Gempa Bumi (BMKG)',
    scopes: ['gempa'],
    method: 'GET',
    path: '/api/earthquakes/felt',
    summary: 'Daftar Gempa Dirasakan (MMI)',
    description:
      'Mengembalikan hingga 15 kejadian gempa bumi terbaru yang dirasakan masyarakat di Indonesia lengkap dengan laporan skala intensitas MMI.',
    source: 'BMKG TEWS (gempadirasakan.json)',
    cacheTtlSeconds: 25,
    parameters: [
      {
        name: 'level',
        in: 'query',
        type: 'string',
        required: false,
        defaultValue: 'all',
        example: 'light',
        enumValues: ['all', 'light', 'moderate', 'strong'],
        description: 'Filter tingkat magnitudo.',
      },
      {
        name: 'q',
        in: 'query',
        type: 'string',
        required: false,
        example: 'Jawa',
        description: 'Cari nama wilayah atau daerah yang merasakan getaran (MMI).',
      },
      {
        name: 'limit',
        in: 'query',
        type: 'integer',
        required: false,
        defaultValue: '15',
        example: '5',
        description: 'Jumlah maksimal item yang dikembalikan (1 sampai 15).',
      },
    ],
    exampleResponse: {
      ok: true,
      source: 'BMKG TEWS',
      fetchedAt: '2026-11-29T05:00:00.000Z',
      data: {
        total: 15,
        count: 5,
        filters: { level: 'all', q: '', limit: 5 },
        items: [
          {
            Tanggal: '29 Nov 2026',
            Jam: '06:20:05 WIB',
            Magnitude: '4.3',
            Kedalaman: '10 km',
            Wilayah: 'Pusat gempa berada di darat 15 km BaratLaut Garut',
            Dirasakan: 'III Garut, II-III Bandung',
          },
        ],
      },
    },
  },
  {
    id: 'earthquakes-summary',
    category: 'earthquakes',
    categoryLabel: 'Gempa Bumi (BMKG)',
    scopes: ['gempa'],
    method: 'GET',
    path: '/api/earthquakes/summary',
    summary: 'Ringkasan Lengkap Gempa BMKG',
    description:
      'Mengambil sekaligus data gempa terbaru (autogempa), daftar 15 gempa M≥5.0, dan daftar 15 gempa dirasakan dalam satu panggilan API.',
    source: 'BMKG TEWS',
    cacheTtlSeconds: 25,
    parameters: [],
    exampleResponse: {
      ok: true,
      source: 'BMKG TEWS',
      fetchedAt: '2026-11-29T05:00:00.000Z',
      data: {
        counts: { recent: 15, felt: 15 },
        latest: { Magnitude: '5.2', Wilayah: '42 km TimurLaut SARMI-PAPUA' },
        recent: [],
        felt: [],
      },
    },
  },
  {
    id: 'weather-cities',
    category: 'weather',
    categoryLabel: 'Prakiraan Cuaca',
    scopes: ['cuaca'],
    method: 'GET',
    path: '/api/weather/cities',
    summary: 'Daftar & Pencarian Kota Cuaca',
    description:
      'Mengembalikan 7 kota cepat Indonesia (Jakarta, Bandung, Surabaya, Yogyakarta, Denpasar, Medan, Makassar) atau mencari kota secara dinamis melalui Open-Meteo Geocoding jika parameter q diisi.',
    source: 'Open-Meteo Geocoding / Preset Quakemon',
    cacheTtlSeconds: 300,
    parameters: [
      {
        name: 'q',
        in: 'query',
        type: 'string',
        required: false,
        example: 'Semarang',
        description: 'Opsional. Nama kota yang dicari (minimal 2 karakter). Jika kosong, mengembalikan daftar kota preset.',
      },
    ],
    exampleResponse: {
      ok: true,
      source: 'Open-Meteo Geocoding',
      fetchedAt: '2026-11-29T05:00:00.000Z',
      data: {
        mode: 'search',
        count: 1,
        cities: [
          {
            slug: 'semarang',
            name: 'Semarang',
            admin1: 'Jawa Tengah',
            country: 'Indonesia',
            latitude: -6.9932,
            longitude: 110.4203,
          },
        ],
      },
    },
  },
  {
    id: 'weather-forecast',
    category: 'weather',
    categoryLabel: 'Prakiraan Cuaca',
    scopes: ['cuaca'],
    method: 'GET',
    path: '/api/weather/forecast',
    summary: 'Prakiraan Cuaca Real-Time, 12 Jam & 5 Hari',
    description:
      'Mengembalikan kondisi cuaca saat ini (suhu, terasa seperti, kelembapan, angin, curah hujan, tekanan udara), prakiraan 12 jam ke depan, ramalan 5 hari, dan evaluasi peringatan cuaca ekstrem.',
    source: 'Open-Meteo Forecast API',
    cacheTtlSeconds: 120,
    parameters: [
      {
        name: 'city',
        in: 'query',
        type: 'string',
        required: false,
        defaultValue: 'jakarta',
        example: 'bandung',
        enumValues: [
          'jakarta',
          'bandung',
          'surabaya',
          'yogyakarta',
          'denpasar',
          'medan',
          'makassar',
        ],
        description: 'Nama atau slug kota preset Indonesia. Diabaikan jika lat & lon diberikan.',
      },
      {
        name: 'lat',
        in: 'query',
        type: 'number',
        required: false,
        example: '-6.9175',
        description: 'Lintang lokasi (-90 sampai 90). Harus berpasangan dengan lon.',
      },
      {
        name: 'lon',
        in: 'query',
        type: 'number',
        required: false,
        example: '107.6191',
        description: 'Bujur lokasi (-180 sampai 180). Harus berpasangan dengan lat.',
      },
      {
        name: 'name',
        in: 'query',
        type: 'string',
        required: false,
        example: 'Lembang',
        description: 'Label nama lokasi opsional saat menggunakan parameter lat & lon.',
      },
    ],
    exampleResponse: {
      ok: true,
      source: 'Open-Meteo',
      fetchedAt: '2026-11-29T05:00:00.000Z',
      data: {
        location: { name: 'Bandung', admin1: 'Jawa Barat', latitude: -6.9175, longitude: 107.6191 },
        timezoneAbbreviation: 'WIB',
        current: {
          temperature: 26,
          apparentTemperature: 28,
          humidity: 72,
          windSpeed: 9,
          windCompass: 'Barat Daya',
          conditionLabel: 'Berawan Sebagian',
          icon: 'partly-cloudy',
        },
        hourly: [],
        daily: [],
        alert: null,
      },
    },
  },
  {
    id: 'blog-articles',
    category: 'blog',
    categoryLabel: 'Blog & SEO Gempa',
    scopes: ['gempa'],
    method: 'GET',
    path: '/api/blog/articles',
    summary: 'Daftar Artikel Berita Gempa Otomatis',
    description:
      'Menghasilkan artikel info gempa terstruktur secara otomatis dari feed BMKG lengkap dengan ringkasan kedalaman, imbauan keselamatan, FAQ, dan kata kunci SEO.',
    source: 'Quakemon Blog Engine (Data BMKG)',
    cacheTtlSeconds: 25,
    parameters: [
      {
        name: 'category',
        in: 'query',
        type: 'string',
        required: false,
        example: 'Gempa Dirasakan',
        enumValues: ['Gempa Terkini', 'Gempa M≥5.0', 'Gempa Dirasakan'],
        description: 'Filter berdasarkan kategori artikel.',
      },
      {
        name: 'q',
        in: 'query',
        type: 'string',
        required: false,
        example: 'Papua',
        description: 'Pencarian judul, wilayah, atau kata kunci artikel.',
      },
      {
        name: 'limit',
        in: 'query',
        type: 'integer',
        required: false,
        defaultValue: '30',
        example: '10',
        description: 'Batas jumlah artikel (1 sampai 50).',
      },
    ],
    exampleResponse: {
      ok: true,
      source: 'Quakemon Blog Engine',
      fetchedAt: '2026-11-29T05:00:00.000Z',
      data: {
        total: 25,
        count: 10,
        items: [
          {
            slug: 'gempa-m-5-2-sarmi-papua-2026-11-29-0442',
            category: 'Gempa Terkini',
            title: 'Gempa Bumi M 5.2 Guncang Sarmi, Papua, Tidak Berpotensi Tsunami',
            magnitude: '5.2',
            depth: '10 km',
            depthCategory: 'Gempa Dangkal',
          },
        ],
      },
    },
  },
  {
    id: 'blog-article-detail',
    category: 'blog',
    categoryLabel: 'Blog & SEO Gempa',
    scopes: ['gempa'],
    method: 'GET',
    path: '/api/blog/articles/{slug}',
    summary: 'Detail Artikel & Schema.org JSON-LD',
    description:
      'Mengembalikan satu artikel lengkap berdasarkan slug beserta blok Schema.org NewsArticle + FAQPage JSON-LD siap pakai untuk integrasi CMS atau SEO.',
    source: 'Quakemon Blog Engine',
    cacheTtlSeconds: 25,
    parameters: [
      {
        name: 'slug',
        in: 'path',
        type: 'string',
        required: true,
        example: 'gempa-m-5-2-sarmi-papua-2026-11-29-0442',
        description: 'Slug artikel yang didapat dari endpoint /api/blog/articles.',
      },
    ],
    exampleResponse: {
      ok: true,
      source: 'Quakemon Blog Engine',
      fetchedAt: '2026-11-29T05:00:00.000Z',
      data: {
        article: {
          slug: 'gempa-m-5-2-sarmi-papua-2026-11-29-0442',
          title: 'Gempa Bumi M 5.2 Guncang Sarmi, Papua, Tidak Berpotensi Tsunami',
          safetyTips: ['Tetap tenang...'],
          faqs: [],
        },
        jsonLd: {
          '@context': 'https://schema.org',
          '@graph': [],
        },
      },
    },
  },
  {
    id: 'alerts-evaluate',
    category: 'alerts',
    categoryLabel: 'Peringatan Dini',
    scopes: ['gempa', 'cuaca'],
    method: 'GET',
    path: '/api/alerts',
    summary: 'Evaluasi Peringatan Gempa & Cuaca Aktif',
    description:
      'Mengevaluasi peringatan dini terbaru untuk gempa bumi (gempa dirasakan / M≥5.0 / potensi tsunami) serta peringatan cuaca ekstrem (badai petir, hujan lebat, peluang hujan ≥70%) untuk kota tertentu.',
    source: 'BMKG TEWS & Open-Meteo',
    cacheTtlSeconds: 25,
    parameters: [
      {
        name: 'city',
        in: 'query',
        type: 'string',
        required: false,
        defaultValue: 'jakarta',
        example: 'surabaya',
        description: 'Kota preset untuk evaluasi peringatan cuaca.',
      },
      {
        name: 'lat',
        in: 'query',
        type: 'number',
        required: false,
        description: 'Opsional lintang lokasi kustom (-90 sampai 90).',
      },
      {
        name: 'lon',
        in: 'query',
        type: 'number',
        required: false,
        description: 'Opsional bujur lokasi kustom (-180 sampai 180).',
      },
    ],
    exampleResponse: {
      ok: true,
      source: 'Quakemon Alert Engine',
      fetchedAt: '2026-11-29T05:00:00.000Z',
      data: {
        earthquakeAlert: {
          type: 'felt-quake',
          title: 'Gempa Dirasakan · M 4.3',
          body: 'Pusat gempa berada di darat 15 km BaratLaut Garut (III Garut)',
        },
        weatherAlert: null,
      },
    },
  },
  {
    id: 'system-health',
    category: 'system',
    categoryLabel: 'Sistem & OpenAPI',
    scopes: ['gempa', 'cuaca'],
    method: 'GET',
    path: '/api/health',
    summary: 'Status Kesehatan Server API',
    description: 'Memeriksa status aktif layanan server Express API beserta waktu aktif (uptime).',
    source: 'Quakemon Server',
    cacheTtlSeconds: 0,
    parameters: [],
    exampleResponse: {
      ok: true,
      status: 'healthy',
      uptimeSeconds: 124,
      timestamp: '2026-11-29T05:00:00.000Z',
    },
  },
  {
    id: 'system-openapi',
    category: 'system',
    categoryLabel: 'Sistem & OpenAPI',
    scopes: ['gempa', 'cuaca'],
    method: 'GET',
    path: '/api/openapi.json',
    summary: 'Spesifikasi OpenAPI 3.0.3 (JSON)',
    description:
      'Mengunduh dokumen spesifikasi OpenAPI 3.0.3 lengkap (atau terpisah di /api/gempa/openapi.json dan /api/cuaca/openapi.json) untuk diimpor ke Postman, Insomnia, Swagger UI, atau generator SDK.',
    source: 'Quakemon API Spec',
    cacheTtlSeconds: 0,
    parameters: [],
    exampleResponse: {
      openapi: '3.0.3',
      info: {
        title: 'Quakemon Public API',
        version: '1.0.0',
      },
    },
  },
];

export function getEndpointsByScope(scope: ApiDocScope): ApiEndpointDoc[] {
  if (scope === 'all') return API_ENDPOINTS;
  return API_ENDPOINTS.filter((ep) => ep.scopes.includes(scope));
}

export function buildOpenApiSpec(serverOrigin: string, scope: ApiDocScope = 'all') {
  const paths: Record<string, Record<string, unknown>> = {};
  const scopedEndpoints = getEndpointsByScope(scope);
  const scopeMeta = API_DOC_SCOPES.find((s) => s.id === scope) || API_DOC_SCOPES[0];
  const usedTags = new Set<string>();

  for (const endpoint of scopedEndpoints) {
    if (endpoint.path === '/api/openapi.json') continue;
    usedTags.add(endpoint.categoryLabel);
    paths[endpoint.path] = {
      get: {
        tags: [endpoint.categoryLabel],
        operationId: endpoint.id,
        summary: endpoint.summary,
        description: endpoint.description,
        parameters: endpoint.parameters.map((param) => ({
          name: param.name,
          in: param.in,
          required: param.required,
          description: param.description,
          schema: {
            type: param.type,
            ...(param.defaultValue !== undefined ? { default: param.defaultValue } : {}),
            ...(param.enumValues ? { enum: param.enumValues } : {}),
          },
          ...(param.example !== undefined ? { example: param.example } : {}),
        })),
        responses: {
          '200': {
            description: 'Respons sukses dalam format JSON standar Quakemon.',
            content: {
              'application/json': {
                example: endpoint.exampleResponse,
              },
            },
          },
          '400': {
            description: 'Parameter query tidak valid.',
          },
          '404': {
            description: 'Resource tidak ditemukan.',
          },
          '502': {
            description: 'Gagal menghubungi layanan upstream BMKG atau Open-Meteo.',
          },
        },
      },
    };
  }

  return {
    openapi: '3.0.3',
    info: {
      title: scope === 'all' ? 'Quakemon Public API' : scopeMeta.title,
      version: '1.0.0',
      description: scopeMeta.description,
    },
    servers: [
      {
        url: serverOrigin,
        description: 'Server aktif Quakemon',
      },
    ],
    tags: API_CATEGORIES.filter((c) => usedTags.has(c.label)).map((c) => ({ name: c.label })),
    paths,
  };
}
