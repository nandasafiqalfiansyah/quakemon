import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, BellOff, CloudRain, Activity, X } from 'lucide-react';
import {
  AppToast,
  BrowserNotifPermission,
  NotificationPrefs,
} from '../utils/notifications';

interface NotificationSettingsModalProps {
  prefs: NotificationPrefs;
  permission: BrowserNotifPermission;
  onUpdatePrefs: (next: NotificationPrefs) => void;
  onRequestPermission: () => Promise<void>;
  onTestQuake: () => void;
  onTestWeather: () => void;
  compact?: boolean;
}

export const NotificationControl: React.FC<NotificationSettingsModalProps> = ({
  prefs,
  permission,
  onUpdatePrefs,
  onRequestPermission,
  onTestQuake,
  onTestWeather,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const anyEnabled = prefs.feltQuake || prefs.weather;

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const permissionLabel =
    permission === 'granted'
      ? 'Izin browser aktif'
      : permission === 'denied'
        ? 'Izin browser diblokir (hanya in-app)'
        : permission === 'unsupported'
          ? 'Notifikasi in-app aktif'
          : 'Izin browser belum diaktifkan';

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Pengaturan Notifikasi"
          title="Pengaturan Notifikasi"
          className="relative inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/80 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-100"
        >
          {anyEnabled ? (
            <Bell className="h-4 w-4" />
          ) : (
            <BellOff className="h-4 w-4 text-slate-400 dark:text-slate-500" />
          )}
          {anyEnabled && (
            <span
              className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500"
              aria-hidden="true"
            />
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`inline-flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap shrink-0 ${
            anyEnabled
              ? 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
          }`}
        >
          {anyEnabled ? (
            <Bell className="h-3.5 w-3.5" />
          ) : (
            <BellOff className="h-3.5 w-3.5" />
          )}
          <span>Notifikasi</span>
        </button>
      )}

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pengaturan Notifikasi"
            className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full max-w-md my-auto max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl text-left"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Pengaturan Notifikasi
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {permissionLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup pengaturan notifikasi"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Browser Permission CTA */}
              {permission === 'default' && (
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Aktifkan izin notifikasi browser agar peringatan tetap muncul meski tab sedang tidak aktif.
                  </p>
                  <button
                    type="button"
                    onClick={onRequestPermission}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Izinkan
                  </button>
                </div>
              )}

              {/* Toggle List */}
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                <label className="py-4 flex items-start justify-between gap-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Gempa Dirasakan (BMKG)
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Peringatan otomatis saat BMKG melaporkan gempa baru yang dirasakan masyarakat atau M≥5.0.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.feltQuake}
                    onChange={(e) =>
                      onUpdatePrefs({ ...prefs, feltQuake: e.target.checked })
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-slate-900 dark:accent-slate-100 cursor-pointer shrink-0"
                  />
                </label>

                <label className="py-4 flex items-start justify-between gap-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Peringatan Cuaca
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Pemberitahuan otomatis saat ada hujan sedang/lebat, badai petir, atau peluang hujan ≥70% di kota pilihan Anda.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.weather}
                    onChange={(e) =>
                      onUpdatePrefs({ ...prefs, weather: e.target.checked })
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-slate-900 dark:accent-slate-100 cursor-pointer shrink-0"
                  />
                </label>
              </div>

              {/* Quick Test Actions */}
              <div className="space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Uji notifikasi sekarang
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onTestQuake}
                    className="inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    <span>Tes Gempa</span>
                  </button>
                  <button
                    type="button"
                    onClick={onTestWeather}
                    className="inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <CloudRain className="h-3.5 w-3.5" />
                    <span>Tes Cuaca</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
          </div>,
          document.body
        )}
    </>
  );
};

interface NotificationToastStackProps {
  toasts: AppToast[];
  onDismiss: (id: string) => void;
}

export const NotificationToastStack: React.FC<NotificationToastStackProps> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0 || typeof document === 'undefined') return null;

  return createPortal(
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[70] pointer-events-none flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="pointer-events-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-4 flex items-start gap-3"
        >
          <div className="mt-0.5 shrink-0">
            {toast.category === 'quake' ? (
              <Activity className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            ) : (
              <CloudRain className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {toast.title}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                {toast.timeLabel}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {toast.body}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Tutup notifikasi"
            className="text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>,
    document.body
  );
};
