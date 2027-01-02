import React, { useState } from 'react';
import { AppReleaseInfo } from '../types';
import { BrandLogo } from './BrandLogo';

const ABBREVIATIONS: Record<string, string> = {
  photocraft: 'Pc',
  vectorcraft: 'Vc',
  anicraft: 'Ac',
  texturecraft: 'Tc',
  materialcraft: 'Mc',
  filmcraft: 'Fc',
  lightcraft: 'Lc',
  pdfcraft: 'Pdf',
  effectcraft: 'Ec',
  designcraft: 'Dc',
  figcraft: 'Fg',
  soundcraft: 'Sc',
  cadcraft: 'Cd',
  wordcraft: 'Wc',
  deckcraft: 'Dk',
  gridcraft: 'Gc',
  audacity: 'Au',
};

const VIVID_COLORS: Record<string, string> = {
  photocraft: '#38bdf8',
  vectorcraft: '#f59e0b',
  anicraft: '#fb7185',
  texturecraft: '#14b8a6',
  materialcraft: '#84cc16',
  filmcraft: '#ec4899',
  lightcraft: '#06b6d4',
  pdfcraft: '#ef4444',
  effectcraft: '#a855f7',
  designcraft: '#e11d48',
  figcraft: '#10b981',
  soundcraft: '#6366f1',
  cadcraft: '#f97316',
  wordcraft: '#2563eb',
  deckcraft: '#ea580c',
  gridcraft: '#16a34a',
  blender: '#ea580c',
  blockbench: '#3e90ff',
  krita: '#0284c7',
  audacity: '#2563eb',
  obs: '#3b82f6',
  sysmocap: '#06b6d4',
  openvtuber: '#ec4899',
  pyngtuber: '#a855f7',
  'open-llm-vtuber': '#8b5cf6',
};

const IMAGE_ICONS: Record<string, { src: string; fallback?: string; alt: string }> = {
  blender: { src: '/blender.png', fallback: '/blender.svg', alt: 'Blender' },
  blockbench: { src: '/blockbench.png', alt: 'Blockbench' },
  krita: { src: '/krita.png', fallback: '/krita.svg', alt: 'Krita' },
  audacity: { src: '/audacity.svg', fallback: '/audacity.png', alt: 'Audacity' },
  obs: { src: '/obs.svg', alt: 'OBS Studio' },
  sysmocap: { src: '/sysmocap.png', alt: 'SysMocap' },
  openvtuber: { src: '/openvtuber.png', alt: 'OpenVTuber' },
  pyngtuber: { src: '/pyngtuber.png', alt: 'PyNGTuber' },
  'open-llm-vtuber': { src: '/open-llm-vtuber.png', alt: 'Open-LLM-VTuber' },
};

export const appAbbreviation = (app: Pick<AppReleaseInfo, 'app_id' | 'app_name'>) => {
  const key = app.app_id?.toLowerCase() || '';
  if (ABBREVIATIONS[key]) return ABBREVIATIONS[key];
  const base = app.app_name.replace(/craft$/i, '').replace(/android$/i, '').trim();
  if (base.length >= 2) {
    return base.charAt(0).toUpperCase() + base.charAt(1).toLowerCase();
  }
  return base.toUpperCase() || '??';
};

interface AppTileProps {
  app: Pick<AppReleaseInfo, 'app_id' | 'app_name' | 'color_accent'>;
  size?: number;
}

export const AppTile: React.FC<AppTileProps> = ({ app, size = 40 }) => {
  const key = app.app_id?.toLowerCase() || '';
  const [loadError, setLoadError] = useState(false);
  const accent = VIVID_COLORS[key] || app.color_accent || '#6366f1';
  const radius = Math.round(size * 0.24);

  if (key === 'openart-hub' || key === 'artcraft-hub') {
    return (
      <div
        aria-hidden
        className="flex-shrink-0 flex items-center justify-center select-none bg-ui-surface-2 border border-ui-accent/50 shadow-xs"
        style={{ width: size, height: size, borderRadius: radius }}
      >
        <BrandLogo size={Math.round(size * 0.65)} />
      </div>
    );
  }

  const imgSpec = IMAGE_ICONS[key];
  if (imgSpec) {
    return (
      <div
        aria-hidden
        className="flex-shrink-0 flex items-center justify-center select-none shadow-xs"
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          background: `color-mix(in srgb, ${accent} 14%, var(--color-surface-2))`,
          border: `1.5px solid color-mix(in srgb, ${accent} 55%, var(--color-border))`,
          padding: Math.max(2, Math.round(size * 0.13)),
        }}
      >
        <img
          src={loadError && imgSpec.fallback ? imgSpec.fallback : imgSpec.src}
          alt={imgSpec.alt}
          className="w-full h-full object-contain"
          onError={() => setLoadError(true)}
        />
      </div>
    );
  }

  const abbr = appAbbreviation(app);
  const isLong = abbr.length > 2;

  return (
    <div
      aria-hidden
      className="flex-shrink-0 flex items-center justify-center font-bold select-none shadow-xs"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: `color-mix(in srgb, ${accent} 16%, var(--color-surface-2))`,
        border: `1.5px solid color-mix(in srgb, ${accent} 65%, var(--color-border))`,
        color: accent,
        fontSize: Math.round(size * (isLong ? 0.34 : 0.44)),
        letterSpacing: isLong ? '-0.04em' : '-0.01em',
      }}
    >
      {abbr}
    </div>
  );
};
