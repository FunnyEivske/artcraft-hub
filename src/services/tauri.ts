import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import {
  AndroidCatalogEntry,
  AppReleaseInfo,
  ColorPalette,
  DiagnosticLogEntry,
  DownloadProgressPayload,
  HubUpdateInfo,
  RecentProjectFile,
  ScannerSettings,
  SmartProject,
  SystemInfo,
} from '../types';

export const HUB_FALLBACK_VERSION = '2.0.6';

export const isTauri = (): boolean => {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
};

// Lightweight browser preview catalog (used only outside Tauri runtime)
const makeMock = (
  app_id: string,
  app_name: string,
  category: string,
  color_accent: string,
  description: string,
  file_types: string[],
  suites: string[],
  opts?: Partial<AppReleaseInfo>
): AppReleaseInfo => ({
  app_id,
  app_name,
  alternative_to: '',
  description,
  category,
  color_accent,
  icon_name: 'Sparkles',
  file_types,
  latest_version: 'v1.0.0',
  release_name: `${app_name} v1.0.0`,
  release_notes: description,
  published_at: '2026-10-14T00:00:00Z',
  status: 'NotInstalled',
  has_web_app: false,
  suites,
  ...opts,
});

const MOCK_RELEASES: AppReleaseInfo[] = [
  makeMock('photocraft', 'PhotoCraft', 'Foto & Piksel', '#38bdf8', 'Avansert pikselgrafikk, lagstøtte og fotoretusjering.', ['.png', '.jpg', '.webp', '.psd'], ['creative'], { latest_version: 'v0.16.0', has_web_app: true, stylus_ready: true }),
  makeMock('vectorcraft', 'VectorCraft', 'Vektor & Mønster', '#f59e0b', 'Presisjons-vektorgrafikk, bezierkurver og SVG-design.', ['.svg', '.eps', '.ai', '.vectorcraft'], ['creative'], { has_web_app: true, stylus_ready: true }),
  makeMock('anicraft', 'AniCraft', '2D Animasjon', '#fb7185', '2D vektor- og bildeanimasjon med tidslinje og onion skinning.', ['.svg', '.png', '.gif', '.mp4'], ['creative'], { has_web_app: true, stylus_ready: true }),
  makeMock('texturecraft', 'TextureCraft', '3D Tekstur', '#14b8a6', '3D-teksturmaling, PBR-kart og smarte lag.', ['.obj', '.fbx', '.gltf', '.png'], ['creative'], { has_web_app: true, stylus_ready: true }),
  makeMock('materialcraft', 'MaterialCraft', 'Materialer & PBR', '#84cc16', 'Node-basert prosedyrell materialgenerering.', ['.png', '.exr', '.json'], ['creative'], { has_web_app: true }),
  makeMock('filmcraft', 'FilmCraft', 'Video', '#ec4899', 'Ikke-lineær videoredigering og 4K-støtte.', ['.mp4', '.mov', '.mkv', '.webm'], ['creative', 'video'], { has_web_app: true }),
  makeMock('lightcraft', 'LightCraft', 'RAW & Farge', '#06b6d4', 'RAW-fremkalling, tonekurver og batch-prosessering.', ['.raw', '.cr2', '.nef', '.dng'], ['creative'], { has_web_app: true, stylus_ready: true }),
  makeMock('pdfcraft', 'PdfCraft', 'Dokument & PDF', '#ef4444', 'Redigering, OCR og signering av PDF-dokumenter.', ['.pdf'], ['office'], { has_web_app: true, stylus_ready: true }),
  makeMock('effectcraft', 'EffectCraft', 'VFX & Motion', '#a855f7', 'Bevegelsesgrafikk og visuelle effekter.', ['.mp4', '.mov', '.exr'], ['creative', 'video'], { has_web_app: true }),
  makeMock('designcraft', 'DesignCraft', 'Layout & Trykk', '#e11d48', 'Trykksaker, magasiner og typografisk layout.', ['.pdf', '.svg', '.idml'], ['creative'], { has_web_app: true }),
  makeMock('figcraft', 'FigCraft', 'UI/UX & Prototyping', '#10b981', 'Interaktivt grensesnittdesign og prototyper.', ['.svg', '.png', '.fig'], ['creative'], { has_web_app: true, stylus_ready: true }),
  makeMock('soundcraft', 'SoundCraft', 'Lyd & Miksing', '#6366f1', 'Digital lydarbeidsstasjon (DAW) og mastering.', ['.wav', '.mp3', '.flac'], ['creative', 'video'], { has_web_app: true }),
  makeMock('cadcraft', 'CADCraft', 'CAD & Teknisk', '#f97316', '2D/3D teknisk tegning med DXF/DWG/STEP.', ['.dxf', '.dwg', '.step', '.svg'], ['creative'], { has_web_app: true, stylus_ready: true }),
  makeMock('wordcraft', 'WordCraft', 'Dokument & Tekst', '#2563eb', 'Tekstbehandling med Markdown og DOCX/PDF.', ['.docx', '.md', '.txt'], ['office'], { has_web_app: true }),
  makeMock('deckcraft', 'DeckCraft', 'Presentasjon', '#ea580c', 'Dynamiske presentasjoner og PPTX/PDF-eksport.', ['.pptx', '.pdf'], ['office'], { has_web_app: true }),
  makeMock('gridcraft', 'GridCraft', 'Regneark & Data', '#16a34a', 'Regneark med formelmotor og XLSX/CSV.', ['.xlsx', '.csv'], ['office'], { has_web_app: true }),
  makeMock('blender', 'Blender', '3D & Animasjon', '#ea580c', '3D-modellering, sculpting, rigging og rendering.', ['.blend', '.fbx', '.obj', '.gltf'], ['creative'], { latest_version: 'v4.3.2' }),
  makeMock('blockbench', 'Blockbench', '3D & Low-Poly', '#3e90ff', 'Low-poly 3D-modellering, teksturering og animasjon.', ['.bbmodel', '.obj', '.gltf', '.glb', '.json'], ['creative'], { latest_version: 'v5.2.4', stylus_ready: true, android_package_name: 'com.openart.blockbench' }),
  makeMock('krita', 'Krita', 'Digital Maling', '#0284c7', 'Profesjonell digital maling med Android- og stylus-støtte.', ['.kra', '.ora', '.psd', '.png'], ['creative'], { latest_version: 'v5.2.9', stylus_ready: true, android_package_name: 'org.krita' }),
  makeMock('audacity', 'Audacity', 'Lyd & Tale', '#2563eb', 'Åpen lydredigerer for opptak og podkast.', ['.aup3', '.wav', '.mp3'], ['creative', 'video'], { latest_version: 'v4.0.1' }),
  makeMock('sysmocap', 'SysMocap', 'VTuber & Mocap', '#06b6d4', 'Sanntids 3D-motion capture via webkamera.', ['.vrm', '.bvh'], ['vtuber'], { latest_version: 'v0.3.3' }),
  makeMock('openvtuber', 'OpenVTuber', 'VTuber & Mocap', '#ec4899', 'Ansikts- og hodesporing for VRM-avatarer.', ['.vrm'], ['vtuber'], { latest_version: 'v1.2.0' }),
  makeMock('pyngtuber', 'PyNGTuber', 'VTuber & 2D', '#a855f7', 'Stemmestyrt 2D-reaktiv PNGtuber.', ['.png', '.json'], ['vtuber'], { latest_version: 'v1.0.0' }),
  makeMock('open-llm-vtuber', 'Open-LLM-VTuber', 'VTuber & AI', '#8b5cf6', 'Samtalebasert AI-VTuber med leppesynk.', ['.vrm', '.model3.json'], ['vtuber'], { latest_version: 'v1.1.0' }),
  makeMock('obs', 'OBS Studio', 'Streaming & Video', '#3b82f6', 'Videoopptak og profesjonell direktesending.', ['.mp4', '.mkv'], ['vtuber', 'video'], { latest_version: 'v31.0.0' }),
];

const MOCK_ANDROID_CATALOG: AndroidCatalogEntry[] = [
  {
    app_id: 'krita',
    name: 'Krita Android',
    package_name: 'org.krita',
    version_name: '5.2.9',
    version_code: 50209,
    upstream_repo: 'KDE/krita',
    upstream_ref: 'v5.2.9',
    apk_url: 'https://download.kde.org/stable/krita/5.2.9/krita-arm64-v8a-5.2.9-release-signed.apk',
    sha256: null,
    stylus_ready: true,
    lenovo_pen_plus: true,
    wasm_fallback: false,
    release_notes: 'Offisiell KDE arm64-v8a APK med full Lenovo Tab Pen Plus-støtte.',
    published_at: '2026-10-14T00:00:00Z',
    status: 'NotInstalled',
  },
  {
    app_id: 'vectorcraft',
    name: 'VectorCraft Android',
    package_name: 'com.openart.vectorcraft',
    version_name: '0.1.0-planned',
    version_code: 0,
    upstream_repo: 'storytold/vectorcraft',
    upstream_ref: 'main',
    apk_url: null,
    sha256: null,
    stylus_ready: true,
    lenovo_pen_plus: true,
    wasm_fallback: true,
    release_notes: 'Fase 2 native arm64-v8a port med felles artcraft-android-shell.',
    published_at: '2026-12-31T00:00:00Z',
    status: 'Planned',
  },
  {
    app_id: 'photocraft',
    name: 'PhotoCraft Android',
    package_name: 'com.openart.photocraft',
    version_name: '0.1.0-planned',
    version_code: 0,
    upstream_repo: 'storytold/photocraft',
    upstream_ref: 'main',
    apk_url: null,
    sha256: null,
    stylus_ready: true,
    lenovo_pen_plus: true,
    wasm_fallback: true,
    release_notes: 'Fase 2 native arm64-v8a port med Lenovo Tab Pen Plus-støtte.',
    published_at: '2026-12-31T00:00:00Z',
    status: 'Planned',
  },
];

let localProjects: SmartProject[] = [];

export const getSystemInfo = async (): Promise<SystemInfo> => {
  if (isTauri()) {
    return await invoke<SystemInfo>('get_system_info');
  }
  return {
    os: 'linux',
    arch: 'x86_64',
    hub_home: '~/ArtCraftHub',
    apps_dir: '~/ArtCraftHub/Apps',
    webapps_dir: '~/ArtCraftHub/WebApps',
    projects_dir: '~/ArtCraftHub/Projects',
    assets_dir: '~/ArtCraftHub/Assets',
    hub_version: HUB_FALLBACK_VERSION,
    is_mobile: false,
  };
};

export const checkGithubReleases = async (forceRefresh = false): Promise<AppReleaseInfo[]> => {
  if (isTauri()) {
    return await invoke<AppReleaseInfo[]>('check_github_releases', { forceRefresh });
  }
  return MOCK_RELEASES;
};

export const getAndroidCatalog = async (): Promise<AndroidCatalogEntry[]> => {
  if (isTauri()) {
    try {
      return await invoke<AndroidCatalogEntry[]>('get_android_catalog');
    } catch {
      return MOCK_ANDROID_CATALOG;
    }
  }
  return MOCK_ANDROID_CATALOG;
};

export const launchOfflineWebapp = async (appId: string): Promise<string> => {
  if (isTauri()) {
    return await invoke<string>('launch_offline_webapp', { appId });
  }
  throw new Error('Offline app-server krever OpenArt Hub desktop- eller Android-appen.');
};

export const installOrUpdateApp = async (
  appId: string,
  downloadUrl: string,
  targetType: 'native' | 'web',
  version: string,
  expectedSha256?: string | null
): Promise<string> => {
  if (isTauri()) {
    return await invoke<string>('install_or_update_app', {
      appId,
      downloadUrl,
      targetType,
      version,
      expectedSha256: expectedSha256 || null,
    });
  }
  return new Promise((resolve) => {
    setTimeout(() => {
      const app = MOCK_RELEASES.find((a) => a.app_id === appId);
      if (app) {
        app.status = 'Installed';
        app.installed_version = version;
        app.installed_type = targetType;
      }
      resolve(`${appId} ble installert (${targetType})`);
    }, 900);
  });
};

export const uninstallApp = async (appId: string): Promise<string> => {
  if (isTauri()) {
    return await invoke<string>('uninstall_app', { appId });
  }
  return `${appId} ble avinstallert`;
};

export const launchApp = async (appId: string, filePathOptional?: string): Promise<string> => {
  if (isTauri()) {
    return await invoke<string>('launch_app', {
      appId,
      filePathOptional: filePathOptional || null,
    });
  }
  return `Startet ${appId}${filePathOptional ? ' med fil: ' + filePathOptional : ''}`;
};

export const createSmartProject = async (
  projectName: string,
  projectType: string,
  description: string
): Promise<SmartProject> => {
  if (isTauri()) {
    return await invoke<SmartProject>('create_smart_project', {
      projectName,
      projectType,
      description,
    });
  }
  const newProj: SmartProject = {
    id: `proj-${Date.now()}`,
    name: projectName,
    project_type: projectType,
    description,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    folder_path: `~/Documents/OpenArt/Projects/${projectName}`,
    recommended_apps: ['photocraft', 'vectorcraft'],
    files: [],
  };
  localProjects.push(newProj);
  return newProj;
};

export const scanProjectsAndFiles = async (): Promise<SmartProject[]> => {
  if (isTauri()) {
    return await invoke<SmartProject[]>('scan_projects_and_files');
  }
  return localProjects;
};

export const loadPalettes = async (): Promise<ColorPalette[]> => {
  if (isTauri()) {
    return await invoke<ColorPalette[]>('load_palettes');
  }
  const stored = localStorage.getItem('artcraft_palettes');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      // ignore
    }
  }
  return [
    {
      id: 'palette-artcraft',
      name: 'ArtCraft Signature',
      description: 'Hovedfargene for OpenArt Hub og de kreative studioene.',
      colors: [
        { hex: '#6366f1', name: 'Indigo Core' },
        { hex: '#38bdf8', name: 'Sky Cyan' },
        { hex: '#ec4899', name: 'Neon Rose' },
        { hex: '#10b981', name: 'Emerald Pro' },
        { hex: '#f59e0b', name: 'Amber Glow' },
      ],
    },
  ];
};

export const savePalettes = async (palettes: ColorPalette[]): Promise<boolean> => {
  const jsonStr = JSON.stringify(palettes, null, 2);
  if (isTauri()) {
    return await invoke<boolean>('save_palettes', { palettesJson: jsonStr });
  }
  localStorage.setItem('artcraft_palettes', jsonStr);
  return true;
};

export const discoverAllRecentFiles = async (
  customSettings?: ScannerSettings
): Promise<RecentProjectFile[]> => {
  if (isTauri()) {
    return await invoke<RecentProjectFile[]>('discover_all_recent_files', {
      customSettings: customSettings || null,
    });
  }
  return [];
};

export const DEFAULT_WORKSPACE_FOLDERS = [
  { enabled: true, name: 'Smart-Prosjekter', folderName: 'Projects', description: 'Dine aktive prosjektmapper og manifestfiler' },
  { enabled: true, name: 'Blender (Prosjekter & Assets)', folderName: 'Blender', description: 'Hovedmappe for Blender med prosjekter, assets, teksturer og renders' },
  { enabled: true, name: 'Teksturer & PBR', folderName: 'Textures', description: 'PBR-teksturer, HDRIs, overflater og normal-maps' },
  { enabled: true, name: 'Børster & Pensler', folderName: 'Brushes', description: 'Krita-børster (.bundle) og PhotoCraft-pensler (.abr)' },
  { enabled: true, name: 'Referanser & Moodboards', folderName: 'References', description: 'Bilde- og konseptreferanser, inspirasjon og skisser' },
  { enabled: true, name: 'Lyd & Musikk (SFX)', folderName: 'Audio_and_SFX', description: 'Lydeffekter, musikk og lydopptak' },
  { enabled: true, name: 'Vektor & Fonter', folderName: 'Fonts_and_Vectors', description: 'SVG-ikoner, logoer, mønstre og fonter' },
];

export const getScannerSettings = async (): Promise<ScannerSettings> => {
  if (isTauri()) {
    return await invoke<ScannerSettings>('get_scanner_settings');
  }
  return {
    scanBlender: true,
    scanKrita: true,
    scanArtcraftProjects: true,
    scanPictures: true,
    scanDocuments: true,
    scanDesktop: false,
    scanDownloads: false,
    customFolders: [],
    filterNoise: true,
    ignoreScreenshots: true,
    customBlenderPath: null,
    customKritaPath: null,
    customProjectsPath: null,
    onboardingCompleted: false,
    openartWorkspacePath: null,
    workspaceFolders: DEFAULT_WORKSPACE_FOLDERS,
  };
};

export const saveScannerSettings = async (settings: ScannerSettings): Promise<boolean> => {
  localStorage.setItem('artcraft_scanner_settings', JSON.stringify(settings));
  if (isTauri()) {
    return await invoke<boolean>('save_scanner_settings', { settings });
  }
  return true;
};

export const initOrUpdateWorkspaceFolders = async (settings: ScannerSettings): Promise<string> => {
  if (isTauri()) {
    return await invoke<string>('init_or_update_workspace_folders', { settings });
  }
  return 'Documents/OpenArt';
};

export const getDefaultWorkspaceDirPath = async (): Promise<string> => {
  if (isTauri()) {
    try {
      return await invoke<string>('get_default_workspace_dir_path');
    } catch {
      // fallback
    }
  }
  return '~/Documents/OpenArt';
};

export const openPathInExplorer = async (path: string): Promise<boolean> => {
  if (isTauri()) {
    return await invoke<boolean>('open_path_in_explorer', { path });
  }
  return true;
};

export const pickCustomFolder = async (): Promise<string | null> => {
  if (isTauri()) {
    return await invoke<string | null>('pick_custom_folder');
  }
  return null;
};

export const pickCustomFile = async (): Promise<string | null> => {
  if (isTauri()) {
    return await invoke<string | null>('pick_custom_file');
  }
  return null;
};

export const getFileThumbnail = async (filePath: string): Promise<string> => {
  if (isTauri()) {
    return await invoke<string>('get_file_thumbnail', { filePath });
  }
  return '';
};

export const importFileToProject = async (
  filePath: string,
  projectName: string,
  subfolder: string,
  copyOnly: boolean
): Promise<string> => {
  if (isTauri()) {
    return await invoke<string>('import_file_to_project', {
      filePath,
      projectName,
      subfolder,
      copyOnly,
    });
  }
  return `Importerte ${filePath} til ${projectName}/${subfolder}`;
};

export const onProjectsUpdated = (callback: () => void): (() => void) => {
  if (isTauri()) {
    let unlistenFn: UnlistenFn | null = null;
    listen('projects-updated', () => callback()).then((u) => {
      unlistenFn = u;
    });
    return () => {
      if (unlistenFn) unlistenFn();
    };
  }
  return () => {};
};

export const checkHubAppUpdate = async (): Promise<HubUpdateInfo> => {
  if (isTauri()) {
    return await invoke<HubUpdateInfo>('check_hub_app_update');
  }
  return {
    currentVersion: HUB_FALLBACK_VERSION,
    latestVersion: HUB_FALLBACK_VERSION,
    updateAvailable: false,
    releaseName: `OpenArt Hub v${HUB_FALLBACK_VERSION}`,
    releaseNotes: 'Du kjører den nyeste versjonen av OpenArt Hub.',
    publishedAt: new Date().toISOString(),
    downloadUrl: null,
    assetName: null,
  };
};

export const downloadAndInstallHubUpdate = async (
  downloadUrl: string,
  fileName: string
): Promise<string> => {
  if (isTauri()) {
    return await invoke<string>('download_and_install_hub_update', {
      downloadUrl,
      fileName,
    });
  }
  return 'Oppdateringsinstallatør startet';
};

export const onDownloadProgress = (
  callback: (payload: DownloadProgressPayload) => void
): (() => void) => {
  if (isTauri()) {
    let unlistenFn: UnlistenFn | null = null;
    listen<DownloadProgressPayload>('download-progress', (event) => callback(event.payload)).then(
      (u) => {
        unlistenFn = u;
      }
    );
    return () => {
      if (unlistenFn) unlistenFn();
    };
  }
  return () => {};
};

export const getDiagnosticLogs = async (): Promise<DiagnosticLogEntry[]> => {
  if (isTauri()) {
    try {
      return await invoke<DiagnosticLogEntry[]>('get_diagnostic_logs');
    } catch {
      return [];
    }
  }
  return [];
};

export const clearDiagnosticLogs = async (): Promise<boolean> => {
  if (isTauri()) {
    try {
      return await invoke<boolean>('clear_diagnostic_logs');
    } catch {
      return false;
    }
  }
  return true;
};

export const logClientDiagnostic = async (
  level: string,
  source: string,
  message: string,
  details?: string | null
): Promise<boolean> => {
  if (isTauri()) {
    try {
      return await invoke<boolean>('log_client_diagnostic', {
        level,
        source,
        message,
        details: details || null,
      });
    } catch {
      return false;
    }
  }
  return true;
};
