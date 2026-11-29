import React, { useEffect, useMemo, useState } from 'react';
import {
  ColumnFiltersState,
  SortingState,
  flexRender,
} from '@tanstack/react-table';
import {
  LegacyColumnDef,
  LegacyRow,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useLegacyTable,
} from '@tanstack/react-table/legacy';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  LayoutGrid,
  List,
  Maximize2,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BlogArticle, BlogCategory } from '../utils/seoBlog';
import { getMagnitudeMeta } from '../types/earthquake';
import { buildArticleJsonLd } from '../utils/seoMeta';

interface BlogViewProps {
  articles: BlogArticle[];
  selectedSlug: string | null;
  onSelectArticle: (slug: string | null) => void;
  loading?: boolean;
}

type CategoryFilter = 'all' | BlogCategory;
type ViewMode = 'grid' | 'table';

function parseDepthNumber(depth: string): number {
  const match = depth.match(/[\d.,]+/);
  if (!match) return 0;
  const val = parseFloat(match[0].replace(',', '.'));
  return Number.isNaN(val) ? 0 : val;
}

export const BlogView: React.FC<BlogViewProps> = ({
  articles,
  selectedSlug,
  onSelectArticle,
  loading = false,
}) => {
  const [globalFilter, setGlobalFilter] = useState('');
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [sorting, setSorting] = useState<SortingState>([
    { id: 'publishedIso', desc: true },
  ]);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showSeoPreview, setShowSeoPreview] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxOpen]);

  const selectedArticle = useMemo(() => {
    if (!selectedSlug) return null;
    return articles.find((a) => a.slug === selectedSlug) || null;
  }, [articles, selectedSlug]);

  const columns = useMemo<LegacyColumnDef<BlogArticle>[]>(
    () => [
      {
        accessorKey: 'title',
        header: 'Artikel & Wilayah',
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
                {item.title}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                {item.region}
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: 'magnitude',
        header: 'Magnitudo',
        sortingFn: (rowA: LegacyRow<BlogArticle>, rowB: LegacyRow<BlogArticle>) =>
          parseFloat(rowA.original.magnitude || '0') -
          parseFloat(rowB.original.magnitude || '0'),
        cell: ({ row }) => {
          const mag = row.original.magnitude;
          const meta = getMagnitudeMeta(mag);
          return (
            <div className="whitespace-nowrap">
              <span className={`font-mono tabular-nums text-sm font-semibold ${meta.textClass}`}>
                M {mag}
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                {meta.shortLabel}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: 'depth',
        header: 'Kedalaman',
        sortingFn: (rowA: LegacyRow<BlogArticle>, rowB: LegacyRow<BlogArticle>) =>
          parseDepthNumber(rowA.original.depth) - parseDepthNumber(rowB.original.depth),
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            <span className="font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100">
              {row.original.depth}
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              {row.original.depthCategory}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'category',
        header: 'Kategori',
        filterFn: 'equalsString',
        cell: ({ row }) => (
          <span className="text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
            {row.original.category}
          </span>
        ),
      },
      {
        accessorKey: 'publishedIso',
        header: 'Waktu (WIB)',
        cell: ({ row }) => (
          <time
            dateTime={row.original.publishedIso}
            className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap"
          >
            {row.original.displayDateWib}
          </time>
        ),
      },
    ],
    []
  );

  const table = useLegacyTable({
    data: articles,
    columns,
    state: {
      globalFilter,
      columnFilters,
      sorting,
    },
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: 9,
      },
    },
    onGlobalFilterChange: setGlobalFilter,
    onColumnFiltersChange: setColumnFilters,
    onSortingChange: setSorting,
    globalFilterFn: (row, _columnId, filterValue) => {
      const normalized = String(filterValue || '')
        .trim()
        .toLowerCase();
      if (!normalized) return true;
      const item = row.original;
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
      return haystack.includes(normalized);
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const activeCategory =
    (columnFilters.find((f) => f.id === 'category')?.value as CategoryFilter | undefined) ||
    'all';

  const setCategoryFilter = (category: CategoryFilter) => {
    table.setPageIndex(0);
    if (category === 'all') {
      setColumnFilters((prev) => prev.filter((f) => f.id !== 'category'));
    } else {
      setColumnFilters([{ id: 'category', value: category }]);
    }
  };

  const activeSortId = sorting[0]?.id || 'publishedIso';

  const handleSortPreset = (sortId: string) => {
    table.setPageIndex(0);
    if (sortId === 'publishedIso') {
      setSorting([{ id: 'publishedIso', desc: true }]);
    } else if (sortId === 'magnitude') {
      setSorting([{ id: 'magnitude', desc: true }]);
    } else if (sortId === 'depth') {
      setSorting([{ id: 'depth', desc: false }]);
    } else {
      setSorting([{ id: 'title', desc: false }]);
    }
  };

  const handleCopyArticleUrl = async (slug: string) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?artikel=${encodeURIComponent(
      slug
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  if (loading && articles.length === 0) {
    return (
      <section aria-label="Memuat artikel gempa" className="w-full space-y-5 animate-pulse">
        <div className="h-7 w-56 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3"
            >
              <div className="h-3.5 w-40 bg-slate-100 dark:bg-slate-800 rounded" />
              <div className="h-5 w-11/12 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-4 w-full bg-slate-100 dark:bg-slate-800/80 rounded" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  // Full-Width Responsive Single Article Reader View
  if (selectedArticle) {
    const magMeta = getMagnitudeMeta(selectedArticle.magnitude);
    const articleUrl = `${window.location.origin}${window.location.pathname}?artikel=${encodeURIComponent(
      selectedArticle.slug
    )}`;
    const relatedArticles = articles
      .filter((a) => a.slug !== selectedArticle.slug)
      .slice(0, 5);
    const jsonLdPreview = buildArticleJsonLd(selectedArticle, articleUrl);

    return (
      <div className="w-full space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setShowSeoPreview(false);
              onSelectArticle(null);
            }}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Semua Artikel</span>
          </button>

          <button
            type="button"
            onClick={() => handleCopyArticleUrl(selectedArticle.slug)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-lg transition-colors"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Tautan tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Salin tautan</span>
              </>
            )}
          </button>
        </div>

        {/* Responsive 12-Column Reading Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Editorial Article */}
          <article className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
            <div className="max-w-3xl">
              {/* Unboxed Metadata Line */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {selectedArticle.category}
                </span>
                <span aria-hidden="true">·</span>
                <time dateTime={selectedArticle.publishedIso} className="font-mono tabular-nums">
                  {selectedArticle.displayDateWib}
                </time>
                <span aria-hidden="true">·</span>
                <span className={`font-mono font-semibold tabular-nums ${magMeta.textClass}`}>
                  M {selectedArticle.magnitude}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedArticle.readingTimeMinutes} menit baca</span>
              </div>

              {/* Headline */}
              <h1 className="mt-4 text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white tracking-tight leading-tight text-balance">
                {selectedArticle.title}
              </h1>

              {/* Tsunami Summary */}
              <div className="mt-5 inline-flex items-start gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                {selectedArticle.tsunamiWarning ? (
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
                ) : (
                  <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                )}
                <span
                  className={
                    selectedArticle.tsunamiWarning ? 'text-red-700 dark:text-red-400' : ''
                  }
                >
                  {selectedArticle.potensi}
                </span>
              </div>

              {/* Optional Shakemap Visual with Lightbox Zoom */}
              {selectedArticle.shakemapUrl && (
                <figure className="mt-6 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-950/60">
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    className="w-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100"
                    aria-label="Perbesar peta guncangan BMKG"
                  >
                    <img
                      src={selectedArticle.shakemapUrl}
                      alt={`Peta guncangan BMKG gempa M ${selectedArticle.magnitude} di ${selectedArticle.shortRegion}`}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-[420px] object-contain mx-auto p-3 hover:opacity-95 transition-opacity"
                      onError={(e) => {
                        const figure = (e.target as HTMLImageElement).closest('figure');
                        if (figure) figure.style.display = 'none';
                      }}
                    />
                  </button>
                  <figcaption className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <span>
                      Peta guncangan (Shakemap) resmi BMKG untuk kejadian gempa M{' '}
                      {selectedArticle.magnitude} di {selectedArticle.shortRegion}.
                    </span>
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white whitespace-nowrap shrink-0"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span>Perbesar</span>
                    </button>
                  </figcaption>
                </figure>
              )}

              {/* Editorial Body */}
              <div className="mt-7 space-y-6 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
                <p>{selectedArticle.leadParagraph}</p>

                <section aria-labelledby="heading-analisis" className="pt-2">
                  <h2
                    id="heading-analisis"
                    className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-2.5"
                  >
                    Analisis Singkat &amp; Karakteristik Guncangan
                  </h2>
                  <p>{selectedArticle.analysisParagraph}</p>
                </section>

                <section aria-labelledby="heading-imbauan" className="pt-2">
                  <h2
                    id="heading-imbauan"
                    className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-2.5"
                  >
                    Imbauan Keselamatan
                  </h2>
                  <ul className="list-disc pl-5 space-y-2">
                    {selectedArticle.safetyTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </section>

                <section
                  aria-labelledby="heading-faq"
                  className="pt-6 border-t border-slate-200 dark:border-slate-800"
                >
                  <h2
                    id="heading-faq"
                    className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4"
                  >
                    Pertanyaan Umum
                  </h2>
                  <dl className="space-y-4">
                    {selectedArticle.faqs.map((faq, idx) => (
                      <div key={idx}>
                        <dt className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {faq.question}
                        </dt>
                        <dd className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                          {faq.answer}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              </div>

              {/* Unboxed SEO Keywords & Collapsible Metadata Inspector */}
              <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Topik:</span>
                  {selectedArticle.keywords.map((kw, idx) => (
                    <React.Fragment key={kw}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span>{kw}</span>
                    </React.Fragment>
                  ))}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowSeoPreview((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
                    aria-expanded={showSeoPreview}
                  >
                    <span>Metadata SEO &amp; Schema.org (otomatis aktif)</span>
                    {showSeoPreview ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>

                  {showSeoPreview && (
                    <div className="mt-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                      <div>
                        <p className="text-slate-400 dark:text-slate-500">Title Tag</p>
                        <p className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                          {selectedArticle.seoTitle}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400 dark:text-slate-500">Meta Description</p>
                        <p className="text-slate-700 dark:text-slate-300 mt-0.5">
                          {selectedArticle.metaDescription}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400 dark:text-slate-500">URL Slug</p>
                        <p className="font-mono text-slate-700 dark:text-slate-300 break-all mt-0.5">
                          ?artikel={selectedArticle.slug}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400 dark:text-slate-500 mb-1">
                          JSON-LD (NewsArticle + FAQPage)
                        </p>
                        <pre className="font-mono text-[11px] text-slate-700 dark:text-slate-300 overflow-x-auto max-h-56 p-3 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                          {JSON.stringify(jsonLdPreview, null, 2)}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </article>

          {/* Right Sticky Sidebar: BMKG Parameter Card & Related Articles */}
          <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-6">
            <section
              aria-label="Ringkasan Parameter BMKG"
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
            >
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-200 dark:border-slate-800">
                Parameter BMKG
              </h2>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                <div className="py-3 flex items-baseline justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">Magnitudo</dt>
                  <dd className={`font-mono font-semibold tabular-nums ${magMeta.textClass}`}>
                    M {selectedArticle.magnitude} ({selectedArticle.magnitudeLabel})
                  </dd>
                </div>
                <div className="py-3 flex items-baseline justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">Kedalaman</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100 text-right">
                    {selectedArticle.depth}
                  </dd>
                </div>
                <div className="py-3 flex items-baseline justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">Kategori</dt>
                  <dd className="text-slate-900 dark:text-slate-100 text-right">
                    {selectedArticle.depthCategory}
                  </dd>
                </div>
                <div className="py-3 space-y-1">
                  <dt className="text-slate-500 dark:text-slate-400">Koordinat</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {selectedArticle.lintang}, {selectedArticle.bujur}
                    </span>
                    {selectedArticle.mapsUrl && (
                      <a
                        href={selectedArticle.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-sans font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white underline underline-offset-4 inline-flex items-center gap-1"
                      >
                        <span>Peta</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </dd>
                </div>
                <div className="py-3 space-y-1">
                  <dt className="text-slate-500 dark:text-slate-400">Wilayah</dt>
                  <dd className="text-slate-900 dark:text-slate-100 leading-relaxed">
                    {selectedArticle.region}
                  </dd>
                </div>
                {selectedArticle.dirasakan && (
                  <div className="py-3 space-y-1">
                    <dt className="text-slate-500 dark:text-slate-400">Dirasakan (MMI)</dt>
                    <dd className="text-slate-900 dark:text-slate-100 leading-relaxed">
                      {selectedArticle.dirasakan}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            {relatedArticles.length > 0 && (
              <section
                aria-label="Artikel Gempa Lainnya"
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Artikel Terbaru Lainnya
                  </h2>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {relatedArticles.map((item) => {
                    const itemMag = getMagnitudeMeta(item.magnitude);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setShowSeoPreview(false);
                          onSelectArticle(item.slug);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="w-full text-left px-5 py-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors block"
                      >
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className={`font-mono font-semibold tabular-nums ${itemMag.textClass}`}>
                            M {item.magnitude}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums truncate">
                            {item.displayDateWib}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
                          {item.title}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </aside>
        </div>

        {/* Lightbox Modal */}
        {lightboxOpen && selectedArticle.shakemapUrl && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pratinjau Peta Guncangan"
            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
            onClick={() => setLightboxOpen(false)}
          >
            <div
              className="relative max-w-3xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Peta Guncangan · M {selectedArticle.magnitude} ({selectedArticle.shortRegion})
                </p>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
                  aria-label="Tutup pratinjau"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="p-4 bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
                <img
                  src={selectedArticle.shakemapUrl}
                  alt={`Peta guncangan penuh gempa M ${selectedArticle.magnitude}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[75vh] w-auto object-contain rounded-lg"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Full-Width Responsive Blog Index powered by @tanstack/react-table
  const categoryOptions: { id: CategoryFilter; label: string }[] = [
    { id: 'all', label: 'Semua' },
    { id: 'Gempa M≥5.0', label: 'M≥5.0' },
    { id: 'Gempa Dirasakan', label: 'Dirasakan' },
  ];

  const rows = table.getRowModel().rows;
  const totalFiltered = table.getFilteredRowModel().rows.length;
  const hasActiveFilter = globalFilter.trim().length > 0 || activeCategory !== 'all';
  const showFeaturedBanner =
    viewMode === 'grid' &&
    !hasActiveFilter &&
    table.getState().pagination.pageIndex === 0 &&
    activeSortId === 'publishedIso' &&
    rows.length > 0;

  const featuredArticle = showFeaturedBanner ? rows[0].original : null;
  const gridRows = showFeaturedBanner ? rows.slice(1) : rows;

  return (
    <section aria-label="Blog Berita Gempa BMKG" className="w-full space-y-6">
      {/* Full-Width Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <div className="flex items-baseline gap-3">
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-50 tracking-tight">
              Blog Info Gempa
            </h1>
            <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
              {totalFiltered} artikel
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Artikel laporan gempa yang disusun otomatis dari data resmi BMKG lengkap dengan metadata SEO.
          </p>
        </div>

        {/* Search, Category Filter, Sort, and Grid/Table Switch */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial min-w-[200px]">
            <Search
              className="h-4 w-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={globalFilter}
              onChange={(e) => {
                setGlobalFilter(e.target.value);
                table.setPageIndex(0);
              }}
              placeholder="Cari artikel atau wilayah..."
              aria-label="Cari artikel gempa"
              className="w-full sm:w-60 pl-9 pr-8 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-400 dark:focus:border-slate-600 transition-colors"
            />
            {globalFilter && (
              <button
                type="button"
                onClick={() => {
                  setGlobalFilter('');
                  table.setPageIndex(0);
                }}
                aria-label="Hapus pencarian artikel"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter kategori artikel"
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-lg"
          >
            {categoryOptions.map((option) => {
              const active = activeCategory === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setCategoryFilter(option.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Urutkan artikel"
            value={activeSortId}
            onChange={(e) => handleSortPreset(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:border-slate-400 dark:focus:border-slate-600"
          >
            <option value="publishedIso">Urut: Terbaru</option>
            <option value="magnitude">Urut: Magnitudo</option>
            <option value="depth">Urut: Kedalaman</option>
            <option value="title">Urut: Judul A–Z</option>
          </select>

          <div
            role="group"
            aria-label="Mode tampilan daftar blog"
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Tampilan Grid"
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Tampilan Tabel"
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {rows.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-16 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {hasActiveFilter
              ? 'Tidak ada artikel yang cocok dengan pencarian Anda.'
              : 'Belum ada artikel gempa yang tersedia dari BMKG.'}
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setGlobalFilter('');
                setCategoryFilter('all');
              }}
              className="mt-4 px-4 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
            >
              Reset filter
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="space-y-6">
          {/* Featured Latest Article (Full-Width 2-Column Editorial Hero) */}
          {featuredArticle && (() => {
            const leadMag = getMagnitudeMeta(featuredArticle.magnitude);
            return (
              <button
                type="button"
                onClick={() => {
                  onSelectArticle(featuredArticle.slug);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl overflow-hidden transition-colors grid grid-cols-1 lg:grid-cols-12 items-stretch"
              >
                <div
                  className={`${
                    featuredArticle.shakemapUrl ? 'lg:col-span-8' : 'lg:col-span-12'
                  } p-6 sm:p-8 flex flex-col justify-between gap-6`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Laporan Utama
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-mono font-semibold tabular-nums ${leadMag.textClass}`}>
                        M {featuredArticle.magnitude}
                      </span>
                      <span aria-hidden="true">·</span>
                      <time
                        dateTime={featuredArticle.publishedIso}
                        className="font-mono tabular-nums"
                      >
                        {featuredArticle.displayDateWib}
                      </time>
                      <span aria-hidden="true">·</span>
                      <span>{featuredArticle.readingTimeMinutes} menit baca</span>
                    </div>

                    <h2 className="mt-3 text-xl sm:text-2xl lg:text-3xl font-bold text-slate-950 dark:text-white tracking-tight leading-snug text-balance">
                      {featuredArticle.title}
                    </h2>

                    <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
                      {featuredArticle.excerpt}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      Kedalaman {featuredArticle.depth} · {featuredArticle.lintang},{' '}
                      {featuredArticle.bujur}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                      <span>Baca laporan lengkap</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>

                {featuredArticle.shakemapUrl && (
                  <div className="lg:col-span-4 bg-slate-50 dark:bg-slate-950/60 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-4 flex items-center justify-center min-h-[220px]">
                    <img
                      src={featuredArticle.shakemapUrl}
                      alt={`Peta guncangan gempa ${featuredArticle.shortRegion}`}
                      referrerPolicy="no-referrer"
                      className="max-h-64 w-auto object-contain rounded-lg"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        target.style.display = 'none';
                      }}
                    />
                  </div>
                )}
              </button>
            );
          })()}

          {/* Responsive Editorial Grid */}
          {gridRows.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {gridRows.map((row) => {
                const article = row.original;
                const magMeta = getMagnitudeMeta(article.magnitude);
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => {
                      onSelectArticle(article.slug);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className={`font-mono font-semibold tabular-nums ${magMeta.textClass}`}>
                          M {article.magnitude}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{article.category}</span>
                        <span aria-hidden="true">·</span>
                        <time dateTime={article.publishedIso} className="font-mono tabular-nums">
                          {article.displayDateWib}
                        </time>
                      </div>

                      <h2 className="mt-2.5 text-base font-semibold text-slate-900 dark:text-slate-50 leading-snug text-balance">
                        {article.title}
                      </h2>

                      <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                        {article.excerpt}
                      </p>
                    </div>

                    <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3 text-xs">
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                        {article.depth} · {article.depthCategory}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                        <span>Baca</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Full-Width Responsive Sortable Table powered by @tanstack/react-table */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr
                    key={headerGroup.id}
                    className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40"
                  >
                    {headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sorted = header.column.getIsSorted();
                      return (
                        <th
                          key={header.id}
                          scope="col"
                          className="px-5 py-3.5 text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap"
                        >
                          {canSort ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className="inline-flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white transition-colors"
                            >
                              <span>
                                {flexRender(
                                  header.column.columnDef.header,
                                  header.getContext()
                                )}
                              </span>
                              {sorted === 'asc' ? (
                                <ArrowUp className="h-3.5 w-3.5" />
                              ) : sorted === 'desc' ? (
                                <ArrowDown className="h-3.5 w-3.5" />
                              ) : (
                                <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />
                              )}
                            </button>
                          ) : (
                            flexRender(
                              header.column.columnDef.header,
                              header.getContext()
                            )
                          )}
                        </th>
                      );
                    })}
                    <th scope="col" className="px-5 py-3.5 text-right text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Aksi
                    </th>
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => {
                      onSelectArticle(row.original.slug);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-5 py-4 align-top">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                    <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                        <span>Baca</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Library Pagination Controls */}
      {totalFiltered > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums">
              Halaman {table.getState().pagination.pageIndex + 1} dari{' '}
              {Math.max(1, table.getPageCount())}
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <label className="inline-flex items-center gap-2">
              <span>Per halaman</span>
              <select
                value={table.getState().pagination.pageSize}
                onChange={(e) => table.setPageSize(Number(e.target.value))}
                className="px-2 py-1 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-800 dark:text-slate-200"
              >
                {[6, 9, 15, 24].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                table.previousPage();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              disabled={!table.getCanPreviousPage()}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-lg disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              onClick={() => {
                table.nextPage();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              disabled={!table.getCanNextPage()}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-lg disabled:opacity-40 transition-colors"
            >
              <span>Berikutnya</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
