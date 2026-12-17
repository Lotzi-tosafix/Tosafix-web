import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  CLIKORA_DEFAULT_ACCENT,
  CLIKORA_SLOTS,
  ClikoraSlotType,
} from '../../config/clikoraConfig';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import { commonTranslations } from '../../translations/common';
import { onClikoraLoadError, scheduleClikoraHydration } from './clikoraLoader';

export type ClikoraAdVariant =
  | 'flexible'
  | 'responsiveBanner'
  | 'rectangle'
  | 'text';

interface ClikoraAdProps {
  variant: ClikoraAdVariant;
  accentColor?: string;
  className?: string;
  /** Optional override for whether an image should be shown inside the unit */
  showImageOverride?: boolean;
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

export const ClikoraAd: React.FC<ClikoraAdProps> = ({
  variant,
  accentColor,
  className = '',
  showImageOverride,
}) => {
  const { language } = useLanguage();
  const { theme } = useTheme();
  const t = commonTranslations[language as keyof typeof commonTranslations];
  const location = useLocation();
  const isDesktop = useIsDesktop();

  let slotType: ClikoraSlotType;
  if (variant === 'flexible') {
    slotType = 'flexibleCard';
  } else if (variant === 'responsiveBanner') {
    slotType = isDesktop ? 'leaderboard728x90' : 'mobile320x100';
  } else if (variant === 'rectangle') {
    slotType = 'rectangle300x250';
  } else {
    slotType = 'textRow';
  }

  const slotConfig = CLIKORA_SLOTS[slotType];
  const slotId = slotConfig.id.trim();
  const format = slotConfig.format;
  const accent = accentColor || CLIKORA_DEFAULT_ACCENT;
  const showImage =
    typeof showImageOverride === 'boolean'
      ? showImageOverride
      : slotConfig.showImage;

  const containerRef = useRef<HTMLDivElement>(null);
  const [hasContent, setHasContent] = useState(false);
  const [isHidden, setIsHidden] = useState(false);

  useEffect(() => {
    if (!slotId) return;

    setHasContent(false);
    setIsHidden(false);

    const el = containerRef.current;
    if (!el) return;

    // Clear stale DOM children when theme, format, route, or accent updates
    el.innerHTML = '';

    const checkHasContent = () => {
      return el.childElementCount > 0 || (el.textContent?.trim() ?? '').length > 0;
    };

    if (checkHasContent()) {
      setHasContent(true);
    }

    const observer = new MutationObserver(() => {
      if (checkHasContent()) {
        setHasContent(true);
        setIsHidden(false);
      }
    });

    observer.observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    const unsubError = onClikoraLoadError(() => {
      if (!checkHasContent()) {
        setIsHidden(true);
      }
    });

    scheduleClikoraHydration();

    const fallbackTimer = window.setTimeout(() => {
      if (!checkHasContent()) {
        setIsHidden(true);
      }
    }, 6000);

    return () => {
      observer.disconnect();
      unsubError();
      window.clearTimeout(fallbackTimer);
    };
  }, [slotId, format, showImage, theme, accent, location.pathname]);

  if (!slotId || isHidden) {
    return null;
  }

  const clikoraAttrs: Record<string, string> = {
    'data-clikora': slotId,
    'data-accent': accent,
  };
  if (format) {
    clikoraAttrs['data-format'] = format;
  }
  if (theme === 'dark') {
    clikoraAttrs['data-theme'] = 'dark';
  }
  if (!showImage) {
    clikoraAttrs['data-image'] = 'off';
  }

  if (variant === 'text') {
    return (
      <div
        className={`w-full transition-opacity duration-300 ${
          hasContent ? 'opacity-100' : 'opacity-0 pointer-events-none'
        } ${className}`}
        aria-label={t.adLabel}
      >
        <div className="glass-card rounded-2xl px-4 py-2.5 border border-white/40 dark:border-white/10 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <span className="text-[11px] font-medium text-text-dark/50 dark:text-text-light/50 shrink-0">
            {t.adLabel}
          </span>
          <div ref={containerRef} className="w-full min-w-0" {...clikoraAttrs} />
        </div>
      </div>
    );
  }

  const minHeightClass =
    variant === 'rectangle'
      ? 'min-h-[250px]'
      : variant === 'responsiveBanner'
        ? isDesktop
          ? 'min-h-[90px]'
          : 'min-h-[100px]'
        : 'min-h-[110px]';

  const maxWidthClass =
    variant === 'rectangle'
      ? 'w-full max-w-[324px] mx-auto'
      : variant === 'responsiveBanner'
        ? isDesktop
          ? 'w-full max-w-[760px] mx-auto'
          : 'w-full max-w-[352px] mx-auto'
        : 'w-full';

  return (
    <aside
      aria-label={t.adLabel}
      className={`${maxWidthClass} transition-all duration-300 ${className}`}
    >
      <div className="glass-card rounded-3xl p-3 sm:p-4 border border-white/40 dark:border-white/10 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between mb-2 px-1">
          <span className="text-[11px] font-medium text-text-dark/50 dark:text-text-light/50">
            {t.adLabel}
          </span>
        </div>
        <div
          ref={containerRef}
          className={`w-full flex justify-center items-center overflow-hidden rounded-2xl ${
            hasContent ? '' : minHeightClass
          }`}
          {...clikoraAttrs}
        />
      </div>
    </aside>
  );
};

export default ClikoraAd;
