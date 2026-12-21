import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Helmet } from 'react-helmet-async';
import { useLanguage } from '../../contexts/LanguageContext';
import { translations } from '../../translations/translations';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  Loader2,
  Volume2,
  VolumeX,
  Search,
  X,
  Heart,
  SkipBack,
  SkipForward,
  Square,
  LayoutGrid,
  List,
  Shuffle,
  Clock,
  RefreshCw,
  Radio,
  Music,
  AlertCircle,
} from 'lucide-react';
import { useMusicPlayer, Station } from '../../contexts/MusicPlayerContext';
import { useToolTracker } from '../../hooks/useToolTracker';
import { ToolRating } from '../../components/ToolRating';
import AdSlot from '../../components/ads/AdSlot';

type MainTab = 'all' | 'radio' | 'volume' | 'favorites';
type VolumeCategory = 'all' | 'mood' | 'artists' | 'joy' | 'shabbos' | 'kids' | 'styles';
type ViewMode = 'grid' | 'list';

interface CategorizedStation extends Station {
  group: 'radio' | 'volume';
  category?: Exclude<VolumeCategory, 'all'>;
  isLogo?: boolean;
}

const baseStations: CategorizedStation[] = [
  {
    nameKey: 'kolChaiMusic',
    streamUrl: 'https://live.kcm.fm/livemusic',
    logoUrl: 'https://kcm.fm//static/images/fblogo.png',
    nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/1',
    group: 'radio',
    isLogo: true,
  },
  {
    nameKey: 'kolPlay',
    streamUrl: 'https://cdn.cybercdn.live/Kol_Barama/Music/icecast.audio',
    logoUrl:
      'https://upload.wikimedia.org/wikipedia/he/2/2b/%D7%9C%D7%95%D7%92%D7%95_%D7%A7%D7%95%D7%9C_%D7%A4%D7%9C%D7%99%D7%99.png',
    group: 'radio',
    isLogo: true,
  },
  {
    nameKey: 'tokerFm',
    streamUrl: 'https://broadcast.adpronet.com/radio/6060/radio.mp3',
    logoUrl: 'https://tosafix.42web.io/new-page/%D7%98%D7%95%D7%A7%D7%A8_FM.png',
    group: 'radio',
    isLogo: true,
  },
  {
    nameKey: 'jewishRadioNetwork',
    streamUrl: 'https://stream.jewishradionetwork.com:8000/stream',
    logoUrl:
      'https://play-lh.googleusercontent.com/8NR67WMChMtGwPEAdV6LDnDvftgswEd_Z94TSwkY_derdGcfxglik3AHXkLGUC37PcDo',
    group: 'radio',
  },
  {
    nameKey: 'jewishMusicStream',
    streamUrl: 'https://stream.jewishmusicstream.com:8000/stream',
    logoUrl:
      'https://play-lh.googleusercontent.com/xmVDcArYbsmg8ENX6bCRh_C6fBPzahmlUuDKdgGGIOK2chDjLsoa9_qqfHMICd-ntxU',
    group: 'radio',
  },
];

const volumeCategoryMap: Record<string, Exclude<VolumeCategory, 'all'>> = {
  // Artists
  kcm_15: 'artists',
  kcm_16: 'artists',
  kcm_21: 'artists',
  kcm_26: 'artists',
  kcm_29: 'artists',
  kcm_30: 'artists',
  kcm_33: 'artists',
  kcm_39: 'artists',
  kcm_54: 'artists',
  kcm_55: 'artists',
  kcm_58: 'artists',
  kcm_61: 'artists',
  kcm_62: 'artists',
  kcm_63: 'artists',
  kcm_64: 'artists',
  kcm_65: 'artists',
  kcm_66: 'artists',
  kcm_67: 'artists',
  kcm_68: 'artists',
  kcm_70: 'artists',
  kcm_72: 'artists',
  kcm_73: 'artists',
  kcm_74: 'artists',
  kcm_75: 'artists',
  // Joy & Dance
  kcm_2: 'joy',
  kcm_8: 'joy',
  kcm_20: 'joy',
  kcm_25: 'joy',
  kcm_28: 'joy',
  kcm_46: 'joy',
  kcm_49: 'joy',
  kcm_106: 'joy',
  kcm_107: 'joy',
  // Shabbos & Soul
  kcm_7: 'shabbos',
  kcm_14: 'shabbos',
  kcm_17: 'shabbos',
  kcm_19: 'shabbos',
  kcm_77: 'shabbos',
  kcm_78: 'shabbos',
  kcm_79: 'shabbos',
  kcm_80: 'shabbos',
  kcm_85: 'shabbos',
  // Mood & Moments
  kcm_10: 'mood',
  kcm_11: 'mood',
  kcm_27: 'mood',
  kcm_40: 'mood',
  kcm_41: 'mood',
  kcm_42: 'mood',
  // Kids
  kcm_6: 'kids',
  kcm_69: 'kids',
  kcm_82: 'kids',
  // Styles & Classics
  kcm_3: 'styles',
  kcm_4: 'styles',
  kcm_5: 'styles',
  kcm_9: 'styles',
  kcm_12: 'styles',
  kcm_13: 'styles',
  kcm_22: 'styles',
  kcm_31: 'styles',
  kcm_32: 'styles',
  kcm_34: 'styles',
  kcm_35: 'styles',
  kcm_51: 'styles',
  kcm_52: 'styles',
  kcm_53: 'styles',
  kcm_59: 'styles',
  kcm_60: 'styles',
  kcm_76: 'styles',
};

const rawMusicVolumeStations: Omit<CategorizedStation, 'group' | 'category'>[] = [
  { nameKey: 'kcm_2', streamUrl: 'https://live.kcm.fm/02/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5156.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/2' },
  { nameKey: 'kcm_3', streamUrl: 'https://live.kcm.fm/03/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7864.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/3' },
  { nameKey: 'kcm_4', streamUrl: 'https://live.kcm.fm/04/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7866.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/4' },
  { nameKey: 'kcm_5', streamUrl: 'https://live.kcm.fm/05/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5162.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/5' },
  { nameKey: 'kcm_6', streamUrl: 'https://live.kcm.fm/06/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5164.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/6' },
  { nameKey: 'kcm_7', streamUrl: 'https://live.kcm.fm/07/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5166.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/7' },
  { nameKey: 'kcm_8', streamUrl: 'https://live.kcm.fm/08/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5168.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/8' },
  { nameKey: 'kcm_9', streamUrl: 'https://live.kcm.fm/09/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5170.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/9' },
  { nameKey: 'kcm_10', streamUrl: 'https://live.kcm.fm/10/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5172.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/10' },
  { nameKey: 'kcm_11', streamUrl: 'https://live.kcm.fm/11/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5174.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/11' },
  { nameKey: 'kcm_12', streamUrl: 'https://live.kcm.fm/12/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5176.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/12' },
  { nameKey: 'kcm_13', streamUrl: 'https://live.kcm.fm/13/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7919.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/13' },
  { nameKey: 'kcm_14', streamUrl: 'https://live.kcm.fm/14/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5181.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/14' },
  { nameKey: 'kcm_15', streamUrl: 'https://live.kcm.fm/15/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7898.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/15' },
  { nameKey: 'kcm_16', streamUrl: 'https://live.kcm.fm/16/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5185.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/16' },
  { nameKey: 'kcm_17', streamUrl: 'https://live.kcm.fm/17/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5187.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/17' },
  { nameKey: 'kcm_19', streamUrl: 'https://live.kcm.fm/19/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5191.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/19' },
  { nameKey: 'kcm_20', streamUrl: 'https://live.kcm.fm/20/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5193.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/20' },
  { nameKey: 'kcm_21', streamUrl: 'https://live.kcm.fm/21/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/8/8057.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/21' },
  { nameKey: 'kcm_22', streamUrl: 'https://live.kcm.fm/22/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5197.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/22' },
  { nameKey: 'kcm_25', streamUrl: 'https://live.kcm.fm/25/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5203.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/25' },
  { nameKey: 'kcm_26', streamUrl: 'https://live.kcm.fm/26/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5205.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/26' },
  { nameKey: 'kcm_27', streamUrl: 'https://live.kcm.fm/27/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5207.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/27' },
  { nameKey: 'kcm_28', streamUrl: 'https://live.kcm.fm/28/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5209.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/28' },
  { nameKey: 'kcm_29', streamUrl: 'https://live.kcm.fm/29/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5211.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/29' },
  { nameKey: 'kcm_30', streamUrl: 'https://live.kcm.fm/30/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5213.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/30' },
  { nameKey: 'kcm_31', streamUrl: 'https://live.kcm.fm/31/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5215.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/31' },
  { nameKey: 'kcm_32', streamUrl: 'https://live.kcm.fm/32/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5217.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/32' },
  { nameKey: 'kcm_33', streamUrl: 'https://live.kcm.fm/33/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5219.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/33' },
  { nameKey: 'kcm_34', streamUrl: 'https://live.kcm.fm/34/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5228.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/34' },
  { nameKey: 'kcm_35', streamUrl: 'https://live.kcm.fm/35/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5345.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/35' },
  { nameKey: 'kcm_39', streamUrl: 'https://live.kcm.fm/39/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/5/5347.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/39' },
  { nameKey: 'kcm_40', streamUrl: 'https://live.kcm.fm/40/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7821.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/40' },
  { nameKey: 'kcm_41', streamUrl: 'https://live.kcm.fm/41/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7937.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/41' },
  { nameKey: 'kcm_42', streamUrl: 'https://live.kcm.fm/42/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7899.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/42' },
  { nameKey: 'kcm_46', streamUrl: 'https://live.kcm.fm/46/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7637.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/46' },
  { nameKey: 'kcm_49', streamUrl: 'https://live.kcm.fm/49/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7837.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/49' },
  { nameKey: 'kcm_51', streamUrl: 'https://live.kcm.fm/51/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7841.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/51' },
  { nameKey: 'kcm_52', streamUrl: 'https://live.kcm.fm/52/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7843.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/52' },
  { nameKey: 'kcm_53', streamUrl: 'https://live.kcm.fm/53/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7845.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/53' },
  { nameKey: 'kcm_54', streamUrl: 'https://live.kcm.fm/54/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7849.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/54' },
  { nameKey: 'kcm_55', streamUrl: 'https://live.kcm.fm/55/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7851.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/55' },
  { nameKey: 'kcm_58', streamUrl: 'https://live.kcm.fm/58/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7857.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/58' },
  { nameKey: 'kcm_59', streamUrl: 'https://live.kcm.fm/59/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7860.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/59' },
  { nameKey: 'kcm_60', streamUrl: 'https://live.kcm.fm/60/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7862.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/60' },
  { nameKey: 'kcm_61', streamUrl: 'https://live.kcm.fm/61/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7869.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/61' },
  { nameKey: 'kcm_62', streamUrl: 'https://live.kcm.fm/62/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7871.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/62' },
  { nameKey: 'kcm_63', streamUrl: 'https://live.kcm.fm/63/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7873.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/63' },
  { nameKey: 'kcm_64', streamUrl: 'https://live.kcm.fm/64/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7875.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/64' },
  { nameKey: 'kcm_65', streamUrl: 'https://live.kcm.fm/65/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7877.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/65' },
  { nameKey: 'kcm_66', streamUrl: 'https://live.kcm.fm/66/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7879.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/66' },
  { nameKey: 'kcm_67', streamUrl: 'https://live.kcm.fm/67/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7881.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/67' },
  { nameKey: 'kcm_68', streamUrl: 'https://live.kcm.fm/68/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7883.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/68' },
  { nameKey: 'kcm_69', streamUrl: 'https://live.kcm.fm/69/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7885.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/69' },
  { nameKey: 'kcm_70', streamUrl: 'https://live.kcm.fm/70/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7902.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/70' },
  { nameKey: 'kcm_72', streamUrl: 'https://live.kcm.fm/72/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7906.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/72' },
  { nameKey: 'kcm_73', streamUrl: 'https://live.kcm.fm/73/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7908.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/73' },
  { nameKey: 'kcm_74', streamUrl: 'https://live.kcm.fm/74/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7910.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/74' },
  { nameKey: 'kcm_75', streamUrl: 'https://live.kcm.fm/75/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7912.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/75' },
  { nameKey: 'kcm_76', streamUrl: 'https://live.kcm.fm/76/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7914.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/76' },
  { nameKey: 'kcm_77', streamUrl: 'https://live.kcm.fm/77/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7923.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/77' },
  { nameKey: 'kcm_78', streamUrl: 'https://live.kcm.fm/78/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7925.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/78' },
  { nameKey: 'kcm_79', streamUrl: 'https://live.kcm.fm/79/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7927.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/79' },
  { nameKey: 'kcm_80', streamUrl: 'https://live.kcm.fm/80/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7962.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/80' },
  { nameKey: 'kcm_82', streamUrl: 'https://live.kcm.fm/82/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/7/7996.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/82' },
  { nameKey: 'kcm_85', streamUrl: 'https://live.kcm.fm/85/hls.m3u8', logoUrl: 'https://kcm.fm/upload/pictures/11/11386.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/85' },
  { nameKey: 'kcm_106', streamUrl: 'https://media.kcm.fm/upload/mp3/Music_News/similak.m3u8?v=4', logoUrl: 'https://kcm.fm/upload/pictures/16/16691.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/106' },
  { nameKey: 'kcm_107', streamUrl: 'https://live.kcm.fm/107', logoUrl: 'https://kcm.fm/upload/pictures/17/17274.jpg', nowPlayingUrl: 'https://kcm.fm/Home/LiveJ/107' },
];

const musicVolumeStations: CategorizedStation[] = rawMusicVolumeStations
  .map((s) => ({
    ...s,
    group: 'volume' as const,
    category: volumeCategoryMap[s.nameKey] || 'styles',
  }))
  .sort((a, b) => {
    const aNum = parseInt(a.nameKey.split('_')[1], 10);
    const bNum = parseInt(b.nameKey.split('_')[1], 10);
    return aNum - bNum;
  });

const allStations: CategorizedStation[] = [...baseStations, ...musicVolumeStations];

const FAVORITES_KEY = 'tosafix_live_music_favorites';
const VIEW_MODE_KEY = 'tosafix_live_music_view';
const SLEEP_OPTIONS = [0, 15, 30, 60] as const;

const EqualizerBars: React.FC<{ active: boolean; light?: boolean }> = ({ active, light }) => {
  const barColor = light ? 'bg-white' : 'bg-rose-500';
  return (
    <span className="inline-flex items-end gap-[2px] h-3.5 w-3.5" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className={`w-[3px] rounded-full ${barColor}`}
          animate={
            active
              ? {
                  height: ['28%', '100%', '45%', '85%', '28%'],
                }
              : { height: '28%' }
          }
          transition={
            active
              ? {
                  duration: 0.9 + i * 0.15,
                  repeat: Infinity,
                  ease: 'easeInOut',
                  delay: i * 0.12,
                }
              : { duration: 0.2 }
          }
        />
      ))}
    </span>
  );
};

const StationArtwork: React.FC<{
  src: string;
  alt: string;
  isLogo?: boolean;
  className?: string;
}> = ({ src, alt, isLogo, className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-rose-500/15 via-pink-500/10 to-slate-200 dark:from-rose-500/20 dark:via-slate-800 dark:to-slate-900 ${className}`}
      >
        {isLogo ? (
          <Radio className="w-1/3 h-1/3 text-rose-500/70" />
        ) : (
          <Music className="w-1/3 h-1/3 text-rose-500/70" />
        )}
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden ${
        isLogo ? 'bg-white dark:bg-slate-900/90 p-2 flex items-center justify-center' : 'bg-slate-100 dark:bg-slate-800'
      } ${className}`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className={`w-full h-full ${isLogo ? 'object-contain' : 'object-cover'}`}
      />
    </div>
  );
};

const formatCountdown = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const LiveMusic: React.FC = () => {
  useToolTracker('livemusic');
  const { language, isHebrew } = useLanguage();
  const t = translations[language];
  const {
    currentlyPlaying,
    isPlaying,
    loadingStation,
    hasError,
    volume,
    isMuted,
    nowPlayingInfo,
    playStation,
    togglePlayPause,
    stopStation,
    setVolume,
    setIsMuted,
  } = useMusicPlayer();

  const [activeTab, setActiveTab] = useState<MainTab>('all');
  const [volumeCategory, setVolumeCategory] = useState<VolumeCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_MODE_KEY);
      return saved === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const [sleepRemaining, setSleepRemaining] = useState<number>(0);
  const [showSleepMenu, setShowSleepMenu] = useState(false);

  const sleepMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // ignore storage errors
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_KEY, viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);

  // Close sleep timer menu on outside click
  useEffect(() => {
    if (!showSleepMenu) return;
    const handleClick = (e: MouseEvent) => {
      if (sleepMenuRef.current && !sleepMenuRef.current.contains(e.target as Node)) {
        setShowSleepMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showSleepMenu]);

  // Sleep timer countdown
  useEffect(() => {
    if (sleepRemaining <= 0) return;
    const timer = window.setInterval(() => {
      setSleepRemaining((prev) => {
        if (prev <= 1) {
          stopStation();
          setSleepMinutes(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [sleepRemaining, stopStation]);

  const handleSetSleepTimer = (minutes: number) => {
    setSleepMinutes(minutes);
    setSleepRemaining(minutes * 60);
    setShowSleepMenu(false);
  };

  const toggleFavorite = useCallback((streamUrl: string) => {
    setFavorites((prev) =>
      prev.includes(streamUrl) ? prev.filter((u) => u !== streamUrl) : [...prev, streamUrl]
    );
  }, []);

  const currentStationObj = useMemo(() => {
    if (!currentlyPlaying) return null;
    return allStations.find((s) => s.streamUrl === currentlyPlaying.streamUrl) || null;
  }, [currentlyPlaying]);

  const getStationCategoryLabel = useCallback(
    (station: CategorizedStation) => {
      if (station.group === 'radio') return t.tabRadio;
      const keyMap: Record<Exclude<VolumeCategory, 'all'>, keyof typeof t> = {
        mood: 'catMood',
        artists: 'catArtists',
        joy: 'catJoy',
        shabbos: 'catShabbos',
        kids: 'catKids',
        styles: 'catStyles',
      };
      return t[keyMap[station.category || 'styles']] as string;
    },
    [t]
  );

  const filteredStations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStations.filter((station) => {
      if (activeTab === 'radio' && station.group !== 'radio') return false;
      if (activeTab === 'volume' && station.group !== 'volume') return false;
      if (activeTab === 'favorites' && !favorites.includes(station.streamUrl)) return false;

      if (
        (activeTab === 'volume' || activeTab === 'all') &&
        volumeCategory !== 'all' &&
        !q
      ) {
        if (station.group !== 'volume' || station.category !== volumeCategory) return false;
      }

      if (q) {
        const name = (t[station.nameKey] as string).toLowerCase();
        const catLabel = getStationCategoryLabel(station).toLowerCase();
        const groupLabel = (station.group === 'radio' ? t.tabRadio : t.musicVolume).toLowerCase();
        return name.includes(q) || catLabel.includes(q) || groupLabel.includes(q);
      }

      return true;
    });
  }, [activeTab, volumeCategory, searchQuery, favorites, t, getStationCategoryLabel]);

  // Queue for Prev/Next navigation: use visible filtered list if current station is in it, else allStations
  const navigationQueue = useMemo(() => {
    if (
      currentlyPlaying &&
      filteredStations.some((s) => s.streamUrl === currentlyPlaying.streamUrl)
    ) {
      return filteredStations;
    }
    return filteredStations.length > 0 ? filteredStations : allStations;
  }, [filteredStations, currentlyPlaying]);

  const handleStationSelect = useCallback(
    (station: CategorizedStation) => {
      if (currentlyPlaying?.streamUrl === station.streamUrl && !hasError) {
        togglePlayPause();
      } else {
        playStation(station);
      }
    },
    [currentlyPlaying, hasError, togglePlayPause, playStation]
  );

  const handlePrevStation = useCallback(() => {
    if (navigationQueue.length === 0) return;
    if (!currentlyPlaying) {
      playStation(navigationQueue[0]);
      return;
    }
    const idx = navigationQueue.findIndex((s) => s.streamUrl === currentlyPlaying.streamUrl);
    const prevIdx = idx <= 0 ? navigationQueue.length - 1 : idx - 1;
    playStation(navigationQueue[prevIdx]);
  }, [navigationQueue, currentlyPlaying, playStation]);

  const handleNextStation = useCallback(() => {
    if (navigationQueue.length === 0) return;
    if (!currentlyPlaying) {
      playStation(navigationQueue[0]);
      return;
    }
    const idx = navigationQueue.findIndex((s) => s.streamUrl === currentlyPlaying.streamUrl);
    const nextIdx = idx === -1 || idx >= navigationQueue.length - 1 ? 0 : idx + 1;
    playStation(navigationQueue[nextIdx]);
  }, [navigationQueue, currentlyPlaying, playStation]);

  const handleRandomStation = useCallback(() => {
    const pool = filteredStations.length > 1 ? filteredStations : allStations;
    const candidates = currentlyPlaying
      ? pool.filter((s) => s.streamUrl !== currentlyPlaying.streamUrl)
      : pool;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    if (picked) playStation(picked);
  }, [filteredStations, currentlyPlaying, playStation]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'Space' && currentlyPlaying) {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setIsMuted(!isMuted);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isHebrew) handlePrevStation();
        else handleNextStation();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (isHebrew) handleNextStation();
        else handlePrevStation();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentlyPlaying,
    isMuted,
    isHebrew,
    togglePlayPause,
    setIsMuted,
    handlePrevStation,
    handleNextStation,
  ]);

  const isLoadingCurrent = !!loadingStation && loadingStation.streamUrl === currentlyPlaying?.streamUrl;
  const isCurrentFavorite = currentStationObj ? favorites.includes(currentStationObj.streamUrl) : false;
  const activeStationName = currentlyPlaying ? (t[currentlyPlaying.nameKey] as string) : t.selectStation;
  const volumePercent = Math.round((isMuted ? 0 : volume) * 100);

  const mainTabs: { id: MainTab; label: string; count: number }[] = [
    { id: 'all', label: t.tabAll, count: allStations.length },
    { id: 'radio', label: t.tabRadio, count: baseStations.length },
    { id: 'volume', label: t.tabVolume, count: musicVolumeStations.length },
    { id: 'favorites', label: t.tabFavorites, count: favorites.length },
  ];

  const volumeCategories: { id: VolumeCategory; label: string }[] = [
    { id: 'all', label: t.catAll },
    { id: 'mood', label: t.catMood },
    { id: 'artists', label: t.catArtists },
    { id: 'joy', label: t.catJoy },
    { id: 'shabbos', label: t.catShabbos },
    { id: 'kids', label: t.catKids },
    { id: 'styles', label: t.catStyles },
  ];

  const showCategoryBar = (activeTab === 'all' || activeTab === 'volume') && !searchQuery.trim();

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8">
      <Helmet>
        <title>{`${t.liveMusic} | ${t.nosafix}`}</title>
        <meta name="description" content={t.liveMusicDescription} />
      </Helmet>

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Page Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-text-dark/60 dark:text-text-light/60">
              <span>{t.nosafix}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {allStations.length} {t.stationsCount}
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-bold font-rubik text-text-dark dark:text-text-light">
              <span className="bg-gradient-to-r from-rose-500 to-pink-500 bg-clip-text text-transparent">
                {t.liveMusic}
              </span>
            </h1>
            <p className="text-sm md:text-base text-text-dark/70 dark:text-text-light/70 max-w-xl">
              {t.liveMusicDescription}
            </p>
          </div>
          <div className="shrink-0">
            <ToolRating toolId="livemusic" />
          </div>
        </header>

        {/* Sticky Unified Player Console */}
        <div className="sticky top-[88px] z-30">
          <div className="glass-card rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xl backdrop-blur-2xl px-4 py-3 sm:px-5 sm:py-4">
            <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6">
              {/* Zone 1: Artwork + Station Info */}
              <div className="flex items-center gap-3.5 min-w-0 lg:flex-1">
                <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden shrink-0 border border-slate-200/70 dark:border-white/10 shadow-sm">
                  {currentStationObj ? (
                    <StationArtwork
                      src={currentStationObj.logoUrl}
                      alt={activeStationName}
                      isLogo={currentStationObj.isLogo}
                      className="w-full h-full"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-rose-500/15 to-pink-500/15 dark:from-rose-500/20 dark:to-pink-500/10">
                      <Radio className="w-6 h-6 text-rose-500" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 text-start">
                  {/* Live Status Line */}
                  <div className="flex items-center gap-2 text-xs mb-0.5">
                    {hasError && currentlyPlaying ? (
                      <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.streamError}</span>
                      </span>
                    ) : isLoadingCurrent ? (
                      <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium">
                        <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                        <span>{t.statusLoading}</span>
                      </span>
                    ) : isPlaying && currentlyPlaying ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                        <span>{t.statusLive}</span>
                      </span>
                    ) : currentlyPlaying ? (
                      <span className="text-text-dark/60 dark:text-text-light/60 font-medium">
                        {t.statusPaused}
                      </span>
                    ) : (
                      <span className="text-text-dark/50 dark:text-text-light/50">{t.ready}</span>
                    )}
                    {currentStationObj && (
                      <>
                        <span aria-hidden="true" className="text-text-dark/30 dark:text-text-light/30">
                          ·
                        </span>
                        <span className="text-text-dark/60 dark:text-text-light/60 truncate">
                          {getStationCategoryLabel(currentStationObj)}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Station Name */}
                  <h2 className="text-base sm:text-lg font-bold font-rubik text-text-dark dark:text-text-light truncate">
                    {activeStationName}
                  </h2>

                  {/* Song & Artist Info */}
                  <div className="min-h-[18px]">
                    <AnimatePresence mode="wait">
                      {nowPlayingInfo?.song ? (
                        <motion.p
                          key={`${nowPlayingInfo.song}-${nowPlayingInfo.artist}`}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2 }}
                          className="text-xs sm:text-sm text-text-dark/75 dark:text-text-light/75 truncate"
                          title={
                            nowPlayingInfo.artist
                              ? `${nowPlayingInfo.song} — ${nowPlayingInfo.artist}`
                              : nowPlayingInfo.song
                          }
                        >
                          <span className="font-medium">{nowPlayingInfo.song}</span>
                          {nowPlayingInfo.artist && (
                            <span className="text-text-dark/55 dark:text-text-light/55">
                              {' '}
                              — {nowPlayingInfo.artist}
                            </span>
                          )}
                        </motion.p>
                      ) : hasError && currentlyPlaying ? (
                        <button
                          type="button"
                          onClick={() => playStation(currentlyPlaying)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline mt-0.5"
                        >
                          <RefreshCw className="w-3 h-3" />
                          {t.retryStream}
                        </button>
                      ) : !currentlyPlaying ? (
                        <p className="text-xs text-text-dark/50 dark:text-text-light/50 truncate">
                          {t.selectStation}
                        </p>
                      ) : null}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Mobile Favorite Button */}
                {currentStationObj && (
                  <button
                    type="button"
                    onClick={() => toggleFavorite(currentStationObj.streamUrl)}
                    aria-label={isCurrentFavorite ? t.removeFavorite : t.addFavorite}
                    title={isCurrentFavorite ? t.removeFavorite : t.addFavorite}
                    className={`lg:hidden flex items-center justify-center w-10 h-10 rounded-xl transition-colors shrink-0 ${
                      isCurrentFavorite
                        ? 'text-rose-500 bg-rose-500/10'
                        : 'text-text-dark/60 dark:text-text-light/60 hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    <Heart className={`w-5 h-5 ${isCurrentFavorite ? 'fill-current' : ''}`} />
                  </button>
                )}
              </div>

              {/* Zone 2: Transport Controls */}
              <div className="flex items-center justify-between sm:justify-center lg:justify-end gap-3 lg:gap-4 shrink-0 border-t border-slate-200/60 dark:border-white/10 pt-3 lg:border-t-0 lg:pt-0">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={handlePrevStation}
                    aria-label={t.prevStation}
                    title={t.prevStation}
                    className="flex items-center justify-center w-10 h-10 rounded-xl text-text-dark/75 dark:text-text-light/80 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    <SkipBack className="w-5 h-5 rtl:scale-x-[-1]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!currentlyPlaying) {
                        const first = filteredStations[0] || allStations[0];
                        if (first) playStation(first);
                      } else if (hasError) {
                        playStation(currentlyPlaying);
                      } else {
                        togglePlayPause();
                      }
                    }}
                    disabled={isLoadingCurrent}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-md hover:shadow-lg hover:brightness-105 active:scale-95 transition-all disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
                  >
                    {isLoadingCurrent ? (
                      <Loader2 className="w-6 h-6 animate-spin" />
                    ) : hasError && currentlyPlaying ? (
                      <RefreshCw className="w-5 h-5" />
                    ) : isPlaying ? (
                      <Pause className="w-6 h-6 fill-current" />
                    ) : (
                      <Play className="w-6 h-6 fill-current ms-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleNextStation}
                    aria-label={t.nextStation}
                    title={t.nextStation}
                    className="flex items-center justify-center w-10 h-10 rounded-xl text-text-dark/75 dark:text-text-light/80 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    <SkipForward className="w-5 h-5 rtl:scale-x-[-1]" />
                  </button>

                  {currentlyPlaying && (
                    <button
                      type="button"
                      onClick={stopStation}
                      aria-label={t.stopPlayback}
                      title={t.stopPlayback}
                      className="flex items-center justify-center w-9 h-9 rounded-xl text-text-dark/55 dark:text-text-light/55 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      <Square className="w-4 h-4 fill-current" />
                    </button>
                  )}
                </div>

                {/* Divider */}
                <div className="hidden sm:block w-px h-7 bg-slate-200 dark:bg-white/10" aria-hidden="true" />

                {/* Zone 3: Volume, Sleep Timer, Desktop Favorite */}
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {/* Volume */}
                  <div className="flex items-center gap-2 bg-slate-100/80 dark:bg-white/5 px-2.5 py-1.5 rounded-xl border border-slate-200/60 dark:border-white/5">
                    <button
                      type="button"
                      onClick={() => setIsMuted(!isMuted)}
                      aria-label={isMuted ? t.unmute : t.mute}
                      title={isMuted ? t.unmute : t.mute}
                      className="text-text-dark/75 dark:text-text-light/80 hover:text-rose-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={isMuted ? 0 : volume}
                      onChange={(e) => setVolume(parseFloat(e.target.value))}
                      aria-label="Volume"
                      className="w-16 sm:w-24 h-1.5 bg-slate-300 dark:bg-slate-600 rounded-lg appearance-none cursor-pointer accent-rose-500"
                    />
                    <span className="hidden sm:inline text-xs font-mono tabular-nums text-text-dark/60 dark:text-text-light/60 w-8 text-end">
                      {volumePercent}%
                    </span>
                  </div>

                  {/* Sleep Timer */}
                  <div className="relative" ref={sleepMenuRef}>
                    <button
                      type="button"
                      onClick={() => setShowSleepMenu((v) => !v)}
                      aria-label={t.sleepTimer}
                      title={t.sleepTimer}
                      className={`flex items-center justify-center gap-1.5 h-10 px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                        sleepRemaining > 0
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : 'text-text-dark/65 dark:text-text-light/65 hover:bg-slate-200/70 dark:hover:bg-white/10'
                      }`}
                    >
                      <Clock className="w-4 h-4 shrink-0" />
                      {sleepRemaining > 0 && (
                        <span className="font-mono tabular-nums">{formatCountdown(sleepRemaining)}</span>
                      )}
                    </button>

                    <AnimatePresence>
                      {showSleepMenu && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.96 }}
                          transition={{ duration: 0.15 }}
                          className="absolute end-0 top-12 w-36 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-white/10 p-1.5 z-50"
                        >
                          <p className="px-2.5 py-1 text-xs font-semibold text-text-dark/55 dark:text-text-light/55">
                            {t.sleepTimer}
                          </p>
                          {SLEEP_OPTIONS.map((min) => {
                            const isSelected = sleepMinutes === min && (min === 0 ? sleepRemaining === 0 : sleepRemaining > 0);
                            return (
                              <button
                                key={min}
                                type="button"
                                onClick={() => handleSetSleepTimer(min)}
                                className={`w-full text-start px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                  isSelected
                                    ? 'bg-rose-500 text-white'
                                    : 'text-text-dark dark:text-text-light hover:bg-slate-100 dark:hover:bg-white/10'
                                }`}
                              >
                                {min === 0 ? t.sleepOff : `${min} ${t.sleepMinutes}`}
                              </button>
                            );
                          })}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Desktop Favorite Button */}
                  {currentStationObj && (
                    <button
                      type="button"
                      onClick={() => toggleFavorite(currentStationObj.streamUrl)}
                      aria-label={isCurrentFavorite ? t.removeFavorite : t.addFavorite}
                      title={isCurrentFavorite ? t.removeFavorite : t.addFavorite}
                      className={`hidden lg:flex items-center justify-center w-10 h-10 rounded-xl transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                        isCurrentFavorite
                          ? 'text-rose-500 bg-rose-500/10'
                          : 'text-text-dark/60 dark:text-text-light/60 hover:bg-slate-200/70 dark:hover:bg-white/10'
                      }`}
                    >
                      <Heart className={`w-5 h-5 ${isCurrentFavorite ? 'fill-current' : ''}`} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <section className="glass-card rounded-2xl border border-slate-200/70 dark:border-white/10 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-text-dark/45 dark:text-text-light/45 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchStations}
                className="w-full h-11 ps-10 pe-10 rounded-xl text-sm bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 text-text-dark dark:text-text-light placeholder:text-text-dark/45 dark:placeholder:text-text-light/45 focus:outline-none focus:ring-2 focus:ring-rose-500/60 focus:border-rose-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t.clearFilters}
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-lg text-text-dark/50 dark:text-text-light/50 hover:bg-slate-200/60 dark:hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Right Controls */}
            <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
              <span className="text-xs text-text-dark/60 dark:text-text-light/60 tabular-nums whitespace-nowrap px-1">
                {filteredStations.length}{' '}
                {filteredStations.length === 1 ? t.stationCountSingle : t.stationsCount}
              </span>

              <button
                type="button"
                onClick={handleRandomStation}
                className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl text-xs font-semibold bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 text-text-dark dark:text-text-light hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <Shuffle className="w-4 h-4" />
                <span>{t.randomStation}</span>
              </button>

              {/* View Mode Toggle */}
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/60 dark:bg-white/5 border border-slate-200/70 dark:border-white/5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label={t.gridView}
                  title={t.gridView}
                  className={`flex items-center justify-center w-8 h-8 rounded-lg transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-slate-800 text-rose-500 shadow-sm'
                      : 'text-text-dark/60 dark:text-text-light/60 hover:text-text-dark dark:hover:text-text-light'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label={t.listView}
                  title={t.listView}
                  className={`flex items-center justify-center w-8 h-8 rounded-lg transition-colors ${
                    viewMode === 'list'
                      ? 'bg-white dark:bg-slate-800 text-rose-500 shadow-sm'
                      : 'text-text-dark/60 dark:text-text-light/60 hover:text-text-dark dark:hover:text-text-light'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Primary Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200/70 dark:border-white/10 pb-3">
            {mainTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (tab.id !== 'volume' && tab.id !== 'all') {
                      setVolumeCategory('all');
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                    isActive
                      ? 'bg-rose-500 text-white shadow-sm'
                      : 'bg-white/60 dark:bg-white/5 text-text-dark/75 dark:text-text-light/75 hover:bg-white dark:hover:bg-white/10'
                  }`}
                >
                  {tab.id === 'favorites' && (
                    <Heart className={`w-3.5 h-3.5 ${isActive ? 'fill-current' : ''}`} />
                  )}
                  <span>{tab.label}</span>
                  <span
                    className={`tabular-nums text-xs ${
                      isActive ? 'text-white/85' : 'text-text-dark/45 dark:text-text-light/45'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Music Volume Sub-Category Filters */}
          {showCategoryBar && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {volumeCategories.map((cat) => {
                const isActive = volumeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setVolumeCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                      isActive
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-text-dark/70 dark:text-text-light/70 hover:bg-slate-200/60 dark:hover:bg-white/10'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Stations Content */}
        <main>
          {filteredStations.length === 0 ? (
            <div className="glass-card rounded-2xl border border-slate-200/70 dark:border-white/10 py-14 px-6 text-center space-y-3">
              {activeTab === 'favorites' && !searchQuery.trim() ? (
                <>
                  <Heart className="w-10 h-10 mx-auto text-rose-500/40" />
                  <h3 className="text-lg font-bold text-text-dark dark:text-text-light">
                    {t.noFavoritesYet}
                  </h3>
                  <p className="text-sm text-text-dark/65 dark:text-text-light/65 max-w-md mx-auto">
                    {t.noFavoritesHint}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('all')}
                    className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-rose-500 text-white hover:bg-rose-600 transition-colors"
                  >
                    {t.browseAllStations}
                  </button>
                </>
              ) : (
                <>
                  <Search className="w-10 h-10 mx-auto text-text-dark/25 dark:text-text-light/25" />
                  <h3 className="text-lg font-bold text-text-dark dark:text-text-light">
                    {t.noStationsFound}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveTab('all');
                      setVolumeCategory('all');
                    }}
                    className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:opacity-90 transition-opacity"
                  >
                    {t.clearFilters}
                  </button>
                </>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {filteredStations.map((station) => {
                const isSelected = currentlyPlaying?.streamUrl === station.streamUrl;
                const isStationPlaying = isSelected && isPlaying;
                const isStationLoading = loadingStation?.streamUrl === station.streamUrl;
                const isFav = favorites.includes(station.streamUrl);
                const stationName = t[station.nameKey] as string;

                return (
                  <div
                    key={station.streamUrl}
                    className={`group relative flex flex-col rounded-2xl overflow-hidden border transition-all duration-200 ${
                      isSelected
                        ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 shadow-md ring-1 ring-rose-500/40'
                        : 'border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-slate-900/50 hover:border-rose-400/70 hover:shadow-md'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleStationSelect(station)}
                      className="flex flex-col text-start w-full h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-2xl"
                    >
                      <div className="relative w-full aspect-square overflow-hidden">
                        <StationArtwork
                          src={station.logoUrl}
                          alt={stationName}
                          isLogo={station.isLogo}
                          className="w-full h-full transition-transform duration-300 group-hover:scale-105"
                        />

                        {/* Hover / Active Play Overlay */}
                        <div
                          className={`absolute inset-0 flex items-center justify-center bg-black/35 transition-opacity duration-200 ${
                            isStationLoading || isStationPlaying
                              ? 'opacity-100'
                              : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <div className="w-11 h-11 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-lg">
                            {isStationLoading ? (
                              <Loader2 className="w-5 h-5 animate-spin" />
                            ) : isStationPlaying ? (
                              <EqualizerBars active light />
                            ) : (
                              <Play className="w-5 h-5 fill-current ms-0.5" />
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="p-3 flex flex-col gap-0.5 min-w-0">
                        <h3
                          className={`text-sm font-bold leading-snug truncate ${
                            isSelected
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-text-dark dark:text-text-light'
                          }`}
                          title={stationName}
                        >
                          {stationName}
                        </h3>
                        <span className="text-xs text-text-dark/55 dark:text-text-light/55 truncate">
                          {getStationCategoryLabel(station)}
                        </span>
                      </div>
                    </button>

                    {/* Favorite Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(station.streamUrl);
                      }}
                      aria-label={isFav ? t.removeFavorite : t.addFavorite}
                      title={isFav ? t.removeFavorite : t.addFavorite}
                      className={`absolute top-2 end-2 w-8 h-8 rounded-full flex items-center justify-center transition-all shadow-sm backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                        isFav
                          ? 'bg-rose-500 text-white opacity-100'
                          : 'bg-black/45 text-white/90 hover:bg-rose-500 opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="glass-card rounded-2xl border border-slate-200/80 dark:border-white/10 divide-y divide-slate-200/70 dark:divide-white/10 overflow-hidden">
              {filteredStations.map((station) => {
                const isSelected = currentlyPlaying?.streamUrl === station.streamUrl;
                const isStationPlaying = isSelected && isPlaying;
                const isStationLoading = loadingStation?.streamUrl === station.streamUrl;
                const isFav = favorites.includes(station.streamUrl);
                const stationName = t[station.nameKey] as string;

                return (
                  <div
                    key={station.streamUrl}
                    className={`flex items-center gap-3 px-3 py-2.5 sm:px-4 transition-colors ${
                      isSelected
                        ? 'bg-rose-50/80 dark:bg-rose-950/30'
                        : 'hover:bg-white/60 dark:hover:bg-white/5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleStationSelect(station)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-xl"
                    >
                      <div className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-slate-200/60 dark:border-white/10">
                        <StationArtwork
                          src={station.logoUrl}
                          alt={stationName}
                          isLogo={station.isLogo}
                          className="w-full h-full"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3
                          className={`text-sm font-bold truncate ${
                            isSelected
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-text-dark dark:text-text-light'
                          }`}
                        >
                          {stationName}
                        </h3>
                        <p className="text-xs text-text-dark/55 dark:text-text-light/55 truncate">
                          {getStationCategoryLabel(station)}
                        </p>
                      </div>

                      <div className="shrink-0 flex items-center justify-center w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 text-rose-500">
                        {isStationLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : isStationPlaying ? (
                          <EqualizerBars active />
                        ) : (
                          <Play className="w-4 h-4 fill-current ms-0.5" />
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleFavorite(station.streamUrl)}
                      aria-label={isFav ? t.removeFavorite : t.addFavorite}
                      title={isFav ? t.removeFavorite : t.addFavorite}
                      className={`flex items-center justify-center w-9 h-9 rounded-xl transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                        isFav
                          ? 'text-rose-500 bg-rose-500/10'
                          : 'text-text-dark/45 dark:text-text-light/45 hover:text-rose-500 hover:bg-rose-500/10'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quiet Keyboard Shortcut Hint */}
          <p className="hidden md:block text-center text-xs text-text-dark/50 dark:text-text-light/50 mt-6">
            {t.shortcutsHint}
          </p>

          <div className="mt-10 max-w-4xl mx-auto">
            <AdSlot variant="flexible" accentColor="#E11D48" />
          </div>

          <div className="mt-8">
            <AdSlot
              variant="responsiveBanner"
              accentColor="#DB2777"
              easyClickEnabled={false}
            />
          </div>
        </main>
      </div>
    </div>
  );
};

export default LiveMusic;
