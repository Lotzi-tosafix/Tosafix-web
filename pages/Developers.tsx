
import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import { useLocation } from 'react-router-dom';
import { Code2, Server, FileJson, Check, Copy, Timer, BookUser, Wrench, Github, Scissors, Shield, AlertTriangle, Activity, Info } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { translations } from '../translations/translations';
import AdSlot from '../components/ads/AdSlot';

const BACKEND_BASE_URL = 'https://lotzi-fix-remover.hf.space';
const BACKEND_API_URL = `${BACKEND_BASE_URL}/api/remove-background`;
const BACKEND_ASYNC_API_URL = `${BACKEND_BASE_URL}/api/remove-background/async`;

const CopyAction = ({ text, className = "", size = 16 }: { text: string, className?: string, size?: number }) => {
  const [copied, setCopied] = useState(false);
  
  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button 
      onClick={handleCopy}
      className={`group/btn relative p-2 rounded-lg transition-all duration-300 active:scale-90 ${copied ? 'bg-green-500/10 text-green-500' : 'bg-white/5 hover:bg-primary/10 text-gray-400 hover:text-primary'} ${className}`}
      aria-label="Copy to clipboard"
    >
      {copied ? <Check size={size} /> : <Copy size={size} />}
      <span className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover/btn:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-lg">
        {copied ? 'Copied!' : 'Copy'}
      </span>
    </button>
  );
};

const CodeBlock = ({ code, language }: { code: string; language: string }) => {
  const [copied, setCopied] = useState(false);
  const { language: currentLang } = useLanguage();
  const t = translations[currentLang];

  const copyToClipboard = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-[#1E1E1E] rounded-xl overflow-hidden relative group my-4 shadow-lg border border-gray-700/50">
      <div className="flex justify-between items-center px-4 py-3 bg-[#252526] border-b border-gray-700/50">
        <span className="text-xs font-mono text-gray-400 uppercase tracking-wider">{language}</span>
        <button
          onClick={copyToClipboard}
          className="text-xs flex items-center gap-1.5 text-gray-400 hover:text-white transition-colors bg-white/5 hover:bg-white/10 px-2 py-1 rounded"
        >
          {copied ? <Check size={14} className="text-green-400" /> : <Copy size={14} />}
          {copied ? t.copied : t.copy}
        </button>
      </div>
      <pre dir="ltr" className="p-5 text-sm text-[#D4D4D4] overflow-x-auto font-mono leading-relaxed text-left">
        <code className={`language-${language}`}>{code}</code>
      </pre>
    </div>
  );
};


export default function Developers() {
  const { language, isHebrew } = useLanguage();
  const t = translations[language];
  const [activeSection, setActiveSection] = useState('background-remover-api');
  const location = useLocation();
  // State to ignore observer updates during smooth scroll
  const [isManualScrolling, setIsManualScrolling] = useState(false);

  const navItems = [
    { id: 'background-remover-api', titleKey: 'backgroundRemoverApiTitle', icon: Scissors },
    { id: 'temple-timer', titleKey: 'templeTimerTitle', icon: Timer }
  ];

  // Adjusted rootMargin to create a narrower "active" zone in the middle of the screen
  const observerOptions = {
    threshold: 0.1,
    rootMargin: "-20% 0px -60% 0px"
  };

  const { ref: backgroundRemoverRef, inView: backgroundRemoverInView } = useInView(observerOptions);
  const { ref: timerRef, inView: timerInView } = useInView(observerOptions);

  useEffect(() => {
    if (isManualScrolling) return;

    if (timerInView) {
      setActiveSection('temple-timer');
    } else if (backgroundRemoverInView) {
      setActiveSection('background-remover-api');
    }
  }, [backgroundRemoverInView, timerInView, isManualScrolling]);

  const handleNavClick = (event: React.MouseEvent<HTMLAnchorElement>, targetId: string) => {
    event.preventDefault();
    setIsManualScrolling(true);
    setActiveSection(targetId); // Update immediately on click
    
    const element = document.getElementById(targetId);
    element?.scrollIntoView({
      behavior: 'smooth',
    });

    // Re-enable observer updates after scroll animation finishes (approx 1s)
    setTimeout(() => {
        setIsManualScrolling(false);
    }, 1000);
  };

  const jsSyncCode = isHebrew
    ? `const imageFile = document.querySelector('input[type="file"]').files[0];
const formData = new FormData();
formData.append('file', imageFile);
formData.append('mode', 'fast'); // או 'pro' (ל-'pro' מומלץ להשתמש במסלול האסינכרוני)

const response = await fetch('${BACKEND_API_URL}', {
  method: 'POST',
  body: formData,
});

if (!response.ok) {
  const err = await response.json().catch(() => ({}));
  throw new Error(err.error || \`Server error: \${response.status}\`);
}

const imageBlob = await response.blob();
const imageUrl = URL.createObjectURL(imageBlob);
const img = document.createElement('img');
img.src = imageUrl;
document.body.appendChild(img);`
    : `const imageFile = document.querySelector('input[type="file"]').files[0];
const formData = new FormData();
formData.append('file', imageFile);
formData.append('mode', 'fast'); // or 'pro' (use the async flow for 'pro')

const response = await fetch('${BACKEND_API_URL}', {
  method: 'POST',
  body: formData,
});

if (!response.ok) {
  const err = await response.json().catch(() => ({}));
  throw new Error(err.error || \`Server error: \${response.status}\`);
}

const imageBlob = await response.blob();
const imageUrl = URL.createObjectURL(imageBlob);
const img = document.createElement('img');
img.src = imageUrl;
document.body.appendChild(img);`;

  const jsAsyncCode = isHebrew
    ? `const imageFile = document.querySelector('input[type="file"]').files[0];
const formData = new FormData();
formData.append('file', imageFile);
formData.append('mode', 'pro');

// 1. שליחת המשימה
const createRes = await fetch('${BACKEND_ASYNC_API_URL}', {
  method: 'POST',
  body: formData,
});
if (!createRes.ok) throw new Error('Failed to create job');
const { job_id } = await createRes.json();

// 2. בדיקת סטטוס כל 2 שניות
while (true) {
  await new Promise((r) => setTimeout(r, 2000));
  const statusRes = await fetch(\`${BACKEND_BASE_URL}/api/jobs/\${job_id}\`);
  const data = await statusRes.json();

  if (data.status === 'done') break;
  if (data.status === 'error') throw new Error(data.error || 'Processing failed');
}

// 3. הורדת קובץ ה-PNG המוכן
const resultRes = await fetch(\`${BACKEND_BASE_URL}/api/jobs/\${job_id}/result\`);
const imageBlob = await resultRes.blob();
const imageUrl = URL.createObjectURL(imageBlob);`
    : `const imageFile = document.querySelector('input[type="file"]').files[0];
const formData = new FormData();
formData.append('file', imageFile);
formData.append('mode', 'pro');

// 1. Create job
const createRes = await fetch('${BACKEND_ASYNC_API_URL}', {
  method: 'POST',
  body: formData,
});
if (!createRes.ok) throw new Error('Failed to create job');
const { job_id } = await createRes.json();

// 2. Poll status every 2 seconds
while (true) {
  await new Promise((r) => setTimeout(r, 2000));
  const statusRes = await fetch(\`${BACKEND_BASE_URL}/api/jobs/\${job_id}\`);
  const data = await statusRes.json();

  if (data.status === 'done') break;
  if (data.status === 'error') throw new Error(data.error || 'Processing failed');
}

// 3. Download the finished PNG file
const resultRes = await fetch(\`${BACKEND_BASE_URL}/api/jobs/\${job_id}/result\`);
const imageBlob = await resultRes.blob();
const imageUrl = URL.createObjectURL(imageBlob);`;

  const curlCode = `curl -X POST \\
  -F "file=@/path/to/your/image.jpg" \\
  -F "mode=fast" \\
  ${BACKEND_API_URL} \\
  --output processed_image.png`;

  const curlAsyncCode = isHebrew
    ? `# 1. יצירת משימה (מחזיר job_id)
curl -X POST \\
  -F "file=@/path/to/your/image.jpg" \\
  -F "mode=pro" \\
  ${BACKEND_ASYNC_API_URL}

# 2. בדיקת סטטוס עד שמתקבל "status": "done"
curl ${BACKEND_BASE_URL}/api/jobs/<JOB_ID>

# 3. הורדת התמונה המוכנה
curl ${BACKEND_BASE_URL}/api/jobs/<JOB_ID>/result \\
  --output processed_image.png`
    : `# 1. Create job (returns job_id)
curl -X POST \\
  -F "file=@/path/to/your/image.jpg" \\
  -F "mode=pro" \\
  ${BACKEND_ASYNC_API_URL}

# 2. Poll status until "status": "done"
curl ${BACKEND_BASE_URL}/api/jobs/<JOB_ID>

# 3. Download the finished image
curl ${BACKEND_BASE_URL}/api/jobs/<JOB_ID>/result \\
  --output processed_image.png`;
  
  const autoEmbedScriptCode = `<script>
    (function() {
        // --- הגדרות ---
        const hebrewUrl = 'https://lotzi-tosafix.github.io/bezachrenu_es_zion/timer-he.html';
        const englishUrl = 'https://lotzi-tosafix.github.io/bezachrenu_es_zion/timer-en.html';
        const containerId = 'temple-timer-container';
        
        // --- לוגיקת זיהוי שפה ויצירת האייפרם ---
        const userLang = navigator.language || navigator.userLanguage; 
        const isHebrew = userLang.toLowerCase().startsWith('he');
        
        const iframeUrl = isHebrew ? hebrewUrl : englishUrl;
        const title = isHebrew ? 'טיימר חורבן בית המקדש' : 'Beit HaMikdash Destruction Timer';
        
        const iframe = document.createElement('iframe');
        iframe.setAttribute('src', iframeUrl);
        iframe.setAttribute('width', '330');
        iframe.setAttribute('height', '215');
        iframe.setAttribute('title', title);
        iframe.style.border = 'none';
        iframe.style.overflow = 'hidden';
        
        const container = document.getElementById(containerId);
        if (container) {
            container.appendChild(iframe);
        } else {
            console.error('Temple Timer container with ID "' + containerId + '" was not found.');
        }
    })();
</script>`;
  
  const heIframeCode = `<iframe 
  src="https://lotzi-tosafix.github.io/bezachrenu_es_zion/timer-he.html" 
  width="330" 
  height="215" 
  style="border:none; overflow:hidden;" 
  title="טיימר חורבן בית המקדש">
</iframe>`;

  const enIframeCode = `<iframe 
  src="https://lotzi-tosafix.github.io/bezachrenu_es_zion/timer-en.html" 
  width="330" 
  height="215" 
  style="border:none; overflow:hidden;" 
  title="Beit HaMikdash Destruction Timer">
</iframe>`;

  // Structured strings for copy buttons
  const bodyText = `file (${t.fieldRequired}): ${t.fieldDesc}\nmode (${t.fieldOptional}): ${t.modeFieldDesc}\n  - "fast": ${t.modeFastDesc}\n  - "pro": ${t.modeProDesc}\n${t.supportedFormats}: ${t.supportedFormatsValue}\n${t.fileSizeLimit}: ${t.fileSizeLimitValue}\n${t.serverProcessingLabel}: ${t.serverProcessingValue}`;
  const successText = `${t.statusCode}: 200 OK\n${t.contentType}: image/png\n${t.responseBody}: ${t.responseBodyDesc}\n${t.responseHeaders}: ${t.responseHeadersDesc}`;
  const errorText = `400 Bad Request: ${t.error400}\n404 Not Found: ${t.error404}\n409 Conflict: ${t.error409}\n413 Payload Too Large: ${t.error413}\n500 Internal Server Error: ${t.error500}`;

  // Full Documentation Strings
  const backgroundRemoverFullDoc = `${t.backgroundRemoverApiTitle}
${t.backgroundRemoverApiDesc}

${t.overviewTitle}:
${t.baseUrl}: ${BACKEND_BASE_URL}
${t.fileSizeLimit}: ${t.fileSizeLimitValue}
${t.supportedFormats}: ${t.supportedFormatsValue}
${t.serverProcessingLabel}: ${t.serverProcessingValue}
${t.infraNoteTitle}: ${t.infraNoteDesc}

${t.syncMethodTitle}:
POST ${BACKEND_API_URL} -> 200 OK (image/png, X-Model-Used, X-Processing-Time)
${t.syncProWarning}

${t.asyncMethodTitle}:
1. POST ${BACKEND_ASYNC_API_URL} -> 202 Accepted { "job_id": "...", "status": "queued" }
2. GET ${BACKEND_BASE_URL}/api/jobs/<job_id> -> 200 OK { "job_id": "...", "status": "queued" | "processing" | "done" | "error" }
3. GET ${BACKEND_BASE_URL}/api/jobs/<job_id>/result -> 200 OK (image/png, X-Model-Used, X-Processing-Time)
${t.asyncRetentionNote}

${t.healthCheckTitle}:
GET ${BACKEND_BASE_URL}/ -> 200 OK { "status": "ok", "active_mode": "...", "available_modes": ["fast", "pro"] }

${t.body}:
${bodyText}

${t.successResponse}:
${successText}

${t.errorResponse}:
${errorText}`;

  const timerFullDoc = `${t.templeTimerTitle}
${t.templeTimerDesc}

${t.embedCode}
${t.embedInstructions}

${t.embedAutoTitle}
${t.embedAutoStep1}
<div id="temple-timer-container"></div>

${t.embedAutoStep2}
${autoEmbedScriptCode}

${t.embedManualTitle}
${t.embedManualDesc}

${t.embedManualHe}
${heIframeCode}

${t.embedManualEn}
${enIframeCode}`;

  return (
    <main className="flex-1">
      <div className="py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="text-center mb-10"
            >
              <h1 className="text-4xl md:text-5xl font-bold text-text-dark dark:text-text-light mb-4 font-rubik">
                <span className="bg-gradient-to-r from-green-400 to-blue-500 bg-clip-text text-transparent">{t.developers}</span>
              </h1>
              <div className="max-w-2xl mx-auto glass-card p-4 rounded-2xl border border-white/40 shadow-sm">
                  <p className="text-base md:text-lg text-text-dark/70 dark:text-text-light/70 leading-relaxed font-light">{t.devIntro}</p>
              </div>
          </motion.div>
          
          <div className="flex flex-col md:flex-row gap-8 items-start relative">
            {/* Sidebar Navigation */}
            <aside className="hidden md:block w-64 lg:w-[300px] flex-shrink-0 sticky top-28 z-30 self-start transition-all duration-300 ease-in-out space-y-6">
              <div className="glass-card p-3 rounded-2xl border border-white/30 dark:border-white/10 shadow-xl backdrop-blur-xl bg-white/60 dark:bg-gray-900/60">
                <h3 className="text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 mb-3 px-3">{t.menu}</h3>
                <div className="space-y-1">
                  {navItems.map(item => {
                    const Icon = item.icon;
                    const isActive = activeSection === item.id;
                    return (
                      <a
                        key={item.id}
                        href={`#${item.id}`}
                        onClick={(e) => handleNavClick(e, item.id)}
                        className={`flex items-center gap-3 p-2.5 rounded-xl text-xs font-bold transition-all duration-300 group ${
                          isActive
                            ? 'bg-gradient-to-r from-primary/20 to-secondary/20 text-primary shadow-sm border border-primary/20 translate-x-1 rtl:-translate-x-1'
                            : 'text-text-dark/70 dark:text-text-light/70 hover:bg-white/40 dark:hover:bg-white/10 hover:text-text-dark dark:hover:text-white'
                        }`}
                      >
                        <Icon size={16} className={`transition-colors ${isActive ? 'text-primary' : 'text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300'}`} />
                        <span>{t[item.titleKey as keyof typeof t] as string}</span>
                        {isActive && (
                            <motion.div 
                                layoutId="activeDot"
                                className="w-1.5 h-1.5 rounded-full bg-primary ms-auto"
                            />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>

              <div className="hidden lg:block">
                <AdSlot variant="story" accentColor="#059669" />
              </div>
            </aside>

            {/* Main Content */}
            <div className="flex-grow min-w-0 space-y-12">
              <motion.section
                ref={backgroundRemoverRef}
                id="background-remover-api"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.2 }}
                className="glass-card rounded-3xl p-6 md:p-10 border border-white/40 dark:border-white/10"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-5 mb-6">
                  <div className="flex items-center gap-5 flex-grow">
                    <div className="w-14 h-14 bg-gradient-to-br from-secondary to-accent rounded-2xl flex items-center justify-center shadow-lg flex-shrink-0">
                      <Scissors className="w-7 h-7 text-white" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-bold text-text-dark dark:text-text-light">{t.backgroundRemoverApiTitle}</h2>
                      <p className="text-base text-text-dark/70 dark:text-text-light/70 font-light">{t.backgroundRemoverApiDesc}</p>
                    </div>
                  </div>
                  <CopyAction text={backgroundRemoverFullDoc} className="self-start sm:self-center bg-primary/10 text-primary hover:bg-primary/20 p-2.5" size={18} />
                </div>

                <div className="space-y-8">
                  {/* 1. Overview & Limits */}
                  <div className="space-y-4">
                    <h3 className="text-lg font-bold text-text-dark dark:text-text-light flex items-center gap-2">
                      <Server size={20} className="text-primary" /> {t.overviewTitle}
                    </h3>

                    <div className="relative flex items-center gap-2 bg-white/50 dark:bg-black/30 p-2 ps-3 pe-2 rounded-xl border border-white/20">
                      <span className="text-xs font-bold text-text-dark/70 dark:text-text-light/70 shrink-0">{t.baseUrl}:</span>
                      <code dir="ltr" className="text-xs text-accent dark:text-primary break-all font-mono text-left flex-1">
                        {BACKEND_BASE_URL}
                      </code>
                      <CopyAction text={BACKEND_BASE_URL} size={14} className="shrink-0" />
                    </div>

                    <ul className="bg-white/40 dark:bg-black/20 p-4 rounded-2xl space-y-2.5 border border-white/20 text-sm">
                      <li className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                        <span className="font-bold shrink-0">{t.fileSizeLimit}:</span>
                        <span className="font-semibold text-text-dark dark:text-text-light">{t.fileSizeLimitValue}</span>
                      </li>
                      <li className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                        <span className="font-bold shrink-0">{t.supportedFormats}:</span>
                        <span className="text-text-dark/80 dark:text-text-light/80">{t.supportedFormatsValue}</span>
                      </li>
                      <li className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-2">
                        <span className="font-bold shrink-0">{t.serverProcessingLabel}:</span>
                        <span className="text-text-dark/80 dark:text-text-light/80">{t.serverProcessingValue}</span>
                      </li>
                      <li className="pt-2 border-t border-black/5 dark:border-white/10 space-y-1.5">
                        <div className="font-bold text-text-dark dark:text-text-light">{t.qualityModesTitle}:</div>
                        <ul className="space-y-1.5 text-xs text-text-dark/85 dark:text-text-light/85 ps-3">
                          <li className="flex flex-wrap items-baseline gap-1.5">
                            <code dir="ltr" className="bg-white/70 dark:bg-white/10 px-1.5 py-0.5 rounded font-mono font-bold">"fast"</code>
                            <span>— {t.modeFastDesc}</span>
                          </li>
                          <li className="flex flex-wrap items-baseline gap-1.5">
                            <code dir="ltr" className="bg-white/70 dark:bg-white/10 px-1.5 py-0.5 rounded font-mono font-bold">"pro"</code>
                            <span>— {t.modeProDesc}</span>
                          </li>
                        </ul>
                      </li>
                    </ul>

                    <div className="bg-blue-50/70 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/40 rounded-2xl p-4 flex items-start gap-3 text-xs sm:text-sm text-blue-900 dark:text-blue-200">
                      <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">{t.infraNoteTitle}: </span>
                        <span>{t.infraNoteDesc}</span>
                      </div>
                    </div>
                  </div>

                  {/* 2A. Method 1: Synchronous API */}
                  <div className="bg-white/40 dark:bg-black/20 p-5 rounded-2xl border border-white/30 dark:border-white/10 space-y-4">
                    <h3 className="text-lg font-bold text-text-dark dark:text-text-light">{t.syncMethodTitle}</h3>

                    <div dir="ltr" className="flex items-center gap-2 bg-white/70 dark:bg-black/40 p-2 px-3 rounded-xl border border-white/20">
                      <span className="inline-block px-2 py-0.5 text-[11px] font-bold text-green-800 bg-green-200 dark:bg-green-900/50 dark:text-green-300 rounded-md shrink-0">POST</span>
                      <code className="text-xs text-accent dark:text-primary break-all font-mono flex-1 text-left">
                        {BACKEND_API_URL}
                      </code>
                      <CopyAction text={BACKEND_API_URL} size={14} className="shrink-0" />
                    </div>

                    <div className="space-y-2 text-sm">
                      <div className="text-xs font-mono text-text-dark/70 dark:text-text-light/70" dir="ltr">
                        Content-Type: multipart/form-data
                      </div>
                      <div className="overflow-x-auto rounded-xl border border-black/5 dark:border-white/10">
                        <table dir="ltr" className="w-full text-xs text-left bg-white/60 dark:bg-black/25">
                          <thead className="bg-black/5 dark:bg-white/5 text-text-dark dark:text-text-light">
                            <tr>
                              <th className="px-3 py-2 font-bold">Field</th>
                              <th className="px-3 py-2 font-bold">Required</th>
                              <th className={`px-3 py-2 font-bold ${isHebrew ? 'text-right' : 'text-left'}`}>{isHebrew ? 'תיאור' : 'Description'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/5 dark:divide-white/10 text-text-dark/85 dark:text-text-light/85">
                            <tr>
                              <td className="px-3 py-2 font-mono font-bold whitespace-nowrap">file</td>
                              <td className="px-3 py-2 whitespace-nowrap">{t.fieldRequired}</td>
                              <td className={`px-3 py-2 ${isHebrew ? 'text-right' : 'text-left'}`} dir={isHebrew ? 'rtl' : 'ltr'}>{t.fieldDesc}</td>
                            </tr>
                            <tr>
                              <td className="px-3 py-2 font-mono font-bold whitespace-nowrap">mode</td>
                              <td className="px-3 py-2 whitespace-nowrap">{t.fieldOptional}</td>
                              <td className={`px-3 py-2 ${isHebrew ? 'text-right' : 'text-left'}`} dir={isHebrew ? 'rtl' : 'ltr'}>{t.modeFieldDesc}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="bg-amber-50/90 dark:bg-amber-900/25 border border-amber-300/70 dark:border-amber-700/50 rounded-xl p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>{t.syncProWarning}</span>
                    </div>

                    <div className="text-xs sm:text-sm bg-white/50 dark:bg-black/25 p-3.5 rounded-xl border border-white/20 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{t.statusCode}:</span>
                        <code dir="ltr" className="text-xs bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-300 px-1.5 py-0.5 rounded font-mono font-bold">200 OK</code>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{t.contentType}:</span>
                        <code dir="ltr" className="text-xs bg-black/5 dark:bg-white/10 px-1.5 py-0.5 rounded font-mono">image/png</code>
                        <span className="text-text-dark/80 dark:text-text-light/80">— {t.responseBodyDesc}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{t.responseHeaders}:</span>
                        <code dir="ltr" className="text-xs bg-black/5 dark:bg-white/10 px-1.5 py-0.5 rounded font-mono">X-Model-Used</code>
                        <code dir="ltr" className="text-xs bg-black/5 dark:bg-white/10 px-1.5 py-0.5 rounded font-mono">X-Processing-Time</code>
                      </div>
                    </div>
                  </div>

                  {/* 2B. Method 2: Asynchronous API (Job + Polling) */}
                  <div className="bg-primary/5 dark:bg-primary/10 p-5 rounded-2xl border border-primary/20 space-y-4">
                    <h3 className="text-lg font-bold text-text-dark dark:text-text-light">{t.asyncMethodTitle}</h3>

                    <div className="space-y-3 text-sm">
                      {/* Step 1 */}
                      <div className="bg-white/60 dark:bg-black/25 p-4 rounded-xl border border-white/30 dark:border-white/10 space-y-2">
                        <div className="font-bold text-text-dark dark:text-text-light">{t.asyncStep1Title}</div>
                        <div dir="ltr" className="flex items-center gap-2 bg-white/70 dark:bg-black/40 p-2 px-3 rounded-lg">
                          <span className="inline-block px-2 py-0.5 text-[11px] font-bold text-green-800 bg-green-200 dark:bg-green-900/50 dark:text-green-300 rounded-md shrink-0">POST</span>
                          <code className="text-xs text-accent dark:text-primary break-all font-mono flex-1 text-left">
                            {BACKEND_ASYNC_API_URL}
                          </code>
                          <CopyAction text={BACKEND_ASYNC_API_URL} size={14} className="shrink-0" />
                        </div>
                        <p className="text-xs text-text-dark/80 dark:text-text-light/80">{t.asyncStep1Desc}</p>
                        <code dir="ltr" className="block text-xs bg-black/5 dark:bg-white/5 p-2.5 rounded-lg font-mono text-text-dark dark:text-text-light text-left overflow-x-auto">
                          {`{ "job_id": "...", "status": "queued" }`}
                        </code>
                      </div>

                      {/* Step 2 */}
                      <div className="bg-white/60 dark:bg-black/25 p-4 rounded-xl border border-white/30 dark:border-white/10 space-y-2">
                        <div className="font-bold text-text-dark dark:text-text-light">{t.asyncStep2Title}</div>
                        <div dir="ltr" className="flex items-center gap-2 bg-white/70 dark:bg-black/40 p-2 px-3 rounded-lg">
                          <span className="inline-block px-2 py-0.5 text-[11px] font-bold text-blue-800 bg-blue-200 dark:bg-blue-900/50 dark:text-blue-300 rounded-md shrink-0">GET</span>
                          <code className="text-xs text-accent dark:text-primary break-all font-mono flex-1 text-left">
                            {`${BACKEND_BASE_URL}/api/jobs/<job_id>`}
                          </code>
                          <CopyAction text={`${BACKEND_BASE_URL}/api/jobs/<job_id>`} size={14} className="shrink-0" />
                        </div>
                        <p className="text-xs text-text-dark/80 dark:text-text-light/80">{t.asyncStep2Desc}</p>
                        <div className="space-y-1.5 text-xs">
                          <div>
                            <div className="font-semibold text-text-dark/80 dark:text-text-light/80 mb-0.5">{t.statusQueuedLabel}:</div>
                            <code dir="ltr" className="block bg-black/5 dark:bg-white/5 p-2 rounded-lg font-mono text-text-dark dark:text-text-light text-left overflow-x-auto">
                              {`{ "job_id": "...", "status": "queued" | "processing" }`}
                            </code>
                          </div>
                          <div>
                            <div className="font-semibold text-text-dark/80 dark:text-text-light/80 mb-0.5">{t.statusDoneLabel}:</div>
                            <code dir="ltr" className="block bg-black/5 dark:bg-white/5 p-2 rounded-lg font-mono text-text-dark dark:text-text-light text-left overflow-x-auto">
                              {`{ "job_id": "...", "status": "done", "model_used": "...", "processing_time": "..." }`}
                            </code>
                          </div>
                          <div>
                            <div className="font-semibold text-text-dark/80 dark:text-text-light/80 mb-0.5">{t.statusErrorLabel}:</div>
                            <code dir="ltr" className="block bg-black/5 dark:bg-white/5 p-2 rounded-lg font-mono text-text-dark dark:text-text-light text-left overflow-x-auto">
                              {`{ "job_id": "...", "status": "error", "error": "..." }`}
                            </code>
                          </div>
                        </div>
                      </div>

                      {/* Step 3 */}
                      <div className="bg-white/60 dark:bg-black/25 p-4 rounded-xl border border-white/30 dark:border-white/10 space-y-2">
                        <div className="font-bold text-text-dark dark:text-text-light">{t.asyncStep3Title}</div>
                        <div dir="ltr" className="flex items-center gap-2 bg-white/70 dark:bg-black/40 p-2 px-3 rounded-lg">
                          <span className="inline-block px-2 py-0.5 text-[11px] font-bold text-blue-800 bg-blue-200 dark:bg-blue-900/50 dark:text-blue-300 rounded-md shrink-0">GET</span>
                          <code className="text-xs text-accent dark:text-primary break-all font-mono flex-1 text-left">
                            {`${BACKEND_BASE_URL}/api/jobs/<job_id>/result`}
                          </code>
                          <CopyAction text={`${BACKEND_BASE_URL}/api/jobs/<job_id>/result`} size={14} className="shrink-0" />
                        </div>
                        <p className="text-xs text-text-dark/80 dark:text-text-light/80">{t.asyncStep3Desc}</p>
                        <p className="text-xs text-text-dark/65 dark:text-text-light/65 italic">{t.asyncRetentionNote}</p>
                      </div>
                    </div>
                  </div>

                  {/* 2C. Health Check / Wake-up */}
                  <div className="space-y-3">
                    <h3 className="text-lg font-bold text-text-dark dark:text-text-light flex items-center gap-2">
                      <Activity size={20} className="text-primary" /> {t.healthCheckTitle}
                    </h3>
                    <div dir="ltr" className="flex items-center gap-2 bg-white/50 dark:bg-black/30 p-2 px-3 rounded-xl border border-white/20">
                      <span className="inline-block px-2 py-0.5 text-[11px] font-bold text-blue-800 bg-blue-200 dark:bg-blue-900/50 dark:text-blue-300 rounded-md shrink-0">GET</span>
                      <code className="text-xs text-accent dark:text-primary break-all font-mono flex-1 text-left">
                        {`${BACKEND_BASE_URL}/`}
                      </code>
                      <CopyAction text={`${BACKEND_BASE_URL}/`} size={14} className="shrink-0" />
                    </div>
                    <p className="text-xs text-text-dark/75 dark:text-text-light/75">{t.healthCheckDesc}</p>
                    <code dir="ltr" className="block text-xs bg-white/50 dark:bg-black/25 p-3 rounded-xl border border-white/20 font-mono text-text-dark dark:text-text-light text-left overflow-x-auto">
                      {`{ "status": "ok", "active_mode": "...", "available_modes": ["fast", "pro"] }`}
                    </code>
                  </div>

                  {/* 3. Error Responses */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <h3 className="text-lg font-bold text-text-dark dark:text-text-light flex items-center gap-2">
                        <FileJson size={20} className="text-primary" /> {t.errorResponse}
                      </h3>
                    </div>
                    <p className="text-sm text-text-dark/80 dark:text-text-light/80 mb-3 font-light">
                      {t.errorResponseDesc} <code dir="ltr" className="text-xs bg-black/5 dark:bg-white/10 px-2 py-0.5 rounded font-mono">{`{ "error": "..." }`}</code>
                    </p>
                    <ul className="bg-red-50/50 dark:bg-red-900/10 p-4 rounded-2xl space-y-2.5 border border-red-200 dark:border-red-800/30 text-red-800 dark:text-red-200 text-sm">
                      <li className="flex flex-wrap items-start gap-2"><code dir="ltr" className="text-xs bg-red-100 dark:bg-red-900/40 px-2 py-0.5 rounded font-mono font-bold shrink-0">400 Bad Request</code> <span>{t.error400}</span></li>
                      <li className="flex flex-wrap items-start gap-2"><code dir="ltr" className="text-xs bg-red-100 dark:bg-red-900/40 px-2 py-0.5 rounded font-mono font-bold shrink-0">404 Not Found</code> <span>{t.error404}</span></li>
                      <li className="flex flex-wrap items-start gap-2"><code dir="ltr" className="text-xs bg-red-100 dark:bg-red-900/40 px-2 py-0.5 rounded font-mono font-bold shrink-0">409 Conflict</code> <span>{t.error409}</span></li>
                      <li className="flex flex-wrap items-start gap-2"><code dir="ltr" className="text-xs bg-red-100 dark:bg-red-900/40 px-2 py-0.5 rounded font-mono font-bold shrink-0">413 Payload Too Large</code> <span>{t.error413}</span></li>
                      <li className="flex flex-wrap items-start gap-2"><code dir="ltr" className="text-xs bg-red-100 dark:bg-red-900/40 px-2 py-0.5 rounded font-mono font-bold shrink-0">500 Internal Server Error</code> <span>{t.error500}</span></li>
                    </ul>
                  </div>

                  {/* 4. Code Examples */}
                  <div>
                    <h3 className="text-lg font-bold mb-3 text-text-dark dark:text-text-light flex items-center gap-2"><Code2 size={20} className="text-primary" />{t.codeExamples}</h3>

                    <h4 className="text-sm font-bold mt-4 mb-2 text-text-dark dark:text-text-light">{t.jsSyncExample}</h4>
                    <CodeBlock code={jsSyncCode} language="javascript" />

                    <h4 className="text-sm font-bold mt-6 mb-2 text-text-dark dark:text-text-light">{t.jsAsyncExample}</h4>
                    <CodeBlock code={jsAsyncCode} language="javascript" />

                    <h4 className="text-sm font-bold mt-6 mb-2 text-text-dark dark:text-text-light">{t.curlExample}</h4>
                    <CodeBlock code={curlCode} language="bash" />

                    <h4 className="text-sm font-bold mt-6 mb-2 text-text-dark dark:text-text-light">{t.curlAsyncExample}</h4>
                    <CodeBlock code={curlAsyncCode} language="bash" />
                  </div>
                </div>
              </motion.section>

              <motion.section
                ref={timerRef}
                id="temple-timer"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.4 }}
                className="glass-card rounded-3xl p-6 md:p-10 border border-white/40 dark:border-white/10"
              >
                 <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 mb-6">
                    <div className="flex items-center gap-5 flex-grow">
                      <div className="w-14 h-14 bg-gradient-to-r from-amber-500 to-red-600 rounded-2xl flex items-center justify-center shadow-lg flex-shrink-0">
                        <Timer className="w-7 h-7 text-white" />
                      </div>
                      <div>
                        <h2 className="text-2xl font-bold text-text-dark dark:text-text-light">{t.templeTimerTitle}</h2>
                        <p className="text-base text-text-dark/70 dark:text-text-light/70 font-light">{t.templeTimerDesc}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 self-start sm:self-center">
                        <CopyAction text={timerFullDoc} className="bg-primary/10 text-primary hover:bg-primary/20 p-2.5" size={18} />
                        <a 
                        href="https://github.com/Lotzi-tosafix/bezachrenu_es_zion" 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-600 hover:bg-white/50 dark:hover:bg-white/10 transition-all font-bold text-xs text-text-dark dark:text-text-light"
                        >
                        <Github size={16} />
                        {t.viewOnGitHub}
                        </a>
                    </div>
                  </div>


                <div className="space-y-8">
                  <div>
                    <h3 className="text-lg font-bold mb-4 text-text-dark dark:text-text-light">{t.livePreview}</h3>
                    <div className="flex flex-col sm:flex-row flex-wrap justify-center items-center gap-6 mt-2 bg-white/40 dark:bg-black/20 p-6 rounded-2xl border border-white/20">
                      <div className="text-center">
                        <h4 className="text-xs font-bold mb-3 text-text-dark/80 dark:text-text-light/80">{t.embedManualHe}</h4>
                        <div className="rounded-xl overflow-hidden shadow-xl border border-white/20 scale-90 sm:scale-100">
                            <iframe
                            src="https://lotzi-tosafix.github.io/bezachrenu_es_zion/timer-he.html"
                            width="330"
                            height="215"
                            style={{ border: 'none', overflow: 'hidden' }}
                            title="טיימר חורבן בית המקדש"
                            ></iframe>
                        </div>
                      </div>
                      <div className="text-center">
                        <h4 className="text-xs font-bold mb-3 text-text-dark/80 dark:text-text-light/80">{t.embedManualEn}</h4>
                         <div className="rounded-xl overflow-hidden shadow-xl border border-white/20 scale-90 sm:scale-100">
                            <iframe
                            src="https://lotzi-tosafix.github.io/bezachrenu_es_zion/timer-en.html"
                            width="330"
                            height="215"
                            style={{ border: 'none', overflow: 'hidden' }}
                            title="Beit HaMikdash Destruction Timer"
                            ></iframe>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold mb-3 text-text-dark dark:text-text-light flex items-center gap-2"><Code2 size={20} className="text-primary" /> {t.embedCode}</h3>
                    <p className="text-sm text-text-dark/80 dark:text-text-light/80 mb-4 font-light">{t.embedInstructions}</p>
                    
                    <h4 className="text-sm font-bold mt-4 mb-2 text-text-dark dark:text-text-light">{t.embedAutoTitle}</h4>
                    <p className="text-xs text-text-dark/80 dark:text-text-light/80 mb-2">{t.embedAutoStep1}</p>
                    <CodeBlock code={`<div id="temple-timer-container"></div>`} language="html" />
                    <p className="text-xs text-text-dark/80 dark:text-text-light/80 mt-4 mb-2">{t.embedAutoStep2}</p>
                    <CodeBlock code={autoEmbedScriptCode} language="html" />
                    
                    <h4 className="text-sm font-bold mt-6 mb-2 text-text-dark dark:text-text-light">{t.embedManualTitle}</h4>
                    <p className="text-xs text-text-dark/80 dark:text-text-light/80 mb-2">{t.embedManualDesc}</p>
                    <h5 className="text-xs font-medium mt-4 mb-1 text-text-dark dark:text-text-light">{t.embedManualHe}</h5>
                    <CodeBlock code={heIframeCode} language="html" />
                    <h5 className="text-xs font-medium mt-4 mb-1 text-text-dark dark:text-text-light">{t.embedManualEn}</h5>
                    <CodeBlock code={enIframeCode} language="html" />
                  </div>

                  <div>
                    <h3 className="text-lg font-bold mb-3 text-text-dark dark:text-text-light flex items-center gap-2"><Wrench size={20} className="text-primary" /> {t.customization}</h3>
                     <p className="text-sm text-text-dark/80 dark:text-text-light/80 p-5 bg-white/40 dark:bg-black/20 rounded-2xl border border-white/20 leading-relaxed">{t.customizationDesc}</p>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold mb-3 text-text-dark dark:text-text-light flex items-center gap-2"><BookUser size={20} className="text-primary" /> {t.credits}</h3>
                     <p className="text-sm text-text-dark/80 dark:text-text-light/80 p-5 bg-white/40 dark:bg-black/20 rounded-2xl border border-white/20 leading-relaxed">
                      {t.creditsDesc_part1}
                      <a href="https://github.com/kdroidFilter/SecondTempleTimerLibrary" target="_blank" rel="noopener noreferrer" className="text-accent font-bold hover:text-accent/80 transition-colors">
                        {t.creditsDesc_link}
                      </a>
                      {t.creditsDesc_part2}
                     </p>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold mb-3 text-text-dark dark:text-text-light flex items-center gap-2"><Shield size={20} className="text-primary" /> {t.license}</h3>
                     <p className="text-sm text-text-dark/80 dark:text-text-light/80 p-5 bg-white/40 dark:bg-black/20 rounded-2xl border border-white/20">{t.licenseDesc}</p>
                  </div>
                </div>
              </motion.section>

              <div className="lg:hidden">
                <AdSlot variant="responsiveBanner" accentColor="#2563EB" />
              </div>
              <div className="hidden lg:block">
                <AdSlot variant="text" accentColor="#2563EB" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
