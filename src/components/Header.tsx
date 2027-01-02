import React from 'react';
import { Search, RefreshCw, X, ArrowDownCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from './BrandLogo';
import { MaterialDevicesIcon } from './MobileCompanionModal';
import { isAndroidPlatform } from '../services/android';

const GithubMark = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden>
    <path d="M12 2C6.48 2 2 6.48 2 12.02c0 4.42 2.87 8.17 6.84 9.5.5.09.68-.22.68-.48l-.01-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03a9.56 9.56 0 0 1 5 0c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.7-4.57 4.94.36.31.68.92.68 1.86l-.01 2.75c0 .27.18.58.69.48A10.02 10.02 0 0 0 22 12.02C22 6.48 17.52 2 12 2z" />
  </svg>
);

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onRefreshReleases: () => void;
  isRefreshing: boolean;
  hasUpdatesAvailable?: boolean;
  updatesCount?: number;
  onOpenUpdatePrompt?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenMobileGuide?: () => void;
  hubVersion?: string;
  os?: string;
}

export const Header: React.FC<HeaderProps> = ({
  searchQuery,
  onSearchChange,
  onRefreshReleases,
  isRefreshing,
  hasUpdatesAvailable = false,
  updatesCount = 0,
  onOpenUpdatePrompt,
  onOpenCommandPalette,
  onOpenMobileGuide,
  hubVersion = '2.0.6',
  os,
}) => {
  const { t, i18n } = useTranslation();
  const isNo = i18n.language === 'nb' || i18n.language?.startsWith('no');
  const isMac = os === 'macos';
  const isMobile = isAndroidPlatform(os) || os === 'ios';
  const shortcutLabel = isMac ? '⌘K' : 'Ctrl K';

  return (
    <header
      className={`flex-shrink-0 flex items-center gap-3 px-4 bg-ui-surface border-b border-ui-border pt-safe ${
        isMobile ? 'min-h-[60px] py-2' : 'h-12'
      }`}
    >
      {/* Brand */}
      <div className="flex items-center gap-2.5 min-w-fit md:min-w-[160px] flex-shrink-0">
        <BrandLogo className={isMobile ? 'w-7 h-7' : 'w-6 h-6'} size={isMobile ? 28 : 24} />
        <div className="flex items-baseline gap-1.5">
          <span className={`font-semibold tracking-tight text-ui-text ${isMobile ? 'text-[15px]' : 'text-sm'}`}>
            OpenArt
          </span>
          <span className="hidden sm:inline text-[10.5px] font-mono text-ui-faint">v{hubVersion}</span>
        </div>
      </div>

      {/* Unified Search Bar */}
      <div className="flex-1 flex justify-center min-w-0 px-1 sm:px-2">
        <div className="relative w-full max-w-[480px]">
          <Search
            className={`text-ui-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
              isMobile ? 'w-4 h-4' : 'w-3.5 h-3.5 left-3'
            }`}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              isMobile
                ? isNo
                  ? 'Søk i apper...'
                  : 'Search apps...'
                : t('home.searchPlaceholder')
            }
            className={`w-full bg-ui-bg border border-ui-border text-ui-text placeholder-ui-faint focus:outline-none focus:border-ui-accent transition-colors ${
              isMobile
                ? 'h-10 rounded-xl pl-10 pr-10 text-sm'
                : 'h-8 rounded-lg pl-9 pr-16 text-xs'
            }`}
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className={`absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-ui-muted hover:text-ui-text cursor-pointer ${
                isMobile ? 'w-8 h-8' : 'p-1 right-2'
              }`}
              title={t('common.close')}
            >
              <X className={isMobile ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
            </button>
          ) : (
            onOpenCommandPalette &&
            !isMobile && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="hidden sm:inline-flex items-center h-5 px-1.5 rounded bg-ui-surface-2 hover:bg-ui-hover border border-ui-border text-[10px] font-mono text-ui-faint hover:text-ui-text transition-colors cursor-pointer absolute right-2 top-1/2 -translate-y-1/2"
                title={`Command Palette (${isMac ? '⌘K' : 'Ctrl+K'})`}
              >
                {shortcutLabel}
              </button>
            )
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 min-w-fit md:min-w-[120px] justify-end flex-shrink-0">
        {hasUpdatesAvailable ? (
          <button
            type="button"
            onClick={onOpenUpdatePrompt}
            className={`flex items-center gap-1.5 rounded-xl bg-ui-accentSubtle border border-ui-accent/40 text-ui-accent hover:opacity-90 transition-all font-medium cursor-pointer ${
              isMobile ? 'px-3 h-10 text-xs' : 'px-2.5 h-8 rounded-lg text-[12px]'
            }`}
            title={`${t('updates.available')} (${updatesCount})`}
          >
            <ArrowDownCircle className={isMobile ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
            <span className="font-semibold tracking-tight">{updatesCount}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onRefreshReleases}
            disabled={isRefreshing}
            className={`icon-btn cursor-pointer ${isMobile ? 'w-10 h-10 rounded-xl' : ''}`}
            title={t('updates.check')}
          >
            <RefreshCw className={`${isMobile ? 'w-[18px] h-[18px]' : 'w-4 h-4'} ${isRefreshing ? 'animate-spin text-ui-accent' : ''}`} />
          </button>
        )}

        {isMobile && onOpenMobileGuide && (
          <button
            type="button"
            onClick={onOpenMobileGuide}
            className="icon-btn w-10 h-10 rounded-xl cursor-pointer"
            title={isNo ? 'Nettbrett & PC-synk' : 'Tablet & PC Sync'}
          >
            <MaterialDevicesIcon className="w-5 h-5" />
          </button>
        )}

        {!isMobile && (
          <a
            href="https://github.com/FunnyEivske/artcraft-hub"
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-flex icon-btn"
            title="GitHub"
          >
            <GithubMark />
          </a>
        )}
      </div>
    </header>
  );
};
