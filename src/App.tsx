import { useState, useEffect, useCallback } from 'react';
import { Header } from './components/Header';
import { Sidebar, HubTab } from './components/Sidebar';
import { HomeView } from './components/HomeView';
import { AppHubView } from './components/AppHubView';
import { ProjectsView } from './components/ProjectsView';
import { PalettesView } from './components/PalettesView';
import { UpdateCenterView } from './components/UpdateCenterView';
import { UpdateNotificationModal } from './components/UpdateNotificationModal';
import { SettingsView } from './components/SettingsView';
import { FirstTimeSetupModal } from './components/FirstTimeSetupModal';
import { ChangelogModal } from './components/ChangelogModal';
import { CommandPalette } from './components/CommandPalette';
import { InstallQueueDrawer } from './components/InstallQueueDrawer';
import { MobileCompanionModal } from './components/MobileCompanionModal';
import {
  AppReleaseInfo,
  ColorPalette,
  DownloadProgressPayload,
  HubUpdateInfo,
  RecentProjectFile,
  SmartProject,
  SystemInfo,
  ScannerSettings,
} from './types';
import {
  HUB_FALLBACK_VERSION,
  checkGithubReleases,
  checkHubAppUpdate,
  createSmartProject,
  discoverAllRecentFiles,
  downloadAndInstallHubUpdate,
  getSystemInfo,
  getScannerSettings,
  installOrUpdateApp,
  launchApp,
  loadPalettes,
  onDownloadProgress,
  onProjectsUpdated,
  savePalettes,
  scanProjectsAndFiles,
  uninstallApp,
  logClientDiagnostic,
} from './services/tauri';
import { getStoredTheme, setTheme, ThemeMode } from './services/theme';
import { CheckCircle2, AlertCircle, Copy, Check, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useInstallQueue } from './services/installQueue';
import { listen } from '@tauri-apps/api/event';
import {
  UPDATE_PREFS_CHANGED_EVENT,
  getAndroidBridge,
  getUpdateNotificationsOptIn,
  isAndroidPlatform,
  isAppFromPlayStore,
  mergeAndroidInstallState,
  notifyUserOfUpdatesIfOptedIn,
  openInPlayStore,
  overlayFreshAndroidCatalog,
  overlayFreshHubUpdate,
  setUpdateNotificationsOptIn,
  syncAndroidSystemBars,
} from './services/android';
import { isTauri } from './services/tauri';

const RECENT_APPS_KEY = 'openart_recent_launched_apps';
const SNOOZE_PREFIX = 'openart_snoozed_update_';
const SIDEBAR_COLLAPSED_KEY = 'openart_sidebar_collapsed';

export function App() {
  const { t, i18n } = useTranslation();
  const isNo = i18n.language === 'nb' || i18n.language?.startsWith('no');
  const [activeTab, setActiveTab] = useState<HubTab>('home');
  const [selectedCategory, setSelectedCategory] = useState<string>('Alle');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [showMobileGuide, setShowMobileGuide] = useState(false);

  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [apps, setApps] = useState<AppReleaseInfo[]>([]);
  const [projects, setProjects] = useState<SmartProject[]>([]);
  const [recentFiles, setRecentFiles] = useState<RecentProjectFile[]>([]);
  const [palettes, setPalettes] = useState<ColorPalette[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isRefreshingRecent, setIsRefreshingRecent] = useState(false);
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, DownloadProgressPayload>>({});
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [toastCopied, setToastCopied] = useState(false);

  const [recentLaunchedAppIds, setRecentLaunchedAppIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(RECENT_APPS_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [notifyingUpdateApp, setNotifyingUpdateApp] = useState<AppReleaseInfo | null>(null);
  const [hubUpdate, setHubUpdate] = useState<HubUpdateInfo | null>(null);
  const [updateNotificationsOptIn, setUpdateNotificationsOptInState] = useState<boolean>(() =>
    getUpdateNotificationsOptIn()
  );
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);
  const [onboardingSettings, setOnboardingSettings] = useState<ScannerSettings | null>(null);
  const [showChangelogModal, setShowChangelogModal] = useState(false);

  const hubVersion = systemInfo?.hub_version || hubUpdate?.currentVersion || HUB_FALLBACK_VERSION;

  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastCopied(false);
    setToastMessage({ text, type });
    if (type === 'error') {
      logClientDiagnostic('ERROR', 'ui_toast', text);
      setTimeout(() => setToastMessage((curr) => (curr?.text === text ? null : curr)), 8000);
    } else {
      setTimeout(() => setToastMessage((curr) => (curr?.text === text ? null : curr)), 3500);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const cycleTheme = useCallback(() => {
    const order: ThemeMode[] = ['dark', 'oled', 'light', 'system'];
    const curr = getStoredTheme();
    const next = order[(order.indexOf(curr) + 1) % order.length];
    setTheme(next);
    showToast(`Tema: ${next.toUpperCase()}`, 'info');
  }, []);

  const markAppLaunched = useCallback((appId: string) => {
    setRecentLaunchedAppIds((prev) => {
      const updated = [appId, ...prev.filter((id) => id !== appId)].slice(0, 10);
      try {
        localStorage.setItem(RECENT_APPS_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  }, []);

  const refreshRecent = useCallback(async () => {
    setIsRefreshingRecent(true);
    try {
      const recents = await discoverAllRecentFiles();
      setRecentFiles(recents);
    } catch {
      // ignore
    } finally {
      setIsRefreshingRecent(false);
    }
  }, []);

  const createHubReleaseInfo = (hubInfo: HubUpdateInfo): AppReleaseInfo => ({
    app_id: 'openart-hub',
    app_name: 'OpenArt Hub',
    alternative_to: 'Creative Suite Hub',
    description: 'Lokal kreativ hub for installasjon, oppdatering og prosjekter.',
    category: 'Kreativ Hub',
    color_accent: '#6366f1',
    icon_name: 'Sliders',
    file_types: [],
    latest_version: hubInfo.latestVersion,
    release_name: hubInfo.releaseName || `OpenArt Hub ${hubInfo.latestVersion}`,
    release_notes: hubInfo.releaseNotes || 'Nye funksjoner, bedre design og ytelsesforbedringer.',
    published_at: hubInfo.publishedAt,
    native_download_url: hubInfo.downloadUrl || undefined,
    native_asset_name: hubInfo.assetName || undefined,
    status: 'UpdateAvailable',
    installed_version: hubInfo.currentVersion,
    installed_type: 'native',
    has_web_app: false,
  });

  const handleToggleUpdateNotifications = useCallback((next: boolean) => {
    setUpdateNotificationsOptIn(next);
    setUpdateNotificationsOptInState(next);

    if (next) {
      const bridge = getAndroidBridge();
      if (bridge) {
        const alreadyGranted = Boolean(bridge.canPostNotifications?.());
        if (!alreadyGranted) {
          bridge.requestNotificationPermission?.();
          showToast(
            isNo
              ? 'Oppdateringsvarsler aktivert — godkjenn varselet fra Android. Oppdateringer er aldri tvunget.'
              : 'Update notifications enabled — allow the Android prompt. Updates are never forced.',
            'info'
          );
          return;
        }
      } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
      showToast(
        isNo
          ? 'Oppdateringsvarsler aktivert — du bestemmer alltid selv når du vil oppdatere.'
          : 'Update notifications enabled — you always decide when to update.',
        'success'
      );
    } else {
      showToast(
        isNo
          ? 'Oppdateringsvarsler slått av. Du kan fortsatt sjekke manuelt under Oppdateringer.'
          : 'Update notifications turned off. You can still check manually under Updates.',
        'info'
      );
    }
  }, [isNo]);

  useEffect(() => {
    const onPrefsChanged = (event: Event) => {
      const custom = event as CustomEvent<boolean>;
      if (typeof custom.detail === 'boolean') {
        setUpdateNotificationsOptInState(custom.detail);
      } else {
        setUpdateNotificationsOptInState(getUpdateNotificationsOptIn());
      }
    };
    window.addEventListener(UPDATE_PREFS_CHANGED_EVENT, onPrefsChanged);
    return () => window.removeEventListener(UPDATE_PREFS_CHANGED_EVENT, onPrefsChanged);
  }, []);

  const checkForUpdatePrompts = useCallback(
    (
      appList: AppReleaseInfo[],
      hubInfo?: HubUpdateInfo | null,
      isManual = false,
      isTablet = false
    ): AppReleaseInfo | null => {
      const optedIn = getUpdateNotificationsOptIn();

      if (!isManual) {
        // Strictly opt-in: never interrupt the user with an automatic modal on Android.
        // Send a subtle OS notification only if the user explicitly opted in.
        notifyUserOfUpdatesIfOptedIn(hubInfo, appList, isNo);
        if (isTablet || !optedIn) {
          return null;
        }
      }

      if (hubInfo?.updateAvailable) {
        const snoozeKey = `${SNOOZE_PREFIX}openart_hub_${hubInfo.latestVersion}`;
        const isSnoozed = !isManual && sessionStorage.getItem(snoozeKey) === 'true';
        if (!isSnoozed) {
          const hubRel = createHubReleaseInfo(hubInfo);
          setNotifyingUpdateApp(hubRel);
          return hubRel;
        }
      }
      const updateCandidate = appList.find((a) => {
        if (a.status !== 'UpdateAvailable') return false;
        if (isManual) return true;
        try {
          return sessionStorage.getItem(`${SNOOZE_PREFIX}${a.app_id}_${a.latest_version}`) !== 'true';
        } catch {
          return false;
        }
      });
      if (updateCandidate) {
        setNotifyingUpdateApp(updateCandidate);
        return updateCandidate;
      }
      return null;
    },
    [isNo]
  );

  const loadData = async (manualTrigger = false) => {
    setIsRefreshing(true);
    if (manualTrigger) showToast('Søker etter oppdateringer...', 'info');
    try {
      const [sysRes, relsRes, projsRes, palsRes, recentsRes, hubUpRes] = await Promise.allSettled([
        getSystemInfo(),
        checkGithubReleases(manualTrigger),
        scanProjectsAndFiles(),
        loadPalettes(),
        discoverAllRecentFiles(),
        checkHubAppUpdate(),
      ]);

      const sys = sysRes.status === 'fulfilled' ? sysRes.value : null;
      const isTablet = isAndroidPlatform(sys?.os);
      if (sys) {
        setSystemInfo(sys);
      } else if (sysRes.status === 'rejected') {
        logClientDiagnostic('ERROR', 'load_sys', String(sysRes.reason));
      }

      let mergedRels: AppReleaseInfo[] = [];
      if (relsRes.status === 'fulfilled') {
        const baseRels = isTablet ? await overlayFreshAndroidCatalog(relsRes.value) : relsRes.value;
        mergedRels = isTablet ? mergeAndroidInstallState(baseRels) : baseRels;
        setApps(mergedRels);
      } else {
        logClientDiagnostic('ERROR', 'load_releases', String(relsRes.reason));
        showToast('Kunne ikke hente applisten — prøv igjen', 'error');
      }

      if (projsRes.status === 'fulfilled') setProjects(projsRes.value);
      if (palsRes.status === 'fulfilled') setPalettes(palsRes.value);
      if (recentsRes.status === 'fulfilled') setRecentFiles(recentsRes.value);

      const hubUp = hubUpRes.status === 'fulfilled' ? hubUpRes.value : null;
      const resolvedHubUp = isTablet
        ? await overlayFreshHubUpdate(hubUp, sys?.hub_version || HUB_FALLBACK_VERSION)
        : hubUp;
      if (resolvedHubUp) setHubUpdate(resolvedHubUp);

      const candidate = checkForUpdatePrompts(mergedRels, resolvedHubUp, manualTrigger, isTablet);
      if (manualTrigger) {
        if (candidate || resolvedHubUp?.updateAvailable) {
          showToast('Ny oppdatering tilgjengelig!', 'success');
        } else {
          showToast('Alt er oppdatert!', 'info');
        }
      }

      try {
        const currentVer = sys?.hub_version || HUB_FALLBACK_VERSION;
        if (!isTablet) {
          const scannerSet = await getScannerSettings();
          const alreadyOnboarded =
            Boolean(scannerSet.onboardingCompleted) ||
            localStorage.getItem('openart_suites_setup_v1_0_13') === 'true' ||
            localStorage.getItem('artcraft_onboarding_completed') === 'true';

          if (!alreadyOnboarded) {
            setOnboardingSettings(scannerSet);
            setShowOnboardingModal(true);
          }
        }

        const lastSeenVer = localStorage.getItem('artcraft_last_seen_version');
        if (lastSeenVer && lastSeenVer !== currentVer) {
          setShowChangelogModal(true);
        }
        localStorage.setItem('artcraft_last_seen_version', currentVer);
      } catch (err) {
        console.error('Kunne ikke sjekke onboarding-status:', err);
      }
    } catch {
      showToast('Kunne ikke hente versjoner — viser lokal oversikt', 'info');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleOpenOnboarding = async () => {
    try {
      const scannerSet = await getScannerSettings();
      setOnboardingSettings(scannerSet);
      setShowOnboardingModal(true);
    } catch (err) {
      console.error('Kunne ikke hente innstillinger for veiviser:', err);
    }
  };

  useEffect(() => {
    syncAndroidSystemBars();
    loadData();

    const unsubDownload = onDownloadProgress((payload) => {
      setProgressMap((prev) => ({ ...prev, [payload.app_id]: payload }));
      if (payload.status === 'completed') {
        if (isAndroidPlatform()) {
          setApps((prev) => mergeAndroidInstallState(prev));
        } else {
          showToast('Installasjonen er fullført', 'success');
          if (payload.app_id === 'openart-hub') {
            setHubUpdate((prev) => (prev ? { ...prev, updateAvailable: false } : null));
            setNotifyingUpdateApp(null);
            setShowChangelogModal(true);
          } else {
            checkGithubReleases(false).then((updated) => {
              setApps(updated);
              setNotifyingUpdateApp((curr) => (curr?.app_id === payload.app_id ? null : curr));
            });
          }
        }
      } else if (payload.status === 'error') {
        showToast(payload.message || 'Installasjon ble avbrutt eller feilet', 'error');
        checkGithubReleases(false).then((updated) =>
          setApps(isAndroidPlatform() ? mergeAndroidInstallState(updated) : updated)
        );
      }
    });

    const unsubWatcher = onProjectsUpdated(() => {
      scanProjectsAndFiles().then(setProjects);
      discoverAllRecentFiles().then(setRecentFiles);
    });

    let unsubAndroidApk: (() => void) | null = null;
    if (isTauri()) {
      listen<{ app_id: string; app_name?: string; package_name?: string; path: string }>(
        'android-install-apk',
        (event) => {
          const bridge = getAndroidBridge();
          const { app_name, path } = event.payload;
          if (!bridge) return;
          if (!bridge.canInstallPackages()) {
            showToast(
              'Tillat «Installer ukjente apper» for OpenArt Hub i innstillingene som åpnes nå, og trykk Installer igjen.',
              'info'
            );
            bridge.openUnknownAppsSettings();
            return;
          }
          const launched = bridge.installApk(path);
          if (launched) {
            showToast(`Åpnet installatør for ${app_name || 'appen'}. Bekreft i Android-vinduet.`, 'success');
          } else {
            showToast(`Kunne ikke starte Android-installatøren for ${app_name || 'appen'}.`, 'error');
          }
        }
      ).then((fn) => {
        unsubAndroidApk = fn;
      });
    }

    const onResume = () => {
      if (document.visibilityState === 'visible' && isAndroidPlatform()) {
        setApps((prev) => mergeAndroidInstallState(prev));
      }
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);

    return () => {
      unsubDownload();
      unsubWatcher();
      unsubAndroidApk?.();
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
    };
  }, [checkForUpdatePrompts]);

  const handleLaunchNative = async (appId: string) => {
    markAppLaunched(appId);
    if (isAndroidPlatform(systemInfo?.os)) {
      const bridge = getAndroidBridge();
      const targetApp = apps.find((a) => a.app_id === appId);
      const pkg = targetApp?.android_package_name;
      if (bridge && pkg) {
        if (bridge.openApp(pkg)) {
          showToast(`Åpner ${targetApp?.app_name || appId}`, 'success');
          return;
        }
        showToast(`Fant ikke ${targetApp?.app_name || appId} på enheten. Prøv å installere på nytt.`, 'error');
        return;
      }
    }
    try {
      const res = await launchApp(appId);
      showToast(res, 'success');
    } catch (err) {
      showToast(`Kunne ikke starte app: ${err}`, 'error');
    }
  };

  const executeSingleInstall = useCallback(
    async (app: AppReleaseInfo, targetType: 'native' | 'web') => {
      try {
        if (app.app_id === 'openart-hub' || app.app_id === 'artcraft-hub') {
          const cleanVer = (app.latest_version || '').replace(/^v/i, '').trim();
          const fallbackName =
            systemInfo?.os === 'macos'
              ? `OpenArt.Hub_${cleanVer}_aarch64.dmg`
              : systemInfo?.os === 'linux'
              ? `OpenArt.Hub_${cleanVer}_amd64.AppImage`
              : systemInfo?.os === 'android'
              ? `OpenArt.Hub_v${cleanVer}_arm64-v8a.apk`
              : `OpenArt.Hub_${cleanVer}_x64-setup.exe`;
          const fileName = app.native_asset_name || fallbackName;
          const downloadUrl =
            app.native_download_url ||
            `https://github.com/FunnyEivske/artcraft-hub/releases/download/v${cleanVer}/${fileName}`;
          showToast('Laster ned nyeste OpenArt Hub...', 'info');
          await downloadAndInstallHubUpdate(downloadUrl, fileName);
          return;
        }

        const downloadUrl = targetType === 'web' ? app.web_download_url : app.native_download_url;
        if (!downloadUrl) {
          throw new Error(`Installasjonspakken for «${app.app_name}» er ikke tilgjengelig ennå.`);
        }

        showToast(`Laster ned ${app.app_name}...`, 'info');
        await installOrUpdateApp(
          app.app_id,
          downloadUrl,
          targetType,
          app.latest_version,
          targetType === 'native' ? app.android_sha256 : null
        );
        showToast(`«${app.app_name}» er nå klar til bruk!`, 'success');
      } catch (err) {
        showToast(`${err}`, 'error');
      }
    },
    [systemInfo]
  );

  const {
    waitingQueue,
    activeItem,
    enqueue,
    enqueueBatch,
    cancelQueued,
    getQueuePosition,
  } = useInstallQueue({
    onPerformInstall: executeSingleInstall,
    onRefreshCatalog: async () => {
      const updated = await checkGithubReleases(false);
      if (isAndroidPlatform(systemInfo?.os)) {
        const fresh = await overlayFreshAndroidCatalog(updated);
        setApps(mergeAndroidInstallState(fresh));
      } else {
        setApps(updated);
      }
    },
    onShowToast: showToast,
  });

  const handleInstall = (app: AppReleaseInfo, targetType: 'native' | 'web' = 'native') => {
    if (
      targetType === 'native' &&
      isAndroidPlatform(systemInfo?.os) &&
      app.status === 'UpdateAvailable' &&
      app.android_package_name &&
      isAppFromPlayStore(app.android_package_name)
    ) {
      openInPlayStore(app.android_package_name);
      showToast(
        isNo
          ? `Åpner Google Play for å oppdatere ${app.app_name}.`
          : `Opening Google Play to update ${app.app_name}.`,
        'info'
      );
      return;
    }
    enqueue(app, targetType);
  };

  const handleUninstall = async (app: AppReleaseInfo) => {
    const confirmed = window.confirm(
      `Er du sikker på at du vil avinstallere ${app.app_name}?`
    );
    if (!confirmed) return;
    try {
      showToast(`Avinstallerer ${app.app_name}...`, 'info');
      await uninstallApp(app.app_id);
      showToast(`${app.app_name} er nå avinstallert.`, 'success');
      await loadData(false);
    } catch (err) {
      showToast(`Kunne ikke avinstallere ${app.app_name}: ${err}`, 'error');
    }
  };

  const handleCreateProject = async (
    name: string,
    type: string,
    description: string,
    launchAfterAppId?: string
  ) => {
    setIsCreatingProject(true);
    try {
      const newProj = await createSmartProject(name, type, description);
      setProjects((prev) => [newProj, ...prev]);
      showToast(`Prosjektet «${name}» er opprettet`, 'success');
      refreshRecent();
      if (launchAfterAppId) handleOpenFileInApp(launchAfterAppId, newProj.folder_path);
    } catch (err) {
      showToast(`Feil ved opprettelse: ${err}`, 'error');
    } finally {
      setIsCreatingProject(false);
    }
  };

  const handleOpenFileInApp = async (appId: string, filePath: string) => {
    markAppLaunched(appId);
    try {
      const res = await launchApp(appId, filePath);
      showToast(res, 'success');
    } catch (err) {
      showToast(`Feil ved sending til ${appId}: ${err}`, 'error');
    }
  };

  const handleSavePalettes = async (updated: ColorPalette[]) => {
    setPalettes(updated);
    try {
      await savePalettes(updated);
      showToast('Palettene er lagret', 'success');
    } catch (err) {
      showToast(`Kunne ikke lagre paletter: ${err}`, 'error');
    }
  };

  const handleUpdateAll = () => {
    const suiteUpdates = apps.filter((a) => a.status === 'UpdateAvailable');
    const hubNeedsUpdate = Boolean(hubUpdate?.updateAvailable);
    if (suiteUpdates.length === 0 && !hubNeedsUpdate) {
      showToast('Alle installerte apper og Hub-en er oppdatert', 'info');
      return;
    }
    const batch: AppReleaseInfo[] = [];
    if (hubNeedsUpdate && hubUpdate) batch.push(createHubReleaseInfo(hubUpdate));
    batch.push(...suiteUpdates);
    enqueueBatch(batch, 'native');
  };

  const handleLaterUpdate = (app: AppReleaseInfo) => {
    try {
      sessionStorage.setItem(`${SNOOZE_PREFIX}${app.app_id}_${app.latest_version}`, 'true');
    } catch {
      // ignore
    }
    setNotifyingUpdateApp(null);
  };

  const appsUpdateCount = apps.filter((a) => a.status === 'UpdateAvailable').length;
  const totalUpdatesCount = appsUpdateCount + (hubUpdate?.updateAvailable ? 1 : 0);

  const handleOpenPendingUpdatePrompt = () => {
    if (hubUpdate?.updateAvailable) {
      setNotifyingUpdateApp(createHubReleaseInfo(hubUpdate));
      return;
    }
    const appCandidate = apps.find((a) => a.status === 'UpdateAvailable');
    if (appCandidate) {
      setNotifyingUpdateApp(appCandidate);
      return;
    }
    setActiveTab('updates');
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    if (q && activeTab !== 'apps') setActiveTab('apps');
  };

  return (
    <div className="h-[100dvh] flex flex-col bg-ui-bg text-ui-text overflow-hidden">
      <Header
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        onRefreshReleases={() => loadData(true)}
        isRefreshing={isRefreshing}
        hasUpdatesAvailable={totalUpdatesCount > 0}
        updatesCount={totalUpdatesCount}
        onOpenUpdatePrompt={handleOpenPendingUpdatePrompt}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onOpenMobileGuide={() => setShowMobileGuide(true)}
        hubVersion={hubVersion}
        os={systemInfo?.os}
      />

      <div className="flex-1 flex min-h-0">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          appCount={apps.length}
          updatesCount={totalUpdatesCount}
          systemInfo={systemInfo}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={toggleSidebar}
          onOpenMobileGuide={() => setShowMobileGuide(true)}
        />

        <main className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-6 md:px-8 py-5 sm:py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-8">
          {activeTab === 'home' && (
            <HomeView
              apps={apps}
              recentFiles={recentFiles}
              projects={projects}
              recentLaunchedAppIds={recentLaunchedAppIds}
              onLaunchNative={handleLaunchNative}
              onInstall={handleInstall}
              onOpenFileInApp={handleOpenFileInApp}
              onRefreshRecent={refreshRecent}
              onShowToast={showToast}
              isRefreshingRecent={isRefreshingRecent}
              onNavigateToApps={() => {
                setSelectedCategory('Alle');
                setActiveTab('apps');
              }}
              onNavigateToSettings={() => setActiveTab('settings')}
              os={systemInfo?.os}
            />
          )}

          {activeTab === 'apps' && (
            <AppHubView
              apps={apps}
              selectedCategory={selectedCategory}
              searchQuery={searchQuery}
              onClearFilters={() => {
                setSelectedCategory('Alle');
                setSearchQuery('');
              }}
              onLaunchNative={handleLaunchNative}
              onInstall={handleInstall}
              onUninstall={handleUninstall}
              progressMap={progressMap}
              getQueuePosition={getQueuePosition}
              onCancelQueued={cancelQueued}
              os={systemInfo?.os}
            />
          )}

          {activeTab === 'projects' && (
            <ProjectsView
              projects={projects}
              allApps={apps}
              recentFiles={recentFiles}
              onCreateProject={handleCreateProject}
              onOpenFileInApp={handleOpenFileInApp}
              onRefreshRecent={refreshRecent}
              onShowToast={showToast}
              isCreating={isCreatingProject}
              isRefreshingRecent={isRefreshingRecent}
              onNavigateToSettings={() => setActiveTab('settings')}
            />
          )}

          {activeTab === 'palettes' && (
            <PalettesView
              palettes={palettes}
              allApps={apps}
              onSavePalettes={handleSavePalettes}
              onShowToast={showToast}
            />
          )}

          {activeTab === 'updates' && (
            <UpdateCenterView
              apps={apps}
              hubUpdate={hubUpdate}
              onCheckUpdates={() => loadData(true)}
              onUpdateAll={handleUpdateAll}
              onInstall={handleInstall}
              onLaunchNative={handleLaunchNative}
              onInstallHub={() => hubUpdate && handleInstall(createHubReleaseInfo(hubUpdate), 'native')}
              isChecking={isRefreshing}
              progressMap={progressMap}
              onShowChangelog={() => setShowChangelogModal(true)}
              getQueuePosition={getQueuePosition}
              onCancelQueued={cancelQueued}
              activeItem={activeItem}
              waitingCount={waitingQueue.length}
              updateNotificationsOptIn={updateNotificationsOptIn}
              onToggleUpdateNotifications={handleToggleUpdateNotifications}
              os={systemInfo?.os}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              allApps={apps}
              onSettingsChanged={refreshRecent}
              onShowToast={showToast}
              isScanning={isRefreshingRecent}
              onRerunOnboarding={handleOpenOnboarding}
              onShowChangelog={() => setShowChangelogModal(true)}
              updateNotificationsOptIn={updateNotificationsOptIn}
              onToggleUpdateNotifications={handleToggleUpdateNotifications}
            />
          )}
        </main>
      </div>

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        apps={apps}
        recentFiles={recentFiles}
        projects={projects}
        onLaunchApp={handleLaunchNative}
        onInstallApp={handleInstall}
        onOpenFileInApp={handleOpenFileInApp}
        onCheckUpdates={() => loadData(true)}
        onCycleTheme={cycleTheme}
        onNavigateTab={setActiveTab}
        onOpenMobileGuide={() => setShowMobileGuide(true)}
        os={systemInfo?.os}
      />

      <InstallQueueDrawer
        activeItem={activeItem}
        waitingQueue={waitingQueue}
        progressMap={progressMap}
        onCancelQueued={cancelQueued}
      />

      {showMobileGuide && (
        <MobileCompanionModal
          systemInfo={systemInfo}
          onClose={() => setShowMobileGuide(false)}
          onShowToast={showToast}
          onNavigateToApps={() => {
            setSelectedCategory('Alle');
            setActiveTab('apps');
          }}
        />
      )}

      {notifyingUpdateApp && (
        <UpdateNotificationModal
          app={notifyingUpdateApp}
          onUpdateNow={(app) => handleInstall(app, 'native')}
          onLater={handleLaterUpdate}
          progress={progressMap[notifyingUpdateApp.app_id]}
        />
      )}

      {showOnboardingModal && onboardingSettings && (
        <FirstTimeSetupModal
          initialSettings={onboardingSettings}
          onClose={() => setShowOnboardingModal(false)}
          onComplete={() => {
            setShowOnboardingModal(false);
            showToast(t('onboarding.step4Subtitle'), 'success');
            refreshRecent();
          }}
        />
      )}

      {showChangelogModal && (
        <ChangelogModal
          version={hubVersion}
          onClose={() => setShowChangelogModal(false)}
          onOpenOnboarding={handleOpenOnboarding}
        />
      )}

      {toastMessage && (
        <div
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 min-h-10 py-2 pl-3.5 pr-2.5 rounded-xl shadow-menu text-[13px] text-white max-w-[92vw] border border-white/10"
          style={{
            background:
              toastMessage.type === 'error'
                ? '#b91c1c'
                : toastMessage.type === 'info'
                ? 'var(--color-accent)'
                : '#047857',
          }}
        >
          {toastMessage.type === 'error' ? (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          )}
          <span className="leading-snug break-words max-w-xl">{toastMessage.text}</span>
          {toastMessage.type === 'error' && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(toastMessage.text);
                setToastCopied(true);
                setTimeout(() => setToastCopied(false), 2000);
              }}
              className="ml-1 flex items-center gap-1 px-2 py-1 rounded bg-black/25 hover:bg-black/40 text-[11px] font-medium cursor-pointer"
            >
              {toastCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="p-1 rounded hover:bg-black/20 cursor-pointer"
            title={t('common.close')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
