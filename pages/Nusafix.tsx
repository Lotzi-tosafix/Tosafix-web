
import React, { scale } from 'react';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Scissors, Music, Activity, QrCode, Layers, Image as ImageIcon } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { translations } from '../translations/translations';
import AdSlot from '../components/ads/AdSlot';

const tools = [
  {
    nameKey: 'backgroundRemover',
    descKey: 'backgroundRemoverDescription',
    path: '/nosafix/background-remover',
    icon: Scissors,
    gradient: 'from-secondary to-accent'
  },
  {
    nameKey: 'liveMusic',
    descKey: 'liveMusicDescription',
    path: '/nosafix/live-music',
    icon: Music,
    gradient: 'from-rose-500 to-pink-500'
  },
  {
    nameKey: 'networkChecker',
    descKey: 'networkCheckerDescription',
    path: '/nosafix/network-checker',
    icon: Activity,
    gradient: 'from-blue-500 to-cyan-500'
  },
  {
    nameKey: 'qrGenerator',
    descKey: 'qrGeneratorDescription',
    path: '/nosafix/qr-generator',
    icon: QrCode,
    gradient: 'from-violet-500 to-purple-600'
  },
  {
    nameKey: 'iconGenerator',
    descKey: 'iconGeneratorDescription',
    path: '/nosafix/icon-generator',
    icon: Layers,
    gradient: 'from-sky-500 to-indigo-500'
  },
  {
    nameKey: 'screenshotStudio',
    descKey: 'screenshotStudioDescription',
    path: '/nosafix/screenshot-studio',
    icon: ImageIcon,
    gradient: 'from-cyan-500 to-blue-600'
  }
];

export default function Nosafix() {
  const { language, isHebrew } = useLanguage();
  const t = translations[language];

  const title = language === 'he' ? 'נוספיקס - כלים מבית תוספיקס' : 'Nosafix - Tools by Tosafix';
  const description = language === 'he'
    ? 'כלים מקוונים שימושיים מבית תוספיקס: מסיר רקע, לייב מיוזיק, בודק רשת, מחולל QR, מחולל אייקונים וסטודיו צילומי מסך.'
    : 'Useful online tools by Tosafix: Background Remover, Live Music, Network Checker, QR Generator, Icon Generator, and Screenshot Studio.';

  const containerVariants = {
    hidden: {},
    visible: { transition: { staggerChildren: 0.1 } }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 30 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5 } }
  };

  return (
    <main className="flex-1">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
      </Helmet>
      <div className="py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-10"
          >
            <h1 className="text-4xl md:text-5xl font-bold text-text-dark dark:text-text-light mb-4 font-rubik">
              <span className="bg-gradient-to-r from-secondary to-accent bg-clip-text text-transparent">{t.nosafix}</span>
            </h1>
            <div className="max-w-2xl mx-auto glass-card p-4 rounded-2xl shadow-sm border border-white/40">
                <p className="text-base md:text-lg text-text-dark/70 dark:text-text-light/70 leading-relaxed font-light">{t.nosafixTitle}</p>
            </div>
          </motion.div>

          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.1 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto"
          >
            {tools.map((tool) => {
              const Icon = tool.icon;
              const isBackgroundRemover = tool.nameKey === 'backgroundRemover';
              const isMusic = tool.nameKey === 'liveMusic';
              const isQrGenerator = tool.nameKey === 'qrGenerator';
              const isIconGenerator = tool.nameKey === 'iconGenerator';
              const isScreenshotStudio = tool.nameKey === 'screenshotStudio';
              
              const iconColor = isBackgroundRemover ? 'text-secondary' : isMusic ? 'text-rose-500' : isQrGenerator ? 'text-violet-500' : isIconGenerator ? 'text-sky-500' : isScreenshotStudio ? 'text-cyan-500' : 'text-blue-500';

              return (
                <motion.div key={tool.nameKey} variants={itemVariants} className="flex">
                  <Link to={tool.path} className="flex flex-col w-full rounded-[2rem] glass-card hover:shadow-2xl transition-all duration-500 transform hover:-translate-y-2 overflow-hidden group border border-white/40 dark:border-white/10">
                    <div className="p-8 text-center flex-grow flex flex-col items-center">
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                      <div className={`w-20 h-20 rounded-3xl bg-gradient-to-br ${tool.gradient} mb-6 flex items-center justify-center p-[2px] shadow-lg group-hover:scale-110 transition-transform duration-500`}>
                        <div className="w-full h-full bg-white/90 dark:bg-gray-900/90 rounded-[22px] flex items-center justify-center shadow-inner backdrop-blur-xl">
                          <Icon className={`w-10 h-10 object-contain ${iconColor}`} />
                        </div>
                      </div>
                      <h3 className="font-bold tracking-tight text-2xl text-text-dark dark:text-text-light mb-3 font-rubik">
                        {t[tool.nameKey as keyof typeof t] as string}
                      </h3>
                      <p className="text-sm text-text-dark/70 dark:text-text-light/70 leading-relaxed font-light">
                        {t[tool.descKey as keyof typeof t] as string}
                      </p>
                    </div>
                     <div className="bg-white/40 dark:bg-white/5 py-3 text-center text-xs font-bold text-primary uppercase tracking-widest group-hover:bg-primary group-hover:text-white transition-colors duration-300 backdrop-blur-md">
                         {t.openTool}
                     </div>
                  </Link>
                </motion.div>
              )
            })}
          </motion.div>

          <div className="mt-10 max-w-6xl mx-auto">
            <AdSlot variant="responsiveBanner" accentColor="#8B5CF6" />
          </div>
        </div>
      </div>
    </main>
  );
}
