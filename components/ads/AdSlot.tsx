import React, { useEffect, useState } from 'react';
import { AD_PROVIDER, EasyClickSlotType } from '../../config/adsConfig';
import ClikoraAd, { ClikoraAdVariant } from './ClikoraAd';
import EasyClickAd from './EasyClickAd';

export type AdSlotVariant = ClikoraAdVariant | 'story';

interface AdSlotProps {
  variant: AdSlotVariant;
  accentColor?: string;
  className?: string;
  showImageOverride?: boolean;
  /** Optional Easy Click overrides for desktop/mobile slot mapping */
  easyClickDesktopSlot?: EasyClickSlotType;
  easyClickMobileSlot?: EasyClickSlotType | 'none';
  /** Controls whether this slot renders under Easy Click (defaults to false for text-only slots) */
  easyClickEnabled?: boolean;
}

const DESKTOP_MEDIA_QUERY = '(min-width: 768px)';

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export const AdSlot: React.FC<AdSlotProps> = ({
  variant,
  accentColor,
  className = '',
  showImageOverride,
  easyClickDesktopSlot,
  easyClickMobileSlot,
  easyClickEnabled,
}) => {
  const isDesktop = useIsDesktop();

  if (AD_PROVIDER === 'clikora') {
    const clikoraVariant: ClikoraAdVariant =
      variant === 'story' ? 'rectangle' : variant;
    return (
      <ClikoraAd
        variant={clikoraVariant}
        accentColor={accentColor}
        className={className}
        showImageOverride={showImageOverride}
      />
    );
  }

  const enabled =
    typeof easyClickEnabled === 'boolean'
      ? easyClickEnabled
      : variant !== 'text';

  if (!enabled) {
    return null;
  }

  let resolvedSlot: EasyClickSlotType | 'none';
  if (isDesktop) {
    if (easyClickDesktopSlot) {
      resolvedSlot = easyClickDesktopSlot;
    } else if (variant === 'story') {
      resolvedSlot = 'story';
    } else if (variant === 'rectangle') {
      resolvedSlot = 'sidebar';
    } else {
      resolvedSlot = 'header';
    }
  } else {
    if (easyClickMobileSlot) {
      resolvedSlot = easyClickMobileSlot;
    } else if (variant === 'story') {
      resolvedSlot = 'none';
    } else {
      resolvedSlot = 'sidebar';
    }
  }

  if (resolvedSlot === 'none') {
    return null;
  }

  return <EasyClickAd slot={resolvedSlot} className={className} />;
};

export default AdSlot;
