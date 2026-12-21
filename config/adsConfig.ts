export type AdProvider = 'easyClick' | 'clikora';

/**
 * Single switch controlling the active ad network across Tosafix.
 * Set to 'clikora' to restore all Clikora placements (including dark mode,
 * brand accent colors, text-only slots, and Privacy/Terms ads).
 */
export const AD_PROVIDER: AdProvider = 'easyClick';

export type EasyClickSlotType = 'header' | 'sidebar' | 'story';

export interface EasyClickSlotConfig {
  slot: EasyClickSlotType;
  width: number;
  height: number;
  aspectClass: string;
  maxWidthClass: string;
}

export const EASY_CLICK_BASE_URL =
  'https://easy-click.online/wp-content/plugins/easy-click/ads.js';
export const EASY_CLICK_REF = '285';

/**
 * Verified Easy Click banner units (`ref=285`):
 * - header:  1800x300 (6:1 ultra-wide desktop slot)
 * - sidebar: 500x500  (1:1 square mobile + QR sidebar slot)
 * - story:   450x800  (9:16 vertical desktop Developers sidebar slot)
 */
export const EASY_CLICK_SLOTS: Record<EasyClickSlotType, EasyClickSlotConfig> = {
  header: {
    slot: 'header',
    width: 1800,
    height: 300,
    aspectClass: 'aspect-[6/1]',
    maxWidthClass: 'max-w-[1080px]',
  },
  sidebar: {
    slot: 'sidebar',
    width: 500,
    height: 500,
    aspectClass: 'aspect-square',
    maxWidthClass: 'max-w-[300px]',
  },
  story: {
    slot: 'story',
    width: 450,
    height: 800,
    aspectClass: 'aspect-[9/16]',
    maxWidthClass: 'max-w-[240px]',
  },
};

export function getEasyClickScriptUrl(slot: EasyClickSlotType): string {
  const safeSlot = EASY_CLICK_SLOTS[slot].slot;
  return `${EASY_CLICK_BASE_URL}?ref=${encodeURIComponent(EASY_CLICK_REF)}&slot=${encodeURIComponent(safeSlot)}`;
}
