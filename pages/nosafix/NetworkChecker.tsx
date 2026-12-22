import React, { useState, useRef, useEffect } from 'react';
import {
  Wifi,
  Globe,
  Clock,
  Activity,
  Network,
  Zap,
  Play,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RotateCw,
  Monitor,
  Cpu,
  Laptop,
  Layers,
  Copy,
  Check,
  MinusCircle,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { translations } from '../../translations/translations';
import { useToolTracker } from '../../hooks/useToolTracker';
import { ToolRating } from '../../components/ToolRating';
import AdSlot from '../../components/ads/AdSlot';

type TestStatus = 'idle' | 'running' | 'success' | 'warning' | 'error' | 'skipped';

interface TestEntry {
  status: TestStatus;
  value: string;
  detail?: string;
  ltr?: boolean;
  detailLtr?: boolean;
}

type TestId =
  | 'browser'
  | 'os'
  | 'screen'
  | 'hardware'
  | 'connect'
  | 'isp'
  | 'ipv6'
  | 'time'
  | 'ping'
  | 'jitter'
  | 'speed';

const LtrSpan: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <span dir="ltr" className={`inline-block ltr:text-left rtl:text-right ${className}`}>
    {children}
  </span>
);

const fetchWithTimeout = async (
  url: string,
  options: RequestInit & { timeoutMs?: number; parentSignal?: AbortSignal } = {}
): Promise<Response> => {
  const { timeoutMs = 4000, parentSignal, ...fetchOpts } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  try {
    return await fetch(url, { ...fetchOpts, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
};

const getStatusStyle = (status: TestStatus) => {
  switch (status) {
    case 'success':
      return {
        text: 'text-emerald-600 dark:text-emerald-400',
        iconBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      };
    case 'warning':
      return {
        text: 'text-amber-600 dark:text-amber-400',
        iconBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      };
    case 'error':
      return {
        text: 'text-red-600 dark:text-red-400',
        iconBg: 'bg-red-500/10 text-red-600 dark:text-red-400',
      };
    case 'running':
      return {
        text: 'text-blue-600 dark:text-blue-400',
        iconBg: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
      };
    case 'skipped':
      return {
        text: 'text-slate-400 dark:text-slate-500',
        iconBg: 'bg-slate-500/10 text-slate-400 dark:text-slate-500',
      };
    default:
      return {
        text: 'text-slate-500 dark:text-slate-400',
        iconBg: 'bg-slate-500/10 text-slate-500 dark:text-slate-400',
      };
  }
};

const StatusBadgeIcon: React.FC<{ status: TestStatus }> = ({ status }) => {
  switch (status) {
    case 'success':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    case 'warning':
      return <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'error':
      return <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />;
    case 'running':
      return <RotateCw className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-spin shrink-0" />;
    case 'skipped':
      return <MinusCircle className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />;
    default:
      return null;
  }
};

const NetworkChecker = () => {
  useToolTracker('network-checker');
  const { language } = useLanguage();
  const t = translations[language];

  const [isRunning, setIsRunning] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const [copied, setCopied] = useState(false);
  const [speedProgress, setSpeedProgress] = useState<number | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);

  const createInitialResults = (): Record<TestId, TestEntry> => ({
    browser: { status: 'idle', value: '—' },
    os: { status: 'idle', value: '—' },
    screen: { status: 'idle', value: '—' },
    hardware: { status: 'idle', value: '—' },
    connect: { status: 'idle', value: t.statusWaiting },
    isp: { status: 'idle', value: t.statusWaiting },
    ipv6: { status: 'idle', value: t.statusWaiting },
    time: { status: 'idle', value: t.statusWaiting },
    ping: { status: 'idle', value: t.statusWaiting },
    jitter: { status: 'idle', value: t.statusWaiting },
    speed: { status: 'idle', value: t.statusWaiting },
  });

  const [results, setResults] = useState<Record<TestId, TestEntry>>(createInitialResults);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const updateResult = (id: TestId, entry: TestEntry, runId: number) => {
    if (runId !== runIdRef.current) return;
    setResults((prev) => ({
      ...prev,
      [id]: entry,
    }));
  };

  const detectSystemInfo = async (runId: number) => {
    const ua = navigator.userAgent;
    const uaData = (navigator as any).userAgentData;

    // 1. Browser detection (order matters so Chromium derivatives aren't misidentified as Chrome)
    let browserName = 'Unknown Browser';
    let browserVersion = '';

    const extractVer = (regex: RegExp) => {
      const m = ua.match(regex);
      return m ? m[1] : '';
    };

    try {
      const isBrave = (navigator as any).brave && (await (navigator as any).brave.isBrave());
      if (isBrave) {
        browserName = 'Brave';
        browserVersion = extractVer(/Chrome\/(\d+)/);
      } else if (/EdgA?\/|EdgiOS\//.test(ua)) {
        browserName = 'Microsoft Edge';
        browserVersion = extractVer(/(?:EdgA?|EdgiOS)\/(\d+)/);
      } else if (/OPR\/|Opera\//.test(ua)) {
        browserName = 'Opera';
        browserVersion = extractVer(/(?:OPR|Opera)\/(\d+)/);
      } else if (/SamsungBrowser\//.test(ua)) {
        browserName = 'Samsung Internet';
        browserVersion = extractVer(/SamsungBrowser\/(\d+)/);
      } else if (/Vivaldi\//.test(ua)) {
        browserName = 'Vivaldi';
        browserVersion = extractVer(/Vivaldi\/(\d+)/);
      } else if (/CriOS\//.test(ua)) {
        browserName = 'Google Chrome';
        browserVersion = extractVer(/CriOS\/(\d+)/);
      } else if (/FxiOS\//.test(ua)) {
        browserName = 'Mozilla Firefox';
        browserVersion = extractVer(/FxiOS\/(\d+)/);
      } else if (/Firefox\//.test(ua)) {
        browserName = 'Mozilla Firefox';
        browserVersion = extractVer(/Firefox\/(\d+)/);
      } else if (/Chrome\//.test(ua)) {
        browserName = 'Google Chrome';
        browserVersion = extractVer(/Chrome\/(\d+)/);
      } else if (/Safari\//.test(ua)) {
        browserName = 'Apple Safari';
        browserVersion = extractVer(/Version\/(\d+(?:\.\d+)?)/);
      }
    } catch {
      browserName = 'Unknown Browser';
    }

    updateResult(
      'browser',
      {
        status: browserName === 'Unknown Browser' ? 'warning' : 'success',
        value: browserVersion ? `${browserName} ${browserVersion}` : browserName,
        detail: navigator.cookieEnabled ? undefined : 'Cookies disabled',
        ltr: true,
      },
      runId
    );

    // 2. OS detection (including iPadOS touch check & Windows 11 high-entropy platformVersion)
    let osLabel = 'Unknown OS';
    if (/iPhone|iPod/.test(ua) || (/iPad/.test(ua)) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
      const iosVer = extractVer(/OS (\d+[_\.]\d+)/).replace('_', '.');
      const device = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPadOS' : 'iOS';
      osLabel = iosVer ? `${device} ${iosVer}` : device;
    } else if (/Android/.test(ua)) {
      const andVer = extractVer(/Android (\d+(?:\.\d+)?)/);
      osLabel = andVer ? `Android ${andVer}` : 'Android';
    } else if (/CrOS/.test(ua)) {
      osLabel = 'ChromeOS';
    } else if (/Windows/.test(ua)) {
      osLabel = 'Windows';
      if (uaData?.getHighEntropyValues) {
        try {
          const hints = await uaData.getHighEntropyValues(['platformVersion']);
          const major = parseInt(String(hints.platformVersion || '').split('.')[0], 10);
          if (Number.isFinite(major)) {
            osLabel = major >= 13 ? 'Windows 11' : major >= 1 ? 'Windows 10' : 'Windows';
          }
        } catch {
          // ignore client hints errors
        }
      } else if (/Windows NT 10\.0/.test(ua)) {
        osLabel = 'Windows 10/11';
      }
    } else if (/Mac OS X|Macintosh/.test(ua)) {
      const macVer = extractVer(/Mac OS X (\d+[_\.]\d+)/).replace(/_/g, '.');
      osLabel = macVer ? `macOS ${macVer}` : 'macOS';
    } else if (/Linux/.test(ua)) {
      osLabel = 'Linux';
    }

    updateResult(
      'os',
      {
        status: osLabel === 'Unknown OS' ? 'warning' : 'success',
        value: osLabel,
        ltr: true,
      },
      runId
    );

    // 3. Screen resolution & device pixel ratio
    const sw = window.screen.width;
    const sh = window.screen.height;
    const dpr = Math.round((window.devicePixelRatio || 1) * 100) / 100;
    const physW = Math.round(sw * dpr);
    const physH = Math.round(sh * dpr);

    updateResult(
      'screen',
      {
        status: 'success',
        value: `${sw} × ${sh}`,
        detail: dpr !== 1 ? `@${dpr}x (${physW} × ${physH})` : `${window.innerWidth} × ${window.innerHeight} viewport`,
        ltr: true,
        detailLtr: true,
      },
      runId
    );

    // 4. Hardware (CPU cores & RAM with honest browser privacy awareness)
    const cores = navigator.hardwareConcurrency;
    const ram: number | undefined = (navigator as any).deviceMemory;

    let hwValue = '';
    let hwDetail = '';
    let hwStatus: TestStatus = 'success';

    if (cores && ram) {
      const ramLabel = ram >= 8 ? '8GB+ RAM' : `${ram}GB RAM`;
      hwValue = `${cores} ${t.resCores} · ${ramLabel}`;
      if (ram < 4) {
        hwStatus = 'warning';
        hwDetail = t.resLowRam;
      }
    } else if (cores) {
      hwValue = `${cores} ${t.resCores}`;
      hwDetail = `RAM: ${t.resRamHidden}`;
    } else if (ram) {
      hwValue = ram >= 8 ? '8GB+ RAM' : `${ram}GB RAM`;
      if (ram < 4) {
        hwStatus = 'warning';
        hwDetail = t.resLowRam;
      }
    } else {
      hwValue = 'Unavailable';
      hwStatus = 'warning';
    }

    updateResult(
      'hardware',
      {
        status: hwStatus,
        value: hwValue,
        detail: hwDetail || undefined,
        ltr: Boolean(cores && ram),
      },
      runId
    );
  };

  const runDiagnostics = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const signal = controller.signal;
    const runId = ++runIdRef.current;

    setIsRunning(true);
    setHasRun(true);
    setSpeedProgress(null);

    const allKeys: TestId[] = [
      'browser',
      'os',
      'screen',
      'hardware',
      'connect',
      'isp',
      'ipv6',
      'time',
      'ping',
      'jitter',
      'speed',
    ];
    setResults((prev) => {
      const next = { ...prev };
      for (const k of allKeys) {
        next[k] = { status: 'running', value: t.statusChecking };
      }
      return next;
    });

    // Run local environment detection immediately
    await detectSystemInfo(runId);
    if (signal.aborted) return;

    // 1. Connectivity Check (External + Same-Origin fallback)
    let externalOnline = false;
    let serverOnline = false;

    if (navigator.onLine !== false) {
      const [extRes, srvRes] = await Promise.allSettled([
        fetchWithTimeout(`https://www.gstatic.com/generate_204?t=${Date.now()}`, {
          mode: 'no-cors',
          cache: 'no-store',
          timeoutMs: 4000,
          parentSignal: signal,
        }),
        fetchWithTimeout(`/api/ping?t=${Date.now()}`, {
          cache: 'no-store',
          timeoutMs: 3500,
          parentSignal: signal,
        }),
      ]);
      externalOnline = extRes.status === 'fulfilled';
      serverOnline = srvRes.status === 'fulfilled' && srvRes.value.ok;
    }

    if (signal.aborted) return;

    const netConn = (navigator as any).connection;
    const effectiveType = netConn?.effectiveType ? String(netConn.effectiveType).toUpperCase() : '';

    if (externalOnline) {
      updateResult(
        'connect',
        {
          status: 'success',
          value: t.resConnected,
          detail: effectiveType ? `${effectiveType}${netConn?.downlink ? ` · ~${netConn.downlink} Mbps est.` : ''}` : undefined,
        },
        runId
      );
    } else if (serverOnline) {
      updateResult(
        'connect',
        {
          status: 'warning',
          value: t.resLimitedConnection,
          detail: t.viaLocalServer,
        },
        runId
      );
    } else {
      updateResult(
        'connect',
        {
          status: 'error',
          value: t.resNoConnection,
        },
        runId
      );
      const dependent: TestId[] = ['isp', 'ipv6', 'time', 'ping', 'jitter', 'speed'];
      for (const id of dependent) {
        updateResult(id, { status: 'skipped', value: t.statusSkipped }, runId);
      }
      if (runId === runIdRef.current) setIsRunning(false);
      return;
    }

    // 2. Run IPv6, ISP, and Time Sync concurrently (read-only lightweight checks)
    const ipv6Promise = (async () => {
      try {
        const res = await fetchWithTimeout('https://api6.ipify.org?format=json', {
          cache: 'no-store',
          timeoutMs: 3000,
          parentSignal: signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.ip && String(data.ip).includes(':')) {
            updateResult(
              'ipv6',
              {
                status: 'success',
                value: t.resIPv6Supported,
                detail: String(data.ip),
                ltr: false,
                detailLtr: true,
              },
              runId
            );
            return;
          }
        }
      } catch {
        // fallback to ipv6.google.com
      }

      try {
        await fetchWithTimeout(`https://ipv6.google.com/generate_204?t=${Date.now()}`, {
          mode: 'no-cors',
          cache: 'no-store',
          timeoutMs: 2500,
          parentSignal: signal,
        });
        updateResult('ipv6', { status: 'success', value: t.resIPv6Supported }, runId);
      } catch {
        updateResult('ipv6', { status: 'warning', value: t.resIPv6NotSupported }, runId);
      }
    })();

    const ispPromise = (async () => {
      // Provider 1: ipwho.is
      try {
        const res = await fetchWithTimeout('https://ipwho.is/', {
          cache: 'no-store',
          timeoutMs: 3500,
          parentSignal: signal,
        });
        if (res.ok) {
          const d = await res.json();
          if (d?.success !== false && d?.ip) {
            const org = d.connection?.isp || d.connection?.org || d.connection?.asn || d.ip;
            const loc = [d.city, d.country].filter(Boolean).join(', ');
            updateResult(
              'isp',
              {
                status: 'success',
                value: String(org),
                detail: loc ? `${d.ip} · ${loc}` : String(d.ip),
                ltr: true,
                detailLtr: true,
              },
              runId
            );
            return;
          }
        }
      } catch {
        // try next
      }

      // Provider 2: ipapi.co
      try {
        const res = await fetchWithTimeout('https://ipapi.co/json/', {
          cache: 'no-store',
          timeoutMs: 3500,
          parentSignal: signal,
        });
        if (res.ok) {
          const d = await res.json();
          if (d?.ip) {
            const org = d.org || d.asn || d.ip;
            const loc = [d.city, d.country_name].filter(Boolean).join(', ');
            updateResult(
              'isp',
              {
                status: 'success',
                value: String(org),
                detail: loc ? `${d.ip} · ${loc}` : String(d.ip),
                ltr: true,
                detailLtr: true,
              },
              runId
            );
            return;
          }
        }
      } catch {
        // try next
      }

      // Provider 3: api.ipify.org + server client-ip
      try {
        const res = await fetchWithTimeout('https://api.ipify.org?format=json', {
          cache: 'no-store',
          timeoutMs: 2500,
          parentSignal: signal,
        });
        if (res.ok) {
          const d = await res.json();
          if (d?.ip) {
            updateResult(
              'isp',
              {
                status: 'warning',
                value: String(d.ip),
                detail: t.resIspIpOnly,
                ltr: true,
              },
              runId
            );
            return;
          }
        }
      } catch {
        // try server fallback
      }

      try {
        const res = await fetchWithTimeout('/api/client-ip', {
          cache: 'no-store',
          timeoutMs: 2500,
          parentSignal: signal,
        });
        if (res.ok) {
          const d = await res.json();
          if (d?.ip) {
            updateResult(
              'isp',
              {
                status: 'warning',
                value: String(d.ip),
                detail: d.country ? `${t.resIspIpOnly} · ${d.country}` : t.resIspIpOnly,
                ltr: true,
              },
              runId
            );
            return;
          }
        }
      } catch {
        // ignore
      }

      updateResult('isp', { status: 'warning', value: t.resIspUnknown }, runId);
    })();

    const timePromise = (async () => {
      try {
        const t0 = performance.now();
        const r = await fetchWithTimeout(`/api/time?t=${Date.now()}`, {
          cache: 'no-store',
          timeoutMs: 3500,
          parentSignal: signal,
        });
        if (!r.ok) throw new Error('Time endpoint failed');
        const d = await r.json();
        const t1 = performance.now();
        if (typeof d?.serverTime !== 'number') throw new Error('Invalid serverTime');

        // Compensate for half of network round-trip latency
        const rtt = t1 - t0;
        const estimatedServerNow = d.serverTime + rtt / 2;
        const diffMs = Math.abs(Date.now() - estimatedServerNow);

        if (diffMs < 10_000) {
          updateResult(
            'time',
            {
              status: 'success',
              value: t.resTimeSynced,
              detail: diffMs < 1000 ? `< 1s (±${Math.round(diffMs)} ms)` : `±${(diffMs / 1000).toFixed(1)} s`,
              detailLtr: true,
            },
            runId
          );
        } else if (diffMs < 60_000) {
          const sec = Math.round(diffMs / 1000);
          updateResult(
            'time',
            {
              status: 'warning',
              value: t.resTimeDriftSec.replace('{diff}', String(sec)),
            },
            runId
          );
        } else {
          const mins = Math.round(diffMs / 60_000);
          updateResult(
            'time',
            {
              status: 'error',
              value: t.resTimeError.replace('{diff}', String(mins)),
            },
            runId
          );
        }
      } catch {
        updateResult('time', { status: 'warning', value: t.resTimeFetchError }, runId);
      }
    })();

    await Promise.all([ipv6Promise, ispPromise, timePromise]);
    if (signal.aborted) return;

    // 3. Ping & Jitter Check (sequential so speed test doesn't saturate and skew RTT!)
    type ProbeTarget = {
      label: string;
      run: () => Promise<number>;
    };

    const probeTargets: ProbeTarget[] = [
      {
        label: t.viaCloudflare,
        run: async () => {
          const start = performance.now();
          const res = await fetchWithTimeout(`https://speed.cloudflare.com/__down?bytes=0&r=${Math.random()}`, {
            cache: 'no-store',
            timeoutMs: 3000,
            parentSignal: signal,
          });
          if (!res.ok) throw new Error('Probe failed');
          return performance.now() - start;
        },
      },
      {
        label: 'Google Edge',
        run: async () => {
          const start = performance.now();
          await fetchWithTimeout(`https://www.gstatic.com/generate_204?r=${Math.random()}`, {
            mode: 'no-cors',
            cache: 'no-store',
            timeoutMs: 3000,
            parentSignal: signal,
          });
          return performance.now() - start;
        },
      },
      {
        label: t.viaLocalServer,
        run: async () => {
          const start = performance.now();
          const res = await fetchWithTimeout(`/api/ping?r=${Math.random()}`, {
            cache: 'no-store',
            timeoutMs: 3000,
            parentSignal: signal,
          });
          if (!res.ok) throw new Error('Probe failed');
          return performance.now() - start;
        },
      },
    ];

    let activeProbe: ProbeTarget | null = null;
    for (const candidate of probeTargets) {
      if (signal.aborted) return;
      try {
        // Warm-up probe establishes TCP/TLS connection (intentionally discarded)
        await candidate.run();
        activeProbe = candidate;
        break;
      } catch {
        // try next endpoint
      }
    }

    if (signal.aborted) return;

    if (activeProbe) {
      const TOTAL_PROBES = 6;
      const pings: number[] = [];
      let failedProbes = 0;

      for (let i = 0; i < TOTAL_PROBES; i++) {
        if (signal.aborted) return;
        try {
          const rtt = await activeProbe.run();
          pings.push(rtt);
        } catch {
          failedProbes++;
        }
        if (i < TOTAL_PROBES - 1) {
          await new Promise((r) => setTimeout(r, 120));
        }
      }

      if (signal.aborted) return;

      if (pings.length > 0) {
        const avgPing = pings.reduce((a, b) => a + b, 0) / pings.length;
        const minPing = Math.min(...pings);
        const maxPing = Math.max(...pings);
        const lossPct = Math.round((failedProbes / TOTAL_PROBES) * 100);

        let pStatus: TestStatus = 'success';
        let pDiagnosis = t.resPingGood;
        if (avgPing > 80 || lossPct > 0) {
          pStatus = 'warning';
          pDiagnosis = avgPing > 80 ? t.resPingSlow : t.resPacketLoss.replace('{loss}', String(lossPct));
        }
        if (avgPing > 180 || lossPct >= 50) {
          pStatus = 'error';
          pDiagnosis = avgPing > 180 ? t.resPingVerySlow : t.resPacketLoss.replace('{loss}', String(lossPct));
        }

        const pingRange = `${Math.round(minPing)}–${Math.round(maxPing)} ms · ${activeProbe.label}`;
        const lossNote = lossPct > 0 ? ` · ${t.resPacketLoss.replace('{loss}', String(lossPct))}` : '';

        updateResult(
          'ping',
          {
            status: pStatus,
            value: `${Math.round(avgPing)} ms`,
            detail: `${pDiagnosis} · ${pingRange}${lossNote}`,
            ltr: true,
          },
          runId
        );

        if (pings.length >= 2) {
          let jitterSum = 0;
          for (let i = 0; i < pings.length - 1; i++) {
            jitterSum += Math.abs(pings[i] - pings[i + 1]);
          }
          const jitter = jitterSum / (pings.length - 1);

          let jStatus: TestStatus = 'success';
          let jText = t.resJitterStable;
          if (jitter > 15) {
            jStatus = 'warning';
            jText = t.resJitterMedium;
          }
          if (jitter > 45) {
            jStatus = 'error';
            jText = t.resJitterUnstable;
          }

          updateResult(
            'jitter',
            {
              status: jStatus,
              value: `${Math.round(jitter)} ms`,
              detail: jText,
              ltr: true,
            },
            runId
          );
        } else {
          updateResult(
            'jitter',
            {
              status: 'warning',
              value: '—',
              detail: t.resJitterSingle,
            },
            runId
          );
        }
      } else {
        updateResult('ping', { status: 'error', value: t.resPingError }, runId);
        updateResult('jitter', { status: 'error', value: t.resPingError }, runId);
      }
    } else {
      updateResult('ping', { status: 'error', value: t.resPingError }, runId);
      updateResult('jitter', { status: 'error', value: t.resPingError }, runId);
    }

    if (signal.aborted) return;

    // 4. Download Speed Test (TTFB-excluded streaming measurement with Cloudflare primary + /api/speedtest fallback)
    const measureStreamDownload = async (
      buildUrl: (bytes: number) => string,
      sourceLabel: string
    ): Promise<{ mbps: number; bytes: number; source: string }> => {
      // Stage 1: 1MB warm-up probe to estimate speed tier & warm TCP window
      const probeBytes = 1_000_000;
      const probeRes = await fetchWithTimeout(buildUrl(probeBytes), {
        cache: 'no-store',
        timeoutMs: 6000,
        parentSignal: signal,
      });
      if (!probeRes.ok) throw new Error('Speed probe failed');

      let probeLoaded = 0;
      let probeFirstByte = 0;
      if (probeRes.body) {
        const reader = probeRes.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!probeFirstByte) probeFirstByte = performance.now();
          probeLoaded += value.byteLength;
        }
      } else {
        probeFirstByte = performance.now();
        const blob = await probeRes.blob();
        probeLoaded = blob.size;
      }

      const probeSeconds = Math.max(0.02, (performance.now() - probeFirstByte) / 1000);
      const probeMbps = (probeLoaded * 8) / (probeSeconds * 1_000_000);
      if (runId === runIdRef.current) setSpeedProgress(Math.round(probeMbps * 10) / 10);

      // Stage 2: Adaptive parallel/single streaming test (time-boxed to 4.5s)
      const streamCount = probeMbps >= 20 ? 2 : 1;
      const bytesPerStream =
        probeMbps >= 100 ? 8_000_000 : probeMbps >= 25 ? 5_000_000 : probeMbps >= 8 ? 2_500_000 : 1_200_000;

      const stageController = new AbortController();
      const stageTimer = setTimeout(() => stageController.abort(), 4500);
      const onMainAbort = () => stageController.abort();
      signal.addEventListener('abort', onMainAbort, { once: true });

      let totalBytes = 0;
      let firstByteAt = 0;
      let lastByteAt = 0;

      try {
        const runSingleStream = async (idx: number) => {
          const res = await fetch(`${buildUrl(bytesPerStream)}&s=${idx}`, {
            cache: 'no-store',
            signal: stageController.signal,
          });
          if (!res.ok) throw new Error('Stream failed');

          if (res.body) {
            const reader = res.body.getReader();
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              const now = performance.now();
              if (!firstByteAt) firstByteAt = now;
              lastByteAt = now;
              totalBytes += value.byteLength;
              const elapsed = (now - firstByteAt) / 1000;
              if (elapsed > 0.15 && runId === runIdRef.current) {
                const live = (totalBytes * 8) / (elapsed * 1_000_000);
                setSpeedProgress(Math.round(live * 10) / 10);
              }
            }
          } else {
            const start = performance.now();
            if (!firstByteAt) firstByteAt = start;
            const blob = await res.blob();
            lastByteAt = performance.now();
            totalBytes += blob.size;
          }
        };

        await Promise.allSettled(Array.from({ length: streamCount }, (_, i) => runSingleStream(i)));
      } finally {
        clearTimeout(stageTimer);
        signal.removeEventListener('abort', onMainAbort);
      }

      if (signal.aborted) throw new Error('Aborted');

      if (totalBytes > 256_000 && lastByteAt > firstByteAt) {
        const activeSeconds = Math.max(0.05, (lastByteAt - firstByteAt) / 1000);
        const mbps = (totalBytes * 8) / (activeSeconds * 1_000_000);
        return { mbps, bytes: totalBytes, source: sourceLabel };
      }

      // If stage 2 was cut off before enough bytes arrived, fall back to stage 1 probe reading
      return { mbps: probeMbps, bytes: probeLoaded, source: sourceLabel };
    };

    try {
      let speedResult: { mbps: number; bytes: number; source: string };
      try {
        speedResult = await measureStreamDownload(
          (bytes) => `https://speed.cloudflare.com/__down?bytes=${bytes}&t=${Date.now()}`,
          t.viaCloudflare
        );
      } catch {
        if (signal.aborted) return;
        speedResult = await measureStreamDownload(
          (bytes) => `/api/speedtest?bytes=${bytes}&t=${Date.now()}`,
          t.viaLocalServer
        );
      }

      if (signal.aborted) return;

      const mbps = speedResult.mbps;
      const formattedSpeed = mbps >= 100 ? mbps.toFixed(1) : mbps.toFixed(2);
      const mbDownloaded = (speedResult.bytes / 1_000_000).toFixed(1);

      let diagnosis = t.resSpeedGood;
      let status: TestStatus = 'success';
      if (mbps >= 50) diagnosis = t.resSpeedExcellent;
      else if (mbps < 5) {
        diagnosis = t.resSpeedPoor;
        status = 'error';
      } else if (mbps < 15) {
        diagnosis = t.resSpeedFair;
        status = 'warning';
      }

      updateResult(
        'speed',
        {
          status,
          value: `${formattedSpeed} Mbps`,
          detail: `${diagnosis} · ${mbDownloaded} MB · ${speedResult.source}`,
          ltr: true,
        },
        runId
      );
    } catch {
      if (!signal.aborted) {
        updateResult('speed', { status: 'error', value: t.resSpeedError }, runId);
      }
    } finally {
      if (runId === runIdRef.current) {
        setSpeedProgress(null);
        setIsRunning(false);
      }
    }
  };

  const allEntries = Object.values(results) as TestEntry[];
  const errorCount = allEntries.filter((r) => r.status === 'error').length;
  const warningCount = allEntries.filter((r) => r.status === 'warning').length;

  const summaryText = isRunning
    ? t.summaryRunning
    : !hasRun
      ? t.summaryReady
      : errorCount > 0
        ? t.summaryErrors.replace('{count}', String(errorCount))
        : warningCount > 0
          ? t.summaryWarnings.replace('{count}', String(warningCount))
          : t.summaryAllGood;

  const summaryColor = isRunning
    ? 'text-blue-600 dark:text-blue-400'
    : !hasRun
      ? 'text-slate-500 dark:text-slate-400'
      : errorCount > 0
        ? 'text-red-600 dark:text-red-400'
        : warningCount > 0
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-emerald-600 dark:text-emerald-400';

  const handleCopyReport = () => {
    const lines = [
      `${t.networkChecker} (${new Date().toLocaleString()})`,
      `----------------------------------------`,
      `${t.testBrowser}: ${results.browser.value}`,
      `${t.testOS}: ${results.os.value}`,
      `${t.testScreen}: ${results.screen.value}${results.screen.detail ? ` (${results.screen.detail})` : ''}`,
      `${t.testHardware}: ${results.hardware.value}${results.hardware.detail ? ` (${results.hardware.detail})` : ''}`,
      `${t.testConnection}: ${results.connect.value}${results.connect.detail ? ` (${results.connect.detail})` : ''}`,
      `${t.testISP}: ${results.isp.value}${results.isp.detail ? ` (${results.isp.detail})` : ''}`,
      `${t.testIPv6}: ${results.ipv6.value}${results.ipv6.detail ? ` (${results.ipv6.detail})` : ''}`,
      `${t.testTime}: ${results.time.value}${results.time.detail ? ` (${results.time.detail})` : ''}`,
      `${t.testPing}: ${results.ping.value}${results.ping.detail ? ` (${results.ping.detail})` : ''}`,
      `${t.testJitter}: ${results.jitter.value}${results.jitter.detail ? ` (${results.jitter.detail})` : ''}`,
      `${t.testSpeed}: ${results.speed.value}${results.speed.detail ? ` (${results.speed.detail})` : ''}`,
    ];
    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const systemRows: { id: TestId; label: string; icon: React.ElementType }[] = [
    { id: 'browser', label: t.testBrowser, icon: Globe },
    { id: 'os', label: t.testOS, icon: Laptop },
    { id: 'screen', label: t.testScreen, icon: Monitor },
    { id: 'hardware', label: t.testHardware, icon: Cpu },
  ];

  const networkRows: { id: TestId; label: string; icon: React.ElementType }[] = [
    { id: 'connect', label: t.testConnection, icon: Wifi },
    { id: 'isp', label: t.testISP, icon: Layers },
    { id: 'ipv6', label: t.testIPv6, icon: Network },
    { id: 'time', label: t.testTime, icon: Clock },
  ];

  const perfRows: { id: TestId; label: string; icon: React.ElementType }[] = [
    { id: 'ping', label: t.testPing, icon: Activity },
    { id: 'jitter', label: t.testJitter, icon: Activity },
    { id: 'speed', label: t.testSpeed, icon: Zap },
  ];

  const renderRow = (item: { id: TestId; label: string; icon: React.ElementType }, prominent = false) => {
    const entry = results[item.id];
    const Icon = item.icon;
    const style = getStatusStyle(entry.status);
    const isSpeedLive = item.id === 'speed' && entry.status === 'running' && speedProgress !== null;

    const parsedSpeedMbps =
      item.id === 'speed' && entry.status !== 'idle' && entry.status !== 'skipped'
        ? parseFloat(entry.value)
        : isSpeedLive
          ? speedProgress
          : NaN;
    const speedBarPct = Number.isFinite(parsedSpeedMbps)
      ? Math.min(100, Math.max(4, Math.round((parsedSpeedMbps / 150) * 100)))
      : 0;

    return (
      <div
        key={item.id}
        className={`flex items-center justify-between gap-3 px-4 ${
          prominent ? 'py-3.5' : 'py-3'
        } transition-colors hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.02]`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${style.iconBg}`}>
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                {item.label}
              </span>
            </div>
            <div className={`mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${prominent ? 'text-sm font-bold' : 'text-xs font-semibold'}`}>
              <span className={`${style.text} truncate max-w-full`}>
                {isSpeedLive ? (
                  <LtrSpan>{speedProgress} Mbps</LtrSpan>
                ) : entry.ltr ? (
                  <LtrSpan>{entry.value}</LtrSpan>
                ) : (
                  entry.value
                )}
              </span>
            </div>
            {entry.detail && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {entry.detailLtr ? <LtrSpan>{entry.detail}</LtrSpan> : entry.detail}
              </div>
            )}
            {item.id === 'speed' && speedBarPct > 0 && (
              <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/60 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    entry.status === 'error'
                      ? 'bg-red-500'
                      : entry.status === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-blue-500'
                  }`}
                  style={{ width: `${speedBarPct}%` }}
                />
              </div>
            )}
          </div>
        </div>
        <div className="shrink-0">
          <StatusBadgeIcon status={entry.status} />
        </div>
      </div>
    );
  };

  return (
    <div className="px-4 sm:px-6 pt-3 pb-6">
      <div className="max-w-[1400px] mx-auto space-y-4">
        {/* Compact Horizontal Top Bar */}
        <header className="glass-card rounded-2xl px-5 py-3.5 border border-slate-200/70 dark:border-slate-700/50 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h1 className="text-xl sm:text-2xl font-bold text-text-dark dark:text-text-light font-rubik tracking-tight whitespace-nowrap">
                  {t.networkCheckerPageTitle}
                </h1>
                <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-600">·</span>
                <span className={`text-xs font-semibold whitespace-nowrap ${summaryColor}`}>
                  {summaryText}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 truncate">
                {t.networkCheckerPageSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ToolRating toolId="network-checker" />
            {hasRun && !isRunning && (
              <button
                type="button"
                onClick={handleCopyReport}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? t.copiedReport : t.copyReport}</span>
              </button>
            )}
            <button
              type="button"
              onClick={runDiagnostics}
              disabled={isRunning}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-bold text-sm rounded-xl shadow-sm transition-all disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              {isRunning ? (
                <>
                  <RotateCw className="animate-spin w-4 h-4" />
                  <span>{t.runningDiagnostics}</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>{hasRun ? t.retestDiagnostics : t.startDiagnostics}</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Horizontal 3-Column Wide Dashboard Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {/* Column 1: System & Environment */}
          <div className="glass-card rounded-2xl border border-slate-200/70 dark:border-slate-700/50 flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-slate-700/50 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                {t.sysInfoTitle}
              </h2>
              <span className="text-[11px] text-slate-400">4</span>
            </div>
            <div className="divide-y divide-slate-200/60 dark:divide-slate-700/50 flex-1 flex flex-col justify-between">
              {systemRows.map((row) => renderRow(row))}
            </div>
          </div>

          {/* Column 2: Network & Connectivity */}
          <div className="glass-card rounded-2xl border border-slate-200/70 dark:border-slate-700/50 flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-slate-700/50 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                {t.networkTitle}
              </h2>
              <span className="text-[11px] text-slate-400">4</span>
            </div>
            <div className="divide-y divide-slate-200/60 dark:divide-slate-700/50 flex-1 flex flex-col justify-between">
              {networkRows.map((row) => renderRow(row))}
            </div>
          </div>

          {/* Column 3: Performance & Stability */}
          <div className="glass-card rounded-2xl border border-slate-200/70 dark:border-slate-700/50 flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-slate-700/50 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                {t.performanceTitle}
              </h2>
              <span className="text-[11px] text-slate-400">3</span>
            </div>
            <div className="divide-y divide-slate-200/60 dark:divide-slate-700/50 flex-1 flex flex-col justify-between">
              {perfRows.map((row) => renderRow(row, true))}
            </div>
          </div>
        </section>

        <div className="pt-2">
          <AdSlot variant="responsiveBanner" accentColor="#0284C7" />
        </div>
      </div>
    </div>
  );
};

export default NetworkChecker;
