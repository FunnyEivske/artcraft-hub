import React from 'react';
import { ArrowRight, Download, FolderOpen, LayoutGrid, PenTool, Play, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppReleaseInfo, RecentProjectFile, SmartProject } from '../types';
import { AppTile } from './AppTile';
import { RecentFilesGrid } from './RecentFilesGrid';
import { isAndroidPlatform } from '../services/android';

interface HomeViewProps {
  apps: AppReleaseInfo[];
  recentFiles: RecentProjectFile[];
  projects: SmartProject[];
  recentLaunchedAppIds: string[];
  onLaunchNative: (appId: string) => void;
  onInstall?: (app: AppReleaseInfo, targetType: 'native' | 'web') => void;
  onOpenFileInApp: (appId: string, filePath: string) => void;
  onRefreshRecent?: () => void;
  onShowToast?: (msg: string, type: 'success' | 'info' | 'error') => void;
  isRefreshingRecent?: boolean;
  onNavigateToApps: () => void;
  onNavigateToSettings?: () => void;
  os?: string;
}

export const HomeView: React.FC<HomeViewProps> = ({
  apps,
  recentFiles,
  projects,
  recentLaunchedAppIds,
  onLaunchNative,
  onInstall,
  onOpenFileInApp,
  onRefreshRecent,
  onShowToast,
  isRefreshingRecent,
  onNavigateToApps,
  onNavigateToSettings,
  os,
}) => {
  const { t, i18n } = useTranslation();
  const isNo = i18n.language === 'nb' || i18n.language?.startsWith('no');
  const isTablet = isAndroidPlatform(os);

  const installedApps = apps.filter((a) => a.status !== 'NotInstalled');
  const readyToInstallApps = apps.filter(
    (a) => a.status === 'NotInstalled' && Boolean(a.native_download_url)
  );

  const quickLaunchApps: AppReleaseInfo[] = React.useMemo(() => {
    const list: AppReleaseInfo[] = [];
    const addedIds = new Set<string>();

    for (const id of recentLaunchedAppIds) {
      const found = installedApps.find((a) => a.app_id === id);
      if (found && !addedIds.has(found.app_id)) {
        list.push(found);
        addedIds.add(found.app_id);
      }
    }

    for (const app of installedApps) {
      if (!addedIds.has(app.app_id)) {
        list.push(app);
        addedIds.add(app.app_id);
      }
    }

    return list;
  }, [installedApps, recentLaunchedAppIds]);

  return (
    <div className="max-w-[1180px] space-y-7 pb-12">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-ui-border">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className={`${isTablet ? 'text-2xl' : 'text-xl'} font-semibold tracking-tight text-ui-text`}>
              {isTablet ? (isNo ? 'Ditt kreative nettbrett' : 'Your Creative Tablet') : t('home.title')}
            </h1>
            {isTablet && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-ui-accentSubtle text-ui-accent border border-ui-accent/30">
                <PenTool className="w-3 h-3" />
                Tab Pen Plus
              </span>
            )}
          </div>
          <p className={`${isTablet ? 'text-[13px]' : 'text-xs'} text-ui-muted mt-1`}>
            {isTablet
              ? isNo
                ? 'Installer, åpne og hold alle de kreative studioappene oppdatert direkte på nettbrettet.'
                : 'Install, launch, and keep your creative tablet apps up to date right here.'
              : t('home.subtitle')}
          </p>
        </div>

        <button
          onClick={onNavigateToApps}
          className={`btn-secondary self-start sm:self-auto flex items-center gap-1.5 text-ui-text hover:text-ui-accent transition-colors cursor-pointer ${
            isTablet ? 'h-10 px-4 text-[13px] rounded-xl' : 'text-xs'
          }`}
        >
          <span>{t('home.exploreApps')}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Launch (Installed Apps) */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-ui-text">
              {t('home.installedAppsTitle')}
            </h2>
            <span className="text-xs text-ui-muted">({installedApps.length})</span>
          </div>
        </div>

        {quickLaunchApps.length > 0 ? (
          <div
            className={`grid gap-3 ${
              isTablet
                ? 'grid-cols-[repeat(auto-fill,minmax(240px,1fr))]'
                : 'grid-cols-[repeat(auto-fill,minmax(210px,1fr))]'
            }`}
          >
            {quickLaunchApps.map((app) => {
              const hasUpdate = app.status === 'UpdateAvailable';
              return (
                <div
                  key={app.app_id}
                  className={`group border bg-ui-surface hover:border-ui-border-strong flex items-center justify-between gap-2.5 shadow-sm transition-all duration-150 ${
                    hasUpdate ? 'border-ui-accent/40' : 'border-ui-border'
                  } ${isTablet ? 'rounded-2xl px-3.5 py-3' : 'rounded-lg px-3 py-2'}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AppTile app={app} size={isTablet ? 38 : 28} />
                    <div className="min-w-0">
                      <h3 className={`${isTablet ? 'text-[13.5px]' : 'text-xs'} font-semibold text-ui-text truncate group-hover:text-ui-accent transition-colors`}>
                        {app.app_name}
                      </h3>
                      <p className={`text-[11px] truncate ${hasUpdate ? 'text-ui-accent font-medium' : 'text-ui-muted'}`}>
                        {hasUpdate
                          ? isNo
                            ? 'Oppdatering klar'
                            : 'Update ready'
                          : t(`appCategories.${app.app_id.toLowerCase()}`, { defaultValue: app.category })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {hasUpdate && onInstall && (
                      <button
                        type="button"
                        onClick={() => onInstall(app, 'native')}
                        className={`btn-primary flex items-center gap-1 cursor-pointer ${
                          isTablet ? 'h-10 px-3 text-xs rounded-xl' : 'h-7 px-2.5 text-xs rounded-md'
                        }`}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{t('common.update')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onLaunchNative(app.app_id)}
                      className={`btn-secondary flex items-center gap-1 cursor-pointer ${
                        isTablet ? 'h-10 px-3.5 text-xs rounded-xl' : 'h-7 px-2.5 text-xs rounded-md'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current text-ui-muted" />
                      <span>{t('common.open')}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : !isTablet ? (
          <div className="rounded-xl border border-dashed border-ui-border bg-ui-surface/50 p-7 text-center">
            <div className="w-10 h-10 rounded-xl bg-ui-surface-2 text-ui-muted flex items-center justify-center mx-auto mb-3">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-ui-text mb-1">
              {t('home.noInstalledApps')}
            </h3>
            <p className="text-xs text-ui-muted max-w-sm mx-auto mb-4">
              {t('home.installAppCta')}
            </p>
            <button
              onClick={onNavigateToApps}
              className="btn-secondary py-1.5 px-3.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>{t('home.exploreApps')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}
      </section>

      {/* Tablet-first Ready-to-Install Apps Grid */}
      {isTablet && readyToInstallApps.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-ui-text">
                {isNo ? 'Klar til installasjon på nettbrettet' : 'Ready to install on this tablet'}
              </h2>
              <span className="text-xs text-ui-muted">({readyToInstallApps.length})</span>
            </div>
          </div>

          <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(250px,1fr))]">
            {readyToInstallApps.map((app) => (
              <div
                key={app.app_id}
                className="rounded-2xl border border-ui-border bg-ui-surface p-3.5 flex items-center justify-between gap-3 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AppTile app={app} size={42} />
                  <div className="min-w-0">
                    <h3 className="text-[13.5px] font-semibold text-ui-text truncate">
                      {app.app_name}
                    </h3>
                    <p className="text-[11px] text-ui-muted truncate">
                      v{app.latest_version}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onInstall?.(app, 'native')}
                  className="btn-primary h-10 px-3.5 text-xs rounded-xl flex-shrink-0 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('common.install')}</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live Recent Files Section (desktop, or on tablet only if files actually exist) */}
      {recentFiles.length > 0 ? (
        <RecentFilesGrid
          files={recentFiles}
          allApps={apps}
          projects={projects}
          onOpenFileInApp={onOpenFileInApp}
          onInstall={onInstall}
          onRefresh={onRefreshRecent}
          onOpenSettings={onNavigateToSettings}
          onShowToast={onShowToast}
          isRefreshing={isRefreshingRecent}
          title={t('home.recentFilesTitle')}
        />
      ) : !isTablet ? (
        <div className="rounded-xl border border-dashed border-ui-border bg-ui-surface/50 p-8 text-center">
          <FolderOpen className="w-10 h-10 text-ui-muted mx-auto mb-2 opacity-60" />
          <h3 className="text-sm font-semibold text-ui-text mb-1">
            {t('home.noRecentFiles')}
          </h3>
          <p className="text-xs text-ui-muted max-w-md mx-auto mb-4">
            {t('home.noRecentFilesCta')}
          </p>
          {onNavigateToSettings && (
            <button
              onClick={onNavigateToSettings}
              className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-ui-muted" />
              <span>{t('nav.settings')}</span>
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
};
