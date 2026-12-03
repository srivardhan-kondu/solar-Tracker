'use client';

import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { useLang } from '@/i18n/LanguageContext';
import { APP_DOWNLOAD_URL, LATEST_APP, installedAppVersion } from '@/lib/appVersion';

const LATER_KEY = 'SOLAR_TRACKER_UPDATE_LATER';
const LATER_HOURS = 24;

/**
 * In the Android app only: a bar at the top when a newer APK is published.
 * A needed update (older than LATEST_APP.minVersionCode) cannot be put off; an optional one can, for a day.
 */
export const AppUpdateBanner: React.FC = () => {
  const { t } = useLang();
  const [state, setState] = useState<'none' | 'optional' | 'required'>('none');

  useEffect(() => {
    let cancelled = false;
    installedAppVersion().then((v) => {
      if (cancelled || v === null || v >= LATEST_APP.versionCode) return;
      if (v < LATEST_APP.minVersionCode) return setState('required');
      try {
        const later = Number(localStorage.getItem(LATER_KEY) || 0);
        if (Date.now() - later < LATER_HOURS * 3600 * 1000) return;
      } catch {
        /* no storage: just show it */
      }
      setState('optional');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === 'none') return null;

  const later = () => {
    try {
      localStorage.setItem(LATER_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setState('none');
  };

  // The app opens links to other sites in the phone's browser, which downloads the APK
  const update = () => {
    window.location.href = APP_DOWNLOAD_URL;
  };

  return (
    <div
      className={`no-print sticky top-0 z-[70] px-4 py-3 text-base flex flex-wrap items-center gap-x-3 gap-y-2 ${
        state === 'required' ? 'bg-red-600 text-white' : 'bg-brand-600 text-white'
      }`}
      role="alert"
    >
      <div className="flex-1 min-w-[12rem]">
        <div className="font-bold">
          {state === 'required' ? t('Please update the app') : t('A new version of the app is available')}
        </div>
        <div className="text-sm opacity-90">
          {state === 'required'
            ? t('This version has problems that are fixed in version {v}. Update now, then open the app again.', { v: LATEST_APP.versionName })
            : t('Version {v} is ready. Your work is kept when you update.', { v: LATEST_APP.versionName })}
        </div>
      </div>
      <button onClick={update} className="px-4 py-2.5 rounded-xl bg-white text-slate-900 font-bold flex items-center gap-2">
        <Download className="w-5 h-5" />
        {t('Update')}
      </button>
      {state === 'optional' && (
        <button onClick={later} aria-label={t('Later')} className="px-3 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 font-bold flex items-center gap-1">
          <X className="w-5 h-5" />
          {t('Later')}
        </button>
      )}
    </div>
  );
};
