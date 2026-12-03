import * as XLSX from 'xlsx';

/**
 * The Android app is a shell that opens this website. It adds window.Capacitor, and an "AppTools"
 * plugin for the two things an Android WebView cannot do by itself: download a file and print.
 * In a normal browser none of this exists and the usual browser behaviour is used.
 */

type Capacitor = {
  isNativePlatform?: () => boolean;
  nativePromise?: (plugin: string, method: string, options?: Record<string, unknown>) => Promise<unknown>;
};

const cap = (): Capacitor | undefined => (typeof window === 'undefined' ? undefined : (window as unknown as { Capacitor?: Capacitor }).Capacitor);

/** True inside the Android app */
export const isNativeApp = () => !!cap()?.isNativePlatform?.() && !!cap()?.nativePromise;

/** Save an Excel workbook: a normal download in a browser, the phone's Downloads folder in the app */
export const saveWorkbook = async (wb: XLSX.WorkBook, fileName: string) => {
  const c = cap();
  if (!isNativeApp() || !c?.nativePromise) {
    XLSX.writeFile(wb, fileName);
    return;
  }
  const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }) as string;
  try {
    await c.nativePromise('AppTools', 'saveFile', {
      name: fileName,
      base64,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  } catch (e) {
    // An older app without the AppTools plugin: say so instead of failing silently
    window.alert(e instanceof Error && e.message ? e.message : 'The file could not be saved. Please update the app.');
  }
};

/** Print the page: the browser's print in a browser, Android's print screen (print or save as PDF) in the app */
export const printPage = async (name = 'Solar Tracker') => {
  const c = cap();
  if (!isNativeApp() || !c?.nativePromise) {
    window.print();
    return;
  }
  try {
    await c.nativePromise('AppTools', 'print', { name });
  } catch (e) {
    window.alert(e instanceof Error && e.message ? e.message : 'Printing could not be opened. Please update the app.');
  }
};
