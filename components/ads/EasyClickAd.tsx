import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  EASY_CLICK_SLOTS,
  EasyClickSlotType,
  getEasyClickScriptUrl,
} from '../../config/adsConfig';
import { useLanguage } from '../../contexts/LanguageContext';
import { commonTranslations } from '../../translations/common';

interface EasyClickAdProps {
  slot: EasyClickSlotType;
  className?: string;
}

const MESSAGE_TYPE = 'tosafix-easyclick-status';

function buildEasyClickSrcDoc(
  scriptUrl: string,
  instanceId: string,
  title: string
): string {
  const safeId = JSON.stringify(instanceId);
  const safeUrl = scriptUrl.replace(/"/g, '&quot;');
  const safeTitle = title.replace(/</g, '&lt;').replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="he">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeTitle}</title>
<base target="_blank" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: transparent;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  #ec-root {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  a {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    text-decoration: none;
  }
  img {
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    display: block;
    border: 0;
  }
  iframe {
    width: 100%;
    height: 100%;
    border: 0;
    display: block;
  }
</style>
</head>
<body>
<div id="ec-root">
  <script id="ec-script" src="${safeUrl}" onerror="window.__ecNotify && window.__ecNotify('empty')"></script>
</div>
<script>
(function () {
  var id = ${safeId};
  var notified = null;
  var scriptFailed = false;

  function notify(status) {
    if (notified === 'ready' || notified === status) return;
    notified = status;
    try {
      window.parent.postMessage({ type: '${MESSAGE_TYPE}', id: id, status: status }, '*');
    } catch (e) {}
  }

  window.__ecNotify = function (status) {
    if (status === 'empty') scriptFailed = true;
    notify(status);
  };

  function hasRenderableNode() {
    var root = document.getElementById('ec-root');
    if (root) {
      var imgs = root.getElementsByTagName('img');
      if (imgs.length > 0) {
        var img = imgs[0];
        if (img.complete) {
          return img.naturalWidth > 0 ? 'ready' : 'empty';
        }
        img.addEventListener('load', function () { notify('ready'); });
        img.addEventListener('error', function () { notify('empty'); });
        return 'pending';
      }
      if (root.querySelector('iframe, ins, svg, video, canvas')) return 'ready';
      var anchors = root.getElementsByTagName('a');
      if (anchors.length > 0 && (anchors[0].textContent || '').trim().length > 0) return 'ready';
      if ((root.textContent || '').trim().length > 0) return 'ready';
    }

    var bodyChildren = document.body.children;
    for (var i = 0; i < bodyChildren.length; i++) {
      var el = bodyChildren[i];
      if (el.id === 'ec-root') continue;
      var tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK') continue;
      if (tag === 'IMG') {
        if (el.complete) return el.naturalWidth > 0 ? 'ready' : 'empty';
        el.addEventListener('load', function () { notify('ready'); });
        el.addEventListener('error', function () { notify('empty'); });
        return 'pending';
      }
      return 'ready';
    }
    return 'none';
  }

  function evaluate() {
    var state = hasRenderableNode();
    if (state === 'ready') {
      notify('ready');
    } else if (state === 'empty' && scriptFailed) {
      notify('empty');
    }
  }

  var observer = new MutationObserver(evaluate);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });

  window.addEventListener('load', function () {
    evaluate();
    setTimeout(function () {
      var state = hasRenderableNode();
      if (state === 'ready') notify('ready');
      else if (state !== 'pending') notify('empty');
    }, 6000);
  });

  evaluate();
})();
</script>
</body>
</html>`;
}

export const EasyClickAd: React.FC<EasyClickAdProps> = ({
  slot,
  className = '',
}) => {
  const { language } = useLanguage();
  const t = commonTranslations[language as keyof typeof commonTranslations];
  const config = EASY_CLICK_SLOTS[slot];
  const scriptUrl = getEasyClickScriptUrl(slot);
  const instanceId = useId();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'empty'>('loading');

  const srcDoc = useMemo(
    () => buildEasyClickSrcDoc(scriptUrl, instanceId, t.adLabel),
    [scriptUrl, instanceId, t.adLabel]
  );

  useEffect(() => {
    setStatus('loading');

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (!data || data.type !== MESSAGE_TYPE || data.id !== instanceId) return;

      if (data.status === 'ready') {
        setStatus('ready');
      } else if (data.status === 'empty') {
        setStatus('empty');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [instanceId, slot]);

  useEffect(() => {
    if (status !== 'loading') return;
    const timer = window.setTimeout(() => {
      setStatus((prev) => (prev === 'loading' ? 'empty' : prev));
    }, 8500);
    return () => window.clearTimeout(timer);
  }, [status, slot]);

  if (status === 'empty') {
    return null;
  }

  return (
    <aside
      aria-label={t.adLabel}
      className={`w-full ${config.maxWidthClass} mx-auto transition-opacity duration-300 ${
        status === 'ready' ? 'opacity-100' : 'opacity-80'
      } ${className}`}
    >
      <div className="glass-card rounded-2xl sm:rounded-3xl p-2.5 sm:p-3 border border-white/40 dark:border-white/10 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between mb-1.5 px-1">
          <span className="text-[11px] font-medium text-text-dark/50 dark:text-text-light/50">
            {t.adLabel}
          </span>
        </div>
        <div
          className={`relative w-full ${config.aspectClass} overflow-hidden rounded-xl sm:rounded-2xl`}
        >
          <iframe
            ref={iframeRef}
            srcDoc={srcDoc}
            title={t.adLabel}
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="strict-origin-when-cross-origin"
            scrolling="no"
            className="w-full h-full border-0 bg-transparent block"
          />
        </div>
      </div>
    </aside>
  );
};

export default EasyClickAd;
