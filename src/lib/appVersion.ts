/**
 * The Android app (APK) and its updates.
 *
 * The app opens this website, so most changes reach everyone without a new APK. Only changes to
 * the app itself need one. When a new APK is published as the latest GitHub release:
 *   1. raise LATEST_APP below to its versionCode and versionName (from android/app/build.gradle)
 *   2. if older apps must not be used any more, raise minVersionCode too
 *   3. release the website: every older app then shows "Update available"
 * Publish the APK first: the link below always gives the latest release.
 */
export const LATEST_APP = {
  versionCode: 2,
  versionName: '1.0.2',
  /** Apps older than this must update: v1.0.0 and v1.0.1 close when "Take photo" is tapped */
  minVersionCode: 2,
};

/** Always the newest APK (the latest GitHub release keeps the file name SolarTracker.apk) */
export const APP_DOWNLOAD_URL = 'https://github.com/srivardhan-kondu/solar-Tracker/releases/latest/download/SolarTracker.apk';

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
