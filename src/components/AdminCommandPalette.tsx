import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Briefcase,
  Compass,
  Crown,
  Database,
  Gift,
  GitFork,
  KeyRound,
  LayoutDashboard,
  QrCode,
  Scale,
  Search,
  Settings,
  Shield,
  Sliders,
  UserCircle,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppView,
  PaymentVerificationRequest,
  PrivateUser,
  PublicProfile,
  SettingsSection,
} from '../types';
import type { AdminConsoleTab } from './AdminDashboardView';
import type { AppControllerTab } from './AppControllerPanel';
import type { MemberInspectorTab } from './AdminMemberInspectorDrawer';
import { getPublicDisplayName, isPrimeAdminEmail } from '../utils/commerceAndProfile';
import { formatINR } from '../utils/geo';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

export interface AdminNavTarget {
  view: AppView;
  consoleTab?: AdminConsoleTab;
  settingsSection?: SettingsSection;
  controllerTab?: AppControllerTab;
  inspectUid?: string;
  inspectTab?: MemberInspectorTab;
}

interface AdminCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  users: PrivateUser[];
  profiles: PublicProfile[];
  paymentRequests: PaymentVerificationRequest[];
  counts: {
    pendingKyc: number;
    pendingWithdrawals: number;
    pendingPayments: number;
    pendingQuals: number;
    disputes: number;
  };
  onSelectTarget: (target: AdminNavTarget) => void;
}

interface CommandItem {
  id: string;
  group: 'Control' | 'Member' | 'Pending Request';
  title: string;
  subtitle: string;
  keywords: string;
  meta?: string;
  icon: React.ReactNode;
  target: AdminNavTarget;
}

export const AdminCommandPalette: React.FC<AdminCommandPaletteProps> = ({
  open,
  onClose,
  users,
  profiles,
  paymentRequests,
  counts,
  onSelectTarget,
}) => {
  useBodyScrollLock(open);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const profileByUid = useMemo(() => {
    const map: Record<string, PublicProfile> = {};
    for (const p of profiles) map[p.uid] = p;
    return map;
  }, [profiles]);

  const controlItems: CommandItem[] = useMemo(
    () => [
      {
        id: 'nav:overview',
        group: 'Control',
        title: 'Action Center (Overview)',
        subtitle: 'Live KPIs, priority queues, and platform shortcuts',
        keywords: 'home dashboard overview kpi action center summary',
        icon: <LayoutDashboard className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        target: { view: 'admin', consoleTab: 'overview' },
      },
      {
        id: 'nav:subscriptions',
        group: 'Control',
        title: 'Subscription Management & Role Switches',
        subtitle: 'Toggle mandatory subscription ON/OFF separately for Workers, Shops & Contractors',
        keywords: 'subscription switch lock free worker shop contractor mandatory plans theme',
        icon: <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        target: { view: 'admin', consoleTab: 'subscriptions' },
      },
      {
        id: 'nav:kyc',
        group: 'Control',
        title: 'KYC Document Vault',
        subtitle: 'Inspect Aadhaar, PAN, GST & approve member verifications',
        keywords: 'kyc verification aadhaar pan gst document approve reject',
        meta: counts.pendingKyc > 0 ? `${counts.pendingKyc} pending` : undefined,
        icon: <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        target: { view: 'admin', consoleTab: 'kyc' },
      },
      {
        id: 'nav:wallets',
        group: 'Control',
        title: 'User Wallets & Payout Requests',
        subtitle: 'Process member UPI withdrawals and direct payouts',
        keywords: 'wallet payout withdrawal upi transfer pay member balance',
        meta: counts.pendingWithdrawals > 0 ? `${counts.pendingWithdrawals} pending` : undefined,
        icon: <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        target: { view: 'admin', consoleTab: 'wallets' },
      },
      {
        id: 'nav:payments',
        group: 'Control',
        title: 'Incoming UPI Payments',
        subtitle: 'Verify Pro subscription & wallet top-up receipts',
        keywords: 'upi payment receipt utr subscription verify topup',
        meta: counts.pendingPayments > 0 ? `${counts.pendingPayments} pending` : undefined,
        icon: <QrCode className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
        target: { view: 'admin', consoleTab: 'payments' },
      },
      {
        id: 'nav:qualifications',
        group: 'Control',
        title: 'Qualification Documents',
        subtitle: 'Approve or reject member marksheets and trade certificates',
        keywords: 'qualification marksheet degree certificate skill approve',
        meta: counts.pendingQuals > 0 ? `${counts.pendingQuals} pending` : undefined,
        icon: <Award className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
        target: { view: 'admin', consoleTab: 'qualifications' },
      },
      {
        id: 'nav:treasury',
        group: 'Control',
        title: 'Shared Admin Treasury Wallet',
        subtitle: 'Unified platform inflows, payouts disbursed & net balance',
        keywords: 'treasury admin wallet revenue profit history ledger balance',
        icon: <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        target: { view: 'wallet' },
      },
      {
        id: 'nav:all_referrals',
        group: 'Control',
        title: 'All-Users Referral Tree & Earnings',
        subtitle: 'Inspect every member referral network and net Admin earnings',
        keywords: 'referral tree network earnings commission all users',
        icon: <GitFork className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
        target: { view: 'referrals' },
      },
      {
        id: 'nav:ref_payouts',
        group: 'Control',
        title: 'Referral Commission Payouts',
        subtitle: 'Mark earned L1/L2/L3 referral commissions as transferred',
        keywords: 'referral commission payout upi transfer',
        icon: <Gift className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        target: { view: 'admin', consoleTab: 'referrals' },
      },
      {
        id: 'nav:instant_referrals',
        group: 'Control',
        title: 'Instant Referrals Monitor & Rules',
        subtitle: 'Live background referral transfers, retry queue & editable bonus rules',
        keywords: 'instant referral signup bonus background transfer rules anti abuse queue',
        icon: <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        target: { view: 'admin', consoleTab: 'instant_referrals' },
      },
      {
        id: 'nav:users',
        group: 'Control',
        title: 'Members Directory',
        subtitle: 'Search all members, inspect 360° profile, plans & account status',
        keywords: 'members users directory manage suspend role pro plan',
        icon: <Users className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        target: { view: 'admin', consoleTab: 'users' },
      },
      {
        id: 'nav:jobs',
        group: 'Control',
        title: 'Jobs Moderation',
        subtitle: 'Pause, reopen, or remove marketplace job postings',
        keywords: 'jobs moderation pause delete reopen listings',
        icon: <Briefcase className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        target: { view: 'admin', consoleTab: 'jobs' },
      },
      {
        id: 'nav:disputes',
        group: 'Control',
        title: 'Escrow Disputes',
        subtitle: 'Settle disputed shifts — release to worker or refund employer',
        keywords: 'dispute escrow settle refund release',
        meta: counts.disputes > 0 ? `${counts.disputes} open` : undefined,
        icon: <Scale className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
        target: { view: 'admin', consoleTab: 'disputes' },
      },
      {
        id: 'nav:commerce',
        group: 'Control',
        title: 'Plans, Coupons & Admin UPI',
        subtitle: 'Edit Pro pricing, L1/L2/L3 referral %, welcome coupon & UPI ID',
        keywords: 'plans pricing subscription coupon discount upi id referral percent',
        icon: <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        target: { view: 'settings', settingsSection: 'controller', controllerTab: 'commerce' },
      },
      {
        id: 'nav:config',
        group: 'Control',
        title: 'API Keys & App Config',
        subtitle: 'Google Maps key pool, banner announcement & support WhatsApp',
        keywords: 'api keys google maps announcement whatsapp config sheet',
        icon: <KeyRound className="w-4 h-4 text-orange-500" />,
        target: { view: 'admin', consoleTab: 'config' },
      },
      {
        id: 'nav:controller',
        group: 'Control',
        title: 'Admin Team, Defaults & PIN Security',
        subtitle: 'Add/manage registered Admins, default UI theme & controller PIN',
        keywords: 'controller admin team register pin security defaults',
        icon: <Sliders className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        target: { view: 'settings', settingsSection: 'controller', controllerTab: 'controls' },
      },
      {
        id: 'nav:storage',
        group: 'Control',
        title: 'Server & Cloud Storage',
        subtitle: 'Apps Script connection, Sheet backups & Drive cleanup',
        keywords: 'server cloud storage google drive sheet backup cleanup',
        icon: <Database className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        target: { view: 'settings', settingsSection: 'google_storage' },
      },
      {
        id: 'nav:profile',
        group: 'Control',
        title: 'My Admin Profile & Photo',
        subtitle: 'Edit your Admin name, phone, city & profile picture saved in Sheet',
        keywords: 'profile photo dp avatar prime super admin details edit',
        icon: <UserCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
        target: { view: 'settings', settingsSection: 'profile' },
      },
      {
        id: 'nav:settings',
        group: 'Control',
        title: 'All System Settings',
        subtitle: 'Appearance, DPI, language, push alerts, permissions & offline sync',
        keywords: 'settings appearance dpi dark mode language notifications permissions',
        icon: <Settings className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        target: { view: 'settings', settingsSection: 'menu' },
      },
      {
        id: 'nav:explore',
        group: 'Control',
        title: 'Live Explore Map & Jobs',
        subtitle: 'Inspect the live marketplace job map as seen by members',
        keywords: 'explore map live jobs marketplace',
        icon: <Compass className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        target: { view: 'explore' },
      },
    ],
    [counts]
  );

  const results: CommandItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return controlItems.slice(0, 10);
    }

    const matchedControls = controlItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );

    const matchedMembers: CommandItem[] = users
      .filter((u) => {
        const prof = profileByUid[u.uid];
        const name = getPublicDisplayName(prof, u.email || '');
        const hay = `${name} ${u.email || ''} ${u.phone || ''} ${u.upiId || ''} ${prof?.city || ''} ${prof?.referralCode || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 8)
      .map((u) => {
        const prof = profileByUid[u.uid];
        const name = getPublicDisplayName(prof, u.email || 'Member');
        const isPrime = Boolean(u.isPrimeAdmin || isPrimeAdminEmail(u.email));
        const isAdm = Boolean(u.isAdmin || isPrime);
        return {
          id: `member:${u.uid}`,
          group: 'Member' as const,
          title: name,
          subtitle: `${u.email}${u.phone ? ` · ${u.phone}` : ''}${u.upiId ? ` · ${u.upiId}` : ''}`,
          keywords: '',
          meta: isPrime ? 'Prime Admin' : isAdm ? 'Admin' : `KYC: ${u.verificationStatus}`,
          icon: <UserCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
          target: {
            view: 'admin',
            consoleTab: 'users',
            inspectUid: u.uid,
            inspectTab: u.verificationStatus === 'pending' && !isAdm ? 'kyc' : 'overview',
          },
        };
      });

    const matchedPending: CommandItem[] = paymentRequests
      .filter((r) => {
        if (r.status !== 'pending') return false;
        const hay = `${r.userName || ''} ${r.utrNumber || ''} ${r.userUpiId || ''} ${r.planName || ''} ${r.finalAmount}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 5)
      .map((r) => ({
        id: `req:${r.id}`,
        group: 'Pending Request' as const,
        title: `${r.userName} · ${formatINR(r.finalAmount)}`,
        subtitle:
          r.purpose === 'withdrawal_request'
            ? `Withdrawal Request · UPI ${r.userUpiId || r.adminUpiId || '—'}`
            : `${r.planName || 'UPI Payment'} · UTR ${r.utrNumber || '—'}`,
        keywords: '',
        meta: 'Pending',
        icon:
          r.purpose === 'withdrawal_request' ? (
            <Wallet className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          ) : (
            <QrCode className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          ),
        target:
          r.purpose === 'withdrawal_request'
            ? { view: 'admin', consoleTab: 'wallets', inspectUid: r.uid, inspectTab: 'wallet' }
            : { view: 'admin', consoleTab: 'payments' },
      }));

    return [...matchedControls, ...matchedMembers, ...matchedPending].slice(0, 14);
  }, [query, controlItems, users, profileByUid, paymentRequests]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (results.length > 0 ? (i + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) =>
          results.length > 0 ? (i - 1 + results.length) % results.length : 0
        );
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        onSelectTarget(results[activeIndex].target);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, results, activeIndex, onSelectTarget, onClose]);

  if (!open) return null;

  return (
    <OverlayPortal>
      <div
        onClick={onClose}
        className={`fixed inset-0 ${OVERLAY_Z.modal} bg-slate-950/60 backdrop-blur-xs flex items-start justify-center pt-[10vh] px-4`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin Quick Jump and Member Search"
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[76vh]"
        >
          {/* Search Bar */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to control, search member name, phone, UPI, or UTR..."
              className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick search"
              className="min-w-[32px] min-h-[32px] rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Results List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {results.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No Admin controls, members, or pending requests match &ldquo;{query}&rdquo;.
              </div>
            ) : (
              results.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onSelectTarget(item.target);
                      onClose();
                    }}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800/90'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center shrink-0">
                        {item.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span className="truncate">{item.title}</span>
                          <span className="text-[10px] font-medium text-slate-400 shrink-0">
                            · {item.group}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.meta && (
                        <span className="text-[11px] font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                          {item.meta}
                        </span>
                      )}
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Subtle Keyboard Hint Footer */}
          <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between text-[11px] text-slate-500">
            <span>Select a member to open their 360° Inspector Drawer immediately</span>
            <span className="hidden sm:inline font-mono">↑↓ Navigate · Enter Open · Esc Close</span>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
};
