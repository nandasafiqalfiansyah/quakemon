import { getWmoInfo } from '../types/weather.ts';
import type { WeatherData } from '../types/weather.ts';

export interface NotificationPrefs {
  feltQuake: boolean;
  weather: boolean;
}

export interface AppToast {
  id: string;
  category: 'quake' | 'weather';
  title: string;
  body: string;
  timeLabel: string;
}

export type BrowserNotifPermission = NotificationPermission | 'unsupported';

const PREFS_KEY = 'quakemon_notification_prefs';

export function loadNotificationPrefs(): NotificationPrefs {
  try {
    const saved = localStorage.getItem(PREFS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<NotificationPrefs>;
      return {
        feltQuake: typeof parsed.feltQuake === 'boolean' ? parsed.feltQuake : true,
        weather: typeof parsed.weather === 'boolean' ? parsed.weather : true,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { feltQuake: true, weather: true };
}

export function saveNotificationPrefs(prefs: NotificationPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function getBrowserPermission(): BrowserNotifPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserPermission(): Promise<BrowserNotifPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function dispatchSystemNotification(title: string, body: string, tag?: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
        });
        return;
      }
    }
  } catch {
    // Fall back to direct Notification constructor
  }

  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
  } catch {
    // Ignore if blocked in restricted iframe context
  }
}

export interface WeatherAlert {
  key: string;
  title: string;
  body: string;
}

export function evaluateWeatherAlert(weather: WeatherData): WeatherAlert | null {
  const { current, hourly, location } = weather;
  const info = getWmoInfo(current.weatherCode);
  const cityLabel = location.name;

  // Severe storm
  if (current.weatherCode === 95 || current.weatherCode === 96 || current.weatherCode === 99) {
    return {
      key: `storm-${cityLabel}-${current.time}`,
      title: `Peringatan Badai Petir · ${cityLabel}`,
      body: `Terdeteksi ${info.label} (${current.temperature}°C, angin ${current.windSpeed} km/j). Hindari area terbuka.`,
    };
  }

  // Heavy rain
  if (
    current.weatherCode === 65 ||
    current.weatherCode === 66 ||
    current.weatherCode === 67 ||
    current.weatherCode === 82 ||
    current.precipitation >= 5
  ) {
    return {
      key: `heavy-rain-${cityLabel}-${current.time}`,
      title: `Peringatan Hujan Lebat · ${cityLabel}`,
      body: `${info.label} sedang terjadi (${current.precipitation} mm, ${current.temperature}°C). Waspadai genangan.`,
    };
  }

  // Moderate rain right now
  if (current.weatherCode === 63 || current.weatherCode === 81 || current.precipitation >= 1.5) {
    return {
      key: `rain-${cityLabel}-${current.time}`,
      title: `Info Cuaca Hujan · ${cityLabel}`,
      body: `Saat ini ${info.label} dengan suhu ${current.temperature}°C dan kelembapan ${current.humidity}%.`,
    };
  }

  // High chance of rain in the next 3 hours
  const next3Hours = hourly.slice(0, 3);
  const peakSlot = next3Hours.reduce(
    (best, slot) =>
      slot.precipitationProbability > best.precipitationProbability ? slot : best,
    { precipitationProbability: 0, hourLabel: '' }
  );

  if (peakSlot.precipitationProbability >= 70) {
    return {
      key: `rain-prob-${cityLabel}-${current.time.slice(0, 13)}`,
      title: `Peluang Hujan Tinggi · ${cityLabel}`,
      body: `Peluang hujan mencapai ${peakSlot.precipitationProbability}% (${peakSlot.hourLabel}). Siapkan payung atau jas hujan.`,
    };
  }

  return null;
}
