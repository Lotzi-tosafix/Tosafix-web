export type IconPresetId =
  | 'browser-extension'
  | 'windows'
  | 'macos'
  | 'linux'
  | 'android'
  | 'ios'
  | 'web-pwa'
  | 'electron-tauri'
  | 'microsoft-store'
  | 'bots-social'
  | 'unity-games'
  | 'vscode-extension';

export interface IconPreset {
  id: IconPresetId;
  folderName: string;
  labelHe: string;
  labelEn: string;
  subtitleHe: string;
  subtitleEn: string;
  sizes: number[];
  includesIco?: boolean;
  icoSizes?: number[];
  category: 'desktop' | 'mobile' | 'web' | 'store';
}

export const ICON_PRESETS: IconPreset[] = [
  {
    id: 'browser-extension',
    folderName: 'browser-extension',
    labelHe: 'תוסף לדפדפן',
    labelEn: 'Browser Extension',
    subtitleHe: 'Chrome, Edge, Firefox, Brave',
    subtitleEn: 'Chrome, Edge, Firefox, Brave',
    sizes: [16, 32, 48, 96, 128],
    category: 'web',
  },
  {
    id: 'windows',
    folderName: 'windows',
    labelHe: 'Windows',
    labelEn: 'Windows',
    subtitleHe: 'תוכנות שולחניות + קובץ ICO',
    subtitleEn: 'Desktop apps + ICO bundle',
    sizes: [16, 24, 32, 48, 64, 128, 256],
    includesIco: true,
    icoSizes: [16, 24, 32, 48, 64, 128, 256],
    category: 'desktop',
  },
  {
    id: 'macos',
    folderName: 'macos',
    labelHe: 'macOS',
    labelEn: 'macOS',
    subtitleHe: 'אפליקציות מאק ו-AppIcon',
    subtitleEn: 'Mac apps & AppIcon set',
    sizes: [16, 32, 64, 128, 256, 512, 1024],
    category: 'desktop',
  },
  {
    id: 'linux',
    folderName: 'linux',
    labelHe: 'Linux',
    labelEn: 'Linux',
    subtitleHe: 'AppImage, Flatpak, Snap, Deb',
    subtitleEn: 'AppImage, Flatpak, Snap, Deb',
    sizes: [16, 24, 32, 48, 64, 96, 128, 256, 512],
    category: 'desktop',
  },
  {
    id: 'android',
    folderName: 'android',
    labelHe: 'Android',
    labelEn: 'Android',
    subtitleHe: 'Launcher ו-Google Play',
    subtitleEn: 'Launcher & Google Play',
    sizes: [36, 48, 72, 96, 144, 192, 512],
    category: 'mobile',
  },
  {
    id: 'ios',
    folderName: 'ios',
    labelHe: 'iOS / iPadOS',
    labelEn: 'iOS / iPadOS',
    subtitleHe: 'iPhone, iPad ו-App Store',
    subtitleEn: 'iPhone, iPad & App Store',
    sizes: [20, 29, 40, 58, 60, 76, 80, 87, 120, 152, 167, 180, 1024],
    category: 'mobile',
  },
  {
    id: 'web-pwa',
    folderName: 'web-pwa',
    labelHe: 'אתר / PWA / Favicon',
    labelEn: 'Web / PWA / Favicon',
    subtitleHe: 'Favicon, Apple Touch ומניפסט',
    subtitleEn: 'Favicon, Apple Touch & manifest',
    sizes: [16, 32, 48, 96, 144, 180, 192, 256, 384, 512],
    includesIco: true,
    icoSizes: [16, 32, 48],
    category: 'web',
  },
  {
    id: 'electron-tauri',
    folderName: 'electron-tauri',
    labelHe: 'Electron / Tauri',
    labelEn: 'Electron / Tauri',
    subtitleHe: 'חוצה פלטפורמות + ICO',
    subtitleEn: 'Cross-platform desktop + ICO',
    sizes: [16, 24, 32, 48, 64, 128, 256, 512, 1024],
    includesIco: true,
    icoSizes: [16, 24, 32, 48, 64, 128, 256],
    category: 'desktop',
  },
  {
    id: 'microsoft-store',
    folderName: 'microsoft-store',
    labelHe: 'Microsoft Store',
    labelEn: 'Microsoft Store',
    subtitleHe: 'אריחים ולוגו לחנות Windows',
    subtitleEn: 'Tiles & Windows Store assets',
    sizes: [44, 50, 71, 88, 100, 150, 300, 310, 620],
    category: 'store',
  },
  {
    id: 'vscode-extension',
    folderName: 'vscode-extension',
    labelHe: 'תוסף VS Code',
    labelEn: 'VS Code Extension',
    subtitleHe: 'Marketplace ואייקונים לתוסף',
    subtitleEn: 'Marketplace & package icons',
    sizes: [64, 128, 256, 512],
    category: 'web',
  },
  {
    id: 'bots-social',
    folderName: 'bots-social',
    labelHe: 'Discord / Slack / בוטים',
    labelEn: 'Discord / Slack / Bots',
    subtitleHe: 'בוטים, פרופילים ואינטגרציות',
    subtitleEn: 'Bots, avatars & integrations',
    sizes: [64, 128, 256, 512, 1024],
    category: 'store',
  },
  {
    id: 'unity-games',
    folderName: 'games-steam',
    labelHe: 'משחקים / Steam / Unity',
    labelEn: 'Games / Steam / Unity',
    subtitleHe: 'חלונות, מנועי משחק ו-Store',
    subtitleEn: 'Game engines & store icons',
    sizes: [32, 64, 96, 128, 184, 256, 512, 1024],
    includesIco: true,
    icoSizes: [16, 32, 48, 64, 128, 256],
    category: 'store',
  },
];

export const sanitizeFilePrefix = (raw: string): string => {
  const cleaned = raw
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'icon';
};

export const formatIconFilename = (prefix: string, size: number): string =>
  `${sanitizeFilePrefix(prefix)}-${size}x${size}.png`;
