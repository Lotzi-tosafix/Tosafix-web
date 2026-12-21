export type ScreenshotCategory = 'extensions' | 'mobile' | 'desktop' | 'web';

export type ScreenshotPlatformId =
  | 'chrome-web-store'
  | 'edge-addons'
  | 'firefox-addons'
  | 'google-play'
  | 'app-store'
  | 'microsoft-store'
  | 'macos-store'
  | 'steam'
  | 'web-og'
  | 'vscode-marketplace';

export type ExportFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export interface ScreenshotSpec {
  id: string;
  platformId: ScreenshotPlatformId;
  labelHe: string;
  labelEn: string;
  width: number;
  height: number;
  slug: string;
  defaultSelected?: boolean;
}

export interface ScreenshotPlatformPreset {
  id: ScreenshotPlatformId;
  folderName: string;
  category: ScreenshotCategory;
  labelHe: string;
  labelEn: string;
  subtitleHe: string;
  subtitleEn: string;
  recommendedFormat: ExportFormat;
  specs: ScreenshotSpec[];
}

export const SCREENSHOT_PLATFORMS: ScreenshotPlatformPreset[] = [
  {
    id: 'chrome-web-store',
    folderName: 'chrome-web-store',
    category: 'extensions',
    labelHe: 'Chrome Web Store',
    labelEn: 'Chrome Web Store',
    subtitleHe: 'צילומי מסך ואריחי קידום לחנות כרום',
    subtitleEn: 'Store screenshots and promo tiles',
    recommendedFormat: 'image/png',
    specs: [
      {
        id: 'cws-1280x800',
        platformId: 'chrome-web-store',
        labelHe: 'צילום מסך ראשי',
        labelEn: 'Screenshot',
        width: 1280,
        height: 800,
        slug: 'screenshot',
        defaultSelected: true,
      },
      {
        id: 'cws-640x400',
        platformId: 'chrome-web-store',
        labelHe: 'צילום מסך קומפקטי',
        labelEn: 'Compact Screenshot',
        width: 640,
        height: 400,
        slug: 'screenshot-small',
      },
      {
        id: 'cws-440x280',
        platformId: 'chrome-web-store',
        labelHe: 'אריח קידום קטן',
        labelEn: 'Small Promo Tile',
        width: 440,
        height: 280,
        slug: 'promo-small',
      },
      {
        id: 'cws-1400x560',
        platformId: 'chrome-web-store',
        labelHe: 'אריח קידום רחב (Marquee)',
        labelEn: 'Marquee Promo Tile',
        width: 1400,
        height: 560,
        slug: 'promo-marquee',
      },
    ],
  },
  {
    id: 'edge-addons',
    folderName: 'edge-addons',
    category: 'extensions',
    labelHe: 'Edge Add-ons',
    labelEn: 'Edge Add-ons',
    subtitleHe: 'צילומי מסך ואריחי פרומו לחנות Edge',
    subtitleEn: 'Screenshots and promo tiles for Edge',
    recommendedFormat: 'image/png',
    specs: [
      {
        id: 'edge-1280x800',
        platformId: 'edge-addons',
        labelHe: 'צילום מסך',
        labelEn: 'Screenshot',
        width: 1280,
        height: 800,
        slug: 'screenshot',
        defaultSelected: true,
      },
      {
        id: 'edge-440x280',
        platformId: 'edge-addons',
        labelHe: 'אריח פרומו קטן',
        labelEn: 'Small Promo Tile',
        width: 440,
        height: 280,
        slug: 'promo-small',
      },
      {
        id: 'edge-1400x560',
        platformId: 'edge-addons',
        labelHe: 'אריח פרומו גדול',
        labelEn: 'Large Promo Tile',
        width: 1400,
        height: 560,
        slug: 'promo-large',
      },
    ],
  },
  {
    id: 'firefox-addons',
    folderName: 'firefox-addons',
    category: 'extensions',
    labelHe: 'Firefox Add-ons',
    labelEn: 'Firefox Add-ons',
    subtitleHe: 'תצוגות מקדימות ל-AMO',
    subtitleEn: 'AMO preview screenshots',
    recommendedFormat: 'image/png',
    specs: [
      {
        id: 'ff-1280x720',
        platformId: 'firefox-addons',
        labelHe: 'צילום מסך HD',
        labelEn: 'HD Screenshot',
        width: 1280,
        height: 720,
        slug: 'screenshot-hd',
        defaultSelected: true,
      },
      {
        id: 'ff-640x480',
        platformId: 'firefox-addons',
        labelHe: 'תצוגה קומפקטית',
        labelEn: 'Compact Preview',
        width: 640,
        height: 480,
        slug: 'preview',
      },
    ],
  },
  {
    id: 'vscode-marketplace',
    folderName: 'vscode-marketplace',
    category: 'extensions',
    labelHe: 'VS Code Marketplace',
    labelEn: 'VS Code Marketplace',
    subtitleHe: 'באנרים והדגמות ל-README ולחנות',
    subtitleEn: 'Banners and README demo frames',
    recommendedFormat: 'image/png',
    specs: [
      {
        id: 'vsc-1280x720',
        platformId: 'vscode-marketplace',
        labelHe: 'הדגמה ראשית',
        labelEn: 'Main Demo',
        width: 1280,
        height: 720,
        slug: 'demo',
        defaultSelected: true,
      },
      {
        id: 'vsc-1600x900',
        platformId: 'vscode-marketplace',
        labelHe: 'תצוגה רחבה ל-README',
        labelEn: 'README Hero',
        width: 1600,
        height: 900,
        slug: 'readme-hero',
      },
    ],
  },
  {
    id: 'google-play',
    folderName: 'google-play',
    category: 'mobile',
    labelHe: 'Google Play Store',
    labelEn: 'Google Play Store',
    subtitleHe: 'טלפון, טאבלט וגרפיקת תכונה',
    subtitleEn: 'Phone, tablet, and feature graphic',
    recommendedFormat: 'image/png',
    specs: [
      {
        id: 'gp-1080x1920',
        platformId: 'google-play',
        labelHe: 'טלפון (לאורך)',
        labelEn: 'Phone Portrait',
        width: 1080,
        height: 1920,
        slug: 'phone-portrait',
        defaultSelected: true,
      },
      {
        id: 'gp-1920x1080',
        platformId: 'google-play',
        labelHe: 'טלפון (לרוחב)',
        labelEn: 'Phone Landscape',
        width: 1920,
        height: 1080,
        slug: 'phone-landscape',
      },
      {
        id: 'gp-1024x500',
        platformId: 'google-play',
        labelHe: 'גרפיקת תכונה (Feature)',
        labelEn: 'Feature Graphic',
        width: 1024,
        height: 500,
        slug: 'feature-graphic',
      },
      {
        id: 'gp-1200x1920',
        platformId: 'google-play',
        labelHe: 'טאבלט 7 אינץ׳',
        labelEn: '7" Tablet',
        width: 1200,
        height: 1920,
        slug: 'tablet-7',
      },
    ],
  },
  {
    id: 'app-store',
    folderName: 'app-store',
    category: 'mobile',
    labelHe: 'Apple App Store',
    labelEn: 'Apple App Store',
    subtitleHe: 'iPhone 6.9"/6.7"/6.5" ו-iPad Pro',
    subtitleEn: 'iPhone 6.9"/6.7"/6.5" and iPad Pro',
    recommendedFormat: 'image/png',
    specs: [
      {
        id: 'ios-1320x2868',
        platformId: 'app-store',
        labelHe: 'iPhone 6.9"',
        labelEn: 'iPhone 6.9"',
        width: 1320,
        height: 2868,
        slug: 'iphone-6-9',
        defaultSelected: true,
      },
      {
        id: 'ios-1290x2796',
        platformId: 'app-store',
        labelHe: 'iPhone 6.7"',
        labelEn: 'iPhone 6.7"',
        width: 1290,
        height: 2796,
        slug: 'iphone-6-7',
      },
      {
        id: 'ios-1242x2688',
        platformId: 'app-store',
        labelHe: 'iPhone 6.5"',
        labelEn: 'iPhone 6.5"',
        width: 1242,
        height: 2688,
        slug: 'iphone-6-5',
      },
      {
        id: 'ios-2064x2752',
        platformId: 'app-store',
        labelHe: 'iPad Pro 13"',
        labelEn: 'iPad Pro 13"',
        width: 2064,
        height: 2752,
        slug: 'ipad-13',
      },
    ],
  },
  {
    id: 'microsoft-store',
    folderName: 'microsoft-store',
    category: 'desktop',
    labelHe: 'Microsoft Store',
    labelEn: 'Microsoft Store',
    subtitleHe: 'צילומי דסקטופ ותמונת תצוגה',
    subtitleEn: 'Desktop screenshots and box art',
    recommendedFormat: 'image/png',
    specs: [
      {
        id: 'ms-1366x768',
        platformId: 'microsoft-store',
        labelHe: 'דסקטופ HD',
        labelEn: 'Desktop HD',
        width: 1366,
        height: 768,
        slug: 'desktop-hd',
        defaultSelected: true,
      },
      {
        id: 'ms-1920x1080',
        platformId: 'microsoft-store',
        labelHe: 'דסקטופ Full HD',
        labelEn: 'Desktop Full HD',
        width: 1920,
        height: 1080,
        slug: 'desktop-fhd',
      },
      {
        id: 'ms-1080x1080',
        platformId: 'microsoft-store',
        labelHe: 'אריח ריבועי (Box Art)',
        labelEn: 'Square Box Art',
        width: 1080,
        height: 1080,
        slug: 'box-art',
      },
    ],
  },
  {
    id: 'macos-store',
    folderName: 'macos-app-store',
    category: 'desktop',
    labelHe: 'Mac App Store',
    labelEn: 'Mac App Store',
    subtitleHe: 'יחס 16:10 רגיל ו-Retina',
    subtitleEn: 'Standard and Retina 16:10 frames',
    recommendedFormat: 'image/png',
    specs: [
      {
        id: 'mac-1440x900',
        platformId: 'macos-store',
        labelHe: 'Mac 16:10',
        labelEn: 'Mac 16:10',
        width: 1440,
        height: 900,
        slug: 'mac-1440x900',
        defaultSelected: true,
      },
      {
        id: 'mac-2880x1800',
        platformId: 'macos-store',
        labelHe: 'Mac Retina 16:10',
        labelEn: 'Mac Retina 16:10',
        width: 2880,
        height: 1800,
        slug: 'mac-retina',
      },
    ],
  },
  {
    id: 'steam',
    folderName: 'steam',
    category: 'desktop',
    labelHe: 'Steam / משחקים',
    labelEn: 'Steam / Games',
    subtitleHe: 'צילומי חנות, קפסולות ו-Hero',
    subtitleEn: 'Store screenshots, capsules, and hero',
    recommendedFormat: 'image/jpeg',
    specs: [
      {
        id: 'steam-1920x1080',
        platformId: 'steam',
        labelHe: 'צילום חנות (Full HD)',
        labelEn: 'Store Screenshot',
        width: 1920,
        height: 1080,
        slug: 'screenshot',
        defaultSelected: true,
      },
      {
        id: 'steam-616x353',
        platformId: 'steam',
        labelHe: 'קפסולה ראשית (Main)',
        labelEn: 'Main Capsule',
        width: 616,
        height: 353,
        slug: 'capsule-main',
      },
      {
        id: 'steam-460x215',
        platformId: 'steam',
        labelHe: 'קפסולת כותרת (Header)',
        labelEn: 'Header Capsule',
        width: 460,
        height: 215,
        slug: 'capsule-header',
      },
      {
        id: 'steam-3840x1240',
        platformId: 'steam',
        labelHe: 'באנר ספרייה (Hero)',
        labelEn: 'Library Hero',
        width: 3840,
        height: 1240,
        slug: 'library-hero',
      },
    ],
  },
  {
    id: 'web-og',
    folderName: 'web-social',
    category: 'web',
    labelHe: 'GitHub / רשתות / Web',
    labelEn: 'GitHub / Social / Web',
    subtitleHe: 'Open Graph, GitHub Preview ו-Product Hunt',
    subtitleEn: 'Open Graph, GitHub Preview & Product Hunt',
    recommendedFormat: 'image/png',
    specs: [
      {
        id: 'og-1200x630',
        platformId: 'web-og',
        labelHe: 'Open Graph (OG)',
        labelEn: 'Open Graph (OG)',
        width: 1200,
        height: 630,
        slug: 'og-image',
        defaultSelected: true,
      },
      {
        id: 'gh-1280x640',
        platformId: 'web-og',
        labelHe: 'GitHub Social Preview',
        labelEn: 'GitHub Social Preview',
        width: 1280,
        height: 640,
        slug: 'github-preview',
      },
      {
        id: 'ph-1270x760',
        platformId: 'web-og',
        labelHe: 'Product Hunt Gallery',
        labelEn: 'Product Hunt Gallery',
        width: 1270,
        height: 760,
        slug: 'product-hunt',
      },
      {
        id: 'yt-1280x720',
        platformId: 'web-og',
        labelHe: 'תמונת כיסוי 16:9',
        labelEn: '16:9 Cover',
        width: 1280,
        height: 720,
        slug: 'cover-16x9',
      },
    ],
  },
];

export const ALL_SCREENSHOT_SPECS: ScreenshotSpec[] = SCREENSHOT_PLATFORMS.flatMap(
  (p) => p.specs
);

export const getPlatformById = (
  id: ScreenshotPlatformId
): ScreenshotPlatformPreset | undefined =>
  SCREENSHOT_PLATFORMS.find((p) => p.id === id);

const gcd = (a: number, b: number): number => {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
};

export const formatAspectRatio = (width: number, height: number): string => {
  if (width <= 0 || height <= 0) return '—';
  const d = gcd(width, height);
  const rw = width / d;
  const rh = height / d;
  if (rw <= 25 && rh <= 25) {
    return `${rw}:${rh}`;
  }
  const ratio = width / height;
  if (ratio >= 1) {
    return `${ratio.toFixed(2).replace(/\.?0+$/, '')}:1`;
  }
  return `1:${(height / width).toFixed(2).replace(/\.?0+$/, '')}`;
};

export const sanitizeScreenshotPrefix = (raw: string): string => {
  const cleaned = raw
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'screenshot';
};

export const formatExtensionFromMime = (mime: ExportFormat): string => {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
    default:
      return 'png';
  }
};

export const formatScreenshotFilename = (
  prefix: string,
  index: number,
  slug: string,
  width: number,
  height: number,
  format: ExportFormat
): string => {
  const safePrefix = sanitizeScreenshotPrefix(prefix);
  const num = String(index + 1).padStart(2, '0');
  const ext = formatExtensionFromMime(format);
  return `${safePrefix}-${num}-${slug}-${width}x${height}.${ext}`;
};
