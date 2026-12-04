'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, Check, Loader2, MapPin, RotateCcw, X } from 'lucide-react';
import { useLang } from '@/i18n/LanguageContext';
import { GeoTag } from '@/types';
import { captureStampedFrame } from '@/lib/geoPhoto';
import { MAX_FIX_AGE_MS, MAX_PHOTO_ACCURACY_M } from '@/lib/photoRules';
import { useApp } from '@/context/AppContext';
import { checkVillages, formatDistance } from '@/lib/fence';
import { isLimitedToVillages, villageLabel, villagesOf } from '@/lib/workArea';
import { ExpectedPlace, PlaceFinder, loadPlaceFinder } from '@/lib/placeFinder';
import { useBackClose } from '@/lib/backNav';
import { isNativeApp } from '@/lib/nativeApp';

export interface CapturedPhoto {
  url: string;
  capturedAt: string;
  geo: GeoTag;
}

type Fix = { latitude: number; longitude: number; accuracy: number; at: number };


/**
 * Full-screen camera inside the app. This is the only way to add a photo:
 * there is no file picker, so photos cannot be uploaded from the phone's gallery or a computer.
 * The shutter works only once the phone knows where it is, and the location is printed on the photo.
 * For installers, the shutter also works only inside one of the villages the office gave them
 * (unless `villageCheck` is false: survey photos while SURVEY_VILLAGE_CHECK is on hold).
 */
export const CameraCapture: React.FC<{
  /** Printed on the photo, e.g. "AP-GNT-2026-003 · Roof photo 1" */
  stampLabel: string;
  /**
   * Where the home is. The address printed on the photo is worked out from the phone's GPS
   * (never this one); the shutter works only at this place: its mandal, or its district
   * when the mandal cannot be checked. Leave out to print the location without checking it.
   */
  homePlace?: ExpectedPlace;
  title: string;
  onCapture: (photo: CapturedPhoto) => void;
  onClose: () => void;
  /** Must the photo be inside the installer's villages? Default yes. The location is required and printed either way. */
  villageCheck?: boolean;
}> = ({ stampLabel, homePlace, title, onCapture, onClose, villageCheck = true }) => {
  const { t } = useLang();
  // The phone's Back button closes the camera instead of leaving the screen
  useBackClose(true, onClose);
  const { currentUser, villages } = useApp();
  const limited = villageCheck && isLimitedToVillages(currentUser);
  const myVillages = limited ? villagesOf(currentUser, villages) : [];
  const videoRef = useRef<HTMLVideoElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [fix, setFix] = useState<Fix | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoBlocked, setGeoBlocked] = useState(false);
  const [shot, setShot] = useState<CapturedPhoto | null>(null);
  // The map of Andhra Pradesh, to find the real address from the GPS
  const [finder, setFinder] = useState<PlaceFinder | null>(null);
  const [finderFailed, setFinderFailed] = useState(false);
  const [now, setNow] = useState(Date.now());
  // Difference between the server's clock and the phone's, so the printed time cannot be faked by changing the phone clock
  const [clockOffset, setClockOffset] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const sent = Date.now();
    fetch('/api/time', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(({ now: serverNow }: { now: number }) => {
        const got = Date.now();
        if (!cancelled) setClockOffset(serverNow + (got - sent) / 2 - got);
      })
      .catch(() => undefined); // offline: the phone clock is used and the photo says so
    return () => {
      cancelled = true;
    };
  }, []);

  // Camera
  useEffect(() => {
    setCameraReady(false);
    setCameraError(null);
    if (!window.isSecureContext) {
      setCameraError(t('The camera only works on a secure (https) link. Ask the office for the correct app link.'));
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(t('This browser cannot use the camera. Please open the app in Chrome.'));
      return;
    }
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
      .then(async (s) => {
        if (cancelled) return s.getTracks().forEach((tr) => tr.stop());
        stream = s;
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = s;
        await v.play().catch(() => undefined);
        setCameraReady(true);
      })
      .catch((e: DOMException) => {
        if (cancelled) return;
        setCameraError(
          e?.name === 'NotAllowedError'
            ? isNativeApp()
              ? t('Camera permission is off. Open phone Settings → Apps → Solar Tracker → Permissions, allow Camera, then tap Try again.')
              : t('Camera permission is off. Allow the camera for this app in your browser settings, then tap Try again.')
            : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError'
            ? t('No camera was found on this device.')
            : t('The camera could not be started. Close other apps that use the camera, then tap Try again.')
        );
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((tr) => tr.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  // Location: keep following it while the camera is open
  useEffect(() => {
    setGeoError(null);
    setGeoBlocked(false);
    if (!navigator.geolocation) {
      setGeoBlocked(true);
      setGeoError(t('This device cannot find its location, so photos cannot be taken.'));
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setGeoError(null);
        setGeoBlocked(false);
        setFix({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy, at: Date.now() });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGeoBlocked(true);
          setGeoError(
            isNativeApp()
              ? t('Location permission is off. Every photo must have a location: open phone Settings → Apps → Solar Tracker → Permissions, allow Location, then tap Try again.')
              : t('Location permission is off. Every photo must have a location, so allow location for this app in your browser settings, then tap Try again.')
          );
        } else {
          // With Location off, Android gives no answer at all and this times out
          setGeoBlocked(true);
          setGeoError(
            t('No location. Is Location turned on? Swipe down from the top of the screen and tap Location to turn it on, then tap Try again. If it is on, stand in the open.')
          );
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
    return () => navigator.geolocation.clearWatch(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  // Tick so an old location is noticed
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setFinderFailed(false);
    loadPlaceFinder()
      .then((f) => !cancelled && setFinder(f))
      .catch(() => !cancelled && setFinderFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Esc closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const recentFix = fix && now - fix.at < MAX_FIX_AGE_MS ? fix : null;
  // Only a precise, fresh location is printed on a photo
  const freshFix = recentFix && recentFix.accuracy <= MAX_PHOTO_ACCURACY_M ? recentFix : null;
  // Installers: only inside one of their villages
  const where = limited && freshFix ? checkVillages(freshFix, myVillages) : null;
  const outside = limited && (!myVillages.length || (where !== null && !where.inside));
  // The real address at this spot, and whether it is the home's place
  const placeCheck = freshFix && finder ? finder.verify(freshFix, homePlace) : null;
  const wrongPlace = !!placeCheck && !placeCheck.ok;
  const canShoot = cameraReady && !!freshFix && !outside && !!placeCheck && !wrongPlace && !shot;

  const takePhoto = () => {
    const v = videoRef.current;
    if (!v || !freshFix || !v.videoWidth || outside || !placeCheck || !placeCheck.ok) return;
    try {
      const clockChecked = clockOffset !== null;
      const takenAt = Date.now() + (clockOffset ?? 0);
      const { url, capturedAt } = captureStampedFrame(v, freshFix, stampLabel, takenAt, clockChecked, placeCheck.address);
      setShot({
        url,
        capturedAt,
        geo: {
          latitude: freshFix.latitude,
          longitude: freshFix.longitude,
          accuracy: freshFix.accuracy,
          capturedAt,
          takenAt,
          clockChecked,
        },
      });
    } catch {
      setCameraError(t('The photo could not be taken. Please try again.'));
    }
  };

  const retry = () => {
    setShot(null);
    setFix(null);
    setAttempt((n) => n + 1);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black text-white flex flex-col" role="dialog" aria-modal="true" aria-label={title}>
      {/* Top bar */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-black/80">
        <div className="min-w-0">
          <div className="text-base font-bold truncate">{title}</div>
          <div className="text-sm text-slate-300 truncate">{stampLabel}</div>
          {placeCheck && <div className="text-xs text-slate-400 truncate">📍 {placeCheck.address}</div>}
        </div>
        <button type="button" onClick={onClose} aria-label={t('Close camera')} className="w-12 h-12 flex-shrink-0 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center">
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* Camera view or taken photo */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center bg-black">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`max-w-full max-h-full object-contain ${shot || cameraError ? 'hidden' : ''}`}
        />
        {shot && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot.url} alt={title} className="max-w-full max-h-full object-contain" />
        )}
        {!cameraReady && !cameraError && !shot && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-300" role="status">
            <Loader2 className="w-10 h-10 animate-spin" />
            {t('Starting camera…')}
          </div>
        )}
        {cameraError && (
          <div className="max-w-md mx-4 p-5 rounded-2xl bg-white text-slate-900 space-y-3 text-center" role="alert">
            <AlertTriangle className="w-10 h-10 mx-auto text-amber-600" />
            <p className="text-base font-semibold">{cameraError}</p>
            <button type="button" onClick={retry} className="px-5 py-3 bg-brand-600 text-white rounded-xl text-base font-bold">
              {t('Try again')}
            </button>
          </div>
        )}
      </div>

      {/* Location status */}
      <div
        className={`px-4 py-2.5 text-sm font-semibold flex items-center gap-2 ${
          freshFix && !outside && placeCheck?.ok ? 'bg-emerald-700' : geoBlocked || outside || wrongPlace || finderFailed ? 'bg-red-700' : 'bg-amber-600'
        }`}
        role="status"
      >
        <MapPin className="w-5 h-5 flex-shrink-0" />
        {limited && !myVillages.length ? (
          <span>{t('The office has not given you any villages yet. Call the office.')}</span>
        ) : freshFix && where && !where.inside ? (
          <span>
            {where.nearest
              ? t('You are {d} outside {place}. You can only take photos inside your villages.', {
                  d: formatDistance(where.nearest.metres),
                  place: villageLabel(where.nearest.village),
                })
              : t('You are outside your villages.')}
          </span>
        ) : freshFix && finderFailed ? (
          <span>{t('Could not load the map to check the address. Connect to the internet once, then try again.')}</span>
        ) : freshFix && placeCheck && !placeCheck.ok ? (
          <span>
            {placeCheck.here
              ? t('You are in {mandal} mandal, {district} district, {state}. This home is in {home}. Take the photo at the home.', {
                  mandal: placeCheck.here.mandal,
                  district: placeCheck.here.district,
                  state: placeCheck.here.state,
                  home: placeCheck.home,
                })
              : t('You are outside Andhra Pradesh and Telangana. This home is in {home}. Take the photo at the home.', { home: placeCheck.home })}
          </span>
        ) : freshFix && !placeCheck ? (
          <span className="flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
            {t('Checking the address at this spot…')}
          </span>
        ) : freshFix ? (
          <span>
            {where?.inside && <>{t('Inside {place}', { place: villageLabel(where.inside) })} · </>}
            {t('Location found')}: {freshFix.latitude.toFixed(5)}, {freshFix.longitude.toFixed(5)} · ±{Math.round(freshFix.accuracy)} m
          </span>
        ) : recentFix ? (
          <span className="flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
            {t('Signal not strong enough yet (±{m} m). Need ±{max} m or better — move to an open spot.', {
              m: Math.round(recentFix.accuracy),
              max: MAX_PHOTO_ACCURACY_M,
            })}
          </span>
        ) : (
          <span className="flex items-center gap-2">
            {!geoBlocked && <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />}
            {geoError || t('Finding your location… Photos need a location.')}
          </span>
        )}
        {(geoBlocked || (freshFix && finderFailed)) && (
          <button type="button" onClick={retry} className="ml-auto px-3 py-1.5 bg-white text-red-800 rounded-lg font-bold">
            {t('Try again')}
          </button>
        )}
      </div>

      {/* Buttons */}
      <div className="px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-black/90 flex items-center justify-center gap-3">
        {shot ? (
          <>
            <button type="button" onClick={() => setShot(null)} className="flex-1 max-w-[200px] py-3.5 rounded-xl border-2 border-white/60 text-base font-bold flex items-center justify-center gap-2">
              <RotateCcw className="w-5 h-5" />
              {t('Take again')}
            </button>
            <button type="button" onClick={() => onCapture(shot)} className="flex-1 max-w-[200px] py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-base font-bold flex items-center justify-center gap-2">
              <Check className="w-5 h-5" />
              {t('Use this photo')}
            </button>
          </>
        ) : (
          <button type="button"
            onClick={takePhoto}
            disabled={!canShoot}
            aria-label={t('Take photo')}
            className="w-20 h-20 rounded-full border-4 border-white bg-white/20 enabled:hover:bg-white/40 disabled:opacity-40 flex items-center justify-center"
          >
            <Camera className="w-9 h-9" />
          </button>
        )}
      </div>
    </div>
  );
};
