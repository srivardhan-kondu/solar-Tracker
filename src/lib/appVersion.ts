/**
 * The Android app (APK) and its updates.
 *
 * The app opens this website, so most changes reach everyone without a new APK. Only changes to
 * the app itself need one. When a new APK is published as the latest GitHub release (tag v<versionName>,
 * file SolarTracker.apk):
 *   1. set LATEST_APP below: versionCode and versionName (from android/app/build.gradle) and the
 *      file's sha256 (shasum -a 256 SolarTracker.apk)
 *   2. if older apps must not be used any more, raise minVersionCode too
 *   3. release the website: every older app then shows "Update available"
 * Publish the APK first. Apps from v1.0.3 download it themselves and check the sha256 before
 * installing; older apps open the download in the browser.
 */
export const LATEST_APP = {
  versionCode: 3,
  versionName: '1.0.3',
  /** Apps older than this must update: v1.0.0 and v1.0.1 close when "Take photo" is tapped */
  minVersionCode: 2,
  /** SHA-256 of that release's SolarTracker.apk: the app refuses a downloaded file that does not match */
  sha256: '4905461a4118188830776ed95959b7fd68c91c2212f457ca85561d2ac5d12a4e',
};

/** Always the newest APK (the latest GitHub release keeps the file name SolarTracker.apk) */
export const APP_DOWNLOAD_URL = 'https://github.com/srivardhan-kondu/solar-Tracker/releases/latest/download/SolarTracker.apk';

/** Exactly the release in LATEST_APP, for the in-app update (its sha256 is checked) */
export const latestApkUrl = () =>
  `https://github.com/srivardhan-kondu/solar-Tracker/releases/download/v${LATEST_APP.versionName}/SolarTracker.apk`;

type Capacitor = {
  isNativePlatform?: () => boolean;
  nativePromise?: (plugin: string, method: string, options?: Record<string, unknown>) => Promise<unknown>;
  PluginHeaders?: { name: string; methods?: { name: string }[] }[];
};

/**
 * The versionCode of the installed Android app, or null in a normal browser.
 * Apps before getInfo existed are recognised by what they contain:
 * v1.0.2 has the AppTools plugin, v1.0.0 and v1.0.1 do not.
 */
export const installedAppVersion = async (): Promise<number | null> => {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: Capacitor }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  const tools = cap.PluginHeaders?.find((p) => p.name === 'AppTools');
  if (!tools) return 1;
  if (!tools.methods?.some((m) => m.name === 'getInfo') || !cap.nativePromise) return 2;
  try {
    const info = (await cap.nativePromise('AppTools', 'getInfo')) as { versionCode?: number };
    return typeof info?.versionCode === 'number' ? info.versionCode : 2;
  } catch {
    return 2;
  }
};

const capacitor = () => (typeof window === 'undefined' ? undefined : (window as unknown as { Capacitor?: Capacitor }).Capacitor);

/** From v1.0.3 the app can download and install an update itself */
export const canUpdateInApp = () => {
  const cap = capacitor();
  const tools = cap?.PluginHeaders?.find((p) => p.name === 'AppTools');
  return !!cap?.nativePromise && !!tools?.methods?.some((m) => m.name === 'installUpdate') && /^[0-9a-f]{64}$/.test(LATEST_APP.sha256);
};

/** Start the in-app update. "needs-permission": Android's "Install unknown apps" setting was opened */
export const startInAppUpdate = async () =>
  (await capacitor()!.nativePromise!('AppTools', 'installUpdate', { url: latestApkUrl(), sha256: LATEST_APP.sha256 })) as {
    status: 'downloading' | 'needs-permission';
  };

export type UpdateProgress = { state: 'idle' | 'downloading' | 'installing' | 'error'; percent: number; error?: string };

export const inAppUpdateProgress = async () => (await capacitor()!.nativePromise!('AppTools', 'getUpdateProgress')) as UpdateProgress;
