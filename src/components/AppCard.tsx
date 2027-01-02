import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ellipsis, ScrollText, ExternalLink, Download, Trash2, Play, RefreshCw, Clock, X, PenTool } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppReleaseInfo, DownloadProgressPayload } from '../types';
import { AppTile } from './AppTile';
import {
  PLAY_STORE_APPS,
  isAndroidPlatform,
  isAppFromPlayStore,
  openExternalLink,
  openInPlayStore,
} from '../services/android';

export interface AppItemProps {
  app: AppReleaseInfo;
  onLaunchNative: (appId: string) => void;
  onLaunchWeb?: (app: AppReleaseInfo) => void;
  onInstall: (app: AppReleaseInfo, targetType: 'native' | 'web') => void;
  onUninstall?: (app: AppReleaseInfo) => void;
  progress?: DownloadProgressPayload;
  queuePosition?: number;
  onCancelQueued?: (appId: string) => void;
  isTablet?: boolean;
}

const isActive = (p?: DownloadProgressPayload) =>
  !!p && p.percent < 100 && p.status !== 'error' && p.status !== 'completed';

/* ---------- Progress Line ---------- */

const ProgressLine: React.FC<{ progress: DownloadProgressPayload }> = ({ progress }) => {
  const { t } = useTranslation();
  return (
    <div className="mt-2 w-full">
      <div className="flex items-center justify-between text-xs text-ui-muted mb-1">
        <span className="truncate">{progress.message || t('common.installing')}</span>
        <span className="tabular-nums font-mono text-[11px]">{Math.round(progress.percent)}%</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-ui-surface-2 overflow-hidden border border-ui-border">
        <div
          className="h-full bg-ui-accent rounded-full transition-all duration-200"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
    </div>
  );
};

/* ---------- Release Notes ---------- */

const ReleaseNotes: React.FC<{ app: AppReleaseInfo }> = ({ app }) => {
  const { t } = useTranslation();
  return (
    <div className="mt-3 rounded-xl bg-ui-bg border border-ui-border p-3.5 text-xs leading-relaxed animate-in fade-in duration-150">
      <div className="font-medium text-ui-text mb-1">
        {app.release_name || `v${app.latest_version}`}
      </div>
      <p className="text-ui-muted whitespace-pre-line text-[11.5px]">
        {app.release_notes || t('updates.noNotes')}
      </p>
    </div>
  );
};

/* ---------- Context Menu ---------- */

const AppMenu: React.FC<{
  app: AppReleaseInfo;
  onToggleNotes: () => void;
  notesOpen: boolean;
  onUninstall?: (app: AppReleaseInfo) => void;
  isTablet?: boolean;
}> = ({ app, onToggleNotes, notesOpen, onUninstall, isTablet }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top?: number; bottom?: number; right: number }>({ right: 0 });

  const calculatePosition = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const menuEstimatedHeight = 140;
    const spaceBelow = window.innerHeight - rect.bottom;
    const right = Math.max(8, window.innerWidth - rect.right);

    if (spaceBelow < menuEstimatedHeight && rect.top > menuEstimatedHeight) {
      // Position above button if near the bottom of viewport
      setPosition({
        bottom: window.innerHeight - rect.top + 4,
        right,
      });
    } else {
      // Position below button
      setPosition({
        top: rect.bottom + 4,
        right,
      });
    }
  };

  useEffect(() => {
    if (!open) return;
    calculatePosition();

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const handleScrollOrResize = () => {
      setOpen(false);
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open]);

  const itemClass =
    'w-full flex items-center gap-2.5 px-3 h-8 text-xs text-left text-ui-text hover:bg-ui-surface-2 transition-colors cursor-pointer';

  const repoUrl =
    app.app_id === 'blender'
      ? isTablet
        ? 'https://github.com/Wanderson-Magalhaes/blender_for_android/releases'
        : 'https://www.blender.org/download/releases/'
      : app.app_id === 'blockbench'
      ? isTablet
        ? 'https://github.com/FunnyEivske/blockbench-android/releases'
        : 'https://github.com/JannisX11/blockbench/releases'
      : app.app_id === 'krita'
      ? 'https://krita.org/en/download/'
      : app.app_id === 'audacity'
      ? 'https://github.com/audacity/audacity/releases'
      : app.app_id === 'obs'
      ? 'https://github.com/obsproject/obs-studio/releases'
      : app.app_id === 'sysmocap'
      ? 'https://github.com/xianfei/SysMocap/releases'
      : app.app_id === 'openvtuber'
      ? 'https://github.com/1996scarlet/OpenVtuber'
      : app.app_id === 'pyngtuber'
      ? 'https://github.com/Gemmstone/PyNGtuber'
      : app.app_id === 'open-llm-vtuber'
      ? 'https://github.com/Open-LLM-VTuber/Open-LLM-VTuber'
      : app.app_id === 'photocraft'
      ? 'https://github.com/storytold/photocraft/releases'
      : `https://github.com/storytold/${app.app_id}/releases`;

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        className={`rounded-lg flex items-center justify-center text-ui-muted hover:text-ui-text hover:bg-ui-surface-2 transition-colors cursor-pointer ${
          isTablet ? 'w-10 h-10' : 'w-7 h-7 rounded-md'
        }`}
        title="More actions"
        onClick={() => {
          if (!open) calculatePosition();
          setOpen((o) => !o);
        }}
      >
        <Ellipsis className={isTablet ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: position.top !== undefined ? `${position.top}px` : undefined,
              bottom: position.bottom !== undefined ? `${position.bottom}px` : undefined,
              right: `${position.right}px`,
              zIndex: 9999,
            }}
            className="w-52 py-1 rounded-xl bg-ui-surface border border-ui-border shadow-2xl animate-in fade-in duration-100"
          >
            <button
              type="button"
              className={itemClass}
              onClick={() => {
                setOpen(false);
                onToggleNotes();
              }}
            >
              <ScrollText className="w-3.5 h-3.5 text-ui-muted" />
              <span>{notesOpen ? t('updates.hideNotes') : t('updates.viewNotes')}</span>
            </button>
            <div className="my-1 border-t border-ui-border" />
            <a
              className={itemClass}
              href={repoUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                setOpen(false);
                if (isAndroidPlatform()) {
                  e.preventDefault();
                  openExternalLink(repoUrl);
                }
              }}
            >
              <ExternalLink className="w-3.5 h-3.5 text-ui-muted" />
              <span>{t('apps.officialReleases')}</span>
            </a>

            {app.status !== 'NotInstalled' && onUninstall && (
              <>
                <div className="my-1 border-t border-ui-border" />
                <button
                  type="button"
                  className={`${itemClass} text-red-400 hover:text-red-300 hover:bg-red-500/10`}
                  onClick={() => {
                    setOpen(false);
                    onUninstall(app);
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  <span>{t('apps.uninstall')}</span>
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};

/* ---------- Slim Row Component (Adobe CC Style) ---------- */

export const AppRow: React.FC<AppItemProps> = ({
  app,
  onLaunchNative,
  onInstall,
  onUninstall,
  progress,
  queuePosition,
  onCancelQueued,
  isTablet: isTabletProp,
}) => {
  const { t, i18n } = useTranslation();
  const isNo = i18n.language === 'nb' || i18n.language?.startsWith('no');
  const isTablet = isTabletProp ?? isAndroidPlatform();
  const [notesOpen, setNotesOpen] = useState(false);
  const busy = isActive(progress);
  const isInstalled = app.status !== 'NotInstalled';
  const hasUpdate = app.status === 'UpdateAvailable';
  const isQueued = Boolean(queuePosition && queuePosition > 0);
  const hasDownloadUrl = Boolean(app.native_download_url);
  const isUnofficialCommunity = isTablet && app.app_id === 'blender';
  const playStorePkg = isTablet ? PLAY_STORE_APPS[app.app_id] : undefined;
  const installedFromPlay = isTablet && isInstalled && isAppFromPlayStore(app.android_package_name);
  const btnHeight = isTablet ? 'h-10 px-4 rounded-xl' : 'h-7 px-3 rounded-md';

  return (
    <div className={`${isTablet ? 'px-4 py-3' : 'px-3.5 py-2'} hover:bg-ui-surface-2/40 transition-colors`}>
      <div className="flex items-center gap-3">
        <AppTile app={app} size={isTablet ? 38 : 30} />

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`${isTablet ? 'text-sm' : 'text-[13px]'} font-semibold text-ui-text truncate`}>
              {app.app_name}
            </span>
            {isUnofficialCommunity && (
              <span className="inline-flex items-center text-[10px] font-medium text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-full border border-amber-500/30">
                {isNo ? 'Uoffisiell port' : 'Unofficial'}
              </span>
            )}
            {installedFromPlay && (
              <span className="inline-flex items-center text-[10px] font-medium text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-full border border-emerald-500/30">
                Google Play
              </span>
            )}
            {isTablet && app.stylus_ready && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-ui-accent bg-ui-accentSubtle px-1.5 py-0.5 rounded-full border border-ui-accent/25">
                <PenTool className="w-2.5 h-2.5" />
                Penn
              </span>
            )}
            {hasUpdate && (
              <span className="text-[10px] font-medium text-ui-accent bg-ui-surface-2 px-1.5 py-0.5 rounded border border-ui-accent/40">
                v{app.latest_version}
              </span>
            )}
          </div>
          <div className={`${isTablet ? 'text-xs' : 'text-[11.5px]'} text-ui-muted truncate mt-0.5`}>
            {t(`appDescriptions.${app.app_id.toLowerCase()}`, { defaultValue: app.description })}
          </div>
        </div>

        {/* Version column */}
        <div className="hidden lg:block w-24 text-right text-xs text-ui-muted tabular-nums">
          {isInstalled ? (
            <span className="font-mono text-[11px] text-ui-muted">
              {app.installed_version || app.latest_version}
            </span>
          ) : (
            <span className="text-[11px] text-ui-muted">v{app.latest_version}</span>
          )}
        </div>

        {/* Action button */}
        <div className="flex items-center gap-2 justify-end">
          {busy ? (
            <div className="w-28">
              <ProgressLine progress={progress!} />
            </div>
          ) : isQueued ? (
            <button
              type="button"
              className={`btn-secondary text-xs ${btnHeight} flex items-center gap-1.5 cursor-pointer text-amber-500 border border-amber-500/30 hover:border-red-500/40 hover:text-red-400`}
              onClick={() => onCancelQueued?.(app.app_id)}
              title={t('updates.removeFromQueue')}
            >
              <Clock className="w-3 h-3 animate-pulse text-amber-500" />
              <span>{t('updates.queuedWithPos', { pos: queuePosition })}</span>
              <X className="w-3 h-3 opacity-60 hover:opacity-100" />
            </button>
          ) : isInstalled ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className={`btn-secondary text-xs ${btnHeight} flex items-center gap-1 cursor-pointer`}
                onClick={() => onLaunchNative(app.app_id)}
              >
                <Play className="w-3 h-3 fill-current text-ui-muted" />
                <span>{t('common.open')}</span>
              </button>
              {hasUpdate && (
                <button
                  type="button"
                  className={`btn-primary text-xs ${btnHeight} flex items-center gap-1 cursor-pointer`}
                  onClick={() => onInstall(app, 'native')}
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{t('common.update')}</span>
                </button>
              )}
            </div>
          ) : !hasDownloadUrl ? (
            <button
              type="button"
              disabled
              className={`btn-secondary text-xs ${btnHeight} flex items-center gap-1 opacity-50 cursor-not-allowed text-ui-muted`}
              title={t('apps.notAvailableYet')}
            >
              <span>{t('apps.comingSoon')}</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              {playStorePkg && (
                <button
                  type="button"
                  className={`btn-secondary text-xs ${btnHeight} flex items-center gap-1 cursor-pointer`}
                  onClick={() => openInPlayStore(playStorePkg)}
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Play Store</span>
                </button>
              )}
              <button
                type="button"
                className={`btn-primary text-xs ${btnHeight} flex items-center gap-1.5 cursor-pointer`}
                onClick={() => onInstall(app, 'native')}
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('common.install')}</span>
              </button>
            </div>
          )}

          <AppMenu
            app={app}
            notesOpen={notesOpen}
            onToggleNotes={() => setNotesOpen((v) => !v)}
            onUninstall={onUninstall}
            isTablet={isTablet}
          />
        </div>
      </div>

      {(busy || notesOpen) && (
        <div className="pl-12 pr-12">
          {notesOpen && <ReleaseNotes app={app} />}
        </div>
      )}
    </div>
  );
};

/* ---------- Compact Card Component ---------- */

export const AppCard: React.FC<AppItemProps> = ({
  app,
  onLaunchNative,
  onInstall,
  onUninstall,
  progress,
  queuePosition,
  onCancelQueued,
  isTablet: isTabletProp,
}) => {
  const { t, i18n } = useTranslation();
  const isNo = i18n.language === 'nb' || i18n.language?.startsWith('no');
  const isTablet = isTabletProp ?? isAndroidPlatform();
  const [notesOpen, setNotesOpen] = useState(false);
  const busy = isActive(progress);
  const isInstalled = app.status !== 'NotInstalled';
  const hasUpdate = app.status === 'UpdateAvailable';
  const isQueued = Boolean(queuePosition && queuePosition > 0);
  const hasDownloadUrl = Boolean(app.native_download_url);
  const isUnofficialCommunity = isTablet && app.app_id === 'blender';
  const playStorePkg = isTablet ? PLAY_STORE_APPS[app.app_id] : undefined;
  const installedFromPlay = isTablet && isInstalled && isAppFromPlayStore(app.android_package_name);
  const cardBtnHeight = isTablet ? 'h-11 text-[13px] rounded-xl' : 'h-8 text-xs rounded-lg';

  return (
    <div className={`rounded-2xl border border-ui-border bg-ui-surface hover:border-ui-border-strong flex flex-col justify-between transition-all duration-150 shadow-sm ${isTablet ? 'p-4' : 'p-4 rounded-xl hover:-translate-y-0.5'}`}>
      <div>
        <div className="flex items-start gap-3">
          <AppTile app={app} size={isTablet ? 46 : 42} />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-ui-text leading-tight truncate">
              {app.app_name}
            </div>
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <span className="text-[11px] text-ui-muted truncate">
                {t(`appCategories.${app.app_id.toLowerCase()}`, { defaultValue: app.category })}
              </span>
              {isUnofficialCommunity && (
                <span className="inline-flex items-center text-[10px] font-medium text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-full border border-amber-500/30">
                  {isNo ? 'Uoffisiell port' : 'Unofficial'}
                </span>
              )}
              {installedFromPlay && (
                <span className="inline-flex items-center text-[10px] font-medium text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-full border border-emerald-500/30">
                  Google Play
                </span>
              )}
              {isTablet && app.stylus_ready && (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-ui-accent bg-ui-accentSubtle px-1.5 py-0.5 rounded-full border border-ui-accent/25">
                  <PenTool className="w-2.5 h-2.5" />
                  Tab Pen Plus
                </span>
              )}
            </div>
          </div>
          <AppMenu
            app={app}
            notesOpen={notesOpen}
            onToggleNotes={() => setNotesOpen((v) => !v)}
            onUninstall={onUninstall}
            isTablet={isTablet}
          />
        </div>

        <p className="mt-3 text-xs leading-relaxed text-ui-muted line-clamp-2">
          {t(`appDescriptions.${app.app_id.toLowerCase()}`, { defaultValue: app.description })}
        </p>

        {notesOpen && <ReleaseNotes app={app} />}
      </div>

      <div className="mt-4 pt-3 border-t border-ui-border">
        {busy && progress ? (
          <ProgressLine progress={progress} />
        ) : isQueued ? (
          <button
            type="button"
            className={`btn-secondary w-full ${cardBtnHeight} flex items-center justify-center gap-1.5 cursor-pointer text-amber-500 border border-amber-500/30 hover:border-red-500/40 hover:text-red-400`}
            onClick={() => onCancelQueued?.(app.app_id)}
            title={t('updates.removeFromQueue')}
          >
            <Clock className="w-3.5 h-3.5 animate-pulse text-amber-500" />
            <span>{t('updates.queuedWithPos', { pos: queuePosition })}</span>
            <X className="w-3 h-3 opacity-60 hover:opacity-100" />
          </button>
        ) : isInstalled ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={`btn-secondary w-full ${cardBtnHeight} flex items-center justify-center gap-1.5 cursor-pointer`}
              onClick={() => onLaunchNative(app.app_id)}
            >
              <Play className="w-3.5 h-3.5 fill-current text-ui-muted" />
              <span>{t('common.open')}</span>
            </button>
            {hasUpdate && (
              <button
                type="button"
                className={`btn-primary w-full ${cardBtnHeight} flex items-center justify-center gap-1.5 cursor-pointer`}
                onClick={() => onInstall(app, 'native')}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('common.update')}</span>
              </button>
            )}
          </div>
        ) : !hasDownloadUrl ? (
          <button
            type="button"
            disabled
            className={`btn-secondary w-full ${cardBtnHeight} flex items-center justify-center gap-1.5 opacity-50 cursor-not-allowed text-ui-muted`}
            title={t('apps.notAvailableYet')}
          >
            <span>{t('apps.comingSoon')}</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            {playStorePkg && (
              <button
                type="button"
                className={`btn-secondary w-full ${cardBtnHeight} flex items-center justify-center gap-1.5 cursor-pointer`}
                onClick={() => openInPlayStore(playStorePkg)}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Play Store</span>
              </button>
            )}
            <button
              type="button"
              className={`btn-primary w-full ${cardBtnHeight} flex items-center justify-center gap-1.5 cursor-pointer`}
              onClick={() => onInstall(app, 'native')}
            >
              <Download className="w-4 h-4" />
              <span>{t('common.install')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};