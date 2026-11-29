import { BlogArticle } from './seoBlog';

interface SeoMetaConfig {
  title: string;
  description: string;
  keywords?: string;
  ogType?: 'website' | 'article';
  imageUrl?: string | null;
  canonicalUrl?: string;
  jsonLd?: Record<string, unknown>;
}

const JSONLD_SCRIPT_ID = 'quakemon-dynamic-jsonld';

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(url: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function upsertJsonLd(data: Record<string, unknown>) {
  let script = document.getElementById(JSONLD_SCRIPT_ID) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = JSONLD_SCRIPT_ID;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function applySeoMeta(config: SeoMetaConfig) {
  const currentUrl =
    config.canonicalUrl ||
    `${window.location.origin}${window.location.pathname}${window.location.search}`;

  document.title = config.title;
  upsertCanonical(currentUrl);
  upsertMetaTag('name', 'description', config.description);
  if (config.keywords) {
    upsertMetaTag('name', 'keywords', config.keywords);
  }

  // OpenGraph
  upsertMetaTag('property', 'og:type', config.ogType || 'website');
  upsertMetaTag('property', 'og:site_name', 'Quakemon');
  upsertMetaTag('property', 'og:title', config.title);
  upsertMetaTag('property', 'og:description', config.description);
  upsertMetaTag('property', 'og:url', currentUrl);
  if (config.imageUrl) {
    upsertMetaTag('property', 'og:image', config.imageUrl);
  }

  // Twitter / X Card
  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', config.title);
  upsertMetaTag('name', 'twitter:description', config.description);
  upsertMetaTag('name', 'twitter:url', currentUrl);
  if (config.imageUrl) {
    upsertMetaTag('name', 'twitter:image', config.imageUrl);
  }

  if (config.jsonLd) {
    upsertJsonLd(config.jsonLd);
  }
}

export function buildArticleJsonLd(article: BlogArticle, articleUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'NewsArticle',
        headline: article.title,
        description: article.metaDescription,
        datePublished: article.publishedIso,
        dateModified: article.publishedIso,
        inLanguage: 'id-ID',
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': articleUrl,
        },
        author: {
          '@type': 'Organization',
          name: 'Quakemon (Data BMKG)',
        },
        publisher: {
          '@type': 'Organization',
          name: 'Quakemon',
        },
        keywords: article.keywords.join(', '),
        ...(article.shakemapUrl ? { image: [article.shakemapUrl] } : {}),
        isBasedOn: 'https://data.bmkg.go.id/DataMKG/TEWS/',
      },
      {
        '@type': 'FAQPage',
        mainEntity: article.faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
    ],
  };
}

export function buildBlogIndexJsonLd(articles: BlogArticle[], blogUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'Blog Info Gempa BMKG — Quakemon',
    description:
      'Artikel berita dan ringkasan gempa bumi Indonesia yang diperbarui otomatis dari data resmi BMKG.',
    url: blogUrl,
    inLanguage: 'id-ID',
    blogPost: articles.slice(0, 10).map((article) => ({
      '@type': 'BlogPosting',
      headline: article.title,
      description: article.metaDescription,
      datePublished: article.publishedIso,
      url: `${window.location.origin}${window.location.pathname}?artikel=${encodeURIComponent(
        article.slug
      )}`,
    })),
  };
}

export function buildWebAppJsonLd(appUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Quakemon',
    url: appUrl,
    description:
      'Monitor gempa bumi Indonesia real-time dari data resmi BMKG, prakiraan cuaca, dan artikel info gempa otomatis.',
    applicationCategory: 'UtilityApplication',
    operatingSystem: 'All',
    inLanguage: 'id-ID',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'IDR',
    },
  };
}
