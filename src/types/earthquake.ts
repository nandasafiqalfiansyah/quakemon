export interface EarthquakeData {
  Tanggal: string;
  Jam: string;
  DateTime: string;
  coordinates: string;
  Lintang: string;
  Bujur: string;
  Magnitude: string;
  Kedalaman: string;
  Wilayah: string;
  Potensi: string;
  Dirasakan: string;
  Shakemap: string;
}

export interface RecentEarthquake {
  Tanggal: string;
  Jam: string;
  DateTime: string;
  Coordinates?: string;
  Lintang: string;
  Bujur: string;
  Magnitude: string;
  Kedalaman: string;
  Wilayah: string;
  Potensi?: string;
  Dirasakan?: string;
}

export interface LatestEarthquakeJson {
  Tanggal?: string;
  Jam?: string;
  DateTime?: string;
  Coordinates?: string;
  coordinates?: string;
  Lintang?: string;
  Bujur?: string;
  Magnitude?: string;
  Kedalaman?: string;
  Wilayah?: string;
  Potensi?: string;
  Dirasakan?: string;
  Shakemap?: string;
}

export interface LatestEarthquakeResponse {
  Infogempa?: {
    gempa?: LatestEarthquakeJson;
  };
}

export interface RecentEarthquakeData {
  Infogempa?: {
    gempa?: RecentEarthquake[];
  };
}

export function normalizeLatestEarthquake(
  gempa?: LatestEarthquakeJson | null
): EarthquakeData | null {
  if (!gempa) return null;
  return {
    Tanggal: (gempa.Tanggal || '').trim(),
    Jam: (gempa.Jam || '').trim(),
    DateTime: (gempa.DateTime || '').trim(),
    coordinates: (gempa.Coordinates || gempa.coordinates || '').trim(),
    Lintang: (gempa.Lintang || '').trim(),
    Bujur: (gempa.Bujur || '').trim(),
    Magnitude: (gempa.Magnitude || '').trim(),
    Kedalaman: (gempa.Kedalaman || '').trim(),
    Wilayah: (gempa.Wilayah || '').trim(),
    Potensi: (gempa.Potensi || '').trim(),
    Dirasakan: (gempa.Dirasakan || '').trim(),
    Shakemap: (gempa.Shakemap || '').trim(),
  };
}

export type MagnitudeLevel = 'light' | 'moderate' | 'strong';

export interface MagnitudeMeta {
  level: MagnitudeLevel;
  label: string;
  shortLabel: string;
  textClass: string;
  subtleBgClass: string;
  markerClass: string;
}

export function getMagnitudeMeta(magnitude?: string): MagnitudeMeta {
  const mag = parseFloat(magnitude || '0');
  if (Number.isNaN(mag) || mag < 5.0) {
    return {
      level: 'light',
      label: 'Gempa Ringan',
      shortLabel: 'Ringan',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      subtleBgClass: 'bg-emerald-50/70 dark:bg-emerald-950/30',
      markerClass: 'bg-emerald-600 dark:bg-emerald-400',
    };
  }
  if (mag < 6.0) {
    return {
      level: 'moderate',
      label: 'Gempa Sedang',
      shortLabel: 'Sedang',
      textClass: 'text-amber-700 dark:text-amber-400',
      subtleBgClass: 'bg-amber-50/70 dark:bg-amber-950/30',
      markerClass: 'bg-amber-600 dark:bg-amber-400',
    };
  }
  return {
    level: 'strong',
    label: 'Gempa Kuat',
    shortLabel: 'Kuat',
    textClass: 'text-red-700 dark:text-red-400',
    subtleBgClass: 'bg-red-50/70 dark:bg-red-950/30',
    markerClass: 'bg-red-600 dark:bg-red-400',
  };
}

export function parseXMLData(xmlText: string): EarthquakeData | null {
  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
    const gempaElement = xmlDoc.querySelector('gempa');
    if (!gempaElement) {
      throw new Error('No gempa element found in XML');
    }

    const getData = (tagName: string): string => {
      const element = gempaElement.querySelector(tagName);
      return element?.textContent?.trim() || '';
    };

    return {
      Tanggal: getData('Tanggal'),
      Jam: getData('Jam'),
      DateTime: getData('DateTime'),
      coordinates: getData('coordinates'),
      Lintang: getData('Lintang'),
      Bujur: getData('Bujur'),
      Magnitude: getData('Magnitude'),
      Kedalaman: getData('Kedalaman'),
      Wilayah: getData('Wilayah'),
      Potensi: getData('Potensi'),
      Dirasakan: getData('Dirasakan'),
      Shakemap: getData('Shakemap'),
    };
  } catch (err) {
    console.error('Error parsing XML:', err);
    return null;
  }
}

export function formatDateTime(date?: string, time?: string, utcDateTime?: string) {
  const safeDate = (date || '').trim();
  const cleanTime = (time || '').replace(/\s*WIB$/i, '').trim();
  const wib = safeDate && cleanTime ? `${safeDate}, ${cleanTime} WIB` : safeDate || cleanTime || '-';

  let utc = '';
  if (utcDateTime) {
    try {
      const utcDate = new Date(utcDateTime);
      if (!Number.isNaN(utcDate.getTime())) {
        utc =
          utcDate.toLocaleString('en-GB', {
            timeZone: 'UTC',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }) + ' UTC';
      }
    } catch {
      utc = utcDateTime;
    }
  }

  return { wib, utc };
}

export function parseCoordinates(coordinates?: string) {
  if (!coordinates) return { lat: '', lng: '' };
  const [lat = '', lng = ''] = coordinates.split(',').map((part) => part.trim());
  return { lat, lng };
}

export function getGoogleMapsUrl(coordinates?: string) {
  const { lat, lng } = parseCoordinates(coordinates);
  if (!lat || !lng) return null;
  return `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
}

export function getShakemapCandidates(shakemap?: string): string[] {
  if (!shakemap) return [];
  const clean = shakemap.trim();
  if (!clean) return [];
  if (/^https?:\/\//i.test(clean)) return [clean];
  return [
    `https://cdn.bmkg.go.id/${clean}`,
    `https://static.bmkg.go.id/${clean}`,
  ];
}

export function getShakemapUrl(shakemap?: string) {
  return getShakemapCandidates(shakemap)[0] || null;
}

export function splitDepthValue(depth?: string) {
  if (!depth) return { value: '-', unit: '' };
  const match = depth.trim().match(/^([\d.,]+)\s*(.*)$/);
  if (!match) return { value: depth, unit: '' };
  return { value: match[1], unit: match[2] || 'km' };
}

export function isTsunamiWarning(potensi?: string) {
  if (!potensi) return false;
  const lower = potensi.toLowerCase();
  return lower.includes('berpotensi tsunami') && !lower.includes('tidak');
}
