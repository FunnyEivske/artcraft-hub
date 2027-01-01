import { AppReleaseInfo } from '../types';

export interface OpenArtAndroidDeviceInfo {
  manufacturer?: string;
  model?: string;
  sdkInt?: number;
  widthPx?: number;
  heightPx?: number;
  density?: number;
  smallestWidthDp?: number;
  canInstallPackages?: boolean;
}

export interface OpenArtAndroidBridge {
  isAndroid: () => boolean;
  getDeviceInfo: () => string;
  setSystemBars: (isDark: boolean, colorHex: string) => void;
  canInstallPackages: () => boolean;
  openUnknownAppsSettings: () => boolean;
  installApk: (apkPath: string) => boolean;
  isPackageInstalled: (pkg: string) => boolean;
  getInstalledVersion: (pkg: string) => string;
  openApp: (pkg: string) => boolean;
  openExternalUrl: (url: string) => boolean;
}

declare global {
  interface Window {
    OpenArtAndroid?: OpenArtAndroidBridge;
  }
}

export const getAndroidBridge = (): OpenArtAndroidBridge | null => {
  if (typeof window === 'undefined') return null;
  return window.OpenArtAndroid ?? null;
};

export const isAndroidPlatform = (os?: string | null): boolean => {
  if (os === 'android') return true;
  if (getAndroidBridge()?.isAndroid?.()) return true;
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) return true;
  return false;
};

export const getAndroidDeviceInfo = (): OpenArtAndroidDeviceInfo | null => {
  const bridge = getAndroidBridge();
  if (!bridge) return null;
  try {
    return JSON.parse(bridge.getDeviceInfo() || '{}') as OpenArtAndroidDeviceInfo;
  } catch {
    return null;
  }
};

export const syncAndroidSystemBars = (resolvedTheme?: 'dark' | 'oled' | 'light') => {
  const bridge = getAndroidBridge();
  if (!bridge) return;
  try {
    const activeTheme =
      resolvedTheme ||
      ((document.documentElement.getAttribute('data-theme') as 'dark' | 'oled' | 'light' | null) ?? 'dark');
    if (activeTheme === 'light') {
      bridge.setSystemBars(false, '#ffffff');
    } else if (activeTheme === 'oled') {
      bridge.setSystemBars(true, '#0b0c10');
    } else {
      bridge.setSystemBars(true, '#16181f');
    }
  } catch {
    // ignore
  }
};

export const openExternalLink = (url: string) => {
  const bridge = getAndroidBridge();
  if (bridge?.openExternalUrl) {
    if (bridge.openExternalUrl(url)) return;
  }
  window.open(url, '_blank', 'noreferrer');
};

/**
 * Merges live Android PackageManager install status & versionName into the catalog list
 * so installing/updating an APK via the Android package installer immediately updates the UI.
 */
export const mergeAndroidInstallState = (apps: AppReleaseInfo[]): AppReleaseInfo[] => {
  const bridge = getAndroidBridge();
  if (!bridge) return apps;

  return apps.map((app) => {
    const pkg = app.android_package_name;
    if (!pkg) return app;
    try {
      const installed = bridge.isPackageInstalled(pkg);
      if (!installed) {
        return {
          ...app,
          status: 'NotInstalled',
          installed_version: undefined,
          installed_type: undefined,
        };
      }
      const installedVer = bridge.getInstalledVersion(pkg) || app.latest_version;
      const cleanInstalled = installedVer.replace(/^v/i, '').trim();
      const cleanLatest = (app.latest_version || '').replace(/^v/i, '').trim();
      const isPlanned = cleanLatest.endsWith('-planned');
      const hasUpdate =
        Boolean(app.native_download_url) &&
        !isPlanned &&
        cleanLatest.length > 0 &&
        cleanInstalled !== cleanLatest &&
        isNewerVersion(cleanLatest, cleanInstalled);

      return {
        ...app,
        status: hasUpdate ? 'UpdateAvailable' : 'Installed',
        installed_version: installedVer,
        installed_type: 'native',
      };
    } catch {
      return app;
    }
  });
};

const isNewerVersion = (candidate: string, current: string): boolean => {
  const parse = (v: string) => {
    const [core, pre = ''] = v.split('-', 2);
    const nums = core.split('.').map((n) => parseInt(n, 10) || 0);
    const preNumMatch = pre.match(/(\d+)$/);
    return { nums, preNum: preNumMatch ? parseInt(preNumMatch[1], 10) : 0, hasPre: pre.length > 0 };
  };
  const a = parse(candidate);
  const b = parse(current);
  const len = Math.max(a.nums.length, b.nums.length);
  for (let i = 0; i < len; i++) {
    const x = a.nums[i] ?? 0;
    const y = b.nums[i] ?? 0;
    if (x !== y) return x > y;
  }
  if (a.hasPre && b.hasPre) return a.preNum > b.preNum;
  return !a.hasPre && b.hasPre;
};
