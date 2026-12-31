import React, { useState } from 'react';
import { Maximize2, Minimize2, X, PenTool, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface OfflineStudioModalProps {
  appName: string;
  url: string;
  onClose: () => void;
}

export const OfflineStudioModal: React.FC<OfflineStudioModalProps> = ({
  appName,
  url,
  onClose,
}) => {
  const { t } = useTranslation();
  const [compactBar, setCompactBar] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ui-bg">
      <div
        className={`flex items-center justify-between px-4 bg-ui-surface border-b border-ui-border transition-all ${
          compactBar ? 'h-8' : 'h-11'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
          <span className="text-xs font-semibold text-ui-text truncate">
            {appName} — {t('mobileGuide.offlineWeb')}
          </span>
          {!compactBar && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-ui-accentSubtle text-ui-accent border border-ui-accent/30">
              <PenTool className="w-3 h-3" />
              {t('mobileGuide.stylusBadge')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="icon-btn w-7 h-7"
            title="Open externally"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={() => setCompactBar((v) => !v)}
            className="icon-btn w-7 h-7"
            title={compactBar ? 'Expand bar' : 'Compact bar'}
          >
            {compactBar ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="icon-btn w-7 h-7 hover:text-rose-400"
            title={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <iframe
        src={url}
        title={appName}
        className="flex-1 w-full border-0 bg-black"
        allow="clipboard-read; clipboard-write; fullscreen"
      />
    </div>
  );
};
