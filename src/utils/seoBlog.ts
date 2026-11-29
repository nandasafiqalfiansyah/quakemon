import {
  formatDateTime,
  getGoogleMapsUrl,
  getMagnitudeMeta,
  getShakemapUrl,
  isTsunamiWarning,
  splitDepthValue,
} from '../types/earthquake.ts';
import type { EarthquakeData, RecentEarthquake } from '../types/earthquake.ts';

export type BlogCategory = 'Gempa Terkini' | 'Gempa M≥5.0' | 'Gempa Dirasakan';

export interface BlogFaqItem {
  question: string;
  answer: string;
}

export interface BlogArticle {
  id: string;
  slug: string;
  category: BlogCategory;
  title: string;
  seoTitle: string;
  metaDescription: string;
  excerpt: string;
  publishedIso: string;
  displayDateWib: string;
  displayDateUtc: string;
  readingTimeMinutes: number;
  keywords: string[];
  magnitude: string;
  magnitudeLabel: string;
  depth: string;
  depthCategory: string;
  depthExplanation: string;
  region: string;
  shortRegion: string;
  lintang: string;
  bujur: string;
  coordinates?: string;
  mapsUrl: string | null;
  potensi: string;
  tsunamiWarning: boolean;
  dirasakan?: string;
  shakemapUrl: string | null;
  leadParagraph: string;
  analysisParagraph: string;
  safetyTips: string[];
  faqs: BlogFaqItem[];
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function extractShortRegion(wilayah: string): string {
  // Turn "42 km TimurLaut SARMI-PAPUA" or "Pusat gempa berada di darat 15 km BaratLaut Garut" into clean region name
  const cleaned = wilayah
    .replace(/^pusat gempa berada di (darat|laut)\s*/i, '')
    .replace(/^\d+\s*km\s+[a-z\s]+?\s+(?=[A-Z])/i, '')
    .replace(/^\d+\s*km\s+(utara|selatan|timur|barat|timurlaut|baratlaut|tenggara|baratdaya|timur laut|barat laut|barat daya)\s+/i, '')
    .trim();

  if (!cleaned) return wilayah;

  // Format ALL-CAPS BMKG region names cleanly into Title Case (e.g. "SARMI-PAPUA" -> "Sarmi, Papua")
  if (cleaned === cleaned.toUpperCase()) {
    return cleaned
      .split('-')
      .map((segment) =>
        segment
          .trim()
          .toLowerCase()
          .replace(/\b\w/g, (ch) => ch.toUpperCase())
      )
      .join(', ');
  }

  return cleaned;
}

function classifyDepth(depthStr: string): { category: string; explanation: string } {
  const { value } = splitDepthValue(depthStr);
  const km = parseFloat(value.replace(',', '.'));
  if (Number.isNaN(km)) {
    return {
      category: 'Tercatat BMKG',
      explanation:
        'Kedalaman hiposenter gempa dicatat oleh jaringan seismograf resmi BMKG untuk memetakan sumber aktivitas tektonik.',
    };
  }
  if (km < 60) {
    return {
      category: 'Gempa Dangkal',
      explanation: `Dengan kedalaman ${depthStr} (< 60 km), gempa ini tergolong gempa dangkal. Gempa dangkal umumnya dipicu oleh aktivitas sesar lokal atau zona subduksi bagian atas sehingga getarannya lebih mudah dirasakan di permukaan sekitar episenter.`,
    };
  }
  if (km <= 300) {
    return {
      category: 'Gempa Menengah',
      explanation: `Dengan kedalaman ${depthStr} (60–300 km), gempa ini masuk kategori gempa menengah yang lazim berkaitan dengan deformasi batuan di dalam lempeng subduksi.`,
    };
  }
  return {
    category: 'Gempa Dalam',
    explanation: `Dengan kedalaman ${depthStr} (> 300 km), gempa ini tergolong gempa dalam. Energi gelombang seismik tersebar lebih luas namun dampaknya di permukaan cenderung lebih teredam dibanding gempa dangkal bermagnitudo setara.`,
  };
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

function buildArticleFromEvent(
  event: {
    Tanggal: string;
    Jam: string;
    DateTime: string;
    Lintang: string;
    Bujur: string;
    Magnitude: string;
    Kedalaman: string;
    Wilayah: string;
    Potensi?: string;
    Dirasakan?: string;
    coordinates?: string;
    Shakemap?: string;
  },
  category: BlogCategory
): BlogArticle {
  const magMeta = getMagnitudeMeta(event.Magnitude);
  const dateTime = formatDateTime(event.Tanggal, event.Jam, event.DateTime);
  const shortRegion = extractShortRegion(event.Wilayah || 'Indonesia');
  const tsunamiWarning = isTsunamiWarning(event.Potensi);
  const depthInfo = classifyDepth(event.Kedalaman);
  const shakemapUrl = getShakemapUrl(event.Shakemap);
  const mapsUrl = getGoogleMapsUrl(event.coordinates);

  const datePart = (event.DateTime || '').slice(0, 10) || slugify(event.Tanggal || 'terbaru');
  const timePart = (event.DateTime || '').slice(11, 16).replace(':', '') || slugify(event.Jam || '');
  const slug = slugify(`gempa-m-${event.Magnitude}-${shortRegion}-${datePart}-${timePart}`);

  const potensiText =
    event.Potensi?.trim() ||
    (tsunamiWarning
      ? 'Berpotensi tsunami, ikuti arahan evakuasi BMKG.'
      : 'Tidak terdapat peringatan potensi tsunami dari BMKG.');

  const titleSuffix = tsunamiWarning
    ? 'Berpotensi Tsunami'
    : event.Potensi?.toLowerCase().includes('tidak berpotensi')
      ? 'Tidak Berpotensi Tsunami'
      : `Kedalaman ${event.Kedalaman}`;

  const title = `Gempa Bumi M ${event.Magnitude} Guncang ${shortRegion}, ${titleSuffix}`;
  const seoTitle = truncateText(`Gempa M ${event.Magnitude} ${shortRegion} — BMKG | Quakemon`, 60);

  const metaDescription = truncateText(
    `Info gempa BMKG hari ini: Gempa M ${event.Magnitude} mengguncang ${event.Wilayah} pada ${dateTime.wib}, kedalaman ${event.Kedalaman}. ${potensiText}`,
    158
  );

  const excerpt = `Gempa bumi bermagnitudo ${event.Magnitude} (${magMeta.label.toLowerCase()}) terjadi di ${event.Wilayah} pada ${dateTime.wib} dengan kedalaman ${event.Kedalaman}. ${potensiText}`;

  const leadParagraph = `Badan Meteorologi, Klimatologi, dan Geofisika (BMKG) mencatat kejadian gempa bumi berkekuatan magnitudo ${event.Magnitude} pada ${dateTime.wib}${
    dateTime.utc ? ` (${dateTime.utc})` : ''
  }. Pusat gempa berada di wilayah ${event.Wilayah}, pada koordinat ${event.Lintang} dan ${event.Bujur} dengan kedalaman ${event.Kedalaman}. Berdasarkan hasil pemodelan resmi BMKG, ${potensiText.charAt(0).toLowerCase()}${potensiText.slice(1)}${
    potensiText.endsWith('.') ? '' : '.'
  }`;

  const dirasakanSentence = event.Dirasakan
    ? ` Laporan masyarakat menunjukkan getaran gempa turut dirasakan di beberapa wilayah dengan skala intensitas: ${event.Dirasakan}.`
    : ' Hingga laporan ini diterbitkan otomatis dari data BMKG, belum ada catatan skala intensitas dirasakan (MMI) yang dilaporkan secara luas.';

  const analysisParagraph = `Secara skala kekuatan, guncangan M ${event.Magnitude} masuk dalam klasifikasi ${magMeta.label} (${
    magMeta.level === 'light'
      ? 'M < 5.0'
      : magMeta.level === 'moderate'
        ? '5.0 ≤ M < 6.0'
        : 'M ≥ 6.0'
  }). ${depthInfo.explanation}${dirasakanSentence}`;

  const safetyTips = tsunamiWarning
    ? [
        'Segera menjauh dari kawasan pantai dan menuju tempat yang lebih tinggi sesuai jalur evakuasi setempat.',
        'Pantau terus pembaruan peringatan dini tsunami resmi dari BMKG dan BPBD daerah.',
        'Jangan kembali ke wilayah pesisir sebelum otoritas resmi menyatakan kondisi aman.',
      ]
    : [
        'Tetap tenang dan hindari bangunan yang tampak retak atau mengalami kerusakan akibat guncangan.',
        'Periksa kondisi instalasi listrik, gas, dan air sebelum kembali beraktivitas di dalam ruangan.',
        'Waspadai kemungkinan gempa susulan dan pastikan informasi hanya bersumber dari kanal resmi BMKG.',
      ];

  const faqs: BlogFaqItem[] = [
    {
      question: `Apakah gempa M ${event.Magnitude} di ${shortRegion} berpotensi tsunami?`,
      answer: potensiText,
    },
    {
      question: `Kapan dan di mana lokasi pusat gempa ${shortRegion} terjadi?`,
      answer: `Gempa terjadi pada ${dateTime.wib} dengan lokasi ${event.Wilayah} pada koordinat ${event.Lintang}, ${event.Bujur}.`,
    },
    {
      question: `Berapa kedalaman pusat gempa M ${event.Magnitude} tersebut?`,
      answer: `Pusat gempa berada di kedalaman ${event.Kedalaman}, yang termasuk kategori ${depthInfo.category.toLowerCase()}.`,
    },
  ];

  const publishedIso =
    event.DateTime && !Number.isNaN(new Date(event.DateTime).getTime())
      ? new Date(event.DateTime).toISOString()
      : new Date().toISOString();

  const keywords = [
    'gempa bumi hari ini',
    `gempa ${shortRegion.toLowerCase()}`,
    `gempa m ${event.Magnitude}`,
    'info gempa bmkg',
    'gempa indonesia',
    depthInfo.category.toLowerCase(),
  ];

  return {
    id: `${event.DateTime}-${event.Magnitude}-${event.Wilayah}`,
    slug,
    category,
    title,
    seoTitle,
    metaDescription,
    excerpt,
    publishedIso,
    displayDateWib: dateTime.wib,
    displayDateUtc: dateTime.utc,
    readingTimeMinutes: 2,
    keywords,
    magnitude: event.Magnitude,
    magnitudeLabel: magMeta.label,
    depth: event.Kedalaman,
    depthCategory: depthInfo.category,
    depthExplanation: depthInfo.explanation,
    region: event.Wilayah,
    shortRegion,
    lintang: event.Lintang,
    bujur: event.Bujur,
    coordinates: event.coordinates,
    mapsUrl,
    potensi: potensiText,
    tsunamiWarning,
    dirasakan: event.Dirasakan,
    shakemapUrl,
    leadParagraph,
    analysisParagraph,
    safetyTips,
    faqs,
  };
}

export function generateBmkgBlogArticles(
  latest: EarthquakeData | null,
  recent: RecentEarthquake[],
  felt: RecentEarthquake[]
): BlogArticle[] {
  const seen = new Set<string>();
  const articles: BlogArticle[] = [];

  const pushUnique = (
    event: {
      Tanggal: string;
      Jam: string;
      DateTime: string;
      Lintang: string;
      Bujur: string;
      Magnitude: string;
      Kedalaman: string;
      Wilayah: string;
      Potensi?: string;
      Dirasakan?: string;
      coordinates?: string;
      Shakemap?: string;
    },
    category: BlogCategory
  ) => {
    const dedupeKey = `${event.DateTime || `${event.Tanggal}-${event.Jam}`}|${event.Magnitude}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    articles.push(buildArticleFromEvent(event, category));
  };

  if (latest) {
    pushUnique(
      {
        ...latest,
        coordinates: latest.coordinates,
        Shakemap: latest.Shakemap,
      },
      'Gempa Terkini'
    );
  }

  for (const item of felt) {
    pushUnique(
      {
        ...item,
        coordinates: item.Coordinates,
      },
      'Gempa Dirasakan'
    );
  }

  for (const item of recent) {
    pushUnique(
      {
        ...item,
        coordinates: item.Coordinates,
      },
      'Gempa M≥5.0'
    );
  }

  return articles.sort(
    (a, b) => new Date(b.publishedIso).getTime() - new Date(a.publishedIso).getTime()
  );
}
