export type ClikoraSlotType =
  | 'flexibleCard'
  | 'leaderboard728x90'
  | 'mobile320x100'
  | 'rectangle300x250'
  | 'textRow';

export type ClikoraFormat = 'leaderboard' | 'mobile-large' | 'rect' | 'text';

export interface ClikoraSlotConfig {
  id: string;
  format?: ClikoraFormat;
  showImage: boolean;
}

export const CLIKORA_SITE_ID = '2';
export const CLIKORA_DEFAULT_ACCENT = '#916ED1';
export const CLIKORA_EMBED_URL = 'https://clikora.top/embed.js';

/**
 * Central configuration for all Clikora ad formats across Tosafix.
 * Uses site publisher ID `2` with format-specific `data-format` attributes.
 */
export const CLIKORA_SLOTS: Record<ClikoraSlotType, ClikoraSlotConfig> = {
  // כרטיס גמיש – מתאים לכל רוחב (ברירת מחדל ללא data-format)
  flexibleCard: {
    id: CLIKORA_SITE_ID,
    showImage: true,
  },
  // באנר רחב 728×90 (מחשב)
  leaderboard728x90: {
    id: CLIKORA_SITE_ID,
    format: 'leaderboard',
    showImage: true,
  },
  // באנר לנייד 320×100 (מובייל)
  mobile320x100: {
    id: CLIKORA_SITE_ID,
    format: 'mobile-large',
    showImage: true,
  },
  // מלבן 300×250 (עמודות צד)
  rectangle300x250: {
    id: CLIKORA_SITE_ID,
    format: 'rect',
    showImage: true,
  },
  // שורת טקסט (מיקומים משניים עדינים ללא תמונה)
  textRow: {
    id: CLIKORA_SITE_ID,
    format: 'text',
    showImage: false,
  },
};
