import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, X, Sparkles, Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DownloadProgressPayload } from '../types';
import { isHubApp, QueueItem } from '../services/installQueue';

interface InstallQueueDrawerProps {
  activeItem: QueueItem | null;
  waitingQueue: QueueItem[];
  progressMap: Record<string, DownloadProgressPayload>;
  onCancelQueued: (appId: string) => void;
}

export const InstallQueueDrawer: React.FC<InstallQueueDrawerProps> = ({
  activeItem,
  waitingQueue,
  progressMap,
  onCancelQueued,
}) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(true);

  const total = (activeItem ? 1 : 0) + waitingQueue.length;
  if (total === 0) return null;

  const activeProgress = activeItem ? progressMap[activeItem.appId] : undefined;
  const pct = activeProgress ? Math.round(activeProgress.percent) : 0;

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-5 right-4 z-40 w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl bg-ui-surface border border-ui-border-strong shadow-menu overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-ui-surface-2 transition-colors cursor-pointer"
      >
        <Loader2 className="w-4 h-4 text-ui-accent animate-spin flex-shrink-0" />
        <div className="flex-1 min-w-0 text-left">
          <div className="text-xs font-semibold text-ui-text truncate">
            {activeItem
              ? t('updates.queueRunning', { app: activeItem.app.app_name })
              : t('updates.queueFinalizing')}
          </div>
          <div className="text-[10.5px] text-ui-muted font-mono">
            {pct}% • {waitingQueue.length > 0 ? t('updates.queueRemaining', { count: waitingQueue.length }) : t('updates.queueLast')}
          </div>
        </div>
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-ui-muted" />
        ) : (
          <ChevronUp className="w-4 h-4 text-ui-muted" />
        )}
      </button>

      {activeProgress && (
        <div className="h-1 w-full bg-ui-surface-2">
          <div
            className="h-full bg-ui-accent transition-all duration-200"
            style={{ width: `${Math.min(100, Math.max(4, activeProgress.percent))}%` }}
          />
        </div>
      )}

      {expanded && waitingQueue.length > 0 && (
        <div className="max-h-44 overflow-y-auto divide-y divide-ui-border border-t border-ui-border bg-ui-panel">
          {waitingQueue.map((item, idx) => (
            <div key={item.id} className="px-3.5 py-2 flex items-center gap-2 text-xs">
              {isHubApp(item.appId) ? (
                <Sparkles className="w-3.5 h-3.5 text-ui-accent flex-shrink-0" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-ui-faint flex-shrink-0" />
              )}
              <span className="flex-1 truncate text-ui-text font-medium">{item.app.app_name}</span>
              <span className="text-[10px] font-mono text-ui-faint">#{idx + 1}</span>
              <button
                type="button"
                onClick={() => onCancelQueued(item.appId)}
                className="p-1 rounded text-ui-muted hover:text-rose-400 hover:bg-ui-surface-2 transition-colors cursor-pointer"
                title={t('updates.removeFromQueue')}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
