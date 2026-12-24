import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  Bookmark,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Code2,
  Compass,
  Crown,
  Database,
  Download,
  FileDown,
  Gift,
  Globe,
  Home,
  KeyRound,
  Layers,
  LayoutGrid,
  Lock,
  LogOut,
  MapPin,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  Tag,
  Trash2,
  Type,
  User,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { LANGUAGES } from '../i18n';
import type { LocalCacheQuickIndex, SyncDeltaSummary } from '../utils/localDataCache';
import {
  ASSETS,
  type AccentTheme,
  type AppAppearanceDefaults,
  type AppDpiScale,
  type AppView,
  type BottomNavStyle,
  type CardStylePreset,
  type CoverTheme,
  type DefaultMapView,
  type DefaultStartTab,
  type DeveloperApp,
  type DriveFileCategory,
  type DriveFolderInfo,
  type NetworkIdentity,
  type DriveStorageStats,
  type DriveStoredFile,
  type HeaderStyle,
  type IdDocType,
  type InstantReferralRules,
  type Job,
  type JobCategory,
  type JobDraft,
  type KycDocumentItem,
  type LanguageCode,
  type LayoutDensity,
  type LocalWorkPrefs,
  type NotificationPreferences,
  type PlatformCommerceConfig,
  type PrivateUser,
  type ProfileGalleryPhoto,
  type PublicProfile,
  type PushDiagnosticsState,
  type QualificationRecord,
  type ReferralCommissionRecord,
  type Review,
  type SettingsSection,
  type SheetSyncSummary,
  type SidebarStyle,
  type TextStylePreset,
  type ThemeMode,
  type UserRole,
  type WorkMode,
} from '../types';
import {
  ACCENT_OPTIONS,
  BOTTOM_NAV_STYLE_OPTIONS,
  CARD_STYLE_OPTIONS,
  DENSITY_OPTIONS,
  DPI_OPTIONS,
  HEADER_STYLE_OPTIONS,
  MAP_VIEW_OPTIONS,
  SIDEBAR_STYLE_OPTIONS,
  START_TAB_OPTIONS,
  TEXT_STYLE_OPTIONS,
  type UserAppearanceOverrides,
} from '../utils/appearancePrefs';
import { formatINR, formatJobWage, type Coordinates } from '../utils/geo';
import { usePWAInstall } from '../hooks/usePWA';
import { AboutDeveloperView } from './AboutDeveloperView';
import {
  AppControllerPanel,
  CONTROLLER_LOCKED_SECTIONS,
  type AppControllerTab,
  type ControllerCandidateUser,
} from './AppControllerPanel';
import { BackgroundPushControlPanel } from './BackgroundPushControlPanel';
import { GoogleCloudStoragePanel } from './GoogleCloudStoragePanel';
import { PermissionsCenterPanel } from './PermissionsCenterPanel';
import { KycDocStatusStrip } from './KycDocStatusStrip';
import type { KycDocVisualStatus } from '../utils/deliveryPopupsAndKycStatus';
import {
  KycVerificationPanel,
  MyReviewsPanel,
  ProfileEditorPanel,
  SocialLinksPanel,
} from './ProfilePanels';
import { PWAInstallPanel } from './PWAControls';
import { ThemeStageBanner } from './ThemeStageBanner';

interface SettingsViewProps {
  mode?: 'profile' | 'settings';
  activeSection: SettingsSection;
  onSelectSection: (section: SettingsSection) => void;
  uid: string | null;
  isAdmin: boolean;
  isPrimeAdmin?: boolean;
  userDisplayName: string;
  userEmail: string;
  userPhotoURL?: string | null;
  publicProfile: PublicProfile | null;
  privateUser: PrivateUser | null;
  reviews: Review[];
  allPublicProfiles?: PublicProfile[];
  adminCandidateUsers?: ControllerCandidateUser[];
  referralCommissions?: ReferralCommissionRecord[];
  instantReferralRules?: InstantReferralRules;
  appShareUrl?: string;
  onInspectMember?: (uid: string) => void;
  savedJobs: Job[];
  cachedJobsCount: number;
  offlineDrafts: JobDraft[];
  availableBalance: number;
  unreadNotifCount: number;
  appDefaults: AppAppearanceDefaults;
  userOverrides: UserAppearanceOverrides;
  dpiScale: AppDpiScale;
  themeMode: ThemeMode;
  accentTheme: AccentTheme;
  textStyle: TextStylePreset;
  cardStyle: CardStylePreset;
  layoutDensity: LayoutDensity;
  bottomNavStyle: BottomNavStyle;
  headerStyle: HeaderStyle;
  sidebarStyle: SidebarStyle;
  reducedMotion: boolean;
  tactileFeedback: boolean;
  notifSoundEnabled: boolean;
  language: LanguageCode;
  workPrefs: LocalWorkPrefs;
  userCoords: Coordinates | null;
  pushStatus: NotificationPermission | 'unsupported';
  isOnline: boolean;
  onRequireAuth: () => void;
  onRequestLocation: () => void;
  onSignOut: () => void;
  onNavigateView: (view: AppView) => void;
  onOpenNotifications: () => void;
  onOpenJob: (job: Job) => void;
  onToggleSaveJob: (jobId: string) => void;
  onChangeWorkPrefs: (next: LocalWorkPrefs) => void;
  onChangeDpi: (dpi: AppDpiScale) => void;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onChangeAccent: (accent: AccentTheme) => void;
  onChangeTextStyle: (style: TextStylePreset) => void;
  onChangeCardStyle: (style: CardStylePreset) => void;
  onChangeDensity: (density: LayoutDensity) => void;
  onChangeBottomNavStyle: (style: BottomNavStyle) => void;
  onChangeHeaderStyle: (style: HeaderStyle) => void;
  onChangeSidebarStyle: (style: SidebarStyle) => void;
  onChangeReducedMotion: (val: boolean) => void;
  onChangeTactileFeedback: (val: boolean) => void;
  onToggleNotifSound: () => void;
  onChangeStartTab: (tab: DefaultStartTab) => void;
  onChangeMapView: (mapView: DefaultMapView) => void;
  onResetAppearanceToDefaults: () => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onEnablePush: () => Promise<void>;
  onSaveProfile: (
    pub: Partial<{
      displayName: string;
      publicDisplayName: string;
      businessName: string;
      role: UserRole;
      networkIdentity: NetworkIdentity;
      city: string;
      skills: string[];
      bio: string;
      avatarUrl: string;
      coverTheme: CoverTheme;
      websiteUrl: string;
      socialWhatsApp: string;
      socialLinkedIn: string;
      socialInstagram: string;
      instagramHandle: string;
      instagramUrl: string;
      profilePhotos: ProfileGalleryPhoto[];
      qualifications: QualificationRecord[];
      availableForWork: boolean;
      extra: Record<string, unknown>;
    }>,
    priv: Partial<{
      email: string;
      role: UserRole;
      networkIdentity: NetworkIdentity;
      phone: string;
      fullAddress: string;
      upiId: string;
      pinHash: string;
      pinSalt: string;
      hasPin: boolean;
      pinSetAt: string;
      extra: Record<string, unknown>;
    }>,
    opts?: {
      stagedAvatarFile?: File | null;
      taskLabel?: string;
    }
  ) => Promise<void>;
  onUploadAadhaarPhoto?: (side: 'front' | 'back', file: File) => Promise<{
    fileId: string;
    url: string;
    sizeBytes: number;
  } | null>;
  onSaveAadhaarDraft: (data: {
    idLastFour: string;
    aadhaarMasked: string;
    aadhaarFrontFileId?: string;
    aadhaarFrontUrl?: string;
    aadhaarBackFileId?: string;
    aadhaarBackUrl?: string;
    businessRegNote?: string;
  }) => Promise<void>;
  onDeleteAadhaarData: (target: 'front' | 'back' | 'all') => Promise<void>;
  onSubmitVerification: (data: {
    idType: IdDocType;
    idLastFour: string;
    businessRegNote: string;
    aadhaarMasked?: string;
    aadhaarHash?: string;
    aadhaarFrontFileId?: string;
    aadhaarFrontUrl?: string;
    aadhaarBackFileId?: string;
    aadhaarBackUrl?: string;
    draftFrontFile?: File | null;
    draftBackFile?: File | null;
    kycDocuments?: KycDocumentItem[];
  }) => Promise<void>;
  onSaveKycDocuments?: (
    docs: KycDocumentItem[],
    opts?: {
      businessRegNote?: string;
      markPending?: boolean;
      aadhaarHash?: string;
      optFrontFile?: File | null;
      optBackFile?: File | null;
      targetDocId?: string;
    }
  ) => Promise<void>;
  onRequestConfirm?: (opts: {
    title: string;
    description: string;
    details?: string[];
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: 'confirm' | 'destructive' | 'info';
    onConfirm: () => void | Promise<void>;
  }) => void;
  onClearOfflineCache: () => void | Promise<void>;
  onForceFullResync?: () => void | Promise<void>;
  cacheQuickIndex?: LocalCacheQuickIndex | null;
  syncDeltaSummary?: SyncDeltaSummary | null;
  onExportAccountData: () => void;
  appsScriptUrl: string;
  workspaceLoading: boolean;
  spreadsheetUrl: string | null;
  driveFolderUrl: string | null;
  driveFiles: DriveStoredFile[];
  driveFolders: DriveFolderInfo[];
  lastSheetSync: SheetSyncSummary | null;
  sheetCounts: {
    jobs: number;
    profiles: number;
    applications: number;
    transactions: number;
    reviews: number;
  };
  onSaveAppsScriptUrl: (url: string) => Promise<void>;
  onTestAppsScript: () => Promise<void>;
  onCheckSession: () => Promise<void>;
  onRefreshWorkspace: () => void;
  onRequestSaveUserDetails: () => void;
  onRequestUploadDriveFile: (
    file: File,
    category: DriveFileCategory,
    folderName?: string
  ) => void;
  onRequestUploadAvatar: (file: File) => void;
  onRequestDeleteDriveFile: (file: DriveStoredFile) => void;
  onUpdateDriveFile: (params: {
    fileId: string;
    name?: string;
    category?: DriveFileCategory;
    folderName?: string;
  }) => Promise<void>;
  onCreateDriveFolder: (folderName: string) => Promise<void>;
  onRefreshDriveFolders: () => Promise<void>;
  onUseDriveFileAsAvatar: (file: DriveStoredFile) => Promise<void>;
  publicConfig: Record<string, string>;
  hasEnvMapsKey: boolean;
  onConfigUpdated: (nextPublicConfig: Record<string, string>) => void;
  onNotify?: (message: string) => void;
  controllerUnlocked: boolean;
  onControllerUnlocked: () => void;
  onLockController: () => void;
  allJobs?: Job[];
  storageStats?: DriveStorageStats | null;
  onRefreshStorageStats?: () => Promise<void>;
  onSetupCleanupTrigger?: () => Promise<void>;
  onRunManualCleanup?: () => Promise<void>;
  activeMapsKeyIndex?: number;
  onShiftMapsKey?: () => void;
  onOpenShareApp?: () => void;
  developerApps?: DeveloperApp[];
  onDeveloperAppsChanged?: (apps: DeveloperApp[]) => void;
  onAppDefaultsSaved?: (
    publicConfig: Record<string, string>,
    defaults: AppAppearanceDefaults,
    savedToSheet: boolean
  ) => void;
  onApplyDefaultsToMyView?: (defaults: AppAppearanceDefaults) => void;
  onOpenResume?: (uid: string) => void;
  currentCommerceConfig?: PlatformCommerceConfig;
  showSubscriptionUi?: boolean;
  onCommerceConfigSaved?: (
    publicConfig: Record<string, string>,
    commerceConfig: PlatformCommerceConfig,
    savedToSheet: boolean
  ) => void;
  notifPrefs: NotificationPreferences;
  pushDiagnostics: PushDiagnosticsState;
  onChangeNotifPrefs: (next: NotificationPreferences) => void;
  onDisableBackgroundPush: () => Promise<void>;
  onScheduleTestPush: (delaySec: number) => Promise<{ ok: boolean; message?: string }>;
  onOpenStartupPermissions: () => void;
  onRefreshPushDiagnostics: () => Promise<void>;
  queuedTasksCount?: number;
  onOpenSyncQueue?: () => void;
  requestedControllerTab?: { tab: AppControllerTab; nonce: number } | null;
}

const SECTION_META: Record<Exclude<SettingsSection, 'menu'>, { title: string; subtitle: string }> = {
  profile: {
    title: 'My Profile & Registration',
    subtitle: 'Personal details, work identity, shop info, skills, and cover banner.',
  },
  verification: {
    title: 'ID & Shop Verification (KYC)',
    subtitle: 'Verify your identity or business registration for a platform trust badge.',
  },
  permissions: {
    title: 'Permissions & Connections',
    subtitle: 'Manage Server connection, Sign-In session check, GPS location, and browser alert permissions.',
  },
  google_storage: {
    title: 'Server & Cloud Storage',
    subtitle: 'Manage Server configuration, data storage, auto-cleanup, and API keys.',
  },
  reviews: {
    title: 'My Ratings & Reviews',
    subtitle: 'Verified star scores and feedback from completed shifts.',
  },
  social: {
    title: 'Social Links & Invites',
    subtitle: 'WhatsApp, LinkedIn, Instagram handles and referral sharing.',
  },
  saved_jobs: {
    title: 'Saved / Bookmarked Jobs',
    subtitle: 'Quick access to local jobs you bookmarked — available offline too.',
  },
  work_prefs: {
    title: 'Work, Startup & Map Preferences',
    subtitle: 'Default startup page, Explore map view, distance units, card layout, and work radius.',
  },
  appearance: {
    title: 'DPI Scale, Themes & Text Style',
    subtitle: 'Customize Android-style DPI (400–600), fonts, 8 accent themes, card style, and dark mode.',
  },
  language: {
    title: 'Language / भाषा',
    subtitle: 'Choose your preferred interface language (includes RTL support).',
  },
  notifications: {
    title: 'Notifications, Sound & Comfort',
    subtitle: 'Browser alerts, notification sound chimes, reduced motion, and tactile press feedback.',
  },
  install: {
    title: 'Install Work Workers App',
    subtitle: 'Install on Android, iPhone, or Desktop for full-screen standalone launch.',
  },
  offline: {
    title: 'Offline Mode, Cache & Sync Queue',
    subtitle: 'Manage cached jobs, offline drafts, and background upload/save tasks queued offline.',
  },
  privacy: {
    title: 'Safety, Escrow Policy & Data',
    subtitle: 'Escrow protection guide, safety checklist, and account data export.',
  },
  controller: {
    title: 'App Controller (PIN & Admin Registry)',
    subtitle: 'Unlock protected system settings, register multiple admins in Sheets, and change your 6-digit PIN.',
  },
  about_developer: {
    title: 'About Developer · Circuit Developer Studio',
    subtitle: 'Bhupendra Parte · Custom Websites, Installable Apps & Managed Cloud Server Plans.',
  },
};

interface SettingsRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  value?: string;
  locked?: boolean;
  active?: boolean;
  onClick: () => void;
}

const SettingsRow: React.FC<SettingsRowProps> = ({
  icon,
  title,
  subtitle,
  value,
  locked,
  active,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full min-h-[56px] px-4 py-3 flex items-center gap-3.5 text-left app-row-tap transition-colors ${
      active
        ? 'brand-soft'
        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-900 dark:text-slate-100'
    }`}
  >
    <div
      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
        active
          ? 'bg-white/80 dark:bg-slate-900/60 brand-text'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
      }`}
    >
      {icon}
    </div>
    <div className="min-w-0 flex-1">
      <div className="text-sm font-semibold truncate flex items-center gap-1.5">
        <span className="truncate">{title}</span>
      </div>
      {subtitle && (
        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{subtitle}</div>
      )}
    </div>
    {locked && (
      <span
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0"
        title="Locked by App Controller PIN"
      >
        <Lock className="w-3.5 h-3.5" />
      </span>
    )}
    {value && (
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
        {value}
      </span>
    )}
    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
  </button>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  mode = 'settings',
  activeSection,
  onSelectSection,
  uid,
  isAdmin,
  isPrimeAdmin = false,
  userDisplayName,
  userEmail,
  userPhotoURL,
  publicProfile,
  privateUser,
  reviews,
  allPublicProfiles = [],
  adminCandidateUsers = [],
  referralCommissions = [],
  instantReferralRules,
  appShareUrl,
  onInspectMember,
  savedJobs,
  cachedJobsCount,
  offlineDrafts,
  availableBalance,
  unreadNotifCount,
  appDefaults,
  userOverrides,
  dpiScale,
  themeMode,
  accentTheme,
  textStyle,
  cardStyle,
  layoutDensity,
  bottomNavStyle,
  headerStyle,
  sidebarStyle,
  reducedMotion,
  tactileFeedback,
  notifSoundEnabled,
  language,
  workPrefs,
  userCoords,
  pushStatus,
  isOnline,
  onRequireAuth,
  onRequestLocation,
  onSignOut,
  onNavigateView,
  onOpenNotifications,
  onOpenJob,
  onToggleSaveJob,
  onChangeWorkPrefs,
  onChangeDpi,
  onChangeThemeMode,
  onChangeAccent,
  onChangeTextStyle,
  onChangeCardStyle,
  onChangeDensity,
  onChangeBottomNavStyle,
  onChangeHeaderStyle,
  onChangeSidebarStyle,
  onChangeReducedMotion,
  onChangeTactileFeedback,
  onToggleNotifSound,
  onChangeStartTab,
  onChangeMapView,
  onResetAppearanceToDefaults,
  onChangeLanguage,
  onEnablePush,
  onSaveProfile,
  onUploadAadhaarPhoto,
  onSaveAadhaarDraft,
  onDeleteAadhaarData,
  onSubmitVerification,
  onSaveKycDocuments,
  onRequestConfirm,
  onClearOfflineCache,
  onForceFullResync,
  cacheQuickIndex = null,
  syncDeltaSummary = null,
  onExportAccountData,
  appsScriptUrl,
  workspaceLoading,
  spreadsheetUrl,
  driveFolderUrl,
  driveFiles,
  driveFolders,
  lastSheetSync,
  sheetCounts,
  onSaveAppsScriptUrl,
  onTestAppsScript,
  onCheckSession,
  onRefreshWorkspace,
  onRequestSaveUserDetails,
  onRequestUploadDriveFile,
  onRequestUploadAvatar,
  onRequestDeleteDriveFile,
  onUpdateDriveFile,
  onCreateDriveFolder,
  onRefreshDriveFolders,
  onUseDriveFileAsAvatar,
  publicConfig,
  hasEnvMapsKey,
  onConfigUpdated,
  onNotify,
  controllerUnlocked,
  onControllerUnlocked,
  onLockController,
  allJobs = [],
  storageStats = null,
  onRefreshStorageStats,
  onSetupCleanupTrigger,
  onRunManualCleanup,
  activeMapsKeyIndex,
  onShiftMapsKey,
  onOpenShareApp,
  developerApps,
  onDeveloperAppsChanged,
  onAppDefaultsSaved,
  onApplyDefaultsToMyView,
  onOpenResume,
  currentCommerceConfig,
  showSubscriptionUi = true,
  onCommerceConfigSaved,
  notifPrefs,
  pushDiagnostics,
  onChangeNotifPrefs,
  onDisableBackgroundPush,
  onScheduleTestPush,
  onOpenStartupPermissions,
  onRefreshPushDiagnostics,
  queuedTasksCount = 0,
  onOpenSyncQueue,
  requestedControllerTab = null,
}) => {
  const { isInstalled, isInstallable, isIOS, isAndroid } = usePWAInstall();
  const [searchQuery, setSearchQuery] = useState('');
  const [controllerInitialTab, setControllerInitialTab] = useState<AppControllerTab>('controls');
  const [requestedKycDoc, setRequestedKycDoc] = useState<{
    docType: Exclude<IdDocType, 'none'>;
    status: KycDocVisualStatus;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (requestedControllerTab?.tab) {
      setControllerInitialTab(requestedControllerTab.tab);
    }
  }, [requestedControllerTab]);

  const handleOpenKycForDoc = (
    docType?: Exclude<IdDocType, 'none'>,
    status?: KycDocVisualStatus
  ) => {
    if (docType && status) {
      setRequestedKycDoc({ docType, status, nonce: Date.now() });
    }
    onSelectSection('verification');
  };

  const currentLangLabel =
    LANGUAGES.find((l) => l.code === language)?.nativeLabel || 'English';

  const hasCustomAppearance = Object.keys(userOverrides).length > 0;
  const activeTextStyleMeta =
    TEXT_STYLE_OPTIONS.find((item) => item.key === textStyle) || TEXT_STYLE_OPTIONS[0];
  const activeCardStyleMeta =
    CARD_STYLE_OPTIONS.find((item) => item.key === cardStyle) || CARD_STYLE_OPTIONS[0];
  const activeAccentMeta =
    ACCENT_OPTIONS.find((item) => item.key === accentTheme) || ACCENT_OPTIONS[0];
  const activeStartTabMeta =
    START_TAB_OPTIONS.find((item) => item.key === workPrefs.defaultStartTab) ||
    START_TAB_OPTIONS[0];

  const myReviews = uid ? reviews.filter((r) => r.targetUid === uid) : [];
  const avgRating =
    myReviews.length > 0
      ? `${(myReviews.reduce((s, r) => s + r.rating, 0) / myReviews.length).toFixed(1)} ★`
      : 'New';

  const membershipSummary = useMemo(() => {
    if (!uid || !publicProfile) {
      return { value: 'Plans', subtitle: 'View membership tiers, coupons & referral rewards' };
    }
    const status = publicProfile.subscriptionStatus;
    const planLabel = (publicProfile.subscriptionPlanName || 'Pro').trim();
    if (status === 'active') {
      const expMs = publicProfile.subscriptionExpiresAt
        ? Date.parse(publicProfile.subscriptionExpiresAt)
        : NaN;
      const daysLeft = Number.isFinite(expMs)
        ? Math.max(0, Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000)))
        : null;
      return {
        value: daysLeft !== null ? `${planLabel} · ${daysLeft}d` : planLabel,
        subtitle:
          daysLeft !== null
            ? `Active ${planLabel} membership · ${daysLeft} days left · Renew or upgrade`
            : `Active ${planLabel} membership · Manage benefits & invoices`,
      };
    }
    if (status === 'expired') {
      return {
        value: 'Expired',
        subtitle: 'Renew membership plan to unlock full job & network access',
      };
    }
    return {
      value: 'Free',
      subtitle: 'Upgrade plan, apply discount coupons & track membership validity',
    };
  }, [uid, publicProfile]);

  const appsScriptConnected = Boolean(appsScriptUrl);
  const activePermissionsCount = [
    appsScriptConnected,
    Boolean(uid),
    Boolean(userCoords),
    pushStatus === 'granted',
  ].filter(Boolean).length;

  const isProfileMode = mode === 'profile';

  // Desktop master-detail defaults to 'profile' in Profile hub and 'appearance' in Settings hub
  const desktopDetailSection: Exclude<SettingsSection, 'menu'> =
    activeSection === 'menu' ? (isProfileMode ? 'profile' : 'appearance') : activeSection;

  const openControllerOnTab = (tab: AppControllerTab) => {
    setControllerInitialTab(tab);
    onSelectSection('controller');
  };

  const renderSectionDetail = (section: Exclude<SettingsSection, 'menu'>) => {
    if (section === 'controller' || (CONTROLLER_LOCKED_SECTIONS.has(section) && !controllerUnlocked)) {
      return (
        <AppControllerPanel
          unlocked={controllerUnlocked}
          pendingSectionLabel={section === 'controller' ? null : SECTION_META[section].title}
          appsScriptConnected={appsScriptConnected}
          enabledPermissionsCount={activePermissionsCount}
          cachedJobsCount={cachedJobsCount}
          onUnlocked={onControllerUnlocked}
          onLock={onLockController}
          onOpenProtectedSection={(target) => onSelectSection(target)}
          onDeveloperAppsChanged={onDeveloperAppsChanged}
          onOpenAboutDeveloper={() => onSelectSection('about_developer')}
          currentAppDefaults={appDefaults}
          onAppDefaultsSaved={onAppDefaultsSaved}
          onApplyDefaultsToMyView={onApplyDefaultsToMyView}
          currentCommerceConfig={currentCommerceConfig}
          onCommerceConfigSaved={onCommerceConfigSaved}
          existingUsers={adminCandidateUsers}
          isPrimeAdmin={isPrimeAdmin}
          initialTab={section === 'controller' ? controllerInitialTab : 'controls'}
          onToast={onNotify}
        />
      );
    }

    switch (section) {
      case 'profile':
        return (
          <ProfileEditorPanel
            uid={uid}
            isAdmin={isAdmin}
            isPrimeAdmin={isPrimeAdmin}
            userEmail={userEmail}
            publicProfile={publicProfile}
            privateUser={privateUser}
            reviews={reviews}
            allPublicProfiles={allPublicProfiles}
            referralCommissions={referralCommissions}
            commerceConfig={currentCommerceConfig}
            instantReferralRules={instantReferralRules}
            appShareUrl={appShareUrl}
            appsScriptConnected={appsScriptConnected}
            onRequireAuth={onRequireAuth}
            onOpenAppsScriptSetup={() => onSelectSection('google_storage')}
            onOpenKycSection={isAdmin ? undefined : handleOpenKycForDoc}
            onOpenResume={!isAdmin && uid && onOpenResume ? () => onOpenResume(uid) : undefined}
            onInspectMember={onInspectMember}
            onOpenReferralsHub={() => onNavigateView('referrals')}
            onNotify={onNotify}
            onRequestUploadAvatar={onRequestUploadAvatar}
            onSaveProfile={onSaveProfile}
          />
        );

      case 'verification':
        return (
          <KycVerificationPanel
            uid={uid}
            isAdmin={isAdmin}
            privateUser={privateUser}
            appsScriptConnected={appsScriptConnected}
            kycFiles={isAdmin ? driveFiles.filter((f) => f.category === 'kyc_document') : []}
            onRequireAuth={onRequireAuth}
            onOpenAppsScriptSetup={() => onSelectSection('google_storage')}
            onRequestUploadKycDoc={(file) => onRequestUploadDriveFile(file, 'kyc_document')}
            onUploadAadhaarPhoto={onUploadAadhaarPhoto}
            onSaveAadhaarDraft={onSaveAadhaarDraft}
            onDeleteAadhaarData={onDeleteAadhaarData}
            onSubmitVerification={onSubmitVerification}
            onSaveKycDocuments={onSaveKycDocuments}
            onRequestConfirm={onRequestConfirm}
            requestedDocFocus={requestedKycDoc}
          />
        );

      case 'permissions':
        return (
          <PermissionsCenterPanel
            uid={uid}
            userEmail={userEmail}
            appsScriptUrl={appsScriptUrl}
            spreadsheetUrl={spreadsheetUrl}
            driveFolderUrl={driveFolderUrl}
            driveFilesCount={driveFiles.length}
            userCoords={userCoords}
            pushStatus={pushStatus}
            pushDiagnostics={pushDiagnostics}
            onRequireAuth={onRequireAuth}
            onCheckSession={onCheckSession}
            onOpenGoogleStorage={() => onSelectSection('google_storage')}
            onRequestLocation={onRequestLocation}
            onEnablePush={onEnablePush}
            onOpenStartupPermissions={onOpenStartupPermissions}
            onOpenPushSettings={() => onSelectSection('notifications')}
          />
        );

      case 'google_storage':
        return (
          <GoogleCloudStoragePanel
            uid={uid}
            isAdmin={isAdmin}
            appsScriptUrl={appsScriptUrl}
            workspaceLoading={workspaceLoading}
            spreadsheetUrl={spreadsheetUrl}
            driveFolderUrl={driveFolderUrl}
            driveFiles={driveFiles}
            driveFolders={driveFolders}
            lastSheetSync={lastSheetSync}
            counts={sheetCounts}
            onSaveAppsScriptUrl={onSaveAppsScriptUrl}
            onTestAppsScript={onTestAppsScript}
            onCheckSession={onCheckSession}
            onRequireAuth={onRequireAuth}
            onRefreshWorkspace={onRefreshWorkspace}
            onRequestSaveUserDetails={onRequestSaveUserDetails}
            onRequestUploadFile={onRequestUploadDriveFile}
            onRequestDeleteFile={onRequestDeleteDriveFile}
            onUpdateDriveFile={onUpdateDriveFile}
            onCreateDriveFolder={onCreateDriveFolder}
            onRefreshDriveFolders={onRefreshDriveFolders}
            onUseAsAvatar={onUseDriveFileAsAvatar}
            onOpenPermissionsCenter={() => onSelectSection('permissions')}
            publicConfig={publicConfig}
            hasEnvMapsKey={hasEnvMapsKey}
            onConfigUpdated={onConfigUpdated}
            onNotify={onNotify}
            jobs={allJobs}
            storageStats={storageStats}
            onRefreshStorageStats={onRefreshStorageStats}
            onSetupCleanupTrigger={onSetupCleanupTrigger}
            onRunManualCleanup={onRunManualCleanup}
            activeMapsKeyIndex={activeMapsKeyIndex}
            onShiftMapsKey={onShiftMapsKey}
          />
        );

      case 'reviews':
        return <MyReviewsPanel uid={uid} reviews={reviews} onRequireAuth={onRequireAuth} />;

      case 'social':
        return (
          <SocialLinksPanel
            uid={uid}
            publicProfile={publicProfile}
            onRequireAuth={onRequireAuth}
            onSaveSocials={(socials) => onSaveProfile(socials, {})}
          />
        );

      case 'about_developer':
        return (
          <AboutDeveloperView
            onReturnHome={() => onNavigateView('explore')}
            onNotify={onNotify}
            scifiVideoUrl={(publicConfig.DEV_SCIFI_VIDEO_URL || '').trim()}
            developerApps={developerApps}
            onDeveloperAppsSynced={onDeveloperAppsChanged}
            controllerUnlocked={controllerUnlocked}
            onOpenLockedSection={(target) => onSelectSection(target)}
          />
        );

      case 'saved_jobs':
        return (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {savedJobs.length === 0 ? (
              <div className="p-8 text-center space-y-2.5">
                <Bookmark className="w-7 h-7 mx-auto text-slate-400" />
                <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  No saved jobs yet
                </div>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  Tap the bookmark icon on any local job card to save it here for quick offline access.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateView('explore')}
                  className="brand-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold mt-1"
                >
                  Explore Nearby Jobs
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {savedJobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenJob(job)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="text-xs text-slate-500 flex items-center gap-1.5">
                        <span className="capitalize">{job.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{job.shopName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{job.city}</span>
                      </div>
                      <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                        {job.title}
                      </div>
                      <div className="text-xs font-mono font-semibold brand-text mt-0.5 tabular-nums">
                        {formatJobWage(job).full}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSaveJob(job.id)}
                      className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      aria-label="Remove saved job"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case 'work_prefs':
        return (
          <div className="space-y-4">
            <div className="glass-3d-card rounded-2xl density-pad space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Primary App Mode
                </div>
                <p className="text-xs text-slate-500">
                  Choose how Work Workers prioritizes shortcuts across your workspace.
                </p>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {([
                    { key: 'all', label: 'Both', sub: 'Work & Hire' },
                    { key: 'worker', label: 'Find Work', sub: 'Worker Focus' },
                    { key: 'employer', label: 'Hire Staff', sub: 'Shop / Company' },
                  ] as Array<{ key: WorkMode; label: string; sub: string }>).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onChangeWorkPrefs({ ...workPrefs, workMode: item.key })}
                      className={`min-h-[54px] px-3 py-2 rounded-xl border text-left transition-colors ${
                        workPrefs.workMode === item.key
                          ? 'brand-border brand-soft'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-bold">{item.label}</div>
                      <div className="text-[11px] opacity-75">{item.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Default Distance Radius
                  </label>
                  <select
                    value={workPrefs.defaultRadiusKm}
                    onChange={(e) =>
                      onChangeWorkPrefs({ ...workPrefs, defaultRadiusKm: Number(e.target.value) })
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value={0}>Anywhere (All distances)</option>
                    <option value={3}>Within 3 km</option>
                    <option value={8}>Within 8 km</option>
                    <option value={20}>Within 20 km</option>
                    <option value={50}>Within 50 km</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Default Work Category
                  </label>
                  <select
                    value={workPrefs.defaultCategory}
                    onChange={(e) =>
                      onChangeWorkPrefs({
                        ...workPrefs,
                        defaultCategory: e.target.value as 'all' | JobCategory,
                      })
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="all">All Categories</option>
                    <option value="shops">Shops &amp; Retail</option>
                    <option value="delivery">Delivery</option>
                    <option value="cleaning">Cleaning &amp; Housekeeping</option>
                    <option value="trades">Skilled Trades</option>
                    <option value="office">Office &amp; Company</option>
                    <option value="other">Other / Custom</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="glass-3d-card rounded-2xl density-pad space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Home className="w-4 h-4 brand-text" />
                  Default Startup Page &amp; Explore Map
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  Firebase Default: {START_TAB_OPTIONS.find((s) => s.key === appDefaults.defaultStartTab)?.label || 'Explore Jobs'}
                </span>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Open App On
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {START_TAB_OPTIONS.map((tab) => {
                    const active = workPrefs.defaultStartTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => onChangeStartTab(tab.key)}
                        className={`min-h-[54px] px-3 py-2 rounded-xl border text-left transition-colors ${
                          active
                            ? 'brand-border brand-soft'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-xs font-bold">{tab.label}</div>
                        <div className="text-[11px] opacity-75 truncate">{tab.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 brand-text" />
                    Default Explore Map Mode
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    Firebase Default: {MAP_VIEW_OPTIONS.find((m) => m.key === appDefaults.defaultMapView)?.label || 'Map (Default)'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {MAP_VIEW_OPTIONS.map((viewOpt) => {
                    const active = workPrefs.defaultMapView === viewOpt.key;
                    return (
                      <button
                        key={viewOpt.key}
                        type="button"
                        onClick={() => onChangeMapView(viewOpt.key)}
                        className={`min-h-[54px] px-3 py-2 rounded-xl border text-left transition-colors ${
                          active
                            ? 'brand-border brand-soft'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-xs font-bold">{viewOpt.label}</div>
                        <div className="text-[11px] opacity-75 truncate">{viewOpt.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Show Exact Distance in Meters
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Display exact meters (e.g. 1,450 m instead of 1.5 km) on job cards &amp; maps
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(workPrefs.showDistanceInMeters)}
                    onChange={(e) =>
                      onChangeWorkPrefs({
                        ...workPrefs,
                        showDistanceInMeters: e.target.checked,
                      })
                    }
                    className="w-4 h-4 shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Compact Job Feed Cards
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Hide job descriptions &amp; thumbnails in the list to fit more shifts per screen
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(workPrefs.compactJobCards)}
                    onChange={(e) =>
                      onChangeWorkPrefs({
                        ...workPrefs,
                        compactJobCards: e.target.checked,
                      })
                    }
                    className="w-4 h-4 shrink-0"
                  />
                </label>
              </div>
            </div>
          </div>
        );

      case 'appearance':
        return (
          <div className="space-y-4">
            {/* Firebase Default vs Personal Override Status + Live Preview */}
            <div className="glass-3d-card rounded-2xl density-pad space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    <Sparkles className="w-4 h-4 brand-text shrink-0" />
                    <span>
                      {hasCustomAppearance
                        ? 'Your Personal Display Setup'
                        : `Using Firebase Default (${appDefaults.dpiScale} DPI)`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Every change updates all pages, job cards, maps, drawers &amp; modals instantly.
                  </p>
                </div>
                {hasCustomAppearance && (
                  <button
                    type="button"
                    onClick={onResetAppearanceToDefaults}
                    className="btn-3d-surface min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset to Firebase Defaults ({appDefaults.dpiScale} DPI)
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                    Live Preview · {dpiScale} DPI · {activeTextStyleMeta.label} · {activeCardStyleMeta.label}
                  </div>
                  <div className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    Shop Assistant · {formatINR(450)} / Daily
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Accent: {activeAccentMeta.label} · Density: {layoutDensity}
                  </div>
                </div>
                <span className="brand-btn px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap">
                  Sample Action
                </span>
              </div>
            </div>

            {/* Android-style Display DPI Scale (400 / 450 / 500 / 600) */}
            <div className="glass-3d-card rounded-2xl density-pad space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Monitor className="w-4 h-4 brand-text" />
                  Display Size / App DPI Scale
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  Firebase Default: {appDefaults.dpiScale} DPI
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Android DPI style: 400 DPI makes text &amp; buttons larger; 450 DPI is balanced default; 500 &amp; 600 DPI fit more content on screen.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {DPI_OPTIONS.map((opt) => {
                  const selected = dpiScale === opt.key;
                  const isSheetDefault = appDefaults.dpiScale === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => onChangeDpi(opt.key)}
                      className={`min-h-[78px] p-3 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                        selected
                          ? 'brand-border brand-soft'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 w-full">
                        <span className="font-mono text-sm font-extrabold">{opt.key}</span>
                        <span className="text-[10px] font-mono font-semibold opacity-80">
                          {opt.scalePct}
                        </span>
                      </div>
                      <div className="mt-1">
                        <div className="text-xs font-bold leading-tight">
                          {isSheetDefault ? `${opt.badge} · Firebase` : opt.badge}
                        </div>
                        <div className="text-[10px] opacity-75 leading-snug mt-0.5 line-clamp-2">
                          {opt.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Mode */}
            <div className="glass-3d-card rounded-2xl density-pad space-y-3">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                {themeMode === 'dark' ? (
                  <Moon className="w-4 h-4 brand-text" />
                ) : (
                  <Sun className="w-4 h-4 brand-text" />
                )}
                Color Mode (Day / Night)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeThemeMode(mode)}
                    className={`min-h-[44px] py-2.5 px-3 rounded-xl border text-xs font-semibold capitalize transition-colors ${
                      themeMode === mode
                        ? 'brand-border brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Text Style */}
            <div className="glass-3d-card rounded-2xl density-pad space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Type className="w-4 h-4 brand-text" />
                  App Text Style (Global Typography)
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  Firebase: {TEXT_STYLE_OPTIONS.find((t) => t.key === appDefaults.textStyle)?.label}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {TEXT_STYLE_OPTIONS.map((styleOpt) => {
                  const selected = textStyle === styleOpt.key;
                  return (
                    <button
                      key={styleOpt.key}
                      type="button"
                      onClick={() => onChangeTextStyle(styleOpt.key)}
                      className={`min-h-[68px] p-3 rounded-xl border text-left transition-colors ${
                        selected
                          ? 'brand-border brand-soft'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{styleOpt.label}</span>
                        <span className="text-[10px] opacity-75">{styleOpt.subtitle}</span>
                      </div>
                      <div
                        className="text-sm font-semibold mt-1 text-slate-900 dark:text-white truncate"
                        style={{ fontFamily: styleOpt.fontPreviewCss }}
                      >
                        {styleOpt.sampleHeading}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card Surface Style */}
            <div className="glass-3d-card rounded-2xl density-pad space-y-3">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                <Layers className="w-4 h-4 brand-text" />
                Card &amp; Surface Style
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {CARD_STYLE_OPTIONS.map((cardOpt) => {
                  const selected = cardStyle === cardOpt.key;
                  return (
                    <button
                      key={cardOpt.key}
                      type="button"
                      onClick={() => onChangeCardStyle(cardOpt.key)}
                      className={`min-h-[64px] p-3 rounded-xl border text-left transition-colors ${
                        selected
                          ? 'brand-border brand-soft'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-bold">{cardOpt.label}</div>
                      <div className="text-[11px] opacity-75 mt-0.5 leading-snug">
                        {cardOpt.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Accent Theme (8 Palettes) */}
            <div className="glass-3d-card rounded-2xl density-pad space-y-3">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                <Palette className="w-4 h-4 brand-text" />
                Custom Accent Theme (8 Palettes)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ACCENT_OPTIONS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => onChangeAccent(preset.key)}
                    className={`w-full min-h-[48px] flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-colors ${
                      accentTheme === preset.key
                        ? 'brand-border brand-soft font-semibold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate pr-2">{preset.label}</span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="w-4 h-4 rounded-full border border-white/60 shadow-xs"
                        style={{ backgroundColor: preset.primary }}
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-white/60 shadow-xs"
                        style={{ backgroundColor: preset.secondary }}
                      />
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Layout Density */}
            <div className="glass-3d-card rounded-2xl density-pad space-y-3">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                <LayoutGrid className="w-4 h-4 brand-text" />
                App View Layout Density
              </div>
              <div className="grid grid-cols-3 gap-2">
                {DENSITY_OPTIONS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onChangeDensity(item.key)}
                    className={`min-h-[54px] py-2 px-3 rounded-xl border text-left transition-colors ${
                      layoutDensity === item.key
                        ? 'brand-border brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-xs font-semibold">{item.label}</div>
                    <div className="text-[11px] opacity-75">{item.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 3D Bottom Navigation Style (6 Styles) */}
            <div className="glass-3d-card rounded-2xl density-pad space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Smartphone className="w-4 h-4 brand-text" />
                  Bottom Navigation 3D Style (6 Views)
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  Firebase: {BOTTOM_NAV_STYLE_OPTIONS.find((o) => o.key === appDefaults.bottomNavStyle)?.label}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {BOTTOM_NAV_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => onChangeBottomNavStyle(opt.key)}
                    className={`min-h-[64px] p-3 rounded-xl border text-left transition-colors ${
                      bottomNavStyle === opt.key
                        ? 'brand-border brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{opt.label}</span>
                      <span className="text-[10px] font-mono opacity-80 shrink-0">{opt.badge}</span>
                    </div>
                    <div className="text-[11px] opacity-75 mt-0.5 leading-snug">{opt.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 3D Header Bar Style (5 Styles) */}
            <div className="glass-3d-card rounded-2xl density-pad space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Layers className="w-4 h-4 brand-text" />
                  Top Header Bar 3D Style (5 Views)
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  Firebase: {HEADER_STYLE_OPTIONS.find((o) => o.key === appDefaults.headerStyle)?.label}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {HEADER_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => onChangeHeaderStyle(opt.key)}
                    className={`min-h-[64px] p-3 rounded-xl border text-left transition-colors ${
                      headerStyle === opt.key
                        ? 'brand-border brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{opt.label}</span>
                      <span className="text-[10px] font-mono opacity-80 shrink-0">{opt.badge}</span>
                    </div>
                    <div className="text-[11px] opacity-75 mt-0.5 leading-snug">{opt.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 3D Slide / Sidebar Menu Style (5 Styles) */}
            <div className="glass-3d-card rounded-2xl density-pad space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Sliders className="w-4 h-4 brand-text" />
                  Slide Menu &amp; Sidebar 3D Style (5 Views)
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  Firebase: {SIDEBAR_STYLE_OPTIONS.find((o) => o.key === appDefaults.sidebarStyle)?.label}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Applies cleanly to both the Desktop Sidebar and the Mobile Slide-Out Menu drawer.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {SIDEBAR_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => onChangeSidebarStyle(opt.key)}
                    className={`min-h-[64px] p-3 rounded-xl border text-left transition-colors ${
                      sidebarStyle === opt.key
                        ? 'brand-border brand-soft'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{opt.label}</span>
                      <span className="text-[10px] font-mono opacity-80 shrink-0">{opt.badge}</span>
                    </div>
                    <div className="text-[11px] opacity-75 mt-0.5 leading-snug">{opt.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case 'language':
        return (
          <div className="glass-3d-card rounded-2xl density-pad space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => onChangeLanguage(lang.code)}
                  className={`min-h-[54px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between transition-colors ${
                    language === lang.code
                      ? 'brand-border brand-soft'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold">{lang.nativeLabel}</div>
                    <div className="text-xs opacity-75">
                      {lang.label} {lang.dir === 'rtl' ? '· RTL' : ''}
                    </div>
                  </div>
                  {language === lang.code && (
                    <span className="text-xs font-bold brand-text">Active</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        );

      case 'notifications':
        return (
          <div className="space-y-4">
            <BackgroundPushControlPanel
              uid={uid}
              prefs={notifPrefs}
              diagnostics={pushDiagnostics}
              isIOS={isIOS}
              isAndroid={isAndroid}
              onChangePrefs={onChangeNotifPrefs}
              onEnableBackgroundPush={onEnablePush}
              onDisableBackgroundPush={onDisableBackgroundPush}
              onScheduleTestPush={onScheduleTestPush}
              onOpenStartupPermissions={onOpenStartupPermissions}
              onRefreshDiagnostics={onRefreshPushDiagnostics}
            />

            <div className="glass-3d-card rounded-2xl density-pad flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  In-App Notification Inbox
                </div>
                <div className="text-[11px] text-slate-500">
                  View all received job, direct message, and escrow alerts.
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenNotifications}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Open Notification Inbox ({unreadNotifCount} unread)
              </button>
            </div>

            <div className="glass-3d-card rounded-2xl density-pad space-y-3">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                <Zap className="w-4 h-4 brand-text" />
                Sound, Motion &amp; Tactile Controls
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {notifSoundEnabled ? (
                      <Volume2 className="w-4 h-4 brand-text shrink-0" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Notification Sound Chime
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Play a crisp chime when new job or escrow updates arrive
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleNotifSound}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      notifSoundEnabled
                        ? 'brand-btn'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {notifSoundEnabled ? 'Sound On' : 'Muted'}
                  </button>
                </div>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Reduced Motion
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Minimize animations &amp; smooth transitions across all pages
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={reducedMotion}
                    onChange={(e) => onChangeReducedMotion(e.target.checked)}
                    className="w-4 h-4 shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Tactile Button Press
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Subtle 3D press depth on cards, docks &amp; primary buttons
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={tactileFeedback}
                    onChange={(e) => onChangeTactileFeedback(e.target.checked)}
                    className="w-4 h-4 shrink-0"
                  />
                </label>
              </div>
            </div>
          </div>
        );

      case 'install':
        return (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad">
            <PWAInstallPanel />
          </div>
        );

      case 'offline': {
        const c = cacheQuickIndex?.counts;
        const cachedProfilesCount = c ? c.publicProfiles : sheetCounts.profiles;
        const cachedDriveCount = c ? c.driveFiles : driveFiles.length;
        const cachedJobsDisplay = c ? c.publicJobs : cachedJobsCount;
        const cachedReviewsApps = c
          ? c.reviews + c.applications + c.transactions + c.connections
          : sheetCounts.reviews + sheetCounts.applications;
        const lastSyncLabel = syncDeltaSummary?.syncedAt
          ? new Date(syncDeltaSummary.syncedAt).toLocaleTimeString()
          : cacheQuickIndex?.lastSyncedAt
            ? new Date(cacheQuickIndex.lastSyncedAt).toLocaleTimeString()
            : 'Not synced yet';

        return (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="text-xs text-slate-500">Connection</div>
                <div className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {isOnline ? 'Online' : 'Offline Mode'}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="text-xs text-slate-500">Sync Queue</div>
                <div className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {queuedTasksCount} {queuedTasksCount === 1 ? 'task' : 'tasks'}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="text-xs text-slate-500">Cached Workers</div>
                <div className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {cachedProfilesCount} profiles
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="text-xs text-slate-500">Cached Jobs &amp; Drive</div>
                <div className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {cachedJobsDisplay} · {cachedDriveCount} files
                </div>
              </div>
            </div>

            {/* Incremental Sync Diff Summary */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/50 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Local Device Cache (IndexedDB + Quick Index)
                </div>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Last sync: {lastSyncLabel}
                </span>
              </div>
              {syncDeltaSummary ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    +{syncDeltaSummary.added} added
                  </span>
                  <span className="text-blue-700 dark:text-blue-400 font-semibold">
                    ~{syncDeltaSummary.updated} updated
                  </span>
                  <span className="text-slate-600 dark:text-slate-400">
                    {syncDeltaSummary.skipped} skipped
                  </span>
                  <span className="text-rose-700 dark:text-rose-400 font-semibold">
                    -{syncDeltaSummary.deleted} deleted
                  </span>
                  {syncDeltaSummary.queueUploaded > 0 && (
                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                      ↑{syncDeltaSummary.queueUploaded} queue synced
                    </span>
                  )}
                </div>
              ) : (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {cachedReviewsApps} additional Sheet records &amp; {offlineDrafts.length} offline drafts saved on device.
                </div>
              )}
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                On startup, Work Workers opens cached data instantly, uploads any pending Sync Queue tasks first, then syncs only new or changed Sheet &amp; Drive rows while automatically removing deleted items.
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <CloudUpload className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Persistent Upload &amp; Form Sync Queue</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Interrupted or offline job posts, profile edits, and KYC photo uploads are saved securely on this device and upload first whenever you open the app online.
                </p>
              </div>
              {onOpenSyncQueue && (
                <button
                  type="button"
                  onClick={onOpenSyncQueue}
                  className="brand-btn min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  Open Sync Queue ({queuedTasksCount})
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2.5">
              {onForceFullResync && (
                <button
                  type="button"
                  disabled={workspaceLoading || !isOnline}
                  onClick={() => void onForceFullResync()}
                  className="brand-btn min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${workspaceLoading ? 'animate-spin' : ''}`} />
                  {workspaceLoading ? 'Resyncing...' : 'Force Full Resync'}
                </button>
              )}
              <button
                type="button"
                onClick={() => void onClearOfflineCache()}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Local Cache
              </button>
              {offlineDrafts.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateView('my_work')}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  View Offline Drafts ({offlineDrafts.length})
                </button>
              )}
            </div>
          </div>
        );
      }

      case 'privacy':
        return (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-3">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                How Escrow Protection Works
              </div>
              <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-2 leading-relaxed list-disc pl-4">
                <li>
                  When an employer confirms a worker, the agreed shift pay is locked in Work Workers Escrow so the worker knows funds are secured before travelling.
                </li>
                <li>
                  Once the shift is completed, the employer releases payment straight into the worker&apos;s Escrow Wallet for instant UPI withdrawal.
                </li>
                <li>
                  If an issue arises, either side can flag a dispute for Admin settlement and fair resolution.
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-3">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Your Data & Account Export
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Private fields (phone number, full residential address, and masked KYC digits) are isolated from public profiles and visible only to you and platform admins.
              </p>
              <button
                type="button"
                onClick={onExportAccountData}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2"
              >
                <FileDown className="w-4 h-4 brand-text" />
                Download My Account Summary (JSON)
              </button>
            </div>
          </div>
        );
    }
  };

  interface MenuItemDef {
    id: string;
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    value?: string;
    locked?: boolean;
    active?: boolean;
    keywords: string;
    onClick: () => void;
  }

  interface MenuGroupDef {
    id: string;
    title: string;
    items: MenuItemDef[];
  }

  const menuGroups: MenuGroupDef[] = [];

  if (isProfileMode) {
    if (isAdmin) {
      menuGroups.push(
        {
          id: 'account',
          title: 'Admin Profile & Identity',
          items: [
            {
              id: 'profile',
              icon: <User className="w-4 h-4" />,
              title: isPrimeAdmin ? 'Prime Super Admin Profile & Photo' : 'Admin Profile & Photo',
              subtitle: 'Edit official details, profile photo (DP), contact & cover saved in Sheet',
              value: isPrimeAdmin ? 'Prime Admin' : 'Admin',
              active: desktopDetailSection === 'profile' && activeSection !== 'menu',
              keywords: 'admin prime super profile dp photo details contact sheet phone address upi',
              onClick: () => onSelectSection('profile'),
            },
            {
              id: 'social',
              icon: <Share2 className="w-4 h-4" />,
              title: 'Official Contact & Social Links',
              subtitle: 'WhatsApp, LinkedIn & Instagram support links',
              active: activeSection === 'social',
              keywords: 'social whatsapp instagram linkedin contacts links',
              onClick: () => onSelectSection('social'),
            },
          ],
        },
        {
          id: 'admin_operations',
          title: 'Platform Management & Treasury',
          items: [
            {
              id: 'admin_console',
              icon: <Shield className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
              title: 'Admin Control Console',
              subtitle: 'KYC documents vault, user wallets & payouts, UPI payments & moderation',
              value: 'Console',
              keywords: 'admin console kyc vault documents payouts user wallets upi moderation disputes',
              onClick: () => onNavigateView('admin'),
            },
            {
              id: 'wallet',
              icon: <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
              title: 'Shared Admin Treasury Wallet',
              subtitle: 'Unified platform revenue inflows, payouts disbursed & full ledger',
              value: uid ? formatINR(availableBalance) : undefined,
              keywords: 'admin wallet treasury revenue payouts balance transactions history',
              onClick: () => onNavigateView('wallet'),
            },
            {
              id: 'all_referrals',
              icon: <Gift className="w-4 h-4 brand-text" />,
              title: 'All-Users Referral Tree & Earnings',
              subtitle: 'View every member referral tree & total net Admin earnings',
              value: 'All Trees',
              keywords: 'referral tree all users admin earnings commission network',
              onClick: () => onNavigateView('referrals'),
            },
            {
              id: 'manage_plans_upi',
              icon: <Tag className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
              title: 'Manage Plans, Coupons & Admin UPI',
              subtitle: 'Set subscription prices, validity, coupon codes, job fee & Admin UPI',
              value: currentCommerceConfig?.adminUpiId ? 'Configured' : 'Manage',
              locked: !controllerUnlocked,
              active: activeSection === 'controller' && controllerInitialTab === 'commerce',
              keywords:
                'admin manage plans pricing coupons discount upi qr commission fee rate controller commerce',
              onClick: () => openControllerOnTab('commerce'),
            },
          ],
        }
      );
    } else {
      menuGroups.push(
        {
          id: 'account',
          title: 'Account & Identity',
          items: [
            {
              id: 'profile',
              icon: <User className="w-4 h-4" />,
              title: 'My Profile & Resume Studio',
              subtitle: 'Name, DP photo, shop details, skills, gallery & education',
              active: desktopDetailSection === 'profile' && activeSection !== 'menu',
              keywords:
                'profile dp photo resume bio skills shop gallery education marksheet upi phone address',
              onClick: () => onSelectSection('profile'),
            },
            {
              id: 'verification',
              icon: <BadgeCheck className="w-4 h-4" />,
              title: 'ID & Shop Verification (KYC)',
              subtitle: 'Aadhaar, PAN, Voter ID, DL, GST, Udyam, Bank or Other docs',
              value: privateUser?.verificationStatus
                ? privateUser.verificationStatus.charAt(0).toUpperCase() +
                  privateUser.verificationStatus.slice(1)
                : undefined,
              active: activeSection === 'verification',
              keywords: 'kyc aadhaar pan gst verification identity badge document shop license',
              onClick: () => onSelectSection('verification'),
            },
            {
              id: 'reviews',
              icon: <Star className="w-4 h-4" />,
              title: 'My Ratings & Reviews',
              subtitle: 'Verified scores from employers & workers',
              value: avgRating,
              active: activeSection === 'reviews',
              keywords: 'rating reviews stars feedback reputation trust score',
              onClick: () => onSelectSection('reviews'),
            },
            {
              id: 'social',
              icon: <Share2 className="w-4 h-4" />,
              title: 'Social Links & Contacts',
              subtitle: 'WhatsApp, LinkedIn & Instagram networking handles',
              active: activeSection === 'social',
              keywords: 'social whatsapp instagram linkedin contacts links share invite',
              onClick: () => onSelectSection('social'),
            },
          ],
        },
        {
          id: 'membership',
          title: 'Membership, Billing & Referrals',
          items: [
            ...(showSubscriptionUi
              ? [
                  {
                    id: 'subscriptions',
                    icon: <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
                    title: 'Subscription & Membership Plans',
                    subtitle: membershipSummary.subtitle,
                    value: membershipSummary.value,
                    keywords:
                      'subscription plan membership pro billing upgrade renew validity coupon discount',
                    onClick: () => onNavigateView('subscriptions'),
                  },
                ]
              : []),
            {
              id: 'wallet',
              icon: <Wallet className="w-4 h-4" />,
              title: 'Escrow Wallet & UPI',
              subtitle: 'Top-up balance, escrow holds & instant UPI payouts',
              value: uid ? formatINR(availableBalance) : undefined,
              keywords: 'wallet escrow upi balance deposit withdraw payout payment money transactions',
              onClick: () => onNavigateView('wallet'),
            },
            {
              id: 'referrals',
              icon: <Gift className="w-4 h-4 brand-text" />,
              title: 'Referral Program & Share App',
              subtitle: publicProfile?.referralCode
                ? `Code ${publicProfile.referralCode} · Earn 3-level referral rewards`
                : 'Share app link on WhatsApp & earn referral commission',
              value: publicProfile?.referralCode ? publicProfile.referralCode : 'Share',
              keywords: 'referral invite share whatsapp code commission bonus earn friends',
              onClick: () => (onOpenShareApp ? onOpenShareApp() : onNavigateView('subscriptions')),
            },
            ...(controllerUnlocked
              ? [
                  {
                    id: 'manage_plans_upi',
                    icon: <Tag className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                    title: 'Manage Plans, Coupons & UPI',
                    subtitle:
                      'Set subscription prices, validity, coupon codes, job fee & Admin UPI',
                    value: currentCommerceConfig?.adminUpiId ? 'Configured' : 'Manage',
                    locked: !controllerUnlocked,
                    active: activeSection === 'controller' && controllerInitialTab === 'commerce',
                    keywords:
                      'admin manage plans pricing coupons discount upi qr commission fee rate controller commerce',
                    onClick: () => openControllerOnTab('commerce'),
                  },
                ]
              : []),
          ],
        },
        {
          id: 'work',
          title: 'Work & Discovery',
          items: [
            {
              id: 'my_work',
              icon: <Briefcase className="w-4 h-4" />,
              title: 'My Work & Hiring',
              subtitle: 'Active applications, hired shifts & offline job drafts',
              keywords: 'my work jobs hiring applications shifts drafts employer worker',
              onClick: () => onNavigateView('my_work'),
            },
            {
              id: 'saved_jobs',
              icon: <Bookmark className="w-4 h-4" />,
              title: 'Saved Jobs',
              subtitle: 'Bookmarked local job listings',
              value: savedJobs.length > 0 ? String(savedJobs.length) : undefined,
              active: activeSection === 'saved_jobs',
              keywords: 'saved bookmark jobs favorites list',
              onClick: () => onSelectSection('saved_jobs'),
            },
            {
              id: 'work_prefs',
              icon: <Sliders className="w-4 h-4" />,
              title: 'Work, Startup & Map Preferences',
              subtitle: `Starts on ${activeStartTabMeta.label} · ${
                workPrefs.defaultRadiusKm > 0 ? `${workPrefs.defaultRadiusKm} km` : 'Any distance'
              }`,
              value:
                workPrefs.defaultMapView === 'map'
                  ? 'Map'
                  : workPrefs.defaultMapView === 'split'
                  ? 'Split'
                  : 'List',
              active: activeSection === 'work_prefs',
              keywords:
                'work preferences startup tab radius distance map view list split filter gps',
              onClick: () => onSelectSection('work_prefs'),
            },
          ],
        }
      );
    }
  } else {
    menuGroups.push(
      {
        id: 'appearance',
        title: 'Appearance, Language & Alerts',
        items: [
          {
            id: 'appearance',
            icon: <Palette className="w-4 h-4" />,
            title: 'DPI Scale, Themes & Text Style',
            subtitle: `${activeTextStyleMeta.label} · ${activeCardStyleMeta.label} · ${
              activeAccentMeta.label.split(' ')[0]
            }`,
            value: `${dpiScale} DPI`,
            active: desktopDetailSection === 'appearance' && activeSection !== 'menu',
            keywords: 'appearance theme dark light color accent dpi scale font text style card layout density',
            onClick: () => onSelectSection('appearance'),
          },
          {
            id: 'language',
            icon: <Globe className="w-4 h-4" />,
            title: 'Language / भाषा',
            subtitle: 'English, हिन्दी, Hinglish, मराठी, Español, العربية',
            value: currentLangLabel,
            active: activeSection === 'language',
            keywords: 'language bhasha hindi hinglish english marathi translation',
            onClick: () => onSelectSection('language'),
          },
          {
            id: 'notifications',
            icon: <Bell className="w-4 h-4" />,
            title: 'Notifications, Sound & Comfort',
            subtitle: `Chime ${notifSoundEnabled ? 'On' : 'Muted'} · ${
              reducedMotion ? 'Reduced motion' : 'Smooth motion'
            }`,
            value: pushStatus === 'granted' ? 'Push On' : notifSoundEnabled ? 'Sound On' : 'Muted',
            active: activeSection === 'notifications',
            keywords: 'notifications push alerts sound chime quiet hours vibration haptic comfort motion',
            onClick: () => onSelectSection('notifications'),
          },
        ],
      },
      {
        id: 'system',
        title: 'Data, Privacy & System',
        items: [
          {
            id: 'offline',
            icon: <CloudUpload className="w-4 h-4" />,
            title: 'Offline Cache & Sync Queue',
            subtitle: 'IndexedDB cache, delta sync summary, queued uploads & Force Resync',
            value:
              queuedTasksCount > 0 ? `${queuedTasksCount} Queued` : isOnline ? 'Synced' : 'Offline',
            active: activeSection === 'offline',
            keywords: 'offline cache sync queue indexeddb clear cache force resync delta storage backup',
            onClick: () => onSelectSection('offline'),
          },
          {
            id: 'privacy',
            icon: <ShieldCheck className="w-4 h-4" />,
            title: 'Privacy, Escrow Policy & Data Export',
            subtitle: 'Escrow protection guide, safety rules & JSON account export',
            active: activeSection === 'privacy',
            keywords: 'privacy escrow policy safety security data export json download account',
            onClick: () => onSelectSection('privacy'),
          },
          {
            id: 'install',
            icon: isInstallable ? (
              <Download className="w-4 h-4" />
            ) : (
              <Smartphone className="w-4 h-4" />
            ),
            title: 'Install Work Workers App',
            subtitle: 'Install standalone app on Android, Desktop, or iOS',
            value: isInstalled ? 'Installed' : 'Install',
            active: activeSection === 'install',
            keywords: 'install pwa app download android ios desktop shortcut home screen',
            onClick: () => onSelectSection('install'),
          },
          ...(isAdmin || controllerUnlocked
            ? [
                {
                  id: 'permissions',
                  icon: <SlidersHorizontal className="w-4 h-4" />,
                  title: 'Permissions & Connections',
                  subtitle: 'Server URL health, GPS, push & sign-in session check',
                  value: `${activePermissionsCount}/4`,
                  locked: !controllerUnlocked,
                  active: activeSection === 'permissions',
                  keywords: 'permissions gps location server connection session diagnostics',
                  onClick: () => onSelectSection('permissions'),
                },
                {
                  id: 'google_storage',
                  icon: <Database className="w-4 h-4" />,
                  title: 'Server, Sheets & Drive Storage',
                  subtitle: 'Apps Script endpoint, Sheet backups, Drive cleanup & Maps keys',
                  value: appsScriptConnected ? 'Live' : 'Setup',
                  locked: !controllerUnlocked,
                  active: activeSection === 'google_storage',
                  keywords: 'server apps script url google sheets drive storage api keys maps backup cleanup',
                  onClick: () => onSelectSection('google_storage'),
                },
                {
                  id: 'controller',
                  icon: <KeyRound className="w-4 h-4" />,
                  title: 'App Controller (PIN & Global Defaults)',
                  subtitle: '6-digit PIN security, global UI defaults & admin registry',
                  value: controllerUnlocked ? 'Unlocked' : 'PIN',
                  locked: !controllerUnlocked,
                  active: activeSection === 'controller' && controllerInitialTab !== 'commerce',
                  keywords: 'controller pin global defaults admin registry security unlock system',
                  onClick: () => openControllerOnTab('controls'),
                },
              ]
            : []),
          ...(isAdmin
            ? [
                {
                  id: 'admin',
                  icon: <Shield className="w-4 h-4" />,
                  title: 'Admin Control Dashboard',
                  subtitle: 'Verify KYC, approve UPI payments, moderate jobs & disputes',
                  value: 'Admin',
                  keywords: 'admin dashboard approve payments kyc moderate jobs disputes members',
                  onClick: () => onNavigateView('admin'),
                },
              ]
            : []),
          {
            id: 'about_developer',
            icon: <Code2 className="w-4 h-4 text-blue-600 dark:text-sky-400" />,
            title: 'About Developer & Studio',
            subtitle: 'Bhupendra Parte · Circuit Developer Studio',
            value: 'Studio',
            active: activeSection === 'about_developer',
            keywords: 'about developer studio bhupendra parte circuit support contact',
            onClick: () => onSelectSection('about_developer'),
          },
        ],
      }
    );
  }

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredGroups = normalizedSearch
    ? menuGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => {
            const haystack = `${group.title} ${item.title} ${item.subtitle} ${item.value || ''} ${item.keywords}`.toLowerCase();
            return normalizedSearch
              .split(/\s+/)
              .every((token) => haystack.includes(token));
          }),
        }))
        .filter((group) => group.items.length > 0)
    : menuGroups;

  const renderMenu = () => (
    <div className="space-y-4">
      {/* Top Native Profile Card (shown in Profile workspace only) */}
      {isProfileMode && (uid ? (
        <div
          className={`w-full glass-3d-card rounded-2xl border overflow-hidden transition-colors ${
            activeSection === 'profile'
              ? 'brand-border brand-soft'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectSection('profile')}
            className="w-full p-4 flex items-center gap-3.5 text-left app-row-tap"
          >
            <img loading="lazy" decoding="async"
              src={publicProfile?.avatarUrl || userPhotoURL || ASSETS.workerAvatar}
              alt={userDisplayName}
              referrerPolicy="no-referrer"
              onError={(e) => {
                if (e.currentTarget.src !== ASSETS.workerAvatar) {
                  e.currentTarget.src = ASSETS.workerAvatar;
                }
              }}
              className="w-14 h-14 rounded-2xl object-cover shrink-0 bg-slate-200"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                  {publicProfile?.displayName || userDisplayName}
                </span>
                {publicProfile?.verificationStatus === 'verified' && (
                  <BadgeCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {userEmail}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-1 flex-wrap">
                {isAdmin ? (
                  <>
                    <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                      {isPrimeAdmin ? 'Prime Super Admin' : 'Platform Admin'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{publicProfile?.city || 'Headquarters'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                      Treasury {formatINR(availableBalance)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                      {publicProfile?.role === 'admin' ? 'Admin' : 'User'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{publicProfile?.city || 'Set city'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {avgRating}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                      {membershipSummary.value}
                    </span>
                  </>
                )}
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>

          {!isAdmin && (
            <div className="px-3.5 py-2.5 border-t border-slate-100 dark:border-slate-800/80 bg-white/50 dark:bg-slate-950/35">
              <KycDocStatusStrip
                compact
                privateUser={privateUser}
                onSelectDoc={(docType, status) => handleOpenKycForDoc(docType, status)}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Connect your Google account
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              One-tap Google access — then add your profile details anytime
            </div>
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="brand-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
          >
            Continue with Google
          </button>
        </div>
      ))}

      {/* Quick Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            isProfileMode
              ? 'Search profile, KYC, plans, wallet, saved jobs...'
              : 'Search theme, DPI, language, alerts, cache, privacy...'
          }
          aria-label={isProfileMode ? 'Search profile options' : 'Search settings'}
          className="w-full min-h-[44px] pl-10 pr-10 py-2.5 text-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-300 dark:focus:ring-slate-700"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Grouped Settings List */}
      {filteredGroups.length > 0 ? (
        filteredGroups.map((group) => (
          <div key={group.id} className="space-y-1.5">
            <div className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {group.title}
            </div>
            <div className="glass-3d-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {group.items.map((item) => (
                <SettingsRow
                  key={item.id}
                  icon={item.icon}
                  title={item.title}
                  subtitle={item.subtitle}
                  value={item.value}
                  locked={item.locked}
                  active={item.active}
                  onClick={item.onClick}
                />
              ))}
            </div>
          </div>
        ))
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-2.5">
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            No settings found for &ldquo;{searchQuery.trim()}&rdquo;
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Try searching for plans, KYC, UPI, wallet, privacy, cache, theme, or language.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="min-h-[38px] px-4 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Clear Search
          </button>
        </div>
      )}

      {isProfileMode && uid && !normalizedSearch && (
        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[48px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-red-50/50 dark:hover:bg-red-950/20 app-row-tap"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {activeSection !== 'about_developer' && (
        <ThemeStageBanner
          variant={isProfileMode ? 'network' : 'settings'}
          icon={
            isProfileMode ? (
              <User className="w-4 h-4 text-sky-300 shrink-0" />
            ) : (
              <SlidersHorizontal className="w-4 h-4 text-sky-300 shrink-0" />
            )
          }
          title={isProfileMode ? 'My Profile & Account Workspace' : 'App Settings & System Controls'}
          subtitle={
            isProfileMode
              ? 'Manage your account identity, KYC verification, ratings, membership plans, wallet, referrals, and work discovery preferences.'
              : 'Customize appearance themes, 3D graphics depth, language, notifications, privacy, and offline sync controls.'
          }
          metrics={
            isProfileMode ? (
              <>
                <span className="capitalize text-amber-300 font-semibold">
                  {publicProfile?.verificationStatus || 'Unverified'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{publicProfile?.city || 'Set city'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{membershipSummary.value}</span>
              </>
            ) : (
              <>
                <span className="capitalize text-amber-300 font-semibold">
                  {themeMode} Mode
                </span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{accentTheme} Accent</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{cardStyle} Cards</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{dpiScale} DPI</span>
              </>
            )
          }
        />
      )}

      {/* Mobile Drill-Down View (< lg) */}
      <div className="lg:hidden">
        {activeSection === 'menu' ? (
          renderMenu()
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    onSelectSection(
                      activeSection === 'controller' || CONTROLLER_LOCKED_SECTIONS.has(activeSection)
                        ? 'about_developer'
                        : 'menu'
                    )
                  }
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 active:scale-[0.98] transition-transform shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                  {activeSection === 'controller' || CONTROLLER_LOCKED_SECTIONS.has(activeSection)
                    ? 'About Developer'
                    : isProfileMode
                    ? 'Profile'
                    : 'Settings'}
                </button>
                <div className="min-w-0">
                  <h1 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                    {SECTION_META[activeSection].title}
                  </h1>
                </div>
              </div>
              {controllerUnlocked && CONTROLLER_LOCKED_SECTIONS.has(activeSection) && (
                <button
                  type="button"
                  onClick={onLockController}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shrink-0"
                >
                  <Lock className="w-3 h-3" />
                  Lock
                </button>
              )}
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              {SECTION_META[activeSection].subtitle}
            </p>

            {renderSectionDetail(activeSection)}
          </div>
        )}
      </div>

      {/* Desktop Layout (>= lg): Full-width stage for About Developer, Two-Pane for standard Settings */}
      {activeSection === 'about_developer' ? (
        <div className="hidden lg:block space-y-4">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectSection('menu')}
              className="btn-3d-surface min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
            >
              <ChevronLeft className="w-4 h-4" />
              Back to Settings Menu
            </button>
          </div>
          {renderSectionDetail('about_developer')}
        </div>
      ) : (
        <div className="hidden lg:grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 xl:col-span-4 min-w-0">{renderMenu()}</div>

          <div className="lg:col-span-7 xl:col-span-8 min-w-0 space-y-4 sticky top-20 self-start max-h-[calc(100vh-6rem)] overflow-y-auto pr-1">
            <div className="pb-2 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {SECTION_META[desktopDetailSection].title}
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  {SECTION_META[desktopDetailSection].subtitle}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {(desktopDetailSection === 'controller' ||
                  CONTROLLER_LOCKED_SECTIONS.has(desktopDetailSection)) && (
                  <button
                    type="button"
                    onClick={() => onSelectSection('about_developer')}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    About Developer
                  </button>
                )}
                {controllerUnlocked && CONTROLLER_LOCKED_SECTIONS.has(desktopDetailSection) && (
                  <button
                    type="button"
                    onClick={onLockController}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Lock Controller
                  </button>
                )}
              </div>
            </div>

            {renderSectionDetail(desktopDetailSection)}
          </div>
        </div>
      )}
    </div>
  );
};
