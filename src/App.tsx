import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  RefreshCw,
  WifiOff,
  Moon,
  Sun,
  Clock,
  ExternalLink,
  Globe,
  Code2,
} from 'lucide-react';
import {
  EarthquakeData,
  RecentEarthquake,
  RecentEarthquakeData,
  parseXMLData,
} from './types/earthquake';
import { LatestQuakeSkeleton, LatestQuakeView } from './components/LatestQuakeView';
import { QuakeListView } from './components/QuakeListView';
import { WeatherView } from './components/WeatherView';
import { BlogView } from './components/BlogView';
import { ApiDocsView } from './components/ApiDocsView';
import { API_DOC_SCOPES, ApiDocScope } from './data/apiDocsCatalog';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  NotificationControl,
  NotificationToastStack,
} from './components/NotificationCenter';
import { generateBmkgBlogArticles } from './utils/seoBlog';
import {
  applySeoMeta,
  buildArticleJsonLd,
  buildBlogIndexJsonLd,
  buildWebAppJsonLd,
} from './utils/seoMeta';
import {
  AppToast,
  BrowserNotifPermission,
  NotificationPrefs,
  dispatchSystemNotification,
  evaluateWeatherAlert,
  getBrowserPermission,
  loadNotificationPrefs,
  requestBrowserPermission,
  saveNotificationPrefs,
} from './utils/notifications';
import {
  PRESET_CITIES,
  WeatherData,
  WeatherLocation,
  fetchWeatherForecast,
  getWmoInfo,
} from './types/weather';

type TabKey = 'latest' | 'recent' | 'felt' | 'weather' | 'blog' | 'api';

function App() {
  const [latestEarthquake, setLatestEarthquake] = useState<EarthquakeData | null>(null);
  const [recentEarthquakes, setRecentEarthquakes] = useState<RecentEarthquake[]>([]);
  const [feltEarthquakes, setFeltEarthquakes] = useState<RecentEarthquake[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [selectedArticleSlug, setSelectedArticleSlug] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('artikel');
    } catch {
      return null;
    }
  });
  const [apiDocScope, setApiDocScope] = useState<ApiDocScope>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const docParam = params.get('doc');
      if (docParam === 'gempa' || docParam === 'cuaca') {
        return docParam;
      }
    } catch {
      // Ignore invalid URL
    }
    return 'all';
  });
  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('artikel')) return 'blog';
      const tabParam = params.get('tab');
      if (
        tabParam === 'latest' ||
        tabParam === 'recent' ||
        tabParam === 'felt' ||
        tabParam === 'weather' ||
        tabParam === 'blog' ||
        tabParam === 'api'
      ) {
        return tabParam;
      }
      if (params.get('doc') === 'gempa' || params.get('doc') === 'cuaca') {
        return 'api';
      }
    } catch {
      // Ignore invalid URL
    }
    return 'latest';
  });
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('darkMode');
      if (saved !== null) return JSON.parse(saved) as boolean;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });
  const [blogDarkMode, setBlogDarkMode] = useState(false);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [hasNewData, setHasNewData] = useState(false);
  const [weatherRefreshSignal, setWeatherRefreshSignal] = useState(0);
  const [weatherUpdatedAt, setWeatherUpdatedAt] = useState<Date | null>(null);
  const [latestWeather, setLatestWeather] = useState<WeatherData | null>(null);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() => loadNotificationPrefs());
  const [notifPermission, setNotifPermission] = useState<BrowserNotifPermission>(() =>
    getBrowserPermission()
  );
  const [toasts, setToasts] = useState<AppToast[]>([]);

  const lastDataHashRef = useRef<string>('');
  const lastFeltDateTimeRef = useRef<string>('');
  const lastWeatherAlertKeyRef = useRef<string>('');
  const notifPrefsRef = useRef<NotificationPrefs>(notifPrefs);
  const hasLoadedOnceRef = useRef<boolean>(false);

  useEffect(() => {
    notifPrefsRef.current = notifPrefs;
    saveNotificationPrefs(notifPrefs);
  }, [notifPrefs]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushAlert = useCallback(
    (category: 'quake' | 'weather', title: string, body: string, tag?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const timeLabel = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setToasts((prev) => [{ id, category, title, body, timeLabel }, ...prev].slice(0, 3));
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 7000);

      void dispatchSystemNotification(title, body, tag);
    },
    []
  );

  const isEffectiveDark = activeTab === 'blog' ? blogDarkMode : darkMode;

  useEffect(() => {
    if (isEffectiveDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isEffectiveDark]);

  useEffect(() => {
    try {
      localStorage.setItem('darkMode', JSON.stringify(darkMode));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [darkMode]);

  const generateDataHash = (
    latest: EarthquakeData | null,
    recent: RecentEarthquake[],
    felt: RecentEarthquake[]
  ) => {
    return JSON.stringify({
      latest: latest?.DateTime || '',
      recent: recent.map((e) => e.DateTime).join(','),
      felt: felt.map((e) => e.DateTime).join(','),
    });
  };

  const fetchAllEarthquakeData = useCallback(async (silent = false) => {
    try {
      if (!silent) {
        if (!hasLoadedOnceRef.current) {
          setLoading(true);
        } else {
          setIsRefreshing(true);
        }
        setError(null);
      }

      const [latestResult, recentResult, feltResult] = await Promise.allSettled([
        fetch('https://data.bmkg.go.id/DataMKG/TEWS/autogempa.xml', {
          method: 'GET',
          headers: { Accept: 'application/xml, text/xml' },
          cache: 'no-cache',
        }).then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return parseXMLData(await res.text());
        }),
        fetch('https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json', {
          cache: 'no-cache',
        }).then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data: RecentEarthquakeData = await res.json();
          return data.Infogempa?.gempa?.slice(0, 15) || [];
        }),
        fetch('https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json', {
          cache: 'no-cache',
        }).then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data: RecentEarthquakeData = await res.json();
          return data.Infogempa?.gempa?.slice(0, 15) || [];
        }),
      ]);

      if (latestResult.status === 'rejected') {
        throw latestResult.reason;
      }

      const parsedLatest = latestResult.value;
      const newRecent = recentResult.status === 'fulfilled' ? recentResult.value : [];
      const newFelt = feltResult.status === 'fulfilled' ? feltResult.value : [];

      const newHash = generateDataHash(parsedLatest, newRecent, newFelt);
      const newestFelt = newFelt[0];

      if (lastDataHashRef.current && newHash !== lastDataHashRef.current && silent) {
        setHasNewData(true);

        if (notifPrefsRef.current.feltQuake) {
          if (
            newestFelt &&
            lastFeltDateTimeRef.current &&
            newestFelt.DateTime !== lastFeltDateTimeRef.current
          ) {
            pushAlert(
              'quake',
              `Gempa Dirasakan · M ${newestFelt.Magnitude}`,
              `${newestFelt.Wilayah}${newestFelt.Dirasakan ? ` (${newestFelt.Dirasakan})` : ''}`,
              `felt-${newestFelt.DateTime}`
            );
          } else if (parsedLatest && parseFloat(parsedLatest.Magnitude) >= 5.0) {
            pushAlert(
              'quake',
              `Gempa Terbaru · M ${parsedLatest.Magnitude}`,
              `${parsedLatest.Wilayah} · ${parsedLatest.Potensi}`,
              `latest-${parsedLatest.DateTime}`
            );
          }
        }
      }

      if (newestFelt?.DateTime) {
        lastFeltDateTimeRef.current = newestFelt.DateTime;
      }

      if (parsedLatest) {
        setLatestEarthquake(parsedLatest);
      }
      if (recentResult.status === 'fulfilled') {
        setRecentEarthquakes(newRecent);
      }
      if (feltResult.status === 'fulfilled') {
        setFeltEarthquakes(newFelt);
      }

      lastDataHashRef.current = newHash;
      hasLoadedOnceRef.current = true;
      setLastUpdated(new Date());

      if (!silent) {
        setHasNewData(false);
      }
    } catch (err) {
      console.error('Error fetching earthquake data:', err);
      if (!silent) {
        setError('Gagal mengambil data dari BMKG. Periksa koneksi Anda lalu coba lagi.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [pushAlert]);

  useEffect(() => {
    fetchAllEarthquakeData(false);
  }, [fetchAllEarthquakeData]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (autoUpdate) {
      interval = setInterval(() => {
        fetchAllEarthquakeData(true);
      }, 30000);
    }

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      if (interval) clearInterval(interval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [autoUpdate, fetchAllEarthquakeData]);

  const blogArticles = useMemo(
    () => generateBmkgBlogArticles(latestEarthquake, recentEarthquakes, feltEarthquakes),
    [latestEarthquake, recentEarthquakes, feltEarthquakes]
  );

  const syncUrlParams = useCallback(
    (tab: TabKey, slug: string | null, docScope: ApiDocScope = 'all') => {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('artikel');
        url.searchParams.delete('tab');
        url.searchParams.delete('doc');
        if (tab === 'blog' && slug) {
          url.searchParams.set('artikel', slug);
        } else if (tab === 'api') {
          url.searchParams.set('tab', 'api');
          if (docScope !== 'all') {
            url.searchParams.set('doc', docScope);
          }
        } else if (tab !== 'latest') {
          url.searchParams.set('tab', tab);
        }
        window.history.pushState({}, '', `${url.pathname}${url.search}`);
      } catch {
        // Ignore history API errors in restricted environments
      }
    },
    []
  );

  const handleTabChange = useCallback(
    (tab: TabKey) => {
      setActiveTab(tab);
      if (tab === 'api') {
        setSelectedArticleSlug(null);
        syncUrlParams('api', null, apiDocScope);
      } else {
        setSelectedArticleSlug(null);
        syncUrlParams(tab, null);
      }
    },
    [apiDocScope, syncUrlParams]
  );

  const handleChangeDocScope = useCallback(
    (scope: ApiDocScope) => {
      setActiveTab('api');
      setApiDocScope(scope);
      syncUrlParams('api', null, scope);
    },
    [syncUrlParams]
  );

  const handleSelectArticle = useCallback(
    (slug: string | null) => {
      setActiveTab('blog');
      setSelectedArticleSlug(slug);
      syncUrlParams('blog', slug);
    },
    [syncUrlParams]
  );

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const slug = params.get('artikel');
      if (slug) {
        setActiveTab('blog');
        setSelectedArticleSlug(slug);
        return;
      }
      const docParam = params.get('doc');
      const nextDocScope: ApiDocScope =
        docParam === 'gempa' || docParam === 'cuaca' ? docParam : 'all';
      setApiDocScope(nextDocScope);

      const tabParam = params.get('tab');
      setSelectedArticleSlug(null);
      if (
        tabParam === 'latest' ||
        tabParam === 'recent' ||
        tabParam === 'felt' ||
        tabParam === 'weather' ||
        tabParam === 'blog' ||
        tabParam === 'api'
      ) {
        setActiveTab(tabParam);
      } else if (docParam === 'gempa' || docParam === 'cuaca') {
        setActiveTab('api');
      } else {
        setActiveTab('latest');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Dynamically update page title, meta tags, OpenGraph, and Schema.org JSON-LD for SEO
  useEffect(() => {
    const baseUrl = `${window.location.origin}${window.location.pathname}`;

    if (activeTab === 'blog') {
      const activeArticle = selectedArticleSlug
        ? blogArticles.find((a) => a.slug === selectedArticleSlug)
        : null;

      if (activeArticle) {
        const articleUrl = `${baseUrl}?artikel=${encodeURIComponent(activeArticle.slug)}`;
        applySeoMeta({
          title: activeArticle.seoTitle,
          description: activeArticle.metaDescription,
          keywords: activeArticle.keywords.join(', '),
          ogType: 'article',
          imageUrl: activeArticle.shakemapUrl,
          canonicalUrl: articleUrl,
          jsonLd: buildArticleJsonLd(activeArticle, articleUrl),
        });
        return;
      }

      const blogUrl = `${baseUrl}?tab=blog`;
      applySeoMeta({
        title: 'Blog Info Gempa BMKG Terbaru | Quakemon',
        description:
          'Kumpulan artikel dan ringkasan gempa bumi Indonesia yang dibuat otomatis dari data resmi BMKG lengkap dengan parameter dan imbauan keselamatan.',
        keywords:
          'blog gempa bmkg, berita gempa hari ini, info gempa terkini, analisis gempa indonesia, quakemon',
        ogType: 'website',
        canonicalUrl: blogUrl,
        jsonLd: buildBlogIndexJsonLd(blogArticles, blogUrl),
      });
      return;
    }

    if (activeTab === 'weather') {
      const weatherUrl = `${baseUrl}?tab=weather`;
      applySeoMeta({
        title: 'Prakiraan Cuaca Indonesia Real-Time | Quakemon',
        description:
          'Cek suhu saat ini, kelembapan, kecepatan angin, prakiraan 12 jam, dan ramalan cuaca 5 hari untuk berbagai kota di Indonesia.',
        keywords: 'prakiraan cuaca indonesia, cuaca hari ini, suhu kota indonesia, quakemon',
        ogType: 'website',
        canonicalUrl: weatherUrl,
        jsonLd: buildWebAppJsonLd(weatherUrl),
      });
      return;
    }

    if (activeTab === 'recent') {
      const recentUrl = `${baseUrl}?tab=recent`;
      applySeoMeta({
        title: '15 Gempa M≥5.0 Terbaru Indonesia – Data BMKG | Quakemon',
        description:
          'Daftar 15 kejadian gempa bumi berkekuatan magnitudo 5.0 atau lebih di Indonesia langsung dari jaringan resmi BMKG.',
        keywords: 'gempa m 5.0, gempa kuat indonesia, info gempa bmkg, quakemon',
        ogType: 'website',
        canonicalUrl: recentUrl,
        jsonLd: buildWebAppJsonLd(recentUrl),
      });
      return;
    }

    if (activeTab === 'felt') {
      const feltUrl = `${baseUrl}?tab=felt`;
      applySeoMeta({
        title: '15 Gempa Dirasakan Terbaru – Laporan BMKG | Quakemon',
        description:
          'Daftar 15 gempa bumi terbaru yang dirasakan masyarakat di Indonesia lengkap dengan skala intensitas MMI dari BMKG.',
        keywords: 'gempa dirasakan hari ini, skala mmi bmkg, info gempa terkini, quakemon',
        ogType: 'website',
        canonicalUrl: feltUrl,
        jsonLd: buildWebAppJsonLd(feltUrl),
      });
      return;
    }

    if (activeTab === 'api') {
      const scopeMeta =
        API_DOC_SCOPES.find((s) => s.id === apiDocScope) || API_DOC_SCOPES[0];
      const apiUrl = `${window.location.origin}${scopeMeta.shareDocsPath}`;
      applySeoMeta({
        title: `${scopeMeta.title} | Quakemon`,
        description: scopeMeta.description,
        keywords: 'api gempa bmkg, api cuaca indonesia, openapi quakemon, rest api bmkg',
        ogType: 'website',
        canonicalUrl: apiUrl,
        jsonLd: buildWebAppJsonLd(apiUrl),
      });
      return;
    }

    applySeoMeta({
      title: 'Quakemon – Monitor Gempa BMKG, Cuaca & Blog Gempa Indonesia',
      description:
        'Pantau gempa bumi Indonesia real-time dari data resmi BMKG, cek prakiraan cuaca kota, dan baca artikel info gempa terbaru otomatis di Quakemon.',
      keywords:
        'gempa bumi hari ini, info gempa BMKG, gempa terkini Indonesia, prakiraan cuaca, blog gempa, Quakemon',
      ogType: 'website',
      canonicalUrl: baseUrl,
      jsonLd: buildWebAppJsonLd(baseUrl),
    });
  }, [activeTab, selectedArticleSlug, blogArticles, apiDocScope]);

  const navItems: { id: TabKey; label: string }[] = [
    { id: 'latest', label: 'Terbaru' },
    { id: 'recent', label: 'M≥5.0' },
    { id: 'felt', label: 'Dirasakan' },
    { id: 'weather', label: 'Cuaca' },
    { id: 'blog', label: 'Blog' },
    { id: 'api', label: 'API' },
  ];

  const handleRefresh = () => {
    if (activeTab === 'weather') {
      setWeatherRefreshSignal((n) => n + 1);
    } else {
      fetchAllEarthquakeData(false);
    }
  };

  const handleWeatherUpdated = useCallback((date: Date) => {
    setWeatherUpdatedAt(date);
  }, []);

  const handleWeatherLoaded = useCallback(
    (data: WeatherData) => {
      setLatestWeather(data);
      if (!notifPrefsRef.current.weather) return;
      const alert = evaluateWeatherAlert(data);
      if (alert && alert.key !== lastWeatherAlertKeyRef.current) {
        lastWeatherAlertKeyRef.current = alert.key;
        pushAlert('weather', alert.title, alert.body, alert.key);
      }
    },
    [pushAlert]
  );

  // Quiet background weather check every 10 minutes when weather alerts are enabled
  useEffect(() => {
    if (!notifPrefs.weather) return;

    const getSavedLocation = (): WeatherLocation => {
      try {
        const saved = localStorage.getItem('quakemon_weather_location');
        if (saved) {
          const parsed = JSON.parse(saved) as WeatherLocation;
          if (typeof parsed.latitude === 'number' && typeof parsed.longitude === 'number') {
            return parsed;
          }
        }
      } catch {
        // Fallback to Jakarta
      }
      return PRESET_CITIES[0];
    };

    const pollWeather = async () => {
      try {
        const data = await fetchWeatherForecast(getSavedLocation());
        setLatestWeather(data);
        const alert = evaluateWeatherAlert(data);
        if (alert && alert.key !== lastWeatherAlertKeyRef.current) {
          lastWeatherAlertKeyRef.current = alert.key;
          pushAlert('weather', alert.title, alert.body, alert.key);
        }
      } catch {
        // Ignore silent background weather errors
      }
    };

    const interval = setInterval(pollWeather, 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, [notifPrefs.weather, pushAlert]);

  const handleRequestNotifPermission = useCallback(async () => {
    const result = await requestBrowserPermission();
    setNotifPermission(result);
  }, []);

  const handleTestQuakeNotification = useCallback(() => {
    const sample = feltEarthquakes[0];
    if (sample) {
      pushAlert(
        'quake',
        `Gempa Dirasakan · M ${sample.Magnitude}`,
        `${sample.Wilayah}${sample.Dirasakan ? ` · Dirasakan: ${sample.Dirasakan}` : ''}`,
        'test-quake'
      );
      return;
    }
    if (latestEarthquake) {
      pushAlert(
        'quake',
        `Gempa Terbaru · M ${latestEarthquake.Magnitude}`,
        `${latestEarthquake.Wilayah} (${latestEarthquake.Kedalaman})`,
        'test-quake'
      );
      return;
    }
    pushAlert(
      'quake',
      'Notifikasi Gempa Aktif',
      'Anda akan menerima peringatan saat BMKG melaporkan gempa dirasakan terbaru.',
      'test-quake'
    );
  }, [feltEarthquakes, latestEarthquake, pushAlert]);

  const handleTestWeatherNotification = useCallback(async () => {
    let weatherSample = latestWeather;
    if (!weatherSample) {
      try {
        const saved = localStorage.getItem('quakemon_weather_location');
        const loc: WeatherLocation = saved ? JSON.parse(saved) : PRESET_CITIES[0];
        weatherSample = await fetchWeatherForecast(loc);
        setLatestWeather(weatherSample);
      } catch {
        // Fallback below
      }
    }

    if (weatherSample) {
      const alert = evaluateWeatherAlert(weatherSample);
      if (alert) {
        pushAlert('weather', alert.title, alert.body, 'test-weather');
        return;
      }
      const info = getWmoInfo(weatherSample.current.weatherCode);
      pushAlert(
        'weather',
        `Info Cuaca · ${weatherSample.location.name}`,
        `Saat ini ${info.label}, suhu ${weatherSample.current.temperature}°C, kelembapan ${weatherSample.current.humidity}%.`,
        'test-weather'
      );
      return;
    }

    pushAlert(
      'weather',
      'Notifikasi Cuaca Aktif',
      'Anda akan diberi tahu saat ada hujan lebat, badai petir, atau peluang hujan tinggi.',
      'test-weather'
    );
  }, [latestWeather, pushAlert]);

  const activeUpdatedDate = activeTab === 'weather' ? weatherUpdatedAt : lastUpdated;
  const formattedUpdatedTime = activeUpdatedDate
    ? activeUpdatedDate.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  const containerClass = 'max-w-5xl mx-auto px-4 sm:px-6 lg:px-8';

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200">
      {/* Clean 3-Zone Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
        <div className={`${containerClass} h-14 flex items-center justify-between gap-3 sm:gap-6`}>
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => handleTabChange('latest')}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100 rounded"
          >
            Quakemon
          </button>

          {/* Zone 2: Balanced single-line navigation (tablet/desktop md+) */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-1 lg:gap-2 h-full"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative h-full px-2.5 lg:px-3.5 inline-flex items-center text-[13px] lg:text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none ${
                    active
                      ? 'text-slate-950 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="absolute inset-x-2.5 bottom-0 h-0.5 rounded-t bg-slate-900 dark:bg-slate-100" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Compact utility & primary refresh action */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <NotificationControl
              compact
              prefs={notifPrefs}
              permission={notifPermission}
              onUpdatePrefs={setNotifPrefs}
              onRequestPermission={handleRequestNotifPermission}
              onTestQuake={handleTestQuakeNotification}
              onTestWeather={handleTestWeatherNotification}
            />

            <button
              type="button"
              onClick={() => {
                if (activeTab === 'blog') {
                  setBlogDarkMode((prev) => !prev);
                } else {
                  setDarkMode((prev) => !prev);
                }
              }}
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/80 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100"
              aria-label={isEffectiveDark ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}
              title={isEffectiveDark ? 'Mode Terang' : 'Mode Gelap'}
            >
              {isEffectiveDark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={activeTab !== 'weather' && (loading || isRefreshing)}
              className="ml-0.5 inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  activeTab !== 'weather' && (loading || isRefreshing) ? 'animate-spin' : ''
                }`}
              />
              <span>Perbarui</span>
            </button>
          </div>
        </div>

        {/* Mobile Single-Line Scrollable Underline Nav */}
        <nav
          aria-label="Navigasi tampilan"
          className="md:hidden border-t border-slate-100 dark:border-slate-800/80"
        >
          <div
            className={`${containerClass} flex items-center justify-between gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative h-10 px-2 inline-flex items-center justify-center text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none ${
                    active
                      ? 'text-slate-950 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="absolute inset-x-1.5 bottom-0 h-0.5 rounded-t bg-slate-900 dark:bg-slate-100" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className={`flex-1 w-full min-w-0 ${containerClass} py-5 sm:py-8`}>

        {/* Quiet Context & Preference Strip */}
        <div className="mb-5 sm:mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {activeTab === 'weather'
                ? 'Prakiraan Cuaca · Open-Meteo'
                : activeTab === 'blog'
                  ? 'Blog Otomatis · Data BMKG'
                  : activeTab === 'api'
                    ? 'REST API · OpenAPI 3.0 · v1.0.0'
                    : 'Data BMKG'}
            </span>
            {activeTab !== 'api' && formattedUpdatedTime && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Diperbarui {formattedUpdatedTime} WIB
                </span>
              </>
            )}
            {!isOnline && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Offline</span>
                </span>
              </>
            )}
            {hasNewData && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setHasNewData(false)}
                  className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-4"
                >
                  Pembaruan terbaru masuk
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <button
              type="button"
              onClick={() => setAutoUpdate((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap ${
                autoUpdate
                  ? 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                  : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
              }`}
              aria-pressed={autoUpdate}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Auto 30d: {autoUpdate ? 'Aktif' : 'Mati'}</span>
            </button>

            <PWAInstallButton withLeadingDivider />
          </div>
        </div>

        {/* Active View Content */}
        {activeTab === 'api' ? (
          <ApiDocsView docScope={apiDocScope} onChangeDocScope={handleChangeDocScope} />
        ) : activeTab === 'weather' ? (
          <WeatherView
            refreshSignal={weatherRefreshSignal}
            onUpdated={handleWeatherUpdated}
            onWeatherLoaded={handleWeatherLoaded}
          />
        ) : error && !latestEarthquake ? (
          <section
            aria-label="Kesalahan Koneksi"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-16 text-center max-w-lg mx-auto my-8"
          >
            <WifiOff className="h-8 w-8 text-red-600 dark:text-red-400 mx-auto mb-4" />
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              Koneksi Bermasalah
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{error}</p>
            <button
              type="button"
              onClick={() => fetchAllEarthquakeData(false)}
              className="mt-6 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Coba Lagi</span>
            </button>
          </section>
        ) : loading && !latestEarthquake ? (
          <LatestQuakeSkeleton />
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="mb-6 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg flex items-center justify-between gap-4"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => fetchAllEarthquakeData(false)}
                  className="underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  Coba lagi
                </button>
              </div>
            )}

            {activeTab === 'latest' && latestEarthquake && (
              <LatestQuakeView earthquake={latestEarthquake} />
            )}

            {activeTab === 'recent' && (
              <QuakeListView
                key="recent"
                title="Gempa M≥5.0"
                description="15 kejadian terakhir dengan magnitudo 5.0 atau lebih yang tercatat BMKG."
                earthquakes={recentEarthquakes}
                includeLightFilter={false}
                emptyMessage="Data gempa M≥5.0 belum tersedia saat ini."
              />
            )}

            {activeTab === 'felt' && (
              <QuakeListView
                key="felt"
                title="Gempa Dirasakan"
                description="15 kejadian terakhir yang dilaporkan dirasakan oleh masyarakat."
                earthquakes={feltEarthquakes}
                showDirasakan
                includeLightFilter
                emptyMessage="Data gempa dirasakan belum tersedia saat ini."
              />
            )}

            {activeTab === 'blog' && (
              <BlogView
                articles={blogArticles}
                selectedSlug={selectedArticleSlug}
                onSelectArticle={handleSelectArticle}
                loading={loading}
              />
            )}
          </>
        )}

        {/* Compact Magnitude Reference Strip (only on earthquake monitor tabs) */}
        {activeTab !== 'weather' && activeTab !== 'blog' && activeTab !== 'api' && (
          <section
            aria-label="Klasifikasi Magnitudo"
            className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Klasifikasi Magnitudo
            </span>
            <div className="grid grid-cols-3 gap-3 sm:flex sm:items-center sm:gap-x-5 text-slate-600 dark:text-slate-400">
              <span className="flex flex-col sm:inline-flex sm:flex-row sm:items-center gap-0.5 sm:gap-2">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Ringan
                </span>
                <span className="font-mono tabular-nums whitespace-nowrap">M &lt; 5.0</span>
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="flex flex-col sm:inline-flex sm:flex-row sm:items-center gap-0.5 sm:gap-2">
                <span className="font-semibold text-amber-700 dark:text-amber-400">
                  Sedang
                </span>
                <span className="font-mono tabular-nums whitespace-nowrap">5.0–5.9</span>
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="flex flex-col sm:inline-flex sm:flex-row sm:items-center gap-0.5 sm:gap-2">
                <span className="font-semibold text-red-700 dark:text-red-400">Kuat</span>
                <span className="font-mono tabular-nums whitespace-nowrap">M ≥ 6.0</span>
              </span>
            </div>
          </section>
        )}
        {activeTab === 'latest' && (
          <section
            aria-label="Tentang Pembuat & Repositori"
            className="mt-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 text-xs"
          >
            <div className="space-y-1 min-w-0">
              <p className="font-medium text-slate-900 dark:text-slate-100">
                Quakemon · Monitor Gempa &amp; Cuaca Indonesia
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Dibuat oleh{' '}
                <a
                  href="https://ndav.my.id/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-slate-800 dark:text-slate-200 hover:underline underline-offset-4"
                >
                  https://ndav.my.id/
                </a>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
              <a
                href="https://ndav.my.id/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between sm:justify-center gap-2 px-3 py-2 sm:py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-50 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 shrink-0" />
                  <span>ndav.my.id</span>
                </span>
                <ExternalLink className="h-3 w-3 opacity-70 shrink-0" />
              </a>
              <a
                href="https://github.com/nandasafiqalfiansyah/quakemon"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between sm:justify-center gap-2 px-3 py-2 sm:py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-50 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Code2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="break-all sm:break-normal">nandasafiqalfiansyah/quakemon</span>
                </span>
                <ExternalLink className="h-3 w-3 opacity-70 shrink-0" />
              </a>
            </div>
          </section>
        )}
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 mt-auto">
        <div className={`${containerClass} py-5 flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs text-slate-500 dark:text-slate-400`}>
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span>Data gempa dari BMKG (TEWS)</span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Prakiraan cuaca dari Open-Meteo</span>
          </p>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span>
              Dibuat oleh{' '}
              <a
                href="https://ndav.my.id/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white underline underline-offset-4 transition-colors"
              >
                ndav.my.id
              </a>
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <a
              href="https://github.com/nandasafiqalfiansyah/quakemon"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              <span>GitHub</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <a
              href="https://www.bmkg.go.id"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              <span>bmkg.go.id</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </footer>
      {/* In-App Notification Toasts */}
      <NotificationToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Quiet Offline Banner (PWA offline awareness) */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg shadow-lg"
        >
          <WifiOff className="h-3.5 w-3.5" />
          <span>Mode Offline — menampilkan data tersimpan</span>
        </div>
      )}
    </div>
  );
}

export default App;
