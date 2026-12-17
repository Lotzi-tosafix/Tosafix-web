import { CLIKORA_EMBED_URL } from '../../config/clikoraConfig';

let debounceTimer: number | null = null;
let loadFailed = false;
const failureListeners = new Set<() => void>();

export function onClikoraLoadError(listener: () => void): () => void {
  if (loadFailed) {
    listener();
  }
  failureListeners.add(listener);
  return () => {
    failureListeners.delete(listener);
  };
}

function notifyLoadError() {
  loadFailed = true;
  failureListeners.forEach((listener) => listener());
}

function hasUnhydratedSlots(): boolean {
  const nodes = document.querySelectorAll<HTMLElement>('[data-clikora]');
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    if (el.childElementCount === 0 && (el.textContent?.trim() ?? '') === '') {
      return true;
    }
  }
  return false;
}

function injectEmbedScript() {
  if (typeof document === 'undefined' || !hasUnhydratedSlots()) return;

  const existingScripts = document.querySelectorAll<HTMLScriptElement>(
    'script[data-clikora-embed="true"]'
  );
  existingScripts.forEach((s) => s.remove());

  const script = document.createElement('script');
  script.async = true;
  script.src = CLIKORA_EMBED_URL;
  script.setAttribute('data-clikora-embed', 'true');
  script.onerror = () => {
    notifyLoadError();
  };

  document.body.appendChild(script);
}

/**
 * Schedules a debounced Clikora embed scan so newly mounted SPA route slots
 * are hydrated cleanly without firing duplicate script executions.
 */
export function scheduleClikoraHydration() {
  if (typeof window === 'undefined') return;
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
  }
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    injectEmbedScript();
  }, 80);
}
