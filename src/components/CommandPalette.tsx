import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Play, Download, FolderOpen, RefreshCw, Sun, X, FileText, Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppReleaseInfo, RecentProjectFile, SmartProject } from '../types';
import { AppTile } from './AppTile';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  apps: AppReleaseInfo[];
  recentFiles: RecentProjectFile[];
  projects: SmartProject[];
  onLaunchApp: (appId: string) => void;
  onInstallApp: (app: AppReleaseInfo, targetType: 'native' | 'web') => void;
  onOpenFileInApp: (appId: string, filePath: string) => void;
  onCheckUpdates: () => void;
  onCycleTheme: () => void;
  onNavigateTab: (tab: 'home' | 'apps' | 'projects' | 'palettes' | 'updates' | 'settings') => void;
  onOpenMobileGuide: () => void;
  os?: string;
}

interface PaletteEntry {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  apps,
  recentFiles,
  projects,
  onLaunchApp,
  onInstallApp,
  onOpenFileInApp,
  onCheckUpdates,
  onCycleTheme,
  onNavigateTab,
  onOpenMobileGuide,
  os,
}) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteEntry[] = [];

    // Quick actions
    const actions: PaletteEntry[] = [
      {
        id: 'act-updates',
        group: t('commandPalette.actionsGroup'),
        label: t('commandPalette.actionCheckUpdates'),
        icon: <RefreshCw className="w-4 h-4 text-ui-accent" />,
        action: () => {
          onCheckUpdates();
          onClose();
        },
      },
      {
        id: 'act-theme',
        group: t('commandPalette.actionsGroup'),
        label: t('commandPalette.actionToggleTheme'),
        icon: <Sun className="w-4 h-4 text-ui-muted" />,
        action: () => {
          onCycleTheme();
          onClose();
        },
      },
      {
        id: 'act-mobile',
        group: t('commandPalette.actionsGroup'),
        label: t('mobileGuide.title'),
        icon: <Smartphone className="w-4 h-4 text-ui-muted" />,
        action: () => {
          onOpenMobileGuide();
          onClose();
        },
      },
      {
        id: 'act-projects',
        group: t('commandPalette.actionsGroup'),
        label: t('commandPalette.actionNewProject'),
        icon: <FolderOpen className="w-4 h-4 text-ui-muted" />,
        action: () => {
          onNavigateTab('projects');
          onClose();
        },
      },
    ];

    for (const a of actions) {
      if (!q || a.label.toLowerCase().includes(q)) list.push(a);
    }

    // Apps
    for (const app of apps) {
      const hay = `${app.app_name} ${app.category} ${app.description} ${app.file_types.join(' ')}`.toLowerCase();
      if (q && !hay.includes(q)) continue;
      const installed = app.status !== 'NotInstalled';
      list.push({
        id: `app-${app.app_id}`,
        group: t('commandPalette.appsGroup'),
        label: app.app_name,
        subtitle: installed
          ? `${t('common.open')} • ${app.installed_version || app.latest_version}`
          : app.native_download_url
          ? `${t('common.install')} • ${app.latest_version}`
          : app.has_web_app
          ? t('mobileGuide.offlineWeb')
          : t('apps.comingSoon'),
        icon: <AppTile app={app} size={22} />,
        action: () => {
          if (installed) onLaunchApp(app.app_id);
          else if (app.native_download_url) onInstallApp(app, 'native');
          else if (app.has_web_app) onInstallApp(app, 'web');
          onClose();
        },
      });
    }

    // Projects
    for (const p of projects.slice(0, 10)) {
      if (q && !p.name.toLowerCase().includes(q) && !p.project_type.toLowerCase().includes(q)) continue;
      list.push({
        id: `proj-${p.id}`,
        group: t('commandPalette.projectsGroup'),
        label: p.name,
        subtitle: p.project_type,
        icon: <FolderOpen className="w-4 h-4 text-ui-muted" />,
        action: () => {
          onNavigateTab('projects');
          onClose();
        },
      });
    }

    // Recent files
    for (const f of recentFiles.slice(0, 15)) {
      if (q && !f.file_name.toLowerCase().includes(q) && !f.extension.toLowerCase().includes(q)) continue;
      list.push({
        id: `file-${f.file_path}`,
        group: t('commandPalette.filesGroup'),
        label: f.file_name,
        subtitle: `${f.folder} • ${f.last_modified_str}`,
        icon: <FileText className="w-4 h-4 text-ui-muted" />,
        action: () => {
          onOpenFileInApp(f.recommended_app, f.file_path);
          onClose();
        },
      });
    }

    return list.slice(0, 24);
  }, [query, apps, recentFiles, projects, t, onCheckUpdates, onCycleTheme, onNavigateTab, onOpenMobileGuide, onLaunchApp, onInstallApp, onOpenFileInApp, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(entries.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && entries[activeIndex]) {
        e.preventDefault();
        entries[activeIndex].action();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, entries, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-ui-surface border border-ui-border-strong shadow-menu overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 h-12 border-b border-ui-border">
          <Search className="w-4 h-4 text-ui-muted flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('commandPalette.placeholder')}
            className="flex-1 bg-transparent border-none outline-none text-sm text-ui-text placeholder-ui-faint"
          />
          <button
            type="button"
            onClick={onClose}
            className="icon-btn w-7 h-7"
            title={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-0.5">
          {entries.length === 0 ? (
            <div className="py-10 text-center text-xs text-ui-muted">
              {t('commandPalette.empty', { query })}
            </div>
          ) : (
            entries.map((entry, idx) => (
              <button
                key={entry.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={entry.action}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                  idx === activeIndex
                    ? 'bg-ui-accentSubtle text-ui-text'
                    : 'text-ui-text hover:bg-ui-surface-2'
                }`}
              >
                <span className="flex-shrink-0">{entry.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium truncate">{entry.label}</div>
                  {entry.subtitle && (
                    <div className="text-[11px] text-ui-muted truncate">{entry.subtitle}</div>
                  )}
                </div>
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-ui-surface-2 text-ui-faint border border-ui-border">
                  {entry.group}
                </span>
                {entry.id.startsWith('app-') &&
                  (entry.subtitle?.startsWith(t('common.open')) ? (
                    <Play className="w-3.5 h-3.5 text-ui-accent flex-shrink-0" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-ui-muted flex-shrink-0" />
                  ))}
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2 border-t border-ui-border bg-ui-panel text-[11px] text-ui-faint flex items-center justify-between">
          <span>{t('commandPalette.hint')}</span>
          <kbd className="px-1.5 py-0.5 rounded bg-ui-surface-2 border border-ui-border font-mono text-[10px]">
            {os === 'macos' ? '⌘K' : 'Ctrl+K'}
          </kbd>
        </div>
      </div>
    </div>
  );
};
