import React, { useState } from 'react';
import {
  X,
  ExternalLink,
  Copy,
  Check,
  FolderOpen,
  Wifi,
  PenTool,
  Download,
  ShieldCheck,
  Laptop,
  LayoutGrid,
  Tablet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SystemInfo } from '../types';
import { openPathInExplorer } from '../services/tauri';
import {
  getAndroidBridge,
  getAndroidDeviceInfo,
  isAndroidPlatform,
  openExternalLink,
} from '../services/android';

/** Google Material Symbols: `devices` */
export const MaterialDevicesIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M4 6h18V4H4c-1.1 0-2 .9-2 2v11H0v3h14v-3H4V6zm19 2h-6c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h6c.55 0 1-.45 1-1V9c0-.55-.45-1-1-1zm-1 9h-4v-7h4v7z" />
  </svg>
);

interface MobileCompanionModalProps {
  systemInfo: SystemInfo | null;
  onClose: () => void;
  onShowToast?: (msg: string, type: 'success' | 'info' | 'error') => void;
  onNavigateToApps?: () => void;
}

const RELEASES_URL = 'https://github.com/FunnyEivske/artcraft-hub/releases/latest';

export const MobileCompanionModal: React.FC<MobileCompanionModalProps> = ({
  systemInfo,
  onClose,
  onShowToast,
  onNavigateToApps,
}) => {
  const { i18n } = useTranslation();
  const isNo = i18n.language === 'nb' || i18n.language?.startsWith('no');
  const isTablet = isAndroidPlatform(systemInfo?.os);
  const bridge = getAndroidBridge();
  const deviceInfo = isTablet ? getAndroidDeviceInfo() : null;
  const [copied, setCopied] = useState(false);

  const canInstall = isTablet ? Boolean(bridge?.canInstallPackages?.()) : false;
  const deviceLabel =
    deviceInfo?.manufacturer && deviceInfo?.model
      ? `${deviceInfo.manufacturer} ${deviceInfo.model}`.trim()
      : isNo
      ? 'Android-nettbrett'
      : 'Android tablet';

  const handleCopyLink = () => {
    navigator.clipboard.writeText(RELEASES_URL);
    setCopied(true);
    onShowToast?.(isNo ? 'Nedlastingslenke kopiert' : 'Download link copied', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenWorkspace = () => {
    if (systemInfo?.projects_dir) {
      openPathInExplorer(systemInfo.projects_dir).catch(() => {});
    }
  };

  const handleOpenReleases = (e: React.MouseEvent) => {
    if (isTablet) {
      e.preventDefault();
      openExternalLink(RELEASES_URL);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl bg-ui-surface border border-ui-border-strong shadow-menu overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-ui-border flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-ui-accentSubtle text-ui-accent flex items-center justify-center flex-shrink-0">
              {isTablet ? <Tablet className="w-5 h-5" /> : <MaterialDevicesIcon className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-ui-text truncate">
                  {isTablet
                    ? isNo
                      ? 'Nettbrett & PC-synk'
                      : 'Tablet & PC Sync'
                    : isNo
                    ? 'Mobil & nettbrett'
                    : 'Phone & Tablet'}
                </h2>
                {isTablet && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-ui-accentSubtle text-ui-accent border border-ui-accent/30">
                    {isNo ? 'Denne enheten' : 'This device'}
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-ui-muted truncate">
                {isTablet
                  ? isNo
                    ? `Kjører på ${deviceLabel} — klar for kreative nettbrett-apper.`
                    : `Running on ${deviceLabel} — ready for creative tablet apps.`
                  : isNo
                  ? 'Installer OpenArt Hub på Android og synkroniser lokalt.'
                  : 'Install OpenArt Hub on Android and sync locally.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`icon-btn flex-shrink-0 cursor-pointer ${isTablet ? 'w-10 h-10 rounded-xl' : 'w-8 h-8'}`}
            title={isNo ? 'Lukk' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 text-xs overflow-y-auto flex-1">
          {isTablet ? (
            /* ---------- TABLET-SIDE INSTRUCTIONS ---------- */
            <section className="space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ui-faint">
                {isNo ? 'Oppsett på dette nettbrettet' : 'Setup on this tablet'}
              </h3>

              <ol className="space-y-3">
                {/* Step 1: Unknown apps permission + install apps here */}
                <li className="flex gap-3 p-3.5 rounded-xl bg-ui-panel border border-ui-border">
                  <span className="w-6 h-6 rounded-full bg-ui-accentSubtle text-ui-accent font-semibold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">
                    1
                  </span>
                  <div className="space-y-2.5 flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-medium text-ui-text flex items-center gap-1.5 text-[13px]">
                        <ShieldCheck className="w-4 h-4 text-ui-accent" />
                        {isNo ? 'Tillat appinstallasjon fra OpenArt Hub' : 'Allow installs from OpenArt Hub'}
                      </span>
                      {bridge && (
                        <span
                          className={`text-[10.5px] font-medium px-2 py-0.5 rounded-full border ${
                            canInstall
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                              : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                          }`}
                        >
                          {canInstall
                            ? isNo
                              ? 'Aktivert'
                              : 'Enabled'
                            : isNo
                            ? 'Krever godkjenning'
                            : 'Needs permission'}
                        </span>
                      )}
                    </div>
                    <p className="text-ui-muted leading-relaxed">
                      {isNo
                        ? 'Du installerer og oppdaterer kreative apper direkte fra fanen «Alle apper». Hver nedlastet app sjekkes automatisk med SHA-256 før Android åpner installasjonsvinduet.'
                        : 'Install and update creative apps right inside the "All Apps" tab. Every download is SHA-256 verified before Android opens the installer.'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {bridge && !canInstall && (
                        <button
                          type="button"
                          onClick={() => bridge.openUnknownAppsSettings()}
                          className="btn-primary h-10 px-4 text-xs rounded-xl cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>{isNo ? 'Åpne tillatelse' : 'Open permission'}</span>
                        </button>
                      )}
                      {onNavigateToApps && (
                        <button
                          type="button"
                          onClick={() => {
                            onNavigateToApps();
                            onClose();
                          }}
                          className={`${
                            bridge && !canInstall ? 'btn-secondary' : 'btn-primary'
                          } h-10 px-4 text-xs rounded-xl cursor-pointer`}
                        >
                          <LayoutGrid className="w-4 h-4" />
                          <span>{isNo ? 'Gå til Alle apper' : 'Open All Apps'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </li>

                {/* Step 2: PC companion */}
                <li className="flex gap-3 p-3.5 rounded-xl bg-ui-panel border border-ui-border">
                  <span className="w-6 h-6 rounded-full bg-ui-accentSubtle text-ui-accent font-semibold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">
                    2
                  </span>
                  <div className="space-y-2.5 flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 font-medium text-ui-text text-[13px]">
                      <Laptop className="w-4 h-4 text-ui-accent" />
                      <span>{isNo ? 'Installer OpenArt Hub på PC-en din' : 'Install OpenArt Hub on your PC'}</span>
                    </div>
                    <p className="text-ui-muted leading-relaxed">
                      {isNo
                        ? 'Vil du også bruke appene på Windows, Linux eller macOS? Kopier lenken eller åpne den på PC-en for å laste ned skrivebordsversjonen.'
                        : 'Want the desktop companion on Windows, Linux, or macOS? Copy the link or open it on your PC to download the desktop installer.'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="btn-secondary h-10 px-4 text-xs rounded-xl cursor-pointer"
                      >
                        {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                        <span>{copied ? (isNo ? 'Lenke kopiert!' : 'Link copied!') : (isNo ? 'Kopier PC-lenke' : 'Copy PC link')}</span>
                      </button>
                      <a
                        href={RELEASES_URL}
                        target="_blank"
                        rel="noreferrer"
                        onClick={handleOpenReleases}
                        className="btn-secondary h-10 px-4 text-xs rounded-xl cursor-pointer"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>{isNo ? 'Åpne utgivelser' : 'Open releases'}</span>
                      </a>
                    </div>
                  </div>
                </li>

                {/* Step 3: Stylus tips */}
                <li className="flex gap-3 p-3.5 rounded-xl bg-ui-panel border border-ui-border">
                  <span className="w-6 h-6 rounded-full bg-ui-accentSubtle text-ui-accent font-semibold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">
                    3
                  </span>
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-1.5 font-medium text-ui-text text-[13px]">
                      <PenTool className="w-4 h-4 text-ui-accent" />
                      <span>{isNo ? 'Lenovo Tab Pen Plus-tips' : 'Lenovo Tab Pen Plus Tips'}</span>
                    </div>
                    <p className="text-ui-muted leading-relaxed">
                      {isNo
                        ? 'Trykkfølsomhet (4096 nivåer), helning og håndflateavvisning er klargjort i alle 9 nettbrett-appene. Tips: Slå av globale «penn-snarveier» i Android-innstillingene hvis du vil at tegneappen skal bruke sideknappen direkte.'
                        : 'Pressure (4,096 levels), tilt, and palm rejection are tuned for all 9 tablet apps. Tip: Disable global pen shortcuts in tablet settings if you want the drawing app to handle the side button directly.'}
                    </p>
                  </div>
                </li>
              </ol>
            </section>
          ) : (
            /* ---------- PC-SIDE INSTRUCTIONS ---------- */
            <section className="space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ui-faint">
                {isNo ? 'Slik installerer du på nettbrett eller mobil' : 'How to install on tablet or phone'}
              </h3>

              <ol className="space-y-2.5">
                <li className="flex gap-3 p-3 rounded-xl bg-ui-panel border border-ui-border">
                  <span className="w-5 h-5 rounded-full bg-ui-accentSubtle text-ui-accent font-semibold text-[11px] flex items-center justify-center flex-shrink-0 mt-0.5">
                    1
                  </span>
                  <div className="space-y-2 flex-1 min-w-0">
                    <p className="text-ui-text leading-relaxed">
                      {isNo
                        ? 'Åpne nedlastingssiden på Android-enheten din og last ned den nyeste .apk-filen for OpenArt Hub.'
                        : 'Open the releases page on your Android device and download the latest OpenArt Hub .apk.'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={RELEASES_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-primary h-7 px-3 text-xs cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isNo ? 'Åpne nedlasting' : 'Open download'}</span>
                        <ExternalLink className="w-3 h-3 opacity-80" />
                      </a>
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="btn-secondary h-7 px-3 text-xs cursor-pointer"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copied ? (isNo ? 'Kopiert!' : 'Copied!') : (isNo ? 'Kopier lenke' : 'Copy link')}</span>
                      </button>
                    </div>
                  </div>
                </li>

                <li className="flex gap-3 p-3 rounded-xl bg-ui-panel border border-ui-border">
                  <span className="w-5 h-5 rounded-full bg-ui-accentSubtle text-ui-accent font-semibold text-[11px] flex items-center justify-center flex-shrink-0 mt-0.5">
                    2
                  </span>
                  <p className="text-ui-text leading-relaxed">
                    {isNo
                      ? 'Trykk på .apk-filen for å installere (godta «Installer ukjente apper» én gang i Android). Når appen er åpen, kan du installere og oppdatere nettbrett-apper som Krita, VectorCraft og PhotoCraft direkte derfra.'
                      : 'Tap the .apk file to install (allow "Install unknown apps" once in Android). From inside the app you can install and update tablet apps like Krita, VectorCraft, and PhotoCraft.'}
                  </p>
                </li>

                <li className="flex gap-3 p-3 rounded-xl bg-ui-panel border border-ui-border">
                  <span className="w-5 h-5 rounded-full bg-ui-accentSubtle text-ui-accent font-semibold text-[11px] flex items-center justify-center flex-shrink-0 mt-0.5">
                    3
                  </span>
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-1.5 font-medium text-ui-text">
                      <PenTool className="w-3.5 h-3.5 text-ui-accent" />
                      <span>{isNo ? 'Lenovo Idea Tab Pro Gen 2 & penn' : 'Lenovo Idea Tab Pro Gen 2 & Stylus'}</span>
                    </div>
                    <p className="text-ui-muted leading-relaxed">
                      {isNo
                        ? 'Tab Pen Plus støtter trykk, helning og palm rejection. Tips: Skru av globale «penn-snarveier» i nettbrettets innstillinger hvis du vil at tegneappen skal bruke sideknappen direkte.'
                        : 'Tab Pen Plus supports pressure, tilt, and palm rejection. Tip: Disable global pen shortcuts in tablet settings if you want the drawing app to own the side button.'}
                    </p>
                  </div>
                </li>
              </ol>
            </section>
          )}

          {/* Local sync section */}
          <section className="space-y-2.5 pt-2 border-t border-ui-border">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ui-faint flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5" />
                {isTablet
                  ? isNo
                    ? 'Synk med PC over Wi-Fi'
                    : 'Sync with PC over Wi-Fi'
                  : isNo
                  ? 'Lokal synkronisering (PC ↔ Nettbrett)'
                  : 'Local Sync (PC ↔ Tablet)'}
              </h3>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-ui-surface-2 text-ui-muted border border-ui-border">
                {isNo ? 'Kommer i V2.5' : 'Coming in V2.5'}
              </span>
            </div>

            <div className="rounded-xl bg-ui-panel border border-ui-border p-3.5 space-y-2">
              <p className="text-ui-muted leading-relaxed">
                {isTablet
                  ? isNo
                    ? 'I V2.5 kan du pare dette nettbrettet direkte med PC-en din på samme Wi-Fi-nettverk — 100 % lokalt uten skytjeneste eller konto. Frem til da kan du overføre filer med USB-kabel eller lokal nettverksdeling.'
                    : 'In V2.5 you will pair this tablet directly with your PC over the same Wi-Fi network — 100% local with no cloud or account. Until then, transfer project files via USB or local file sharing.'
                  : isNo
                  ? '100 % lokal Wi-Fi-synkronisering mellom PC og nettbrett uten skytjeneste eller konto er planlagt til en senere oppdatering (V2.5). Frem til da kan du dele prosjektmappen din lokalt:'
                  : '100% local Wi-Fi sync between PC and tablet with no cloud or account is planned for a later update (V2.5). Until then you can share your local project folder directly:'}
              </p>
              {!isTablet && systemInfo?.projects_dir && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <code className="text-[11px] font-mono text-ui-text bg-ui-bg px-2.5 py-1.5 rounded-md border border-ui-border truncate flex-1">
                    {systemInfo.projects_dir}
                  </code>
                  <button
                    type="button"
                    onClick={handleOpenWorkspace}
                    className="btn-secondary h-7 px-2.5 text-xs flex-shrink-0 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>{isNo ? 'Åpne' : 'Open'}</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-ui-border bg-ui-panel flex justify-end flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className={`btn-secondary cursor-pointer ${isTablet ? 'h-10 px-5 text-xs rounded-xl' : 'h-8 px-4 text-xs'}`}
          >
            {isNo ? 'Lukk' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
