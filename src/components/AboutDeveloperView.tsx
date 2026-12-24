import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  ExternalLink,
  HardDrive,
  Instagram,
  KeyRound,
  Layers,
  Lock,
  LockOpen,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  RefreshCw,
  Rocket,
  Server,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type { DeveloperApp, SettingsSection } from '../types';
import { listDeveloperApps } from '../services/appsScriptBackend';
import { SciFiVideoStage } from './SciFiVideoStage';
import { Tilt4DCard } from './Tilt4DCard';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

interface AboutDeveloperViewProps {
  onReturnHome: () => void;
  onNotify?: (msg: string) => void;
  scifiVideoUrl?: string;
  developerApps?: DeveloperApp[];
  onDeveloperAppsSynced?: (apps: DeveloperApp[]) => void;
  controllerUnlocked?: boolean;
  onOpenLockedSection?: (section: SettingsSection) => void;
}

const DEV_PHONE_RAW = '917697665369';
const DEV_PHONE_DISPLAY = '+91 76976 65369';
const DEV_EMAIL = 'circuitdeveloperstodio@gmail.com';
const DEV_INSTAGRAM = 'circuit.babu';
const DEV_LOCATION = 'Badora, Betul, District Betul, Madhya Pradesh, India';

function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${DEV_PHONE_RAW}?text=${encodeURIComponent(message)}`;
}

function getSafeExternalAppUrl(raw?: string): string | null {
  const s = (raw || '').trim();
  if (!s) return null;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

type BundleMode = 'ref_yearly' | 'ref_lifetime' | 'lifetime_only';

interface PlanCardData {
  code: string;
  tag?: string;
  title: string;
  price: string;
  billingNote: string;
  summary: string;
  features: string[];
  featured?: boolean;
  whatsappMsg: string;
}

const PLANS: PlanCardData[] = [
  {
    code: 'REF-01',
    title: 'Custom Website & App via Reference',
    price: '₹1,500 – ₹2,000',
    billingNote: 'One-time build via client reference',
    summary:
      'Complete custom-designed luxury website or installable web app tailored for studios, creators, and local businesses.',
    features: [
      'Custom responsive design with mobile & desktop polish',
      'Installable PWA experience with offline support',
      'WhatsApp inquiry & booking workflow integration',
      'Fast asset optimization & clean SEO metadata',
    ],
    whatsappMsg:
      'Namaste Bhupendra ji! I saw Work Workers (Betul) and want to inquire about Plan REF-01 (Custom Website & App via Reference: ₹1,500 – ₹2,000).',
  },
  {
    code: 'SRV-YR',
    title: 'Yearly Server & Sync Maintenance',
    price: '₹300',
    billingNote: 'Per year recurring upkeep',
    summary:
      'Affordable annual server health checks, configuration updates, and reliable cloud sync monitoring.',
    features: [
      'Annual server uptime & SSL verification',
      'Automated Cloud Server & Auto-Backup sync checkups',
      'Priority WhatsApp technical support',
      'Minor text, banner & contact updates included',
    ],
    whatsappMsg:
      'Namaste Bhupendra ji! I would like to activate Plan SRV-YR (Yearly Server & Sync Maintenance: ₹300/year).',
  },
  {
    code: 'VIP-LIFE',
    tag: 'ONE-TIME LIFETIME',
    title: 'Lifetime Storage, Service & Server',
    price: '₹2,000',
    billingNote: 'One-time lifetime activation',
    summary:
      'Permanent peace of mind with lifetime cloud storage integration, dedicated server setup, and ongoing technical support.',
    features: [
      'Lifetime Cloud Server storage & automated backup bridge',
      'Dedicated production server deployment & upkeep',
      'Lifetime bug fixes and security hardening',
      'Full App Control Dashboard & automated Cloud Server backup',
    ],
    featured: true,
    whatsappMsg:
      'Namaste Bhupendra ji! I want to choose Plan VIP-LIFE (Lifetime Storage, Service & Server: ₹2,000 one-time). Please share next steps.',
  },
];

const ENGINEERING_PILLARS = [
  {
    num: '01.',
    title: 'Royal 3D & Editorial Craftsmanship',
    icon: Sparkles,
    description:
      'Refined typography, royal-gold tactile glass surfaces, and fluid 3D/4D motion tailored for studios, local businesses, and heritage brands.',
  },
  {
    num: '02.',
    title: 'Zero-Cost Cloud Server & Auto-Backup Core',
    icon: Server,
    description:
      'Automated Cloud Server synchronization keeps user directories, compressed media vaults, reviews, and live app configurations backed up cleanly.',
  },
  {
    num: '03.',
    title: 'Installable Offline-Ready App',
    icon: Smartphone,
    description:
      'Works seamlessly like a native app on Android, iOS, and Desktop with background media compression, cached browsing, and instant home-screen launch.',
  },
  {
    num: '04.',
    title: 'Dual Admin & App Control Consoles',
    icon: ShieldCheck,
    description:
      'Protected PIN-authenticated control dashboards empower owners to verify members, rotate API keys, update share links, and manage operations effortlessly.',
  },
];

export const AboutDeveloperView: React.FC<AboutDeveloperViewProps> = ({
  onReturnHome,
  onNotify,
  scifiVideoUrl,
  developerApps: propApps,
  onDeveloperAppsSynced,
  controllerUnlocked = false,
  onOpenLockedSection,
}) => {
  const [bundleMode, setBundleMode] = useState<BundleMode>('ref_lifetime');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localApps, setLocalApps] = useState<DeveloperApp[]>(() =>
    Array.isArray(propApps) ? propApps.filter((a) => a.isActive) : []
  );
  const [appsLoading, setAppsLoading] = useState(false);
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [expandedDescriptions, setExpandedDescriptions] = useState<Record<string, boolean>>({});
  const [brokenIcons, setBrokenIcons] = useState<Record<string, boolean>>({});
  const [qrApp, setQrApp] = useState<DeveloperApp | null>(null);
  const [qrImageUrl, setQrImageUrl] = useState<string>('');

  useEffect(() => {
    if (Array.isArray(propApps)) {
      setLocalApps(propApps.filter((a) => a.isActive));
    }
  }, [propApps]);

  const refreshApps = useCallback(
    async (silent = false) => {
      setAppsLoading(true);
      try {
        const fetched = await listDeveloperApps({ publicOnly: true });
        setLocalApps(fetched);
        onDeveloperAppsSynced?.(fetched);
        if (!silent) onNotify?.(`Synced ${fetched.length} app${fetched.length === 1 ? '' : 's'} from Developer_Apps sheet.`);
      } catch {
        if (!silent) onNotify?.('Could not refresh apps from sheet right now.');
      } finally {
        setAppsLoading(false);
      }
    },
    [onDeveloperAppsSynced, onNotify]
  );

  useEffect(() => {
    void refreshApps(true);
  }, [refreshApps]);

  useEffect(() => {
    if (!qrApp) {
      setQrImageUrl('');
      return;
    }
    const safeUrl = getSafeExternalAppUrl(qrApp.appUrl);
    if (!safeUrl) {
      setQrImageUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(safeUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrImageUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrImageUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [qrApp]);

  const platformTabs = useMemo(() => {
    const platforms = Array.from(new Set(localApps.map((a) => a.platform).filter(Boolean)));
    const tabs: Array<{ id: string; label: string }> = [{ id: 'all', label: 'All Apps' }];
    if (localApps.some((a) => a.featured)) {
      tabs.push({ id: 'featured', label: 'Featured' });
    }
    for (const p of platforms) {
      tabs.push({ id: p, label: p });
    }
    return tabs;
  }, [localApps]);

  const visibleApps = useMemo(() => {
    return localApps.filter((app) => {
      if (platformFilter === 'all') return true;
      if (platformFilter === 'featured') return Boolean(app.featured);
      return app.platform === platformFilter;
    });
  }, [localApps, platformFilter]);

  const bundleSummary = useMemo(() => {
    if (bundleMode === 'ref_yearly') {
      return {
        label: 'Custom Build (REF-01) + Yearly Server (SRV-YR)',
        totalRange: '₹1,800 – ₹2,300',
        recurring: '+ ₹300/year after Year 1',
        msg: 'Namaste Bhupendra ji! I want the Custom Website/App Build (REF-01) + Yearly Server Maintenance (SRV-YR) bundle (₹1,800 – ₹2,300).',
      };
    }
    if (bundleMode === 'lifetime_only') {
      return {
        label: 'Lifetime Storage, Service & Server (VIP-LIFE)',
        totalRange: '₹2,000',
        recurring: '₹0 recurring — permanent one-time activation',
        msg: 'Namaste Bhupendra ji! I want to activate the VIP-LIFE Lifetime Storage, Service & Server plan (₹2,000 one-time).',
      };
    }
    return {
      label: 'Custom Build (REF-01) + Lifetime Server (VIP-LIFE)',
      totalRange: '₹3,500 – ₹4,000',
      recurring: '₹0 recurring — complete lifetime ownership',
      msg: 'Namaste Bhupendra ji! I want the Complete Package: Custom Website/App via Reference (REF-01) + Lifetime Storage, Service & Server (VIP-LIFE) (₹3,500 – ₹4,000 one-time).',
    };
  }, [bundleMode]);

  const handleCopy = async (kind: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      onNotify?.(`${label} copied to clipboard.`);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify?.(`Could not copy ${label}.`);
    }
  };

  return (
    <div className="space-y-8 sm:space-y-10 pb-6 fade-in-up">
      {/* =====================================================================
          SECTION 1: HERO SPLIT — DEVELOPER IDENTITY + LIVE 3D ORBITAL CRYSTAL
         ===================================================================== */}
      <section className="rounded-3xl bg-gradient-to-br from-[#070d1e] via-[#0b1530] to-[#081024] border border-blue-400/25 shadow-[0_24px_64px_-20px_rgba(15,23,42,0.75)] overflow-hidden text-white">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Identity & Direct Contact */}
          <div className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.2em] text-amber-300/95">
                <Code2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Circuit Developer Studio</span>
                <span aria-hidden="true">·</span>
                <span>Betul, MP</span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold tracking-tight leading-[1.08] text-white">
                Crafted by{' '}
                <span className="bg-gradient-to-r from-amber-200 via-amber-300 to-sky-300 bg-clip-text text-transparent">
                  Bhupendra Parte
                </span>
              </h1>

              <p className="text-sm sm:text-[15px] leading-relaxed text-slate-300 max-w-xl">
                Full-stack designer &amp; independent app architect building custom websites,
                installable mobile web apps, and zero-hassle Cloud Server &amp; Auto-Backup
                platforms for studios, creators, and local businesses across Madhya Pradesh &amp;
                India.
              </p>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-300/90 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  {DEV_LOCATION}
                </span>
              </div>
            </div>

            {/* Key Quick Specs Strip (Unboxed clean typographic rhythm) */}
            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/10">
              <div>
                <div className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-amber-300">
                  ₹1,500+
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Reference Build</div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-sky-300">
                  ₹300/yr
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Yearly Server</div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-emerald-300">
                  ₹2,000
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Lifetime Server</div>
              </div>
            </div>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={buildWhatsAppUrl(
                  'Namaste Bhupendra ji! I visited About Developer inside Work Workers and would like to discuss a custom website/app project.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-b from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white text-xs sm:text-sm font-bold shadow-[0_4px_0_#881337,0_12px_24px_-8px_rgba(225,29,72,0.55),inset_0_1px_0_rgba(255,255,255,0.28)] active:translate-y-[2px] transition-all whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp {DEV_PHONE_DISPLAY}
              </a>

              <a
                href={`tel:+${DEV_PHONE_RAW}`}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/16 border border-white/20 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Phone className="w-4 h-4 text-sky-300" />
                Call Now
              </a>

              <button
                type="button"
                onClick={() => handleCopy('phone', DEV_PHONE_DISPLAY, 'Phone number')}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-2xl bg-white/8 hover:bg-white/14 border border-white/15 text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {copiedKey === 'phone' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy No.
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Short Sci-Fi Looping Video Stage */}
          <div className="lg:col-span-6 p-4 sm:p-5 lg:p-6 flex flex-col gap-3">
            <SciFiVideoStage
              videoUrl={scifiVideoUrl}
              className="flex-1 min-h-[340px] lg:min-h-[430px]"
            />
            <div className="rounded-2xl bg-slate-950/75 border border-blue-400/20 px-4 py-3 flex items-start gap-3">
              <Layers className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed text-slate-300">
                <span className="font-mono text-[10px] uppercase tracking-widest text-sky-300 block mb-0.5">
                  Dedicated Storage &amp; Server Architecture
                </span>
                Choose between our{' '}
                <strong className="text-white font-semibold">
                  ₹300/year maintenance subscription
                </strong>{' '}
                or unlock permanent hosting peace of mind with our{' '}
                <strong className="text-amber-300 font-semibold">
                  ₹2,000 one-time lifetime storage, service &amp; server plan
                </strong>
                .
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: OTHER APPS CRAFTED BY BHUPENDRA (LIVE SHEET SHOWCASE)
         ===================================================================== */}
      <section className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-mono tracking-wide text-blue-700 dark:text-sky-400 font-semibold">
              Circuit Developer Studio · More Live Creations
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Other Apps Built by Bhupendra
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              Ye kuch aur apps aur websites hain jo maine banayi hain — aap chahein to kisi bhi app
              icon par tap karke ya{' '}
              <span className="font-semibold text-slate-900 dark:text-white">Try App</span> dabakar
              live test kar sakte hain.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {localApps.length > 1 && (
              <div
                className="inline-flex flex-wrap gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70"
                role="tablist"
                aria-label="Filter developer apps"
              >
                {platformTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={platformFilter === tab.id}
                    onClick={() => setPlatformFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                      platformFilter === tab.id
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={appsLoading}
              onClick={() => void refreshApps(false)}
              title="Refresh apps from Developer_Apps sheet"
              aria-label="Refresh developer apps"
              className="btn-3d-surface min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${appsLoading ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>
        </div>

        {appsLoading && localApps.length === 0 ? (
          <div
            role="status"
            aria-busy="true"
            aria-label="Loading apps"
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
          >
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="skeleton-card rounded-3xl p-5 flex flex-col justify-between gap-4 min-h-[224px]"
              >
                <div className="flex items-center gap-3">
                  <span className="w-12 h-12 rounded-2xl skeleton-shimmer shrink-0" />
                  <div className="space-y-2 flex-1 min-w-0">
                    <span className="block h-4 w-2/3 rounded-lg skeleton-shimmer" />
                    <span className="block h-3 w-1/2 rounded-lg skeleton-shimmer" />
                  </div>
                </div>
                <div className="space-y-2">
                  <span className="block h-3 w-full rounded-lg skeleton-shimmer" />
                  <span className="block h-3 w-4/5 rounded-lg skeleton-shimmer" />
                </div>
                <span className="block h-10 w-full rounded-2xl skeleton-shimmer" />
              </div>
            ))}
          </div>
        ) : visibleApps.length === 0 ? (
          <div className="glass-3d-card rounded-3xl p-8 text-center space-y-2.5">
            <Rocket className="w-7 h-7 mx-auto text-blue-600 dark:text-sky-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              More Studio Apps Launching Soon
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              New apps added from App Controller are fetched automatically from the{' '}
              <span className="font-mono">Developer_Apps</span> sheet and appear right here for
              one-tap live testing.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
            {visibleApps.map((app) => {
              const safeUrl = getSafeExternalAppUrl(app.appUrl);
              const isExpanded = Boolean(expandedDescriptions[app.id]);
              const longDesc = app.description.length > 150;
              const iconBroken = Boolean(brokenIcons[app.id]);
              const inquiryText = `Namaste Bhupendra ji! Maine About Developer me aapka "${app.name}" app dekha aur mujhe demo / similar custom app banwana hai.`;

              return (
                <Tilt4DCard
                  key={app.id}
                  maxTilt={6}
                  glowColor={
                    app.featured ? 'rgba(245, 196, 81, 0.24)' : 'rgba(37, 99, 235, 0.18)'
                  }
                  className={`rounded-3xl p-5 sm:p-6 flex flex-col justify-between border transition-shadow ${
                    app.featured
                      ? 'bg-gradient-to-b from-[#0b1328] via-[#0e1832] to-[#080f22] text-white border-amber-400/50 shadow-[0_20px_48px_-16px_rgba(29,78,216,0.45),inset_0_1px_0_rgba(253,230,138,0.3)]'
                      : 'glass-3d-card text-slate-900 dark:text-white'
                  }`}
                >
                  <div className="space-y-4">
                    {/* Top Identity: Tap-to-Open App Icon + Title + Unboxed Metadata */}
                    <div className="flex items-start gap-3.5">
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Tap icon to open ${app.name}`}
                          aria-label={`Open ${app.name}`}
                          className="group relative w-16 h-16 rounded-2xl border border-blue-400/35 bg-gradient-to-br from-blue-600 via-indigo-600 to-slate-900 flex items-center justify-center overflow-hidden shadow-[0_8px_20px_-6px_rgba(29,78,216,0.45)] hover:scale-105 active:scale-95 transition-transform shrink-0"
                        >
                          {app.iconUrl && !iconBroken ? (
                            <img loading="lazy" decoding="async"
                              src={app.iconUrl}
                              alt={`${app.name} icon`}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenIcons((prev) => ({ ...prev, [app.id]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="font-display text-2xl font-extrabold text-white select-none">
                              {(app.name.trim()[0] || 'A').toUpperCase()}
                            </span>
                          )}
                          <span className="absolute bottom-1 right-1 w-5 h-5 rounded-lg bg-slate-950/80 text-white flex items-center justify-center opacity-85 group-hover:opacity-100 transition-opacity">
                            <ExternalLink className="w-3 h-3" />
                          </span>
                        </a>
                      ) : null}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[11px] font-mono tracking-wide flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span
                            className={
                              app.featured
                                ? 'text-sky-300 font-semibold'
                                : 'text-blue-700 dark:text-sky-400 font-semibold'
                            }
                          >
                            {app.platform}
                          </span>
                          <span aria-hidden="true" className="opacity-50">
                            ·
                          </span>
                          <span
                            className={
                              app.featured
                                ? 'text-slate-300'
                                : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {app.category}
                          </span>
                          {app.version && (
                            <>
                              <span aria-hidden="true" className="opacity-50">
                                ·
                              </span>
                              <span
                                className={`tabular-nums ${
                                  app.featured
                                    ? 'text-slate-300'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {app.version}
                              </span>
                            </>
                          )}
                          {app.featured && (
                            <>
                              <span aria-hidden="true" className="opacity-50">
                                ·
                              </span>
                              <span className="text-amber-300 font-bold">Featured</span>
                            </>
                          )}
                        </div>

                        <h3 className="font-display text-lg font-bold tracking-tight leading-snug">
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline underline-offset-4"
                            >
                              {app.name}
                            </a>
                          ) : (
                            app.name
                          )}
                        </h3>
                      </div>
                    </div>

                    {/* App Description */}
                    <div className="space-y-1.5">
                      <p
                        className={`text-xs sm:text-[13px] leading-relaxed ${
                          app.featured
                            ? 'text-slate-300'
                            : 'text-slate-600 dark:text-slate-300'
                        } ${!isExpanded && longDesc ? 'line-clamp-3' : ''}`}
                      >
                        {app.description}
                      </p>
                      {longDesc && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedDescriptions((prev) => ({
                              ...prev,
                              [app.id]: !isExpanded,
                            }))
                          }
                          className={`text-[11px] font-semibold ${
                            app.featured
                              ? 'text-sky-300 hover:text-sky-200'
                              : 'text-blue-700 dark:text-sky-400 hover:underline'
                          }`}
                        >
                          {isExpanded ? 'Show less' : 'Read full description'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Interactive Actions Row */}
                  <div className="pt-5 mt-auto flex items-center gap-2">
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex-1 min-h-[42px] px-3.5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          app.featured
                            ? 'bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 shadow-[0_4px_0_#92400e,0_10px_20px_-6px_rgba(245,158,11,0.5)] active:translate-y-[2px] transition-all'
                            : 'btn-3d-royal'
                        }`}
                      >
                        {app.ctaLabel || 'Try App'}
                        <ArrowUpRight className="w-4 h-4 shrink-0" />
                      </a>
                    )}

                    {app.whatsappInquiry && (
                      <a
                        href={buildWhatsAppUrl(inquiryText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Ask Bhupendra for a demo or similar app on WhatsApp"
                        aria-label={`WhatsApp inquiry for ${app.name}`}
                        className={`min-h-[42px] w-11 rounded-2xl border flex items-center justify-center shrink-0 transition-colors ${
                          app.featured
                            ? 'border-white/20 bg-white/10 hover:bg-white/18 text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => setQrApp(app)}
                      title="Open QR Code & Share App Link"
                      aria-label={`QR code and share options for ${app.name}`}
                      className={`min-h-[42px] w-11 rounded-2xl border flex items-center justify-center shrink-0 transition-colors ${
                        app.featured
                          ? 'border-white/20 bg-white/10 hover:bg-white/18 text-sky-300'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/30 text-blue-700 dark:text-sky-400'
                      }`}
                    >
                      <QrCode className="w-4 h-4" />
                    </button>
                  </div>
                </Tilt4DCard>
              );
            })}
          </div>
        )}
      </section>

      {/* =====================================================================
          SECTION 3: TRANSPARENT PRICING & SERVER PLANS (4D TILT CARDS)
         ===================================================================== */}
      <section className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-blue-700 dark:text-sky-400 font-semibold">
              Transparent Pricing &amp; Server Plans · Reference Advantage
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Website, App &amp; Cloud Server Subscriptions
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Honest, accessible pricing for clients coming through a reference — paired with
              flexible yearly maintenance or a one-time lifetime Cloud Server &amp; Auto-Backup
              option.
            </p>
          </div>
        </div>

        {/* Interactive Bundle Calculator Strip */}
        <div className="glass-3d-card rounded-3xl p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quick Package Estimator
            </div>
            <div
              className="inline-flex flex-wrap gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70"
              role="group"
              aria-label="Choose bundle estimate"
            >
              {(
                [
                  { id: 'ref_lifetime' as BundleMode, label: 'Build + Lifetime Server' },
                  { id: 'ref_yearly' as BundleMode, label: 'Build + Yearly Server' },
                  { id: 'lifetime_only' as BundleMode, label: 'Lifetime Server Only' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBundleMode(opt.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                    bundleMode === opt.id
                      ? 'bg-blue-600 text-white shadow-[0_3px_10px_rgba(37,99,235,0.35)]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 pt-2 xl:pt-0 border-t xl:border-t-0 border-slate-200/80 dark:border-slate-800">
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {bundleSummary.label}
              </div>
              <div className="font-mono tabular-nums text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-amber-300">
                {bundleSummary.totalRange}
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                {bundleSummary.recurring}
              </div>
            </div>
            <a
              href={buildWhatsAppUrl(bundleSummary.msg)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-3d-royal px-4 py-3 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              Book Package on WhatsApp
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* 3 Interactive 4D Tilt Pricing Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          {PLANS.map((plan) => (
            <Tilt4DCard
              key={plan.code}
              maxTilt={6}
              glowColor={
                plan.featured ? 'rgba(245, 196, 81, 0.24)' : 'rgba(56, 189, 248, 0.18)'
              }
              className={`rounded-3xl p-6 flex flex-col justify-between border transition-shadow ${
                plan.featured
                  ? 'bg-gradient-to-b from-[#0b1328] via-[#0e1730] to-[#080f22] text-white border-amber-400/55 shadow-[0_22px_50px_-16px_rgba(29,78,216,0.5),inset_0_1px_0_rgba(253,230,138,0.35)]'
                  : 'bg-white/95 dark:bg-[#0b1326] text-slate-900 dark:text-white border-slate-200/90 dark:border-slate-700/80 shadow-[0_14px_34px_-16px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_18px_38px_-16px_rgba(2,6,23,0.75),inset_0_1px_0_rgba(148,163,184,0.14)]'
              }`}
            >
              <div className="space-y-4">
                {/* Plan Code & Optional Lifetime Label (Unboxed clean metadata) */}
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-[0.18em]">
                  <span
                    className={
                      plan.featured
                        ? 'text-sky-300 font-bold'
                        : 'text-blue-700 dark:text-sky-400 font-bold'
                    }
                  >
                    {plan.code}
                  </span>
                  {plan.tag && (
                    <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                      <Sparkles className="w-3 h-3" />
                      {plan.tag}
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="font-display text-xl font-bold tracking-tight leading-snug">
                    {plan.title}
                  </h3>
                  <div
                    className={`mt-3 font-mono tabular-nums text-3xl font-extrabold tracking-tight ${
                      plan.featured
                        ? 'text-amber-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {plan.price}
                  </div>
                  <p
                    className={`mt-1 text-xs font-medium ${
                      plan.featured
                        ? 'text-sky-300'
                        : 'text-blue-700 dark:text-sky-400'
                    }`}
                  >
                    {plan.billingNote}
                  </p>
                </div>

                <hr
                  className={
                    plan.featured
                      ? 'border-white/12'
                      : 'border-slate-200/90 dark:border-slate-800'
                  }
                />

                <p
                  className={`text-xs sm:text-[13px] leading-relaxed ${
                    plan.featured
                      ? 'text-slate-300'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {plan.summary}
                </p>

                <ul className="space-y-2.5 pt-1">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className={`flex items-start gap-2.5 text-xs leading-relaxed ${
                        plan.featured
                          ? 'text-slate-200'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Check
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          plan.featured
                            ? 'text-amber-300'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-6 mt-auto">
                <a
                  href={buildWhatsAppUrl(plan.whatsappMsg)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-full py-3 px-4 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                    plan.featured
                      ? 'bg-gradient-to-b from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white shadow-[0_4px_0_#881337,0_10px_22px_-6px_rgba(225,29,72,0.55),inset_0_1px_0_rgba(255,255,255,0.28)] active:translate-y-[2px]'
                      : 'btn-3d-surface text-slate-900 dark:text-amber-200 hover:text-blue-700 dark:hover:text-amber-100'
                  }`}
                >
                  Select Plan on WhatsApp
                  <ArrowUpRight className="w-4 h-4" />
                </a>
              </div>
            </Tilt4DCard>
          ))}
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: ENGINEERING STANDARD — 4 INTERACTIVE 3D PILLARS
         ===================================================================== */}
      <section className="space-y-5">
        <div className="space-y-1.5">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-700 dark:text-amber-300 font-semibold">
            Circuit Developer Studio · Engineering Standard
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Where Royal Aesthetics Meet Modern Performance
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {ENGINEERING_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <Tilt4DCard
                key={pillar.num}
                maxTilt={5}
                glowColor="rgba(37, 99, 235, 0.16)"
                className="glass-3d-card rounded-3xl p-6"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <span className="font-mono text-xs font-bold tracking-widest text-blue-700 dark:text-sky-400">
                    {pillar.num}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/60 flex items-center justify-center text-blue-700 dark:text-sky-300 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {pillar.description}
                </p>
              </Tilt4DCard>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: DIRECT CONNECT HUB & PERMANENT RIGHTS FOOTER
         ===================================================================== */}
      <Tilt4DCard
        maxTilt={3}
        glowColor="rgba(245, 196, 81, 0.16)"
        className="rounded-3xl bg-gradient-to-br from-[#070e20] via-[#0c1630] to-[#081024] border border-amber-400/35 p-6 sm:p-9 text-white shadow-[0_24px_60px_-18px_rgba(2,6,23,0.75)]"
      >
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-sky-300 font-semibold">
            Start Your Website or App Project
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Connect Directly with Bhupendra Parte
          </h2>
          <p className="text-xs sm:text-sm leading-relaxed text-slate-300">
            Have a reference or want a luxury custom website, installable mobile app, or lifetime
            Cloud Server setup? Message{' '}
            <strong className="text-amber-300 font-semibold">Circuit Developer Studio</strong>{' '}
            directly on WhatsApp, Call, Email, or Instagram.
          </p>
        </div>

        {/* Contact Action Row */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a
            href={buildWhatsAppUrl(
              'Namaste Bhupendra ji! I want to connect regarding a custom website or app project via Circuit Developer Studio.'
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-b from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white text-xs sm:text-sm font-bold shadow-[0_4px_0_#881337,0_10px_22px_-6px_rgba(225,29,72,0.55),inset_0_1px_0_rgba(255,255,255,0.28)] active:translate-y-[2px] transition-all whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp {DEV_PHONE_DISPLAY}
          </a>

          <a
            href={`mailto:${DEV_EMAIL}?subject=${encodeURIComponent(
              'Project Inquiry — Circuit Developer Studio'
            )}`}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-white/8 hover:bg-white/14 border border-amber-300/40 text-amber-200 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Mail className="w-4 h-4 shrink-0" />
            {DEV_EMAIL}
          </a>

          <button
            type="button"
            onClick={() => handleCopy('email', DEV_EMAIL, 'Email address')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-2xl bg-white/8 hover:bg-white/14 border border-white/15 text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap"
            aria-label="Copy developer email"
          >
            {copiedKey === 'email' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Email
              </>
            )}
          </button>

          <a
            href={`https://instagram.com/${DEV_INSTAGRAM}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-white/8 hover:bg-white/14 border border-sky-400/40 text-sky-300 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Instagram className="w-4 h-4 shrink-0" />@{DEV_INSTAGRAM}
          </a>
        </div>

        {/* Location */}
        <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-300 text-center">
          <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>{DEV_LOCATION}</span>
        </div>

        {/* Permanent Rights Footer */}
        <div className="mt-7 pt-5 border-t border-white/12 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-400">
          <p className="text-center sm:text-left">
            © 2026 Permanent App Rights Reserved — Circuit Developer Studio · Developed &amp;
            Owned by Bhupendra Parte ({DEV_PHONE_DISPLAY})
          </p>
          <button
            type="button"
            onClick={onReturnHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Work Workers
          </button>
        </div>
      </Tilt4DCard>

      {/* Discreet Bottom Icon-Only Dock for App Controller & Locked System Modules */}
      {onOpenLockedSection && (
        <div
          className="flex items-center justify-center gap-2.5 pt-1"
          role="navigation"
          aria-label="Protected developer controls"
        >
          {(
            [
              {
                section: 'controller' as SettingsSection,
                label: controllerUnlocked ? 'App Controller (Unlocked)' : 'App Controller (PIN Lock)',
                icon: controllerUnlocked ? (
                  <LockOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                ),
              },
              {
                section: 'permissions' as SettingsSection,
                label: 'Permissions & Connections',
                icon: <KeyRound className="w-4 h-4" />,
              },
              {
                section: 'google_storage' as SettingsSection,
                label: 'Server & Cloud Storage',
                icon: <Server className="w-4 h-4" />,
              },
              {
                section: 'offline' as SettingsSection,
                label: 'Offline Mode & Cache',
                icon: <HardDrive className="w-4 h-4" />,
              },
              {
                section: 'privacy' as SettingsSection,
                label: 'Safety, Escrow Policy & Data',
                icon: <ShieldCheck className="w-4 h-4" />,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.section}
              type="button"
              onClick={() => onOpenLockedSection(item.section)}
              aria-label={item.label}
              title={item.label}
              className="btn-3d-surface w-10 h-10 rounded-xl text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-300 flex items-center justify-center shrink-0"
            >
              {item.icon}
            </button>
          ))}
        </div>
      )}
      {/* =====================================================================
          APP QR CODE & SHARE MODAL
         ===================================================================== */}
      {qrApp && (
        <OverlayPortal>
          <div
            className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-md p-0 sm:p-4`}
            onClick={() => setQrApp(null)}
            role="dialog"
          aria-modal="true"
          aria-labelledby="dev-app-qr-title"
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-blue-200/80 dark:border-blue-500/30 shadow-[0_24px_60px_-16px_rgba(29,78,216,0.4)] overflow-hidden fade-in-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 overflow-hidden flex items-center justify-center shrink-0">
                  {qrApp.iconUrl && !brokenIcons[qrApp.id] ? (
                    <img loading="lazy" decoding="async"
                      src={qrApp.iconUrl}
                      alt={qrApp.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                     
                    />
                  ) : (
                    <span className="font-display font-bold text-white">
                      {(qrApp.name.trim()[0] || 'A').toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <h3 id="dev-app-qr-title" className="font-display text-base font-bold truncate">
                    {qrApp.name}
                  </h3>
                  <p className="text-xs text-blue-100 truncate">
                    {qrApp.platform} · {qrApp.category}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrApp(null)}
                aria-label="Close app QR modal"
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-col items-center justify-center gap-2 py-2">
                {qrImageUrl ? (
                  <img loading="lazy" decoding="async"
                    src={qrImageUrl}
                    alt={`QR code for ${qrApp.name}`}
                    className="w-48 h-48 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white p-2 shadow-sm"
                   
                  />
                ) : (
                  <div className="w-48 h-48 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400">
                    Generating QR...
                  </div>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                  Scan with phone camera to open &amp; try {qrApp.name}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-700 dark:text-slate-300 truncate">
                {qrApp.appUrl}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleCopy(`qr_${qrApp.id}`, qrApp.appUrl, `${qrApp.name} link`)}
                  className="btn-3d-surface min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5"
                >
                  {copiedKey === `qr_${qrApp.id}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Link
                    </>
                  )}
                </button>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `🚀 *${qrApp.name}* (${qrApp.platform})\n${qrApp.description}\n\n🔗 Try Live App: ${qrApp.appUrl}\n\n👨‍💻 Crafted by Bhupendra Parte (Circuit Developer Studio)`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share on WhatsApp
                </a>
              </div>
            </div>
          </div>
          </div>
        </OverlayPortal>
      )}
    </div>
  );
};
