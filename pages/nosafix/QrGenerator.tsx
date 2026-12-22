import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '../../contexts/LanguageContext';
import { translations } from '../../translations/translations';
// @ts-ignore
import QRCodeStyling from 'qr-code-styling';
// @ts-ignore
import html2canvas from 'html2canvas';
import {
  Link as LinkIcon,
  FileText,
  Wifi,
  Smartphone,
  Mail,
  User,
  Bitcoin,
  Download,
  Palette,
  Shapes,
  Image as ImageIcon,
  MessageSquare,
  Copy,
  Check,
  RotateCcw,
  Trash2,
  UploadCloud,
  ChevronDown,
  AlertTriangle,
  Eye,
  EyeOff,
  Frame,
} from 'lucide-react';
import { useToolTracker } from '../../hooks/useToolTracker';
import { ToolRating } from '../../components/ToolRating';
import AdSlot from '../../components/ads/AdSlot';

type QrType = 'url' | 'text' | 'wifi' | 'whatsapp' | 'email' | 'vcard' | 'crypto' | 'sms';
type FrameType = 'none' | 'phone' | 'bubble-top' | 'polite';
type DesignTab = 'colors' | 'shapes' | 'logo' | 'frame';
type DotsStyle = 'square' | 'dots' | 'rounded' | 'classy' | 'extra-rounded';
type CornerSquareStyle = 'square' | 'extra-rounded' | 'dot';
type CornerDotStyle = 'square' | 'dot';

interface ColorPreset {
  id: string;
  color1: string;
  color2: string;
  useGradient: boolean;
  bgColor: string;
  gradientType?: 'linear' | 'radial';
  gradientRotation?: number;
}

const COLOR_PRESETS: ColorPreset[] = [
  { id: 'classic', color1: '#0f172a', color2: '#0f172a', useGradient: false, bgColor: '#ffffff' },
  { id: 'ocean', color1: '#0284c7', color2: '#2563eb', useGradient: true, bgColor: '#ffffff', gradientType: 'linear', gradientRotation: 45 },
  { id: 'violet', color1: '#4f46e5', color2: '#9333ea', useGradient: true, bgColor: '#ffffff', gradientType: 'linear', gradientRotation: 135 },
  { id: 'emerald', color1: '#059669', color2: '#0d9488', useGradient: true, bgColor: '#ffffff', gradientType: 'linear', gradientRotation: 45 },
  { id: 'rose', color1: '#e11d48', color2: '#db2777', useGradient: true, bgColor: '#ffffff', gradientType: 'linear', gradientRotation: 45 },
  { id: 'midnight', color1: '#e2e8f0', color2: '#38bdf8', useGradient: true, bgColor: '#0f172a', gradientType: 'linear', gradientRotation: 45 },
];

const DEFAULT_DESIGN = {
  useGradient: false,
  color1: '#0f172a',
  color2: '#2563eb',
  gradientType: 'linear' as 'linear' | 'radial',
  gradientRotation: 45,
  bgColor: '#ffffff',
  dotsStyle: 'rounded' as DotsStyle,
  cornerSquareStyle: 'extra-rounded' as CornerSquareStyle,
  cornerDotStyle: 'dot' as CornerDotStyle,
  logo: null as string | null,
  logoSize: 0.35,
  hideDots: true,
};

const DEFAULT_FRAME = {
  type: 'none' as FrameType,
  labelText: '',
  color: '#2563eb',
};

// Simple relative luminance helper to warn users about low-contrast QR codes
const hexToLuminance = (hex: string): number | null => {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const rgb = [0, 2, 4].map((i) => {
    const c = parseInt(clean.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
};

const getContrastRatio = (hex1: string, hex2: string): number => {
  const l1 = hexToLuminance(hex1);
  const l2 = hexToLuminance(hex2);
  if (l1 === null || l2 === null) return 21;
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
};

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  icon?: React.ElementType;
  rightElement?: React.ReactNode;
}

const FieldInput: React.FC<InputProps> = ({
  label,
  icon: Icon,
  rightElement,
  className,
  ...props
}) => (
  <div className={`space-y-1.5 ${className || ''}`}>
    <label className="block text-xs font-semibold text-text-dark/80 dark:text-text-light/80">
      {label}
    </label>
    <div className="relative">
      {Icon && (
        <div className="absolute inset-y-0 start-0 flex items-center ps-3 pointer-events-none">
          <Icon className="w-4 h-4 text-text-dark/45 dark:text-text-light/45" />
        </div>
      )}
      <input
        className={`block w-full h-11 ${Icon ? 'ps-9' : 'ps-3.5'} ${
          rightElement ? 'pe-10' : 'pe-3.5'
        } text-sm text-text-dark dark:text-white border border-slate-200 dark:border-white/10 rounded-xl bg-white/80 dark:bg-slate-900/60 placeholder:text-text-dark/40 dark:placeholder:text-text-light/40 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors`}
        {...props}
      />
      {rightElement && (
        <div className="absolute inset-y-0 end-0 flex items-center pe-2">
          {rightElement}
        </div>
      )}
    </div>
  </div>
);

interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
}

const FieldTextArea: React.FC<TextAreaProps> = ({ label, className, ...props }) => (
  <div className={`space-y-1.5 ${className || ''}`}>
    <label className="block text-xs font-semibold text-text-dark/80 dark:text-text-light/80">
      {label}
    </label>
    <textarea
      rows={3}
      className="block w-full p-3 text-sm text-text-dark dark:text-white border border-slate-200 dark:border-white/10 rounded-xl bg-white/80 dark:bg-slate-900/60 placeholder:text-text-dark/40 dark:placeholder:text-text-light/40 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors resize-none"
      {...props}
    />
  </div>
);

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
}

const FieldSelect: React.FC<SelectProps> = ({ label, children, ...props }) => (
  <div className="space-y-1.5">
    <label className="block text-xs font-semibold text-text-dark/80 dark:text-text-light/80">
      {label}
    </label>
    <div className="relative">
      <select
        className="block w-full h-11 ps-3.5 pe-9 text-sm text-text-dark dark:text-white border border-slate-200 dark:border-white/10 rounded-xl bg-white/80 dark:bg-slate-900/60 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors appearance-none cursor-pointer"
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="w-4 h-4 text-text-dark/50 dark:text-text-light/50 pointer-events-none absolute end-3 top-1/2 -translate-y-1/2" />
    </div>
  </div>
);

interface ColorPickerProps {
  label: string;
  name: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

const ColorPicker: React.FC<ColorPickerProps> = ({ label, name, value, onChange }) => (
  <div className="space-y-1.5">
    <label className="block text-xs font-semibold text-text-dark/80 dark:text-text-light/80">
      {label}
    </label>
    <label className="flex items-center gap-3 h-11 px-2.5 bg-white/80 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/10 cursor-pointer hover:border-primary/60 transition-colors">
      <input
        type="color"
        name={name}
        value={value}
        onChange={onChange}
        className="w-7 h-7 rounded-lg cursor-pointer border-0 p-0 bg-transparent shrink-0"
      />
      <span className="text-xs font-mono tabular-nums text-text-dark/75 dark:text-text-light/75 uppercase">
        {value}
      </span>
    </label>
  </div>
);

const DotStylePreview: React.FC<{ styleId: DotsStyle }> = ({ styleId }) => {
  if (styleId === 'dots') {
    return (
      <svg viewBox="0 0 28 28" className="w-7 h-7 fill-current" aria-hidden="true">
        {[5, 14, 23].map((x) =>
          [5, 14, 23].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r={3.2} />)
        )}
      </svg>
    );
  }
  if (styleId === 'rounded') {
    return (
      <svg viewBox="0 0 28 28" className="w-7 h-7 fill-current" aria-hidden="true">
        <rect x="2" y="2" width="7" height="7" rx="2.2" />
        <rect x="10.5" y="2" width="7" height="7" rx="2.2" />
        <rect x="19" y="2" width="7" height="7" rx="2.2" />
        <rect x="2" y="10.5" width="7" height="7" rx="2.2" />
        <rect x="19" y="10.5" width="7" height="7" rx="2.2" />
        <rect x="10.5" y="19" width="7" height="7" rx="2.2" />
      </svg>
    );
  }
  if (styleId === 'extra-rounded') {
    return (
      <svg viewBox="0 0 28 28" className="w-7 h-7 fill-current" aria-hidden="true">
        <rect x="2" y="2" width="15" height="7" rx="3.5" />
        <rect x="19" y="2" width="7" height="15" rx="3.5" />
        <rect x="2" y="11" width="7" height="15" rx="3.5" />
        <rect x="11" y="19" width="15" height="7" rx="3.5" />
      </svg>
    );
  }
  if (styleId === 'classy') {
    return (
      <svg viewBox="0 0 28 28" className="w-7 h-7 fill-current" aria-hidden="true">
        <path d="M2 5.5A3.5 3.5 0 015.5 2H9v7H2V5.5zM11 2h7v7h-7V2zM19 2h3.5A3.5 3.5 0 0126 5.5V9h-7V2zM2 11h7v7H2v-7zM11 19h7v7h-7v-7zM19 19h7v3.5a3.5 3.5 0 01-3.5 3.5H19v-7z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" className="w-7 h-7 fill-current" aria-hidden="true">
      <rect x="2" y="2" width="7" height="7" />
      <rect x="10.5" y="2" width="7" height="7" />
      <rect x="19" y="2" width="7" height="7" />
      <rect x="2" y="10.5" width="7" height="7" />
      <rect x="19" y="10.5" width="7" height="7" />
      <rect x="10.5" y="19" width="7" height="7" />
    </svg>
  );
};

const QrGenerator: React.FC = () => {
  useToolTracker('qr-generator');
  const { language } = useLanguage();
  const t = translations[language];

  const [qrType, setQrType] = useState<QrType>('url');
  const [designTab, setDesignTab] = useState<DesignTab>('colors');
  const [showWifiPass, setShowWifiPass] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied'>('idle');

  const defaults = useMemo(
    () => ({
      url: 'https://www.google.com',
      text: 'Hello World',
      wifiSsid: 'MyWiFi',
      wifiPass: 'password123',
      waPhone: '972500000000',
      waText: 'Hello!',
      smsPhone: '972500000000',
      smsBody: 'Hello!',
      emailAddr: 'example@mail.com',
      emailSub: 'Subject',
      emailBody: 'Message...',
      vFirst: 'Israel',
      vLast: 'Israeli',
      vPhone: '0500000000',
      vEmail: 'israel@example.com',
      vOrg: 'Tosafix',
      cryptoAddr: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
      frameText: t.qrDefaultFrameText,
    }),
    [t.qrDefaultFrameText]
  );

  const [formData, setFormData] = useState({
    url: '',
    text: '',
    wifiSsid: '',
    wifiPass: '',
    wifiType: 'WPA',
    waPhone: '',
    waText: '',
    smsPhone: '',
    smsBody: '',
    emailAddr: '',
    emailSub: '',
    emailBody: '',
    vFirst: '',
    vLast: '',
    vPhone: '',
    vEmail: '',
    vOrg: '',
    cryptoType: 'bitcoin',
    cryptoAddr: '',
  });

  const [design, setDesign] = useState(DEFAULT_DESIGN);
  const [frame, setFrame] = useState(DEFAULT_FRAME);

  const qrCodeRef = useRef<any>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const isUsingExample = useMemo(() => {
    switch (qrType) {
      case 'url':
        return !formData.url.trim();
      case 'text':
        return !formData.text.trim();
      case 'wifi':
        return !formData.wifiSsid.trim();
      case 'whatsapp':
        return !formData.waPhone.trim();
      case 'sms':
        return !formData.smsPhone.trim();
      case 'email':
        return !formData.emailAddr.trim();
      case 'vcard':
        return !formData.vFirst.trim() && !formData.vLast.trim() && !formData.vPhone.trim();
      case 'crypto':
        return !formData.cryptoAddr.trim();
      default:
        return false;
    }
  }, [qrType, formData]);

  const lowContrast = useMemo(
    () => getContrastRatio(design.color1, design.bgColor) < 3,
    [design.color1, design.bgColor]
  );

  // Initialize QR Code
  useEffect(() => {
    qrCodeRef.current = new QRCodeStyling({
      width: 240,
      height: 240,
      type: 'canvas',
      data: defaults.url,
      image: '',
      dotsOptions: { color: DEFAULT_DESIGN.color1, type: DEFAULT_DESIGN.dotsStyle },
      backgroundOptions: { color: DEFAULT_DESIGN.bgColor },
      cornersSquareOptions: {
        type: DEFAULT_DESIGN.cornerSquareStyle,
        color: DEFAULT_DESIGN.color1,
      },
      cornersDotOptions: {
        type: DEFAULT_DESIGN.cornerDotStyle,
        color: DEFAULT_DESIGN.color1,
      },
      imageOptions: { crossOrigin: 'anonymous', margin: 6 },
    });
    if (canvasRef.current) {
      canvasRef.current.innerHTML = '';
      qrCodeRef.current.append(canvasRef.current);
    }
  }, []);

  // Update QR Code on changes
  useEffect(() => {
    if (!qrCodeRef.current) return;

    let data = defaults.url;
    try {
      switch (qrType) {
        case 'url':
          data = formData.url || defaults.url;
          break;
        case 'text':
          data = formData.text || defaults.text;
          break;
        case 'wifi':
          data = `WIFI:S:${formData.wifiSsid || defaults.wifiSsid};T:${formData.wifiType};P:${formData.wifiPass || defaults.wifiPass};;`;
          break;
        case 'whatsapp':
          data = `https://wa.me/${formData.waPhone || defaults.waPhone}?text=${encodeURIComponent(formData.waText || defaults.waText)}`;
          break;
        case 'sms':
          data = `sms:${formData.smsPhone || defaults.smsPhone}?body=${encodeURIComponent(formData.smsBody || defaults.smsBody)}`;
          break;
        case 'email':
          data = `mailto:${formData.emailAddr || defaults.emailAddr}?subject=${encodeURIComponent(formData.emailSub || defaults.emailSub)}&body=${encodeURIComponent(formData.emailBody || defaults.emailBody)}`;
          break;
        case 'vcard':
          data = `BEGIN:VCARD\nVERSION:3.0\nN:${formData.vLast || defaults.vLast};${formData.vFirst || defaults.vFirst}\nFN:${formData.vFirst || defaults.vFirst} ${formData.vLast || defaults.vLast}\nORG:${formData.vOrg || defaults.vOrg}\nTEL:${formData.vPhone || defaults.vPhone}\nEMAIL:${formData.vEmail || defaults.vEmail}\nEND:VCARD`;
          break;
        case 'crypto':
          data = `${formData.cryptoType}:${formData.cryptoAddr || defaults.cryptoAddr}`;
          break;
      }
    } catch (e) {
      console.error('Data build error', e);
    }

    const dotsOptions: any = { type: design.dotsStyle };
    if (design.useGradient) {
      dotsOptions.gradient = {
        type: design.gradientType,
        rotation: Number(design.gradientRotation) * (Math.PI / 180),
        colorStops: [
          { offset: 0, color: design.color1 },
          { offset: 1, color: design.color2 },
        ],
      };
    } else {
      dotsOptions.color = design.color1;
      dotsOptions.gradient = null;
    }

    qrCodeRef.current.update({
      data,
      dotsOptions,
      backgroundOptions: { color: design.bgColor },
      cornersSquareOptions: { type: design.cornerSquareStyle, color: design.color1 },
      cornersDotOptions: { type: design.cornerDotStyle, color: design.color1 },
      image: design.logo || undefined,
      imageOptions: {
        hideBackgroundDots: design.hideDots,
        imageSize: Number(design.logoSize),
        margin: 5,
      },
    });
  }, [formData, design, qrType, defaults]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;

    if (name === 'labelText' || name === 'color' || name === 'type') {
      setFrame((prev) => ({ ...prev, [name]: value }));
    } else if (name in formData) {
      setFormData((prev) => ({ ...prev, [name]: value }));
    } else if (name in design) {
      setDesign((prev) => ({
        ...prev,
        [name]:
          type === 'checkbox'
            ? checked
            : type === 'number' || type === 'range'
              ? Number(value)
              : value,
      }));
    }
  };

  const applyPreset = (preset: ColorPreset) => {
    setDesign((prev) => ({
      ...prev,
      color1: preset.color1,
      color2: preset.color2,
      useGradient: preset.useGradient,
      bgColor: preset.bgColor,
      gradientType: preset.gradientType || 'linear',
      gradientRotation: preset.gradientRotation ?? 45,
    }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setDesign((prev) => ({ ...prev, logo: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const removeLogo = () => {
    setDesign((prev) => ({ ...prev, logo: null }));
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleResetDesign = () => {
    setDesign(DEFAULT_DESIGN);
    setFrame(DEFAULT_FRAME);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const renderFinalCanvas = async (): Promise<HTMLCanvasElement | null> => {
    const element = document.getElementById('final-render-area');
    if (!element) return null;
    return await html2canvas(element, {
      scale: 3,
      backgroundColor: null,
      useCORS: true,
      logging: false,
    });
  };

  const downloadFinalImage = async () => {
    const canvas = await renderFinalCanvas();
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `tosafix-qr-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const downloadSvg = () => {
    if (!qrCodeRef.current) return;
    qrCodeRef.current.download({ name: `tosafix-qr-${Date.now()}`, extension: 'svg' });
  };

  const copyFinalImage = async () => {
    const canvas = await renderFinalCanvas();
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopyState('copied');
        window.setTimeout(() => setCopyState('idle'), 2000);
      } catch {
        // Silently ignore if clipboard image write is blocked
      }
    }, 'image/png');
  };

  const qrTypes: { id: QrType; label: string; icon: React.ElementType }[] = [
    { id: 'url', label: t.qrTypeUrl, icon: LinkIcon },
    { id: 'text', label: t.qrTypeText, icon: FileText },
    { id: 'wifi', label: t.qrTypeWifi, icon: Wifi },
    { id: 'whatsapp', label: t.qrTypeWhatsapp, icon: Smartphone },
    { id: 'sms', label: t.qrTypeSms, icon: MessageSquare },
    { id: 'email', label: t.qrTypeEmail, icon: Mail },
    { id: 'vcard', label: t.qrTypeVcard, icon: User },
    { id: 'crypto', label: t.qrTypeCrypto, icon: Bitcoin },
  ];

  const designTabs: { id: DesignTab; label: string; icon: React.ElementType }[] = [
    { id: 'colors', label: t.qrSectionColors, icon: Palette },
    { id: 'shapes', label: t.qrSectionShapes, icon: Shapes },
    { id: 'logo', label: t.qrSectionLogo, icon: ImageIcon },
    { id: 'frame', label: t.qrSectionFrames, icon: Frame },
  ];

  const dotStyles: { id: DotsStyle; label: string }[] = [
    { id: 'square', label: t.qrShapeSquare },
    { id: 'dots', label: t.qrShapeDots },
    { id: 'rounded', label: t.qrShapeRounded },
    { id: 'classy', label: t.qrShapeClassy },
    { id: 'extra-rounded', label: t.qrShapeExtraRounded },
  ];

  const cornerSquareStyles: { id: CornerSquareStyle; label: string }[] = [
    { id: 'square', label: t.qrShapeSquare },
    { id: 'extra-rounded', label: t.qrShapeRounded },
    { id: 'dot', label: t.qrShapeDot },
  ];

  const cornerDotStyles: { id: CornerDotStyle; label: string }[] = [
    { id: 'square', label: t.qrShapeSquare },
    { id: 'dot', label: t.qrShapeDot },
  ];

  const frameOptions: { id: FrameType; label: string }[] = [
    { id: 'none', label: t.qrFrameNone },
    { id: 'polite', label: t.qrFramePolite },
    { id: 'bubble-top', label: t.qrFrameBubble },
    { id: 'phone', label: t.qrFramePhone },
  ];

  const frameStyles = `
    #final-render-area {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      transition: all 0.25s ease;
      background: transparent;
      padding: 12px;
    }
    .frame-phone {
      border: 9px solid var(--frame-color, #222);
      border-radius: 36px;
      padding: 44px 16px 52px 16px !important;
      background: #fff !important;
      box-shadow: 0 18px 36px rgba(0,0,0,0.1);
      position: relative;
    }
    .frame-phone::before {
      content: ''; width: 46px; height: 5px;
      background: var(--frame-color, #222);
      opacity: 0.3;
      position: absolute; top: 18px; left: 50%; transform: translateX(-50%);
      border-radius: 10px;
    }
    .frame-phone::after {
      content: ''; width: 30px; height: 30px;
      border: 3px solid var(--frame-color, #222);
      opacity: 0.3;
      position: absolute; bottom: 11px; left: 50%; transform: translateX(-50%);
      border-radius: 50%;
    }
    .frame-phone .frame-label {
      color: var(--frame-color, #222);
      font-size: 1.15rem;
      font-weight: 800;
      margin-bottom: 12px;
    }
    .frame-bubble-top {
      background: var(--frame-color, #2563eb) !important;
      padding: 0 !important;
      border-radius: 22px;
      box-shadow: 0 12px 28px rgba(0,0,0,0.1);
      overflow: hidden;
    }
    .frame-bubble-top .frame-label-container {
      padding: 10px 16px;
    }
    .frame-bubble-top .frame-label {
      color: white;
      font-weight: 800;
      font-size: 1.1rem;
    }
    .frame-bubble-top-inner {
      background: white;
      margin: 0 8px 8px 8px;
      border-radius: 16px;
      padding: 12px;
      display: flex;
      justify-content: center;
    }
    .frame-polite {
      background: white !important;
      border: 5px solid var(--frame-color, #0f172a);
      border-radius: 18px;
      padding: 14px !important;
      box-shadow: 0 12px 26px rgba(0,0,0,0.08);
    }
    .frame-polite .frame-label {
      color: var(--frame-color, #0f172a);
      font-size: 1.15rem;
      font-weight: 800;
      margin-top: 10px;
    }
  `;

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8">
      <Helmet>
        <title>{`${t.qrGeneratorPageTitle} | ${t.nosafix}`}</title>
        <meta name="description" content={t.qrGeneratorPageSubtitle} />
      </Helmet>
      <style>{frameStyles}</style>

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Clean Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-text-dark/60 dark:text-text-light/60">
              <span>{t.nosafix}</span>
              <span aria-hidden="true">·</span>
              <span>PNG, SVG</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-bold font-rubik text-text-dark dark:text-text-light">
              <span className="bg-gradient-to-r from-violet-600 to-indigo-600 dark:from-violet-400 dark:to-indigo-400 bg-clip-text text-transparent">
                {t.qrGeneratorPageTitle}
              </span>
            </h1>
            <p className="text-sm md:text-base text-text-dark/70 dark:text-text-light/70 max-w-xl">
              {t.qrGeneratorPageSubtitle}
            </p>
          </div>
          <div className="shrink-0">
            <ToolRating toolId="qr-generator" />
          </div>
        </header>

        {/* Main 2-column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Column */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            {/* Step 1: Content Type & Details */}
            <section className="glass-card rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-white/10 space-y-5">
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-text-dark dark:text-text-light">
                  {t.qrSectionContent}
                </h2>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {qrTypes.map((type) => {
                    const Icon = type.icon;
                    const isActive = qrType === type.id;
                    return (
                      <button
                        key={type.id}
                        type="button"
                        onClick={() => setQrType(type.id)}
                        className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-1.5 rounded-xl border text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                          isActive
                            ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                            : 'bg-white/60 dark:bg-slate-900/40 text-text-dark/75 dark:text-text-light/75 border-slate-200/80 dark:border-white/10 hover:border-violet-400/70'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate max-w-full">{type.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200/70 dark:border-white/10">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={qrType}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                  >
                    {qrType === 'url' && (
                      <FieldInput
                        label={t.qrLabelUrl}
                        name="url"
                        dir="ltr"
                        value={formData.url}
                        onChange={handleInputChange}
                        placeholder={defaults.url}
                        icon={LinkIcon}
                      />
                    )}

                    {qrType === 'text' && (
                      <FieldTextArea
                        label={t.qrLabelText}
                        name="text"
                        value={formData.text}
                        onChange={handleInputChange}
                        placeholder={defaults.text}
                      />
                    )}

                    {qrType === 'wifi' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FieldInput
                          label={t.qrLabelSsid}
                          name="wifiSsid"
                          dir="ltr"
                          value={formData.wifiSsid}
                          onChange={handleInputChange}
                          placeholder={defaults.wifiSsid}
                        />
                        <FieldInput
                          label={t.qrLabelPassword}
                          name="wifiPass"
                          dir="ltr"
                          type={showWifiPass ? 'text' : 'password'}
                          value={formData.wifiPass}
                          onChange={handleInputChange}
                          placeholder={defaults.wifiPass}
                          rightElement={
                            <button
                              type="button"
                              onClick={() => setShowWifiPass((v) => !v)}
                              aria-label={showWifiPass ? t.qrHidePass : t.qrShowPass}
                              className="p-1.5 rounded-lg text-text-dark/50 dark:text-text-light/50 hover:bg-slate-200/60 dark:hover:bg-white/10"
                            >
                              {showWifiPass ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          }
                        />
                        <div className="md:col-span-2">
                          <FieldSelect
                            label={t.qrLabelEncryption}
                            name="wifiType"
                            value={formData.wifiType}
                            onChange={handleInputChange}
                          >
                            <option value="WPA">WPA / WPA2</option>
                            <option value="WEP">WEP</option>
                            <option value="nopass">{t.qrWifiNone}</option>
                          </FieldSelect>
                        </div>
                      </div>
                    )}

                    {qrType === 'whatsapp' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FieldInput
                          label={t.qrLabelPhone}
                          name="waPhone"
                          dir="ltr"
                          value={formData.waPhone}
                          onChange={handleInputChange}
                          placeholder={defaults.waPhone}
                        />
                        <FieldInput
                          label={t.qrLabelMessage}
                          name="waText"
                          value={formData.waText}
                          onChange={handleInputChange}
                          placeholder={defaults.waText}
                        />
                      </div>
                    )}

                    {qrType === 'sms' && (
                      <div className="grid grid-cols-1 gap-4">
                        <FieldInput
                          label={t.qrLabelPhone}
                          name="smsPhone"
                          dir="ltr"
                          value={formData.smsPhone}
                          onChange={handleInputChange}
                          placeholder={defaults.smsPhone}
                        />
                        <FieldTextArea
                          label={t.qrLabelMessage}
                          name="smsBody"
                          value={formData.smsBody}
                          onChange={handleInputChange}
                          placeholder={defaults.smsBody}
                        />
                      </div>
                    )}

                    {qrType === 'email' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FieldInput
                          label={t.qrLabelEmailAddr}
                          name="emailAddr"
                          dir="ltr"
                          type="email"
                          value={formData.emailAddr}
                          onChange={handleInputChange}
                          placeholder={defaults.emailAddr}
                        />
                        <FieldInput
                          label={t.qrLabelSubject}
                          name="emailSub"
                          value={formData.emailSub}
                          onChange={handleInputChange}
                          placeholder={defaults.emailSub}
                        />
                        <FieldTextArea
                          className="md:col-span-2"
                          label={t.qrLabelBody}
                          name="emailBody"
                          value={formData.emailBody}
                          onChange={handleInputChange}
                          placeholder={defaults.emailBody}
                        />
                      </div>
                    )}

                    {qrType === 'vcard' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FieldInput
                          label={t.qrLabelFirstName}
                          name="vFirst"
                          value={formData.vFirst}
                          onChange={handleInputChange}
                          placeholder={defaults.vFirst}
                        />
                        <FieldInput
                          label={t.qrLabelLastName}
                          name="vLast"
                          value={formData.vLast}
                          onChange={handleInputChange}
                          placeholder={defaults.vLast}
                        />
                        <FieldInput
                          label={t.qrLabelPhone}
                          name="vPhone"
                          dir="ltr"
                          value={formData.vPhone}
                          onChange={handleInputChange}
                          placeholder={defaults.vPhone}
                        />
                        <FieldInput
                          label={t.qrLabelEmailAddr}
                          name="vEmail"
                          dir="ltr"
                          type="email"
                          value={formData.vEmail}
                          onChange={handleInputChange}
                          placeholder={defaults.vEmail}
                        />
                        <FieldInput
                          className="md:col-span-2"
                          label={t.qrLabelOrg}
                          name="vOrg"
                          value={formData.vOrg}
                          onChange={handleInputChange}
                          placeholder={defaults.vOrg}
                        />
                      </div>
                    )}

                    {qrType === 'crypto' && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FieldSelect
                          label={t.qrLabelCryptoType}
                          name="cryptoType"
                          value={formData.cryptoType}
                          onChange={handleInputChange}
                        >
                          <option value="bitcoin">Bitcoin (BTC)</option>
                          <option value="ethereum">Ethereum (ETH)</option>
                        </FieldSelect>
                        <FieldInput
                          className="md:col-span-2"
                          label={t.qrLabelWallet}
                          name="cryptoAddr"
                          dir="ltr"
                          value={formData.cryptoAddr}
                          onChange={handleInputChange}
                          placeholder={defaults.cryptoAddr}
                        />
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>

                {isUsingExample && (
                  <p className="text-xs text-text-dark/50 dark:text-text-light/50 mt-3">
                    {t.qrUsingExample}
                  </p>
                )}
              </div>
            </section>

            {/* Step 2: Tabbed Design Studio */}
            <section className="glass-card rounded-3xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/70 dark:border-white/10">
                <h2 className="text-sm font-bold text-text-dark dark:text-text-light">
                  {t.qrSectionDesign}
                </h2>
                <button
                  type="button"
                  onClick={handleResetDesign}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-text-dark/65 dark:text-text-light/65 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.qrResetDesign}</span>
                </button>
              </div>

              {/* Design Tabs */}
              <div className="flex items-center gap-1 p-2 bg-slate-100/70 dark:bg-white/5 border-b border-slate-200/70 dark:border-white/10 overflow-x-auto">
                {designTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = designTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDesignTab(tab.id)}
                      className={`flex-1 min-w-[84px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                        isActive
                          ? 'bg-white dark:bg-slate-800 text-violet-600 dark:text-violet-400 shadow-sm'
                          : 'text-text-dark/65 dark:text-text-light/65 hover:text-text-dark dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Design Tab Content */}
              <div className="p-5 sm:p-6">
                <AnimatePresence mode="wait">
                  {designTab === 'colors' && (
                    <motion.div
                      key="colors"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.15 }}
                      className="space-y-5"
                    >
                      {/* Quick Color Presets */}
                      <div className="space-y-2">
                        <span className="block text-xs font-semibold text-text-dark/75 dark:text-text-light/75">
                          {t.qrLabelPresets}
                        </span>
                        <div className="flex flex-wrap gap-2.5">
                          {COLOR_PRESETS.map((preset) => {
                            const swatchBg = preset.useGradient
                              ? `linear-gradient(135deg, ${preset.color1}, ${preset.color2})`
                              : preset.color1;
                            const isSelected =
                              design.color1 === preset.color1 &&
                              design.bgColor === preset.bgColor &&
                              design.useGradient === preset.useGradient;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => applyPreset(preset)}
                                aria-label={preset.id}
                                className={`w-10 h-10 rounded-xl p-1 border-2 transition-all ${
                                  isSelected
                                    ? 'border-violet-600 scale-105 shadow-sm'
                                    : 'border-slate-200 dark:border-white/15 hover:border-violet-400'
                                }`}
                                style={{ backgroundColor: preset.bgColor }}
                              >
                                <span
                                  className="block w-full h-full rounded-lg"
                                  style={{ background: swatchBg }}
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 space-y-4">
                        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            name="useGradient"
                            checked={design.useGradient}
                            onChange={handleInputChange}
                            className="w-4 h-4 rounded accent-violet-600"
                          />
                          <span className="text-sm font-medium text-text-dark dark:text-text-light">
                            {t.qrLabelUseGradient}
                          </span>
                        </label>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <ColorPicker
                            label={t.qrLabelColorStart}
                            name="color1"
                            value={design.color1}
                            onChange={handleInputChange}
                          />
                          {design.useGradient && (
                            <ColorPicker
                              label={t.qrLabelColorEnd}
                              name="color2"
                              value={design.color2}
                              onChange={handleInputChange}
                            />
                          )}
                          <ColorPicker
                            label={t.qrLabelBgColor}
                            name="bgColor"
                            value={design.bgColor}
                            onChange={handleInputChange}
                          />
                        </div>

                        {design.useGradient && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                            <FieldSelect
                              label={t.qrLabelGradientType}
                              name="gradientType"
                              value={design.gradientType}
                              onChange={handleInputChange}
                            >
                              <option value="linear">{t.qrLabelLinear}</option>
                              <option value="radial">{t.qrLabelRadial}</option>
                            </FieldSelect>
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs font-semibold text-text-dark/80 dark:text-text-light/80">
                                <span>{t.qrLabelRotation}</span>
                                <span className="font-mono tabular-nums">
                                  {design.gradientRotation}°
                                </span>
                              </div>
                              <div className="h-11 flex items-center px-3 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10">
                                <input
                                  type="range"
                                  name="gradientRotation"
                                  min={0}
                                  max={360}
                                  value={design.gradientRotation}
                                  onChange={handleInputChange}
                                  className="w-full h-1.5 bg-slate-300 dark:bg-slate-600 rounded-lg appearance-none cursor-pointer accent-violet-600"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {designTab === 'shapes' && (
                    <motion.div
                      key="shapes"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.15 }}
                      className="space-y-5"
                    >
                      <div className="space-y-2">
                        <span className="block text-xs font-semibold text-text-dark/80 dark:text-text-light/80">
                          {t.qrLabelDotsStyle}
                        </span>
                        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                          {dotStyles.map((st) => {
                            const isActive = design.dotsStyle === st.id;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() =>
                                  setDesign((prev) => ({ ...prev, dotsStyle: st.id }))
                                }
                                className={`flex flex-col items-center justify-center gap-2 py-3 px-2 rounded-xl border transition-all ${
                                  isActive
                                    ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 shadow-sm'
                                    : 'border-slate-200 dark:border-white/10 bg-white/60 dark:bg-slate-900/40 text-text-dark/75 dark:text-text-light/75 hover:border-violet-400/60'
                                }`}
                              >
                                <DotStylePreview styleId={st.id} />
                                <span className="text-xs font-medium">{st.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-slate-200/70 dark:border-white/10">
                        <div className="space-y-2">
                          <span className="block text-xs font-semibold text-text-dark/80 dark:text-text-light/80">
                            {t.qrLabelCornerSq}
                          </span>
                          <div className="grid grid-cols-3 gap-2">
                            {cornerSquareStyles.map((st) => {
                              const isActive = design.cornerSquareStyle === st.id;
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() =>
                                    setDesign((prev) => ({
                                      ...prev,
                                      cornerSquareStyle: st.id,
                                    }))
                                  }
                                  className={`py-2.5 px-2 rounded-xl border text-xs font-semibold transition-all ${
                                    isActive
                                      ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300'
                                      : 'border-slate-200 dark:border-white/10 bg-white/60 dark:bg-slate-900/40 text-text-dark/75 dark:text-text-light/75 hover:border-violet-400/60'
                                  }`}
                                >
                                  {st.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <span className="block text-xs font-semibold text-text-dark/80 dark:text-text-light/80">
                            {t.qrLabelCornerDot}
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            {cornerDotStyles.map((st) => {
                              const isActive = design.cornerDotStyle === st.id;
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() =>
                                    setDesign((prev) => ({
                                      ...prev,
                                      cornerDotStyle: st.id,
                                    }))
                                  }
                                  className={`py-2.5 px-2 rounded-xl border text-xs font-semibold transition-all ${
                                    isActive
                                      ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300'
                                      : 'border-slate-200 dark:border-white/10 bg-white/60 dark:bg-slate-900/40 text-text-dark/75 dark:text-text-light/75 hover:border-violet-400/60'
                                  }`}
                                >
                                  {st.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {designTab === 'logo' && (
                    <motion.div
                      key="logo"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.15 }}
                      className="space-y-5"
                    >
                      <input
                        ref={logoInputRef}
                        id="qr-logo-input"
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={handleLogoUpload}
                      />

                      {design.logo ? (
                        <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10">
                          <div className="flex items-center gap-3">
                            <img
                              src={design.logo}
                              alt="Logo preview"
                              className="w-12 h-12 rounded-xl object-contain bg-white border border-slate-200 p-1"
                            />
                            <label
                              htmlFor="qr-logo-input"
                              className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                            >
                              {t.qrLabelUploadLogo}
                            </label>
                          </div>
                          <button
                            type="button"
                            onClick={removeLogo}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>{t.qrLabelRemoveLogo}</span>
                          </button>
                        </div>
                      ) : (
                        <label
                          htmlFor="qr-logo-input"
                          className="flex flex-col items-center justify-center gap-2 py-8 px-4 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-2xl cursor-pointer hover:border-violet-500 hover:bg-violet-500/5 transition-colors bg-white/50 dark:bg-slate-900/30"
                        >
                          <UploadCloud className="w-7 h-7 text-violet-500" />
                          <span className="text-sm font-semibold text-text-dark dark:text-text-light">
                            {t.qrLabelUploadLogo}
                          </span>
                          <span className="text-xs text-text-dark/55 dark:text-text-light/55">
                            {t.qrLogoWarning}
                          </span>
                        </label>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-semibold text-text-dark/80 dark:text-text-light/80">
                            <span>{t.qrLabelLogoSize}</span>
                            <span className="font-mono tabular-nums">
                              {Math.round(Number(design.logoSize) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            name="logoSize"
                            min={0.15}
                            max={0.45}
                            step={0.05}
                            value={design.logoSize}
                            onChange={handleInputChange}
                            className="w-full h-1.5 bg-slate-300 dark:bg-slate-600 rounded-lg appearance-none cursor-pointer accent-violet-600"
                          />
                        </div>

                        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none sm:pt-5">
                          <input
                            type="checkbox"
                            name="hideDots"
                            checked={design.hideDots}
                            onChange={handleInputChange}
                            className="w-4 h-4 rounded accent-violet-600"
                          />
                          <span className="text-xs sm:text-sm font-medium text-text-dark dark:text-text-light">
                            {t.qrLabelHideDots}
                          </span>
                        </label>
                      </div>
                    </motion.div>
                  )}

                  {designTab === 'frame' && (
                    <motion.div
                      key="frame"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.15 }}
                      className="space-y-5"
                    >
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {frameOptions.map((opt) => {
                          const isActive = frame.type === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setFrame((prev) => ({ ...prev, type: opt.id }))}
                              className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all ${
                                isActive
                                  ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 shadow-sm'
                                  : 'border-slate-200 dark:border-white/10 bg-white/60 dark:bg-slate-900/40 text-text-dark/75 dark:text-text-light/75 hover:border-violet-400/60'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      {frame.type !== 'none' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200/70 dark:border-white/10">
                          <FieldInput
                            label={t.qrLabelFrameText}
                            name="labelText"
                            value={frame.labelText}
                            onChange={handleInputChange}
                            placeholder={defaults.frameText}
                          />
                          <ColorPicker
                            label={t.qrLabelFrameColor}
                            name="color"
                            value={frame.color}
                            onChange={handleInputChange}
                          />
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </section>
          </div>

          {/* Sticky Preview Column */}
          <aside className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-[88px] space-y-5">
            <div className="glass-card rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-white/10 shadow-xl space-y-5">
              <h3 className="text-base font-bold font-rubik text-text-dark dark:text-text-light text-center">
                {t.qrPreview}
              </h3>

              {/* Preview Stage */}
              <div className="flex items-center justify-center min-h-[280px] rounded-2xl bg-slate-100/80 dark:bg-slate-900/50 border border-slate-200/60 dark:border-white/5 p-3 overflow-hidden">
                <div
                  id="final-render-area"
                  className={frame.type !== 'none' ? `frame-${frame.type}` : ''}
                  style={{ '--frame-color': frame.color } as React.CSSProperties}
                >
                  {frame.type === 'bubble-top' && (
                    <div className="frame-label-container">
                      <span className="frame-label">
                        {frame.labelText || defaults.frameText}
                      </span>
                    </div>
                  )}
                  {frame.type === 'phone' && (
                    <span className="frame-label">
                      {frame.labelText || defaults.frameText}
                    </span>
                  )}
                  <div className={frame.type === 'bubble-top' ? 'frame-bubble-top-inner' : ''}>
                    <div ref={canvasRef} />
                  </div>
                  {frame.type === 'polite' && (
                    <span className="frame-label">
                      {frame.labelText || defaults.frameText}
                    </span>
                  )}
                </div>
              </div>

              {/* Low contrast warning */}
              {lowContrast && (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-xs leading-relaxed"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t.qrLowContrastWarning}</span>
                </div>
              )}

              {/* Export Actions */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={downloadFinalImage}
                  className="w-full h-11 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-bold text-sm shadow-md hover:shadow-lg hover:brightness-105 transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>{t.qrDownloadHighQuality}</span>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={copyFinalImage}
                    className={`h-10 flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors bg-white/80 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-text-dark dark:text-text-light hover:border-violet-400 ${
                      frame.type !== 'none' ? 'col-span-2' : ''
                    }`}
                  >
                    {copyState === 'copied' ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-500" />
                        <span>{t.qrCopied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>{t.qrCopyImage}</span>
                      </>
                    )}
                  </button>

                  {frame.type === 'none' && (
                    <button
                      type="button"
                      onClick={downloadSvg}
                      className="h-10 flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors bg-white/80 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-text-dark dark:text-text-light hover:border-violet-400"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>SVG</span>
                    </button>
                  )}
                </div>
              </div>

              <p className="text-xs text-center text-text-dark/55 dark:text-text-light/55">
                {t.qrScanHint}
              </p>
            </div>

            <AdSlot variant="rectangle" accentColor="#7C3AED" />
          </aside>
        </div>

        <div className="mt-8">
          <AdSlot variant="text" accentColor="#4F46E5" />
        </div>
      </div>
    </div>
  );
};

export default QrGenerator;
