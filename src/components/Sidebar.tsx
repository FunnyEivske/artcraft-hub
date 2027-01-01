import React from 'react';
import {
  Home,
  LayoutGrid,
  ArrowDownCircle,
  FolderOpen,
  Palette,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SystemInfo } from '../types';
import { MaterialDevicesIcon } from './MobileCompanionModal';
import { isAndroidPlatform } from '../services/android';

export type HubTab =
  | 'home'
  | 'apps'
  | 'projects'
  | 'palettes'
  | 'updates'
  | 'settings';

interface SidebarProps {
  activeTab: HubTab;
  onSelectTab: (tab: HubTab) => void;
  selectedCategory?: string;
  onSelectCategory?: (cat: string) => void;
  appCount: number;
  updatesCount: number;
  systemInfo: SystemInfo | null;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onOpenMobileGuide?: () => void;
}

const NavItem: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ElementType;
  label: string;
  collapsed?: boolean;
  isTablet?: boolean;
  trailing?: React.ReactNode;
}> = ({ active, onClick, icon: Icon, label, collapsed, isTablet, trailing }) => (
  <button
    type="button"
    onClick={onClick}
    title={collapsed ? label : undefined}
    className={`w-full flex items-center text-left transition-colors cursor-pointer ${
      isTablet
        ? 'h-12 gap-3 px-3.5 rounded-xl text-[14px]'
        : 'h-10 md:h-9 gap-2.5 px-3 rounded-lg text-[13px]'
    } ${
      active
        ? 'bg-ui-accentSubtle text-ui-accent font-medium'
        : 'text-ui-muted hover:bg-ui-surface-2 hover:text-ui-text'
    } ${collapsed ? 'justify-center px-0' : ''}`}
  >
    <Icon className={isTablet ? 'w-5 h-5 flex-shrink-0' : 'w-4 h-4 flex-shrink-0'} strokeWidth={1.85} />
    {!collapsed && <span className="flex-1 truncate">{label}</span>}
    {!collapsed && trailing}
  </button>
);

const SectionLabel: React.FC<{ children: React.ReactNode; collapsed?: boolean }> = ({
  children,
  collapsed,
}) =>
  collapsed ? (
    <div className="my-2 border-t border-ui-border mx-2" />
  ) : (
    <div className="px-3.5 pt-4 pb-1 text-[10.5px] font-semibold text-ui-faint uppercase tracking-wider">
      {children}
    </div>
  );

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  onSelectCategory,
  appCount,
  updatesCount,
  systemInfo,
  collapsed = false,
  onToggleCollapsed,
  onOpenMobileGuide,
}) => {
  const { t, i18n } = useTranslation();
  const isNo = i18n.language === 'nb' || i18n.language?.startsWith('no');
  const isTablet = isAndroidPlatform(systemInfo?.os) || systemInfo?.os === 'ios';

  return (
    <>
      {/* Desktop / Landscape Tablet Sidebar */}
      <aside
        className={`hidden md:flex flex-shrink-0 bg-ui-surface border-r border-ui-border flex-col justify-between select-none transition-all duration-150 ${
          collapsed ? 'w-[72px]' : isTablet ? 'w-[236px]' : 'w-[224px]'
        }`}
      >
        <nav className={`flex-1 overflow-y-auto px-2.5 py-3 ${isTablet ? 'space-y-1.5' : 'space-y-1'}`}>
          <NavItem
            active={activeTab === 'home'}
            onClick={() => onSelectTab('home')}
            icon={Home}
            label={t('nav.home')}
            collapsed={collapsed}
            isTablet={isTablet}
          />
          <NavItem
            active={activeTab === 'apps'}
            onClick={() => {
              onSelectTab('apps');
              onSelectCategory?.('Alle');
            }}
            icon={LayoutGrid}
            label={t('nav.allApps')}
            collapsed={collapsed}
            isTablet={isTablet}
            trailing={
              <span className="text-[11px] text-ui-faint font-mono">{appCount}</span>
            }
          />
          <NavItem
            active={activeTab === 'updates'}
            onClick={() => onSelectTab('updates')}
            icon={ArrowDownCircle}
            label={t('nav.updates')}
            collapsed={collapsed}
            isTablet={isTablet}
            trailing={
              updatesCount > 0 ? (
                <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-ui-accent text-white text-[10.5px] font-semibold flex items-center justify-center">
                  {updatesCount}
                </span>
              ) : null
            }
          />

          <SectionLabel collapsed={collapsed}>{t('nav.work')}</SectionLabel>
          <NavItem
            active={activeTab === 'projects'}
            onClick={() => onSelectTab('projects')}
            icon={FolderOpen}
            label={t('nav.projects')}
            collapsed={collapsed}
            isTablet={isTablet}
          />
          <NavItem
            active={activeTab === 'palettes'}
            onClick={() => onSelectTab('palettes')}
            icon={Palette}
            label={t('nav.palettes')}
            collapsed={collapsed}
            isTablet={isTablet}
          />

          <SectionLabel collapsed={collapsed}>{t('nav.configuration')}</SectionLabel>
          <NavItem
            active={activeTab === 'settings'}
            onClick={() => onSelectTab('settings')}
            icon={Settings}
            label={t('nav.settings')}
            collapsed={collapsed}
            isTablet={isTablet}
          />
        </nav>

        {/* Bottom bar */}
        <div
          className={`px-2.5 py-2.5 border-t border-ui-border flex items-center gap-1.5 ${
            collapsed ? 'flex-col' : 'justify-between'
          }`}
        >
          {!collapsed && (
            isTablet ? (
              <div className="min-w-0 px-1.5 flex-1 flex items-center gap-2 text-ui-muted">
                <PenTool className="w-3.5 h-3.5 text-ui-accent flex-shrink-0" />
                <span className="text-[11.5px] font-medium truncate">
                  {isNo ? 'Nettbrettmodus' : 'Tablet Mode'}
                </span>
              </div>
            ) : (
              systemInfo && (
                <div className="min-w-0 px-1.5 flex-1">
                  <div className="text-[11px] font-medium text-ui-text capitalize truncate">
                    {systemInfo.os}
                  </div>
                  <div className="text-[10px] font-mono text-ui-faint truncate">
                    {systemInfo.arch}
                  </div>
                </div>
              )
            )
          )}

          <div className={`flex items-center gap-1 ${collapsed ? 'flex-col' : ''}`}>
            {onOpenMobileGuide && (
              <button
                type="button"
                onClick={onOpenMobileGuide}
                className={`icon-btn flex-shrink-0 cursor-pointer ${isTablet ? 'w-10 h-10 rounded-xl' : 'w-8 h-8'}`}
                title={
                  isTablet
                    ? isNo
                      ? 'Nettbrett & PC-synk'
                      : 'Tablet & PC Sync'
                    : isNo
                    ? 'Mobil & nettbrett'
                    : 'Phone & Tablet'
                }
              >
                <MaterialDevicesIcon className={isTablet ? 'w-5 h-5' : 'w-[18px] h-[18px]'} />
              </button>
            )}
            {onToggleCollapsed && (
              <button
                type="button"
                onClick={onToggleCollapsed}
                className={`icon-btn flex-shrink-0 cursor-pointer ${isTablet ? 'w-10 h-10 rounded-xl' : 'w-8 h-8'}`}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {collapsed ? (
                  <PanelLeftOpen className={isTablet ? 'w-5 h-5' : 'w-4 h-4'} />
                ) : (
                  <PanelLeftClose className={isTablet ? 'w-5 h-5' : 'w-4 h-4'} />
                )}
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile / Portrait Tablet Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-ui-surface border-t border-ui-border flex items-center justify-around px-1 pt-1 pb-safe select-none min-h-[60px]">
        {(
          [
            { id: 'home', icon: Home, label: t('nav.home') },
            { id: 'apps', icon: LayoutGrid, label: t('nav.apps') },
            { id: 'updates', icon: ArrowDownCircle, label: t('nav.updates') },
            { id: 'projects', icon: FolderOpen, label: t('nav.projects') },
            { id: 'settings', icon: Settings, label: t('nav.settings') },
          ] as const
        ).map(({ id, icon: Icon, label }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`relative flex-1 flex flex-col items-center justify-center min-h-[52px] gap-1 text-[10.5px] font-medium transition-colors cursor-pointer rounded-xl ${
                active ? 'text-ui-accent' : 'text-ui-muted'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[68px]">{label}</span>
              {id === 'updates' && updatesCount > 0 && (
                <span className="absolute top-1 right-[24%] min-w-[16px] h-[16px] px-1 rounded-full bg-ui-accent text-white text-[9.5px] font-bold flex items-center justify-center">
                  {updatesCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
};
