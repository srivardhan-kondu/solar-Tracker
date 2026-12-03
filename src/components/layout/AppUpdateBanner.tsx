'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import { useLang } from '@/i18n/LanguageContext';
import {
  APP_DOWNLOAD_URL,
  LATEST_APP,
  canUpdateInApp,
  inAppUpdateProgress,
  installedAppVersion,
  startInAppUpdate,
} from '@/lib/appVersion';

const LATER_KEY = 'SOLAR_TRACKER_UPDATE_LATER';
const LATER_HOURS = 24;

type Phase =
  | { kind: 'offer' }
  | { kind: 'downloading'; percent: number }
  | { kind: 'permission' }
  | { kind: 'installing' }
  | { kind: 'error'; message: string };

/**
 * In the Android app only: a bar at the top when a newer APK is published.
 * From v1.0.3 "Update" downloads it inside the app and opens Android's install screen;
 * older apps open the download in the browser.
 * A needed update (older than LATEST_APP.minVersionCode) cannot be put off; an optional one can, for a day.
 */
export const AppUpdateBanner: React.FC = () => {
  const { t } = useLang();
  const [need, setNeed] = useState<'none' | 'optional' | 'required'>('none');
  const [phase, setPhase] = useState<Phase>({ kind: 'offer' });
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let cancelled = false;
    installedAppVersion().then((v) => {
      if (cancelled || v === null || v >= LATEST_APP.versionCode) return;
      if (v < LATEST_APP.minVersionCode) return setNeed('required');
      try {
        const later = Number(localStorage.getItem(LATER_KEY) || 0);
        if (Date.now() - later < LATER_HOURS * 3600 * 1000) return;
      } catch {
        /* no storage: just show it */
      }
      setNeed('optional');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const stopPolling = () => {
    if (poll.current) clearInterval(poll.current);
    poll.current = null;
  };
  useEffect(() => stopPolling, []);

  // The app opens links to other sites in the phone's browser, which downloads the APK
  const openInBrowser = () => {
    window.location.href = APP_DOWNLOAD_URL;
  };

  const update = useCallback(async () => {
    if (!canUpdateInApp()) return openInBrowser();
    try {
      const { status } = await startInAppUpdate();
      if (status === 'needs-permission') return setPhase({ kind: 'permission' });
      setPhase({ kind: 'downloading', percent: 0 });
      stopPolling();
      poll.current = setInterval(async () => {
        try {
          const p = await inAppUpdateProgress();
          if (p.state === 'downloading') setPhase({ kind: 'downloading', percent: p.percent });
          else if (p.state === 'installing') {
            stopPolling();
            setPhase({ kind: 'installing' });
          } else if (p.state === 'error') {
            stopPolling();
            setPhase({ kind: 'error', message: p.error || t('The update could not be downloaded.') });
          }
        } catch {
          /* ask again on the next tick */
        }
      }, 500);
    } catch (e) {
      setPhase({ kind: 'error', message: e instanceof Error && e.message ? e.message : t('The update could not be downloaded.') });
    }
  }, [t]);

  // Back from Android's "Install unknown apps" setting: carry on by itself
  useEffect(() => {
    if (phase.kind !== 'permission') return;
    const onVisible = () => document.visibilityState === 'visible' && void update();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [phase.kind, update]);

  if (need === 'none') return null;

  const later = () => {
    try {
      localStorage.setItem(LATER_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setNeed('none');
  };

  const title =
    phase.kind === 'downloading'
      ? t('Downloading the update… {p}%', { p: phase.percent })
      : phase.kind === 'permission'
      ? t('One more step')
      : phase.kind === 'installing'
      ? t('Tap Install to finish')
      : phase.kind === 'error'
      ? t('The update did not finish')
      : need === 'required'
      ? t('Please update the app')
      : t('A new version of the app is available');

  const detail =
    phase.kind === 'downloading'
      ? t('Keep the app open. This takes a few seconds.')
      : phase.kind === 'permission'
      ? t('Turn on "Allow from this source" for Solar Tracker, then come back. The update continues by itself.')
      : phase.kind === 'installing'
      ? t('Android asks you to confirm. Tap Install. Your work is kept.')
      : phase.kind === 'error'
      ? phase.message
      : need === 'required'
      ? t('This version has problems that are fixed in version {v}. Update now, then open the app again.', { v: LATEST_APP.versionName })
      : t('Version {v} is ready. Your work is kept when you update.', { v: LATEST_APP.versionName });

  const busy = phase.kind === 'downloading';

  return (
    <div
      className={`no-print sticky top-0 z-[70] px-4 py-3 text-base flex flex-wrap items-center gap-x-3 gap-y-2 ${
        need === 'required' || phase.kind === 'error' ? 'bg-red-600 text-white' : 'bg-brand-600 text-white'
      }`}
      role="alert"
    >
      <div className="flex-1 min-w-[12rem]">
        <div className="font-bold">{title}</div>
        <div className="text-sm opacity-90">{detail}</div>
        {busy && (
          <div className="mt-2 h-2 rounded-full bg-white/25 overflow-hidden" aria-hidden>
            <div className="h-full bg-white transition-all" style={{ width: `${phase.percent}%` }} />
          </div>
        )}
      </div>
      {busy ? (
        <Loader2 className="w-6 h-6 animate-spin" aria-hidden />
      ) : (
        <button onClick={() => void update()} className="px-4 py-2.5 rounded-xl bg-white text-slate-900 font-bold flex items-center gap-2">
          <Download className="w-5 h-5" />
          {phase.kind === 'offer' ? t('Update') : t('Try again')}
        </button>
      )}
      {phase.kind === 'error' && (
        <button onClick={openInBrowser} className="px-3 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 font-bold">
          {t('Download in browser')}
        </button>
      )}
      {need === 'optional' && phase.kind === 'offer' && (
        <button onClick={later} aria-label={t('Later')} className="px-3 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 font-bold flex items-center gap-1">
          <X className="w-5 h-5" />
          {t('Later')}
        </button>
      )}
    </div>
  );
};
