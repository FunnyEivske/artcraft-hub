import { AndroidCatalogEntry, AppReleaseInfo, HubUpdateInfo } from '../types';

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
  getInstalledVersionCode?: (pkg: string) => number;
  openApp: (pkg: string) => boolean;
  openExternalUrl: (url: string) => boolean;
  canPostNotifications?: () => boolean;
  requestNotificationPermission?: () => boolean;
  openNotificationSettings?: () => boolean;
  showUpdateNotification?: (title: string, body: string) => boolean;
  isInstalledFromPlayStore?: (pkg: string) => boolean;
  openPlayStore?: (pkg: string) => boolean;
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

export const PLAY_STORE_APPS: Record<string, string> = {
  krita: 'org.krita',
};

export const openInPlayStore = (pkg: string): void => {
  const bridge = getAndroidBridge();
  if (bridge?.openPlayStore && bridge.openPlayStore(pkg)) {
    return;
  }
  openExternalLink(`https://play.google.com/store/apps/details?id=${encodeURIComponent(pkg)}`);
};

export const isAppFromPlayStore = (pkg?: string): boolean => {
  if (!pkg) return false;
  try {
    return Boolean(getAndroidBridge()?.isInstalledFromPlayStore?.(pkg));
  } catch {
    return false;
  }
};

const ANDROID_CATALOG_RAW_URL =
  'https://raw.githubusercontent.com/FunnyEivske/openart-android-apps/main/android-catalog.json';
const ANDROID_CATALOG_API_URL =
  'https://api.github.com/repos/FunnyEivske/openart-android-apps/contents/android-catalog.json';
const HUB_LATEST_RELEASE_API_URL =
  'https://api.github.com/repos/FunnyEivske/artcraft-hub/releases/latest';

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches the live curated Android catalog directly via WebView networking (Chromium TLS stack)
 * and overlays any newer version_code / version_name entries onto the Rust-returned catalog.
 * Never throws; returns `apps` unchanged if offline.
 */
export const overlayFreshAndroidCatalog = async (
  apps: AppReleaseInfo[]
): Promise<AppReleaseInfo[]> => {
  let remoteApps: AndroidCatalogEntry[] | null = null;

  try {
    const resp = await fetchWithTimeout(
      `${ANDROID_CATALOG_RAW_URL}?t=${Date.now()}`,
      { cache: 'no-store' },
      10_000
    );
    if (resp.ok) {
      const json = (await resp.json()) as { apps?: AndroidCatalogEntry[] };
      if (Array.isArray(json?.apps) && json.apps.length > 0) {
        remoteApps = json.apps;
      }
    }
  } catch {
    // Fall through to GitHub Contents API
  }

  if (!remoteApps) {
    try {
      const resp = await fetchWithTimeout(
        ANDROID_CATALOG_API_URL,
        {
          cache: 'no-store',
          headers: { Accept: 'application/vnd.github.raw+json' },
        },
        10_000
      );
      if (resp.ok) {
        const json = (await resp.json()) as { apps?: AndroidCatalogEntry[] };
        if (Array.isArray(json?.apps) && json.apps.length > 0) {
          remoteApps = json.apps;
        }
      }
    } catch {
      return apps;
    }
  }

  if (!remoteApps) return apps;

  const byId = new Map<string, AndroidCatalogEntry>();
  for (const entry of remoteApps) {
    if (entry?.app_id) byId.set(entry.app_id, entry);
  }

  return apps.map((app) => {
    const live = byId.get(app.app_id);
    if (!live) return app;

    const currentCode = app.android_version_code ?? 0;
    const liveCode = live.version_code ?? 0;
    const cleanCurrent = (app.latest_version || '').replace(/^v/i, '').trim().split(/\s+/)[0] || '';
    const cleanLive = (live.version_name || '').replace(/^v/i, '').trim().split(/\s+/)[0] || '';

    const shouldOverlay =
      liveCode > currentCode ||
      (liveCode === currentCode &&
        cleanLive.length > 0 &&
        cleanLive !== cleanCurrent &&
        isNewerVersion(cleanLive, cleanCurrent));

    if (!shouldOverlay) return app;

    const apkUrl = live.apk_url ?? app.android_apk_url;
    const assetName = apkUrl ? apkUrl.split('?')[0].split('/').pop() || app.native_asset_name : app.native_asset_name;

    return {
      ...app,
      latest_version: live.version_name,
      android_version_code: live.version_code,
      release_name: `${live.name} ${live.version_name}`,
      release_notes: live.release_notes || app.release_notes,
      published_at: live.published_at || app.published_at,
      native_download_url: apkUrl ?? app.native_download_url,
      native_asset_name: assetName,
      android_apk_url: apkUrl,
      android_sha256: live.sha256 ?? undefined,
      upstream_commit: live.upstream_commit ?? undefined,
      stylus_ready: live.stylus_ready ?? app.stylus_ready,
    };
  });
};

/**
 * WebView fallback check for OpenArt Hub self-updates on Android when Rust reqwest cannot reach GitHub.
 */
export const overlayFreshHubUpdate = async (
  hubUpdate: HubUpdateInfo | null,
  currentVersion: string
): Promise<HubUpdateInfo | null> => {
  if (hubUpdate?.updateAvailable) return hubUpdate;

  try {
    const resp = await fetchWithTimeout(
      HUB_LATEST_RELEASE_API_URL,
      {
        cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json' },
      },
      8_000
    );
    if (!resp.ok) return hubUpdate;

    const data = (await resp.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const rawTag = (data.tag_name || '').trim();
    const cleanTag = rawTag.replace(/^v/i, '');
    const cleanCurrent = (currentVersion || '').replace(/^v/i, '').trim();
    if (!cleanTag || !isNewerVersion(cleanTag, cleanCurrent)) {
      return hubUpdate;
    }

    const assets = Array.isArray(data.assets) ? data.assets : [];
    const apkAsset =
      assets.find((a) => /arm64-v8a|aarch64/i.test(a.name || '') && /\.apk$/i.test(a.name || '')) ||
      assets.find((a) => /\.apk$/i.test(a.name || ''));

    if (!apkAsset?.browser_download_url) {
      return hubUpdate;
    }

    return {
      currentVersion: cleanCurrent,
      latestVersion: cleanTag,
      updateAvailable: true,
      releaseName: data.name || `OpenArt Hub ${rawTag}`,
      releaseNotes: data.body || 'Ny versjon av OpenArt Hub.',
      publishedAt: data.published_at || new Date().toISOString(),
      downloadUrl: apkAsset.browser_download_url,
      assetName: apkAsset.name || `OpenArt.Hub_v${cleanTag}_arm64-v8a.apk`,
    };
  } catch {
    return hubUpdate;
  }
};

/**
 * Merges live Android PackageManager install status, versionName & versionCode into the catalog list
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
      const installedCode = bridge.getInstalledVersionCode?.(pkg) ?? -1;
      const catalogCode = app.android_version_code ?? 0;
      // Strip trailing device/channel suffixes (e.g. Blender's "5.3.1 (S24 Ultra)")
      const cleanInstalled = installedVer.replace(/^v/i, '').trim().split(/\s+/)[0] || '';
      const cleanLatest = (app.latest_version || '').replace(/^v/i, '').trim().split(/\s+/)[0] || '';
      const isPlanned = cleanLatest.endsWith('-planned');
      const hasUpdate =
        Boolean(app.native_download_url) &&
        !isPlanned &&
        (catalogCode > 0 && installedCode > 0
          ? catalogCode > installedCode
          : cleanLatest.length > 0 &&
            cleanInstalled !== cleanLatest &&
            isNewerVersion(cleanLatest, cleanInstalled));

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

export const UPDATE_NOTIFICATIONS_OPT_IN_KEY = 'openart_update_notifications_opt_in';
export const LAST_NOTIFIED_UPDATE_SIG_KEY = 'openart_last_notified_update_sig';
export const UPDATE_PREFS_CHANGED_EVENT = 'openart-update-prefs-changed';

export const getUpdateNotificationsOptIn = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(UPDATE_NOTIFICATIONS_OPT_IN_KEY) === 'true';
  } catch {
    return false;
  }
};

export const setUpdateNotificationsOptIn = (enabled: boolean): void => {
  try {
    localStorage.setItem(UPDATE_NOTIFICATIONS_OPT_IN_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UPDATE_PREFS_CHANGED_EVENT, { detail: enabled }));
  }
};

export const notifyUserOfUpdatesIfOptedIn = (
  hubUpdate: HubUpdateInfo | null | undefined,
  updatedApps: AppReleaseInfo[],
  isNo: boolean
): boolean => {
  if (!getUpdateNotificationsOptIn()) return false;

  const parts: string[] = [];
  if (hubUpdate?.updateAvailable && hubUpdate.latestVersion) {
    parts.push(`hub:${hubUpdate.latestVersion}`);
  }
  const sortedApps = [...updatedApps]
    .filter((a) => a.status === 'UpdateAvailable')
    .sort((a, b) => a.app_id.localeCompare(b.app_id));
  for (const app of sortedApps) {
    parts.push(`${app.app_id}:${app.latest_version}`);
  }

  if (parts.length === 0) return false;

  const sig = parts.join('|');
  try {
    if (localStorage.getItem(LAST_NOTIFIED_UPDATE_SIG_KEY) === sig) {
      return false;
    }
  } catch {
    // ignore
  }

  const hasHub = Boolean(hubUpdate?.updateAvailable && hubUpdate.latestVersion);
  const appCount = sortedApps.length;

  const title = isNo ? 'Ny oppdatering tilgjengelig' : 'New update available';
  let summary: string;
  if (hasHub && appCount > 0) {
    summary = isNo
      ? `OpenArt Hub v${hubUpdate!.latestVersion} og ${appCount} ${appCount === 1 ? 'app' : 'apper'} kan oppdateres.`
      : `OpenArt Hub v${hubUpdate!.latestVersion} and ${appCount} ${appCount === 1 ? 'app' : 'apps'} can be updated.`;
  } else if (hasHub) {
    summary = isNo
      ? `OpenArt Hub v${hubUpdate!.latestVersion} er klar til installasjon.`
      : `OpenArt Hub v${hubUpdate!.latestVersion} is ready to install.`;
  } else {
    summary = isNo
      ? `${appCount} ${appCount === 1 ? 'app' : 'apper'} har en ny versjon tilgjengelig.`
      : `${appCount} ${appCount === 1 ? 'app' : 'apps'} have a new version available.`;
  }

  const body = isNo
    ? `${summary} Helt valgfritt — oppdater når det passer deg.`
    : `${summary} Completely optional — update whenever it suits you.`;

  let notified = false;
  const bridge = getAndroidBridge();
  if (bridge?.showUpdateNotification) {
    notified = Boolean(bridge.showUpdateNotification(title, body));
  } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
      notified = true;
    } catch {
      notified = false;
    }
  }

  if (notified) {
    try {
      localStorage.setItem(LAST_NOTIFIED_UPDATE_SIG_KEY, sig);
    } catch {
      // ignore
    }
  }
  return notified;
};
