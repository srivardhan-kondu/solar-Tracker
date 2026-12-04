'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MapPinOff } from 'lucide-react';
import { useLang } from '@/i18n/LanguageContext';
import { isNativeApp } from '@/lib/nativeApp';

type State = 'checking' | 'ok' | 'off' | 'denied';

/**
 * Every survey photo needs the phone's location. This checks it as soon as the survey screen opens and,
 * if the location is off (or not allowed), asks the person to turn it on before they start.
 * With Location turned off, Android gives the app no answer at all, so "no location within a few seconds"
 * is read as "Location is off". It checks again when the person comes back from the phone's settings.
 */
export const LocationCheck: React.FC = () => {
  const { t } = useLang();
  const [state, setState] = useState<State>('checking');
  const busy = useRef(false);
  const [checkingAgain, setCheckingAgain] = useState(false);

  const check = useCallback(() => {
    if (busy.current) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setState('off');
      return;
    }
    busy.current = true;
    setCheckingAgain(true);
    navigator.geolocation.getCurrentPosition(
      () => {
        busy.current = false;
        setCheckingAgain(false);
        setState('ok');
      },
      (err) => {
        busy.current = false;
        setCheckingAgain(false);
        setState(err.code === err.PERMISSION_DENIED ? 'denied' : 'off');
      },
      // Any recent fix will do: this only checks that Location is on. High accuracy, like the camera:
      // a phone set to GPS only gives no answer to a low-accuracy request
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5 * 60 * 1000 }
    );
  }, []);

  useEffect(() => {
    check();
    // Back from the phone's settings (or the quick settings panel): check again
    const again = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', again);
    window.addEventListener('focus', again);
    return () => {
      document.removeEventListener('visibilitychange', again);
      window.removeEventListener('focus', again);
    };
  }, [check]);

  // Still off: keep checking now and then, so the message goes away by itself once it is on
  useEffect(() => {
    if (state !== 'off' && state !== 'denied') return;
    const id = setInterval(check, 15000);
    return () => clearInterval(id);
  }, [state, check]);

  if (state === 'ok' || state === 'checking') return null;

  return (
    <div className="p-4 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 flex items-start gap-3" role="alert">
      <MapPinOff className="w-7 h-7 flex-shrink-0 text-red-600" />
      <div className="flex-1 space-y-2">
        <div className="text-lg font-bold">{state === 'denied' ? t('Location is not allowed') : t('Please turn on Location')}</div>
        <p className="text-base">
          {state === 'denied'
            ? isNativeApp()
              ? t('Every survey photo needs the location. Open phone Settings → Apps → Solar Tracker → Permissions, allow Location, then come back.')
              : t('Every survey photo needs the location. Allow location for this site in your browser settings, then come back.')
            : t('Every survey photo needs the location, and this phone is not giving one. Swipe down from the top of the screen and tap Location to turn it on, then come back.')}
        </p>
        <button
          onClick={check}
          disabled={checkingAgain}
          className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-70 text-white text-base font-bold flex items-center gap-2"
        >
          {checkingAgain && <Loader2 className="w-5 h-5 animate-spin" />}
          {checkingAgain ? t('Checking…') : t('Check again')}
        </button>
      </div>
    </div>
  );
};
