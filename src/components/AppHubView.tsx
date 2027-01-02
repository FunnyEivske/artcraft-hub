import React, { useMemo, useState } from 'react';
import { LayoutList, LayoutGrid, X, ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppReleaseInfo, DownloadProgressPayload } from '../types';
import { AppCard, AppRow } from './AppCard';
import { getSelectedSuiteAppIds } from '../suites';
import { isAndroidPlatform } from '../services/android';

interface AppHubViewProps {
  apps: AppReleaseInfo[];
  selectedCategory: string;
  searchQuery: string;
  onClearFilters: () => void;
  onLaunchNative: (appId: string) => void;
  onInstall: (app: AppReleaseInfo, targetType: 'native' | 'web') => void;
  onUninstall?: (app: AppReleaseInfo) => void;
  progressMap: Record<string, DownloadProgressPayload>;
  getQueuePosition?: (appId: string) => number;
  onCancelQueued?: (appId: string) => void;
  os?: string;
}

interface FilterPill {
  id: string;
  labelKey: string;
  fallback: string;
  appIds?: string[];
}

const FILTER_PILLS: FilterPill[] = [
  { id: 'all', labelKey: 'common.all', fallback: 'All' },
  {
    id: 'vtuber',
    labelKey: 'VTuber & Streaming',
    fallback: 'VTuber & Streaming',
    appIds: ['sysmocap', 'openvtuber', 'pyngtuber', 'open-llm-vtuber', 'obs'],
  },
  { id: 'video', labelKey: 'mediaTypes.video', fallback: 'Video', appIds: ['filmcraft', 'effectcraft', 'obs'] },
  { id: 'audio', labelKey: 'mediaTypes.audio', fallback: 'Audio', appIds: ['soundcraft', 'audacity'] },
  { id: 'photo', labelKey: 'toolboxes.photo.title', fallback: 'Photo', appIds: ['photocraft', 'lightcraft'] },
  { id: 'painting', labelKey: 'mediaTypes.painting', fallback: 'Painting', appIds: ['krita', 'anicraft'] },
  { id: 'vector', labelKey: 'mediaTypes.vector', fallback: 'Vector', appIds: ['vectorcraft', 'figcraft'] },
  { id: '3d', labelKey: 'mediaTypes.threeD', fallback: '3D', appIds: ['blender', 'blockbench', 'cadcraft', 'texturecraft', 'materialcraft'] },
  {
    id: 'office',
    labelKey: 'toolboxes.layout.title',
    fallback: 'Office & Layout',
    appIds: ['pdfcraft', 'designcraft', 'wordcraft', 'deckcraft', 'gridcraft'],
  },
];

export const AppHubView: React.FC<AppHubViewProps> = ({
  apps,
  searchQuery,
  onClearFilters,
  onLaunchNative,
  onInstall,
  onUninstall,
  progressMap,
  getQueuePosition,
  onCancelQueued,
  os,
}) => {
  const { t, i18n } = useTranslation();
  const isNo = i18n.language === 'nb' || i18n.language?.startsWith('no');
  const isTablet = isAndroidPlatform(os);
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'rows' | 'grid'>(() => (isTablet ? 'grid' : 'rows'));
  const [showUnselected, setShowUnselected] = useState(false);

  // Read user's selected suites from setup (desktop only; on Android always show all ready APKs!)
  const selectedSuiteAppIds = useMemo(() => {
    try {
      const raw = localStorage.getItem('openart_selected_suites');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return getSelectedSuiteAppIds(parsed);
        }
      }
    } catch {
      // ignore
    }
    return getSelectedSuiteAppIds([]);
  }, []);

  const visibleFilterPills = useMemo(() => {
    if (!isTablet) return FILTER_PILLS;
    // Hide categories that have zero apps in the Android catalog
    return FILTER_PILLS.filter(
      (pill) => pill.id === 'all' || (pill.appIds && pill.appIds.some((id) => apps.some((a) => a.app_id === id)))
    );
  }, [isTablet, apps]);

  const filteredApps = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    return apps.filter((app) => {
      let matchesPill = true;
      if (activeFilter !== 'all') {
        const pill = FILTER_PILLS.find((p) => p.id === activeFilter);
        if (pill?.appIds) {
          matchesPill = pill.appIds.includes(app.app_id);
        }
      }

      const localizedDesc = t(`appDescriptions.${app.app_id.toLowerCase()}`, { defaultValue: '' });
      const matchesSearch =
        !query ||
        app.app_name.toLowerCase().includes(query) ||
        app.description.toLowerCase().includes(query) ||
        localizedDesc.toLowerCase().includes(query) ||
        app.alternative_to.toLowerCase().includes(query) ||
        app.file_types.some((ext) => ext.toLowerCase().includes(query));

      return matchesPill && matchesSearch;
    });
  }, [apps, activeFilter, searchQuery, t]);

  const installed = filteredApps.filter((a) => a.status !== 'NotInstalled');
  const available = filteredApps.filter((a) => a.status === 'NotInstalled');

  // On Android/Tablet: ALWAYS show all installable APKs right up front; collapse "Coming soon" below.
  // On Desktop: keep suite-based split.
  const mainAvailable = isTablet
    ? available.filter((a) => Boolean(a.native_download_url))
    : available.filter((a) => selectedSuiteAppIds.has(a.app_id));
  const secondaryAvailable = isTablet
    ? available.filter((a) => !a.native_download_url)
    : available.filter((a) => !selectedSuiteAppIds.has(a.app_id));

  const itemProps = { onLaunchNative, onInstall, onUninstall, onCancelQueued, isTablet };

  const renderAppsList = (list: AppReleaseInfo[]) =>
    viewMode === 'rows' ? (
      <div className="rounded-2xl border border-ui-border bg-ui-surface divide-y divide-ui-border overflow-hidden">
        {list.map((app) => (
          <AppRow
            key={app.app_id}
            app={app}
            progress={progressMap[app.app_id]}
            queuePosition={getQueuePosition?.(app.app_id)}
            {...itemProps}
          />
        ))}
      </div>
    ) : (
      <div
        className={`grid gap-3.5 ${
          isTablet
            ? 'grid-cols-[repeat(auto-fill,minmax(270px,1fr))]'
            : 'grid-cols-[repeat(auto-fill,minmax(260px,1fr))]'
        }`}
      >
        {list.map((app) => (
          <AppCard
            key={app.app_id}
            app={app}
            progress={progressMap[app.app_id]}
            queuePosition={getQueuePosition?.(app.app_id)}
            {...itemProps}
          />
        ))}
      </div>
    );

  return (
    <div className="max-w-[1180px] pb-12 space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-ui-border">
        <div>
          <div className="flex items-center gap-2">
            <h1 className={`${isTablet ? 'text-2xl' : 'text-xl'} font-semibold tracking-tight text-ui-text`}>
              {isTablet ? (isNo ? 'Nettbrett-apper' : 'Tablet Apps') : t('nav.allApps')}
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-ui-surface-2 text-ui-muted border border-ui-border">
              {isTablet ? mainAvailable.length + installed.length : apps.length}
            </span>
          </div>
          <p className={`${isTablet ? 'text-[13px]' : 'text-xs'} text-ui-muted mt-1`}>
            {isTablet
              ? isNo
                ? `${mainAvailable.length + installed.length} klare apper optimalisert for Lenovo Idea Tab Pro Gen 2 & Tab Pen Plus.`
                : `${mainAvailable.length + installed.length} ready apps tuned for Lenovo Idea Tab Pro Gen 2 & Tab Pen Plus.`
              : t('apps.subtitle', { count: apps.length })}
          </p>
        </div>

        {/* View mode toggle (Rows vs Grid) */}
        <div className="flex items-center gap-1 bg-ui-surface-2 p-1 rounded-xl border border-ui-border self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`${isTablet ? 'p-2.5' : 'p-1.5'} rounded-lg text-xs transition-colors cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-ui-surface text-ui-text shadow-sm'
                : 'text-ui-muted hover:text-ui-text'
            }`}
            title="Grid view"
          >
            <LayoutGrid className={isTablet ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('rows')}
            className={`${isTablet ? 'p-2.5' : 'p-1.5'} rounded-lg text-xs transition-colors cursor-pointer ${
              viewMode === 'rows'
                ? 'bg-ui-surface text-ui-text shadow-sm'
                : 'text-ui-muted hover:text-ui-text'
            }`}
            title="List view"
          >
            <LayoutList className={isTablet ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:flex-wrap">
        {visibleFilterPills.map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setActiveFilter(pill.id)}
            className={`${
              isTablet ? 'px-3.5 py-2 text-[13px] rounded-xl' : 'px-3 py-1 text-xs rounded-md'
            } font-medium transition-colors cursor-pointer whitespace-nowrap flex-shrink-0 ${
              activeFilter === pill.id
                ? 'bg-ui-accentSubtle text-ui-accent border border-ui-accent/40'
                : 'bg-ui-surface/60 sm:bg-transparent text-ui-muted hover:text-ui-text hover:bg-ui-surface-2/60 border border-ui-border sm:border-transparent'
            }`}
          >
            {t(pill.labelKey) || pill.fallback}
          </button>
        ))}
      </div>

      {/* Empty State */}
      {filteredApps.length === 0 && (
        <div className="py-16 text-center border border-dashed border-ui-border rounded-2xl bg-ui-surface/50">
          <p className="text-sm text-ui-muted">{t('apps.noResults')}</p>
          <button
            type="button"
            onClick={() => {
              setActiveFilter('all');
              onClearFilters();
            }}
            className="btn-secondary text-xs h-10 px-4 rounded-xl mt-3 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>{t('apps.clearFilters')}</span>
          </button>
        </div>
      )}

      {/* Installed Apps Section */}
      {installed.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ui-muted">
            {t('apps.installedTitle')} ({installed.length})
          </h2>
          {renderAppsList(installed)}
        </section>
      )}

      {/* Available / Ready to Install Section */}
      {mainAvailable.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ui-muted">
            {isTablet
              ? isNo
                ? `Klar til installasjon (${mainAvailable.length})`
                : `Ready to install (${mainAvailable.length})`
              : `${t('apps.availableTitle')} (${mainAvailable.length})`}
          </h2>
          {renderAppsList(mainAvailable)}
        </section>
      )}

      {/* Secondary Collapsed Section (Coming Soon on Android / Unselected suites on Desktop) */}
      {secondaryAvailable.length > 0 && (
        <section className="pt-2">
          <button
            type="button"
            onClick={() => setShowUnselected((prev) => !prev)}
            className="w-full flex items-center justify-between p-4 rounded-2xl border border-ui-border bg-ui-surface/60 hover:bg-ui-surface transition-all cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-ui-surface-2 border border-ui-border flex items-center justify-center text-ui-muted group-hover:text-ui-text transition-colors">
                {showUnselected ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </div>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-ui-text">
                    {isTablet
                      ? isNo
                        ? 'Kommer snart til Android'
                        : 'Coming soon to Android'
                      : t('apps.unselectedTitle')}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-ui-surface-2 text-ui-muted border border-ui-border">
                    {secondaryAvailable.length}
                  </span>
                </div>
                <p className="text-[11px] text-ui-muted">
                  {isTablet
                    ? isNo
                      ? 'Planlagte apper som venter på første godkjente nettbrett-bygg.'
                      : 'Planned apps awaiting their first approved tablet build.'
                    : t('apps.unselectedSubtitle')}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-ui-accent group-hover:underline">
              {showUnselected
                ? t('common.close')
                : isTablet
                ? isNo
                  ? 'Vis'
                  : 'Show'
                : t('apps.unselectedTitle')}
            </span>
          </button>

          {showUnselected && (
            <div className="mt-3 space-y-3 animate-in fade-in duration-200">
              {renderAppsList(secondaryAvailable)}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
