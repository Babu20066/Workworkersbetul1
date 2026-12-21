import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  CloudUpload,
  Code2,
  Compass,
  Crown,
  Database,
  Gift,
  GitFork,
  Globe,
  KeyRound,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageCircle,
  Moon,
  Plus,
  QrCode,
  Scale,
  Search,
  Settings,
  Share2,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  UserCheck,
  UserCircle,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { getLanguageDir, getTranslations, LANGUAGES } from './i18n';
import {
  adminAdjustUserWallet,
  adminDeletePaymentRequest,
  adminDeleteReferralCommission,
  adminDeleteUserKyc,
  adminMarkCommissionUpiTransferred,
  adminModerateJob,
  adminResolveDispute,
  adminReviewPaymentRequest,
  adminReviewQualification,
  adminToggleUserSuspension,
  adminDeleteUserCompletely,
  adminUpdateUserMembership,
  adminUpdateVerification,
  applyToJob,
  bulkSyncUsersToDriveAndSheet,
  checkSignInSession,
  adminToggleProfileCoreLock,
  completeJobAndReleaseEscrow,
  confirmHireAndLockEscrow,
  createJobPosting,
  deleteAadhaarKycData,
  deleteJobPosting,
  deleteDriveFileViaScript,
  ensureDriveFolderViaScript,
  clearSessionStartedAt,
  fetchAdminStorageBreakdown,
  fetchDriveStorageStats,
  fetchMarketplaceBootstrap,
  getAppsScriptUrl,
  getCachedAuthSessionSnapshot,
  getDriveImageSrc,
  getSessionStartedAt,
  getSessionToken,
  isLiveAppsScriptSession,
  listDriveFoldersViaScript,
  loadLocalPinnedWorkerIds,
  lockAppController,
  markAllNotificationsRead,
  markNotificationRead,
  markSessionStartedNow,
  pingMemberActivity,
  raiseJobDispute,
  recordWalletTransaction,
  registerAdminAccount,
  runAdminHyperReset,
  runAdminOneYearInactiveCleanup,
  runExpiredJobPhotosCleanup,
  saveAppsScriptUrl,
  saveControllerCommerceConfig,
  saveKycDocuments,
  saveUserBackupViaScript,
  seedSampleLocalJobs,
  sendJobInvite,
  setSessionExpiredHandler,
  setupAutoCleanupTrigger,
  signOutSimple,
  submitPaymentVerificationRequest,
  submitReview,
  submitVerificationRequest,
  submitWithdrawalRequest,
  syncAuthSessionSnapshot,
  syncFirebaseBridgeEnvToAppsScript,
  testAppsScriptConnection,
  toggleConnection,
  toggleEmployerJobStatus,
  toggleNotificationPin,
  toggleNotificationSave,
  togglePinWorker,
  updateAadhaarKycDraft,
  updateDriveFileViaScript,
  updateJobPosting,
  updateRegisteredAdminStatus,
  updateUserProfile,
  uploadDriveFileViaScript,
  verifyEmployerPayoutPass,
  verifyShiftCheckIn,
  withdrawApplication,
} from './services/appsScriptBackend';
import {
  fetchInstantReferralLedger,
  fetchInstantReferralRules,
  flushInstantReferralRetryQueue,
  processProPlanInstantReferral,
  processSignupInstantReferral,
  purgeMemberInstantReferrals,
  readCachedInstantReferralLedger,
  readCachedInstantReferralRules,
  readInstantReferralRetryQueue,
  reconcileMissedInstantReferrals,
  saveInstantReferralRules,
  startInstantReferralBackgroundScheduler,
  subscribeInstantReferralUpdates,
  syncInstantTransfersToCoreWallet,
} from './services/instantReferralEngine';
import {
  ASSETS,
  DRIVE_CATEGORY_FOLDERS,
  type AccentTheme,
  type AppAppearanceDefaults,
  type AppDpiScale,
  type AppNotification,
  type Application,
  type AppView,
  type AuthUser,
  type BottomNavStyle,
  type CardStylePreset,
  type Connection,
  type DefaultMapView,
  type DefaultStartTab,
  type DeveloperApp,
  type DriveFileCategory,
  type DriveFolderInfo,
  type DriveStorageStats,
  type DriveStoredFile,
  type HeaderStyle,
  type HyperResetResult,
  type IdDocType,
  type InactiveCleanupResult,
  type Job,
  type JobDirectMessage,
  type JobDraft,
  type JobWorkPhoto,
  type KycDocumentItem,
  type LanguageCode,
  type LayoutDensity,
  type LocalWorkPrefs,
  type NetworkIdentity,
  type NotificationPreferences,
  type PaymentMethod,
  type PaymentVerificationRequest,
  type PlatformCommerceConfig,
  type PrivateUser,
  type ProfileGalleryPhoto,
  type WalletPaymentRecord,
  type PublicProfile,
  type PushDiagnosticsState,
  type QualificationRecord,
  type QueuedBinaryAttachment,
  type QueuedSyncTask,
  type ReferralCommissionRecord,
  type Review,
  type SettingsSection,
  type SheetSyncSummary,
  type SidebarStyle,
  type StorageBreakdownReport,
  type InstantReferralQueueItem,
  type InstantReferralRules,
  type InstantReferralTransferRecord,
  type SubscriptionPlan,
  type SubscriptionServiceKey,
  type TextStylePreset,
  type ThemeMode,
  type Transaction,
  type UserRole,
} from './types';
import { formatAccountRoleLabel, normalizeAccountRole } from './utils/accountRole';
import {
  BUILTIN_APP_DEFAULTS,
  clearUserAppearanceOverrides,
  getAccentHex,
  loadLocalAppDefaults,
  loadUserAppearanceOverrides,
  normalizeMapView,
  parseSheetAppearanceDefaults,
  saveLocalAppDefaults,
  saveUserAppearanceOverrides,
  type UserAppearanceOverrides,
} from './utils/appearancePrefs';
import {
  clearCachedJobs,
  DEFAULT_CENTER,
  formatINR,
  formatJobWage,
  haversineKm,
  loadCachedJobs,
  loadCachedLiveCoords,
  loadOfflineJobDrafts,
  loadSavedJobIds,
  loadWorkPrefs,
  removeOfflineJobDraft,
  requestResilientLiveLocation,
  requestSilentStartupLocation,
  saveCachedJobs,
  saveCachedLiveCoords,
  saveSavedJobIds,
  saveWorkPrefs,
  type Coordinates,
} from './utils/geo';
import {
  compressImageToMaxKb,
  playNotificationChime,
} from './utils/mediaAndAudio';
import { dataUrlToJpegFile } from './utils/faceValidation';
import {
  clearAllLocalCache,
  clearPrivateLocalCache,
  loadCachedWorkspaceSnapshot,
  normalizeEndpointCacheKey,
  readCacheQuickIndex,
  reconcileAndPersistWorkspace,
  writeCacheQuickIndex,
  type CachedWorkspaceSnapshot,
  type LocalCacheQuickIndex,
  type SyncDeltaSummary,
} from './utils/localDataCache';
import {
  buildOptimisticCompletionState,
  buildOptimisticHireState,
  shouldTriggerCoalescedSync,
  validateAndApplyOptimisticOtpPass,
} from './utils/fastOptimisticActions';
import {
  sortNotificationsForDisplay,
  toggleNotificationPinFlag,
  toggleNotificationSaveFlag,
} from './utils/notifications';
import { hasActiveFormLock, subscribeFormLock } from './utils/formShield';
import { toIsoTimestamp } from './utils/chatHelpers';
import {
  adminDeleteUserKycInFirestore,
  adminToggleSuspendUserInFirestore,
  adminUpdateUserVerificationInFirestore,
  cleanupExpiredFirebaseRecords,
  clearFirebaseSessionCache,
  completeGoogleRedirectSignIn,
  createFirestorePaymentRequest,
  createFirestoreTransaction,
  deleteDriveMediaRecordFromFirestore,
  deleteDeliveryPopup,
  deleteFirestorePaymentRequest,
  deleteJobFromFirestore,
  enqueueDeliveryPopup,
  fetchUserFromFirestore,
  getCurrentFirebaseUser,
  hasActiveFirebaseSession,
  hydrateFirebaseRuntimeConfig,
  isFirebaseConfigured,
  markFirebaseChatMessageDelivered,
  markFirebaseNotificationRead,
  readFirebaseSessionCache,
  recordFirestoreWalletPayment,
  resolveFirestoreAdminAccess,
  reviewFirestorePaymentRequest,
  saveFirebaseSessionCache,
  sendFirebaseNotification,
  setRealtimeStatusOffline,
  signOutFirebase,
  startPresenceTracking,
  subscribeAllRealtimeStatuses,
  subscribeFirebaseAuthState,
  subscribeRealtimeEvents,
  subscribeToAllUserChatMessages,
  subscribeToAppAppearanceDefaults,
  subscribeToCommerceConfigFromFirestore,
  subscribeToDeliveryPopups,
  subscribeToFirestoreAdminUsers,
  subscribeToFirestoreApplications,
  subscribeToFirestoreDriveMedia,
  subscribeToFirestoreJobs,
  subscribeToFirestorePaymentRequests,
  subscribeToFirestorePublicProfiles,
  subscribeToFirestoreReviews,
  subscribeToFirestoreTransactions,
  subscribeToFirestoreWalletPayments,
  subscribeToUserNotifications,
  createFirestoreApplication,
  createFirestoreReview,
  updateFirestoreApplicationStatus,
  updateFirestoreJobFields,
  syncJobToFirestore,
  syncUserToFirestore,
  updateRealtimeStatus,
  type FirebaseClientConfig,
  type RealtimeMemberStatus,
} from './services/firebaseService';
import {
  buildJobInviteNotificationPayload,
  mergeApplicationLists,
  mergeMarketplaceJobs,
} from './utils/jobMergeAndInvite';
import {
  buildKycDecisionPopup,
  buildPaymentDecisionPopup,
  buildReferralRewardPopup,
  buildWalletAdjustedPopup,
  formatExactKycTimestamp,
  formatKycDocLabel,
  hasPendingExtraKycDocs,
  normalizePrivateKycDocuments,
  pickNextPendingDeliveryPopup,
  stampKycDocumentsDecision,
  type DeliveryPopupRecord,
} from './utils/deliveryPopupsAndKycStatus';
import {
  isSessionExpired,
  isSessionExpiredError,
  isTransientTokenVerifyError,
} from './utils/sessionPolicy';
import {
  notifyJobApplicationApprovedEmail,
  notifyJobApplicationReceivedEmail,
  notifyWalletTransactionEmail,
} from './services/emailNotificationService';
import {
  getInitialMapsKeyIndex,
  MAPS_ROTATION_INTERVAL_MS,
  persistMapsKeyIndex,
  resolveMapsKeyPool,
} from './utils/mapsKeyPool';
import {
  fireBrowserNotification,
  requestBrowserPushPermission,
  useOnlineStatus,
  usePWAInstall,
} from './hooks/usePWA';
import {
  broadcastNearbyJobPush,
  collectPushDiagnostics,
  connectLiveEventStream,
  dispatchServerPush,
  hasCompletedStartupPermissions,
  isCurrentlyInQuietHours,
  loadNotificationPrefs,
  markStartupPermissionsSeen,
  saveNotificationPrefs,
  scheduleDelayedTestPush,
  showClickableBrowserNotification,
  subscribeDeviceToWebPush,
  syncPushPreferencesToServer,
  unsubscribeDeviceFromWebPush,
  updateAppUnreadBadge,
} from './services/pushNotificationClient';
import { useBodyScrollLock } from './hooks/useBodyScrollLock';
import {
  areJobChargesEnabled,
  calculateJobAcceptanceFee,
  captureReferralFromUrl,
  checkEmployerJobPostAadhaar,
  clearPendingReferralCode,
  computeSharedAdminTreasury,
  computeWalletMetrics,
  deduplicateTransactions,
  evaluateQualificationGate,
  evaluateUserSubscriptionAccess,
  generatePermanentReferralCode,
  getNetworkIdentityLabel,
  getPublicDisplayName,
  hasVerifiedAadhaarKyc,
  isPrimeAdminEmail,
  loadLocalCommerceConfig,
  mergeCommerceConfig,
  mergeInstantTransfersIntoCommissions,
  parseCommerceConfigFromPublicConfig,
  readDirectReferralFromCurrentUrl,
  reconcileReferralTransactions,
  resolveEffectiveJobFeePercent,
  resolveEffectiveNetworkIdentity,
  saveLocalCommerceConfig,
  shouldShowSubscriptionUiForUser,
  type SubscriptionAccessEvaluation,
} from './utils/commerceAndProfile';
import { formatStorageBytes } from './utils/adminStorageAndReset';
import { awaitEagerUploadIfInFlight } from './utils/eagerPhotoUpload';
import { AdminCommandPalette, type AdminNavTarget } from './components/AdminCommandPalette';
import type { AdminConsoleTab } from './components/AdminDashboardView';
import type { MemberInspectorTab } from './components/AdminMemberInspectorDrawer';
import type { AppControllerTab } from './components/AppControllerPanel';
import { AnimeSidebarBuddy } from './components/AnimeMascotCompanion';
import { AppDialogModal, type AppDialogConfig } from './components/AppDialogModal';
import { ExploreJobsView } from './components/ExploreJobsView';
import { FloatingFormSubmitDock } from './components/FloatingFormSubmitDock';
import { FloatingSyncChip } from './components/FloatingSyncChip';
import { HeaderStatusSwitcher } from './components/HeaderStatusSwitcher';
import { InviteWorkerModal } from './components/InviteWorkerModal';
import { JobDetailDrawer } from './components/JobDetailDrawer';
import {
  JobMessageDrawer,
  type ActiveJobMessageTarget,
} from './components/JobMessageDrawer';
import { JobSettlementModal } from './components/JobSettlementModal';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OverlayPortal, OVERLAY_Z, useActiveOverlayCount } from './components/OverlayPortal';
import { ProfileHistoryDrawer } from './components/ProfileHistoryDrawer';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { RatingModal } from './components/RatingModal';
import { ShareAppModal } from './components/ShareAppModal';
import { ProfileOnboardingModal } from './components/ProfileOnboardingModal';
import { SimpleAuthModal } from './components/SimpleAuthModal';
import { StartupPermissionsSheet } from './components/StartupPermissionsSheet';
import { SubscriptionLockGate } from './components/SubscriptionLockGate';
import { ViewSkeleton } from './components/ViewSkeleton';
import { SyncQueueDrawer } from './components/SyncQueueDrawer';

// Lazy chunk loaders for heavy secondary views & modals (ExploreJobsView stays eager for instant boot)
const loadAcceptApplyJobPage = () => import('./components/AcceptApplyJobPage');
const loadAdminDashboardView = () => import('./components/AdminDashboardView');
const loadMyWorkView = () => import('./components/MyWorkView');
const loadNetworkView = () => import('./components/NetworkView');
const loadPostJobModal = () => import('./components/PostJobModal');
const loadPublicResumeView = () => import('./components/PublicResumeView');
const loadReferralTreeView = () => import('./components/ReferralTreeView');
const loadSettingsView = () => import('./components/SettingsView');
const loadSubscriptionsReferralsView = () => import('./components/SubscriptionsReferralsView');
const loadWalletView = () => import('./components/WalletView');

const AcceptApplyJobPage = lazy(() =>
  loadAcceptApplyJobPage().then((m) => ({ default: m.AcceptApplyJobPage }))
);
const AdminDashboardView = lazy(() =>
  loadAdminDashboardView().then((m) => ({ default: m.AdminDashboardView }))
);
const MyWorkView = lazy(() =>
  loadMyWorkView().then((m) => ({ default: m.MyWorkView }))
);
const NetworkView = lazy(() =>
  loadNetworkView().then((m) => ({ default: m.NetworkView }))
);
const PostJobModal = lazy(() =>
  loadPostJobModal().then((m) => ({ default: m.PostJobModal }))
);
const PublicResumeView = lazy(() =>
  loadPublicResumeView().then((m) => ({ default: m.PublicResumeView }))
);
const ReferralTreeView = lazy(() =>
  loadReferralTreeView().then((m) => ({ default: m.ReferralTreeView }))
);
const SettingsView = lazy(() =>
  loadSettingsView().then((m) => ({ default: m.SettingsView }))
);
const SubscriptionsReferralsView = lazy(() =>
  loadSubscriptionsReferralsView().then((m) => ({ default: m.SubscriptionsReferralsView }))
);
const WalletView = lazy(() =>
  loadWalletView().then((m) => ({ default: m.WalletView }))
);

const prefetchedViewKeys = new Set<string>();
function prefetchAppView(view: AppView): void {
  if (view === 'explore') return;
  const cacheKey = view === 'profile' ? 'settings' : view;
  if (prefetchedViewKeys.has(cacheKey)) return;
  prefetchedViewKeys.add(cacheKey);
  let task: Promise<unknown> | null = null;
  switch (view) {
    case 'my_work':
      task = loadMyWorkView();
      break;
    case 'wallet':
      task = loadWalletView();
      break;
    case 'network':
      task = loadNetworkView();
      break;
    case 'settings':
    case 'profile':
      task = loadSettingsView();
      break;
    case 'referrals':
      task = loadReferralTreeView();
      break;
    case 'subscriptions':
      task = loadSubscriptionsReferralsView();
      break;
    case 'admin':
      task = loadAdminDashboardView();
      break;
    case 'apply_job':
      task = loadAcceptApplyJobPage();
      break;
    case 'resume':
      task = loadPublicResumeView();
      break;
    default:
      break;
  }
  task?.catch(() => {
    prefetchedViewKeys.delete(cacheKey);
  });
}
import {
  WorkspaceConfirmModal,
  type WorkspaceConfirmRequest,
} from './components/WorkspaceConfirmModal';
import { IntroVideoModal } from './components/IntroVideoModal';
import {
  markAppIntroSeen,
  readAppIntroSeen,
  readGuestRoleChoice,
  saveGuestRoleChoice,
  shouldShowAppIntro,
  type GuestRoleChoice,
  type WorkIntent,
} from './utils/introAnd3DPrefs';
import {
  getPersonaSidebarSpec,
  resolveWorkspacePersona,
} from './utils/workspacePersona';
import {
  buildSafeJobUpdatePayload,
  resolveJobEditPolicy,
} from './utils/jobEditPolicy';
import {
  attachmentToFile,
  enqueueSyncTask,
  fileToAttachment,
  isLikelyNetworkFailure,
  listSyncTasks,
  recoverInterruptedQueueTasks,
  removeSyncTask,
  requeuePausedAndFailedTasks,
  subscribeSyncQueue,
  updateSyncTask,
} from './utils/persistentTaskQueue';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

function readPref<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T) || fallback;
  } catch {
    return fallback;
  }
}

const VALID_VIEWS: AppView[] = [
  'explore',
  'my_work',
  'wallet',
  'subscriptions',
  'referrals',
  'network',
  'admin',
  'profile',
  'settings',
  'resume',
  'apply_job',
];

const PROFILE_SECTIONS = new Set<SettingsSection>([
  'profile',
  'verification',
  'reviews',
  'social',
  'saved_jobs',
  'work_prefs',
]);
const VALID_SETTINGS_SECTIONS: SettingsSection[] = [
  'menu',
  'profile',
  'verification',
  'permissions',
  'google_storage',
  'saved_jobs',
  'work_prefs',
  'reviews',
  'social',
  'appearance',
  'language',
  'notifications',
  'install',
  'offline',
  'privacy',
  'controller',
  'about_developer',
];

const SETTINGS_SECTION_LABELS: Record<SettingsSection, string> = {
  menu: 'Menu',
  profile: 'Profile & Skills',
  verification: 'KYC Verification',
  permissions: 'Permissions Center',
  google_storage: 'Server',
  saved_jobs: 'Saved Jobs',
  work_prefs: 'Work Preferences',
  reviews: 'Reviews & Ratings',
  social: 'Social & Links',
  appearance: 'Appearance',
  language: 'Language',
  notifications: 'Notifications',
  install: 'Install App',
  offline: 'Offline & Cache',
  privacy: 'Privacy & Data',
  controller: 'App Controller',
  about_developer: 'About Developer',
};

const ADMIN_CONSOLE_TAB_LABELS: Record<AdminConsoleTab, string> = {
  overview: 'Action Center',
  subscriptions: 'Subscription Control',
  kyc: 'KYC Vault',
  wallets: 'User Payouts',
  payments: 'UPI Payments',
  qualifications: 'Qualifications',
  referrals: 'Referral Payouts',
  instant_referrals: 'Instant Referrals',
  users: 'Members Directory',
  jobs: 'Jobs Moderation',
  disputes: 'Escrow Disputes',
  config: 'API Keys & Config',
};

interface NavRouteState {
  view: AppView;
  section: SettingsSection;
  workTab: 'hiring' | 'shifts';
  jobId?: string | null;
  resumeUid?: string | null;
  applyJobId?: string | null;
  overlay?: 'notifications' | 'chat' | 'job' | 'profile_history' | null;
}

function isHomeRoute(route: Pick<NavRouteState, 'view' | 'section'>): boolean {
  return route.view === 'explore' && route.section === 'menu';
}

function areNavRoutesEqual(a: NavRouteState, b: NavRouteState): boolean {
  return (
    a.view === b.view &&
    a.section === b.section &&
    (a.view !== 'my_work' || a.workTab === b.workTab) &&
    (a.view !== 'resume' || (a.resumeUid || null) === (b.resumeUid || null)) &&
    (a.view !== 'apply_job' || (a.applyJobId || null) === (b.applyJobId || null))
  );
}

function parseRouteFromUrl(): NavRouteState {
  if (typeof window === 'undefined') {
    return {
      view: 'explore',
      section: 'menu',
      workTab: 'hiring',
      jobId: null,
      resumeUid: null,
      applyJobId: null,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const resumeUid = params.get('resume');
  const applyJobId = params.get('apply');
  let view: AppView;
  if (resumeUid) {
    view = 'resume';
  } else if (applyJobId) {
    view = 'apply_job';
  } else {
    const rawView = (params.get('view') || params.get('tab') || 'explore') as AppView;
    view = VALID_VIEWS.includes(rawView) ? rawView : 'explore';
  }
  const rawSection = (params.get('section') || 'menu') as SettingsSection;
  const section: SettingsSection =
    (view === 'settings' || view === 'profile') && VALID_SETTINGS_SECTIONS.includes(rawSection)
      ? rawSection
      : 'menu';
  const rawWorkTab = params.get('workTab');
  const workTab: 'hiring' | 'shifts' = rawWorkTab === 'shifts' ? 'shifts' : 'hiring';
  const jobId = params.get('job');
  return { view, section, workTab, jobId, resumeUid, applyJobId };
}

function buildUrlForRoute(route: NavRouteState): string {
  if (typeof window === 'undefined') return '/';
  const params = new URLSearchParams();
  if (route.view === 'resume' && route.resumeUid) {
    params.set('resume', route.resumeUid);
  } else if (route.view === 'apply_job' && route.applyJobId) {
    params.set('apply', route.applyJobId);
  } else if (route.view !== 'explore') {
    params.set('view', route.view);
  }
  if ((route.view === 'settings' || route.view === 'profile') && route.section !== 'menu') {
    params.set('section', route.section);
  }
  if (route.view === 'my_work' && route.workTab === 'shifts') {
    params.set('workTab', 'shifts');
  }
  if (route.jobId) {
    params.set('job', route.jobId);
  }
  const qs = params.toString();
  return qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
}

function loadInitialUserOverrides(): UserAppearanceOverrides {
  const existing = loadUserAppearanceOverrides();
  if (Object.keys(existing).length > 0) return existing;
  // Migrate only genuinely customized legacy keys so uncustomized users inherit Sheet 450 DPI defaults
  const migrated: UserAppearanceOverrides = {};
  try {
    const legTheme = localStorage.getItem('rm_theme') as ThemeMode | null;
    const legAccent = localStorage.getItem('rm_accent') as AccentTheme | null;
    const legDensity = localStorage.getItem('rm_density') as LayoutDensity | null;
    if (legTheme && legTheme !== 'light') migrated.themeMode = legTheme;
    if (legAccent && legAccent !== 'royal') migrated.accentTheme = legAccent;
    if (legDensity && legDensity !== 'comfortable') migrated.layoutDensity = legDensity;
  } catch {
    // Ignore
  }
  return migrated;
}

function hasExplicitUrlStartupRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return Boolean(
    params.get('view') ||
      params.get('tab') ||
      params.get('job') ||
      params.get('action') ||
      params.get('resume') ||
      params.get('apply')
  );
}

export default function App() {
  const isOnline = useOnlineStatus();
  const initialRoute = useMemo(() => parseRouteFromUrl(), []);
  const hasExplicitUrlViewRef = useRef<boolean>(hasExplicitUrlStartupRoute());
  const startupTabAppliedRef = useRef<boolean>(false);
  const userNavigatedRef = useRef<boolean>(false);

  // Global Firebase Defaults & Personal User Appearance Overrides
  const [localAppDefaultsCache, setLocalAppDefaultsCache] =
    useState<Partial<AppAppearanceDefaults> | null>(() => loadLocalAppDefaults());
  const [userOverrides, setUserOverrides] = useState<UserAppearanceOverrides>(() =>
    loadInitialUserOverrides()
  );
  const [language, setLanguage] = useState<LanguageCode>(() => readPref('rm_lang', 'en'));
  const [workPrefs, setWorkPrefs] = useState<LocalWorkPrefs>(() => loadWorkPrefs());
  const [savedJobIdsList, setSavedJobIdsList] = useState<string[]>(() => loadSavedJobIds());
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  // Simple Auth & URL-Synced Navigation (synchronously hydrated from Apps Script or Firebase durable cache)
  const [cachedSessionInit] = useState(() => getCachedAuthSessionSnapshot());
  const [firebaseSessionInit] = useState(() => readFirebaseSessionCache());
  const [user, setUser] = useState<AuthUser | null>(
    () => firebaseSessionInit?.user || cachedSessionInit?.user || null
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalInitialTab, setAuthModalInitialTab] = useState<'signin' | 'signup'>('signin');
  const [profileOnboardingOpen, setProfileOnboardingOpen] = useState(false);
  const [profileBannerDismissed, setProfileBannerDismissed] = useState(false);
  const [syncQueueTasks, setSyncQueueTasks] = useState<QueuedSyncTask[]>([]);
  const [syncQueueOpen, setSyncQueueOpen] = useState(false);
  const [syncQueueProcessing, setSyncQueueProcessing] = useState(false);
  const syncQueueProcessingRef = useRef(false);
  const lastActivityPingAtRef = useRef(0);
  const [authModalContext, setAuthModalContext] = useState<string | null>(null);
  const [pendingApplyJob, setPendingApplyJob] = useState<Job | null>(null);
  const [autoResumeApply, setAutoResumeApply] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [settlementModal, setSettlementModal] = useState<{
    mode: 'confirm_completion' | 'receipt';
    job: Job;
    app?: Application;
  } | null>(null);
  const [activeView, setActiveView] = useState<AppView>(initialRoute.view);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>(initialRoute.section);
  const [myWorkTab, setMyWorkTab] = useState<'hiring' | 'shifts'>(initialRoute.workTab);
  const [activeResumeUid, setActiveResumeUid] = useState<string | null>(
    initialRoute.resumeUid || null
  );
  const [activeApplyJobId, setActiveApplyJobId] = useState<string | null>(
    initialRoute.applyJobId || null
  );
  const [initialUrlReferralCode] = useState<string>(() => readDirectReferralFromCurrentUrl());
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(
    () => captureReferralFromUrl() || ''
  );
  const autoOpenedReferralModalRef = useRef(false);
  const memberAutoCreditPassRef = useRef<string>('');
  const [navHistory, setNavHistory] = useState<NavRouteState[]>([]);
  const [pendingDeepLinkJobId, setPendingDeepLinkJobId] = useState<string | null>(
    initialRoute.jobId || null
  );
  const [controllerUnlocked, setControllerUnlocked] = useState(false);

  // Google Apps Script Backend State (Sheets & Drive)
  const [appsScriptUrl, setAppsScriptUrl] = useState<string>(() => getAppsScriptUrl());
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  // Warm secondary view chunks during browser idle time so every tab switch feels instant
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const warmCommonViews = () => {
      prefetchAppView('my_work');
      prefetchAppView('wallet');
      prefetchAppView('network');
      prefetchAppView('settings');
      prefetchAppView('referrals');
      prefetchAppView('subscriptions');
      void loadPostJobModal().catch(() => {});
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warmCommonViews, { timeout: 2000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warmCommonViews, 1400);
    return () => window.clearTimeout(timer);
  }, []);
  const [driveFolderUrl, setDriveFolderUrl] = useState<string | null>(null);
  const [spreadsheetUrl, setSpreadsheetUrl] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveStoredFile[]>([]);
  const [driveFolders, setDriveFolders] = useState<DriveFolderInfo[]>([]);
  const [lastSheetSync, setLastSheetSync] = useState<SheetSyncSummary | null>(null);
  const [workspaceConfirm, setWorkspaceConfirm] = useState<WorkspaceConfirmRequest | null>(null);
  const [workspaceConfirmBusy, setWorkspaceConfirmBusy] = useState(false);

  // Domain Data
  const [publicJobs, setPublicJobs] = useState<Job[]>(() => loadCachedJobs());
  const [firestoreJobs, setFirestoreJobs] = useState<Job[]>([]);
  const [employerJobs, setEmployerJobs] = useState<Job[]>([]);
  const [adminAllJobs, setAdminAllJobs] = useState<Job[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [publicProfiles, setPublicProfiles] = useState<PublicProfile[]>([]);
  const [firestorePublicProfiles, setFirestorePublicProfiles] = useState<PublicProfile[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [firestoreReviews, setFirestoreReviews] = useState<Review[]>([]);
  const [myPublicProfile, setMyPublicProfile] = useState<PublicProfile | null>(
    () => firebaseSessionInit?.publicProfile || cachedSessionInit?.publicProfile || null
  );
  const [myPrivateUser, setMyPrivateUser] = useState<PrivateUser | null>(
    () => firebaseSessionInit?.privateUser || cachedSessionInit?.privateUser || null
  );
  const [applications, setApplications] = useState<Application[]>([]);
  const [firestoreApplications, setFirestoreApplications] = useState<Application[]>([]);
  const [firestoreWalletPayments, setFirestoreWalletPayments] = useState<WalletPaymentRecord[]>([]);
  const [myTransactions, setMyTransactions] = useState<Transaction[]>([]);
  const [firestoreTransactions, setFirestoreTransactions] = useState<Transaction[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [liveMemberStatuses, setLiveMemberStatuses] = useState<Record<string, RealtimeMemberStatus>>({});
  const [firebaseRuntimeReady, setFirebaseRuntimeReady] = useState(false);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentVerificationRequest[]>([]);
  const [referralCommissions, setReferralCommissions] = useState<ReferralCommissionRecord[]>([]);

  // Admin Collections & Dynamic Sheet-Backed App Config
  const [adminUsers, setAdminUsers] = useState<PrivateUser[]>([]);
  const [firestoreAdminUsers, setFirestoreAdminUsers] = useState<PrivateUser[]>([]);
  const [firestorePaymentRequests, setFirestorePaymentRequests] = useState<
    PaymentVerificationRequest[]
  >([]);
  const [firestoreDriveMedia, setFirestoreDriveMedia] = useState<DriveStoredFile[]>([]);
  const [adminTransactions, setAdminTransactions] = useState<Transaction[]>([]);
  const [adminPaymentRequests, setAdminPaymentRequests] = useState<PaymentVerificationRequest[]>([]);
  const [adminReferralCommissions, setAdminReferralCommissions] = useState<
    ReferralCommissionRecord[]
  >([]);
  const [instantReferralTransfers, setInstantReferralTransfers] = useState<
    InstantReferralTransferRecord[]
  >(() => readCachedInstantReferralLedger());
  const [instantReferralRules, setInstantReferralRules] = useState<InstantReferralRules>(() =>
    readCachedInstantReferralRules()
  );
  const [instantReferralRetryQueue, setInstantReferralRetryQueue] = useState<
    InstantReferralQueueItem[]
  >(() => readInstantReferralRetryQueue());
  const [instantReferralsLoading, setInstantReferralsLoading] = useState(false);
  const [adminConsoleTab, setAdminConsoleTab] = useState<AdminConsoleTab>('overview');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [inspectUserRequest, setInspectUserRequest] = useState<{
    uid: string;
    tab?: MemberInspectorTab;
    nonce: number;
  } | null>(null);
  const [requestedControllerTab, setRequestedControllerTab] = useState<{
    tab: AppControllerTab;
    nonce: number;
  } | null>(null);
  const [publicConfig, setPublicConfig] = useState<Record<string, string>>({});
  const [localCommerceCache, setLocalCommerceCache] = useState<PlatformCommerceConfig>(() =>
    loadLocalCommerceConfig()
  );
  const [firebaseCommerceConfig, setFirebaseCommerceConfig] =
    useState<Partial<PlatformCommerceConfig> | null>(null);
  const [storageBreakdown, setStorageBreakdown] = useState<StorageBreakdownReport | null>(null);
  const [storageBreakdownLoading, setStorageBreakdownLoading] = useState(false);
  const [hiredPopupData, setHiredPopupData] = useState<{ app: Application; job?: Job } | null>(null);
  const [employerReqPopupData, setEmployerReqPopupData] = useState<{
    apps: Application[];
    primaryJob?: Job;
  } | null>(null);
  const [pendingDeliveryPopups, setPendingDeliveryPopups] = useState<DeliveryPopupRecord[]>([]);
  const deliveredPopupIdsRef = useRef<Set<string>>(new Set());
  const [developerApps, setDeveloperApps] = useState<DeveloperApp[]>([]);
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState<string>('');
  const [storageStats, setStorageStats] = useState<DriveStorageStats | null>(null);
  const [pinnedVersion, setPinnedVersion] = useState(0);

  // UI Interactive States
  const [userCoords, setUserCoords] = useState<Coordinates | null>(() => loadCachedLiveCoords());
  const autoLiveGeoTriedRef = useRef(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [subscriptionLockModal, setSubscriptionLockModal] =
    useState<SubscriptionAccessEvaluation | null>(null);
  const [activeDraft, setActiveDraft] = useState<JobDraft | null>(null);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [offlineDrafts, setOfflineDrafts] = useState<JobDraft[]>(() => loadOfflineJobDrafts());
  const [notifOpen, setNotifOpen] = useState(false);
  const [shareAppModalOpen, setShareAppModalOpen] = useState(false);
  const lastHomeTapRef = useRef<number>(0);
  const [ratingTarget, setRatingTarget] = useState<{
    jobId: string;
    jobTitle: string;
    targetUid: string;
    targetName: string;
  } | null>(null);
  const [forceDepositOpen, setForceDepositOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<{ label?: string; onClick: () => void } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [appDialog, setAppDialog] = useState<AppDialogConfig | null>(null);
  const [appDialogBusy, setAppDialogBusy] = useState(false);
  const [profileHistoryTarget, setProfileHistoryTarget] = useState<{
    uid: string;
    name?: string;
    authorizedPhone?: string | null;
  } | null>(null);
  const [inviteWorkerTarget, setInviteWorkerTarget] = useState<PublicProfile | null>(null);
  const [pushStatus, setPushStatus] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const {
    isIOS: isIOSDevice,
    isInstalled: isStandalonePwa,
    isInstallable: isPwaInstallable,
    install: installPwaPrompt,
  } = usePWAInstall();
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() =>
    loadNotificationPrefs()
  );
  const [sseConnected, setSseConnected] = useState(false);
  const [pushDiagnostics, setPushDiagnostics] = useState<PushDiagnosticsState>({
    serviceWorkerReady: false,
    pushSupported: false,
    notificationPermission:
      typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported',
    pushSubscribed: false,
    periodicSyncSupported: false,
    periodicSyncRegistered: false,
    persistentStorageGranted: false,
    sseConnected: false,
    isStandalonePwa: false,
    activeDevicesCount: 0,
    lastPushDeliveredAt: null,
    firebasePushReady: false,
    pushMode: 'off',
  });
  const [startupSheetOpen, setStartupSheetOpen] = useState(false);
  const [activeMessageTarget, setActiveMessageTarget] =
    useState<ActiveJobMessageTarget | null>(null);
  const [messageBackLabel, setMessageBackLabel] = useState<string | null>(null);
  const messageReturnTargetRef = useRef<'notifications' | null>(null);
  const jobReturnTargetRef = useRef<'notifications' | null>(null);
  const [incomingJobMessages, setIncomingJobMessages] = useState<JobDirectMessage[]>([]);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [runtimeMapsApiKey, setRuntimeMapsApiKey] = useState<string>('');
  const [runtimeMapsMapId, setRuntimeMapsMapId] = useState<string>('');
  const [introOpen, setIntroOpen] = useState<boolean>(() =>
    shouldShowAppIntro({
      search: typeof window !== 'undefined' ? window.location.search : '',
      storedSeen: readAppIntroSeen(),
    })
  );
  const [introManualReplay, setIntroManualReplay] = useState(false);
  const [guestRoleChoice, setGuestRoleChoice] = useState<GuestRoleChoice>(() =>
    readGuestRoleChoice()
  );
  const notifPrefsRef = useRef<NotificationPreferences>(notifPrefs);
  notifPrefsRef.current = notifPrefs;

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  useEffect(() => {
    if (typeof fetch === 'undefined') return;
    let active = true;
    void fetch('/api/runtime-config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            ok?: boolean;
            googleMapsApiKey?: string;
            googleMapsMapId?: string;
            firebaseConfig?: Partial<FirebaseClientConfig>;
          } | null
        ) => {
          if (!active || !data?.ok) return;
          if (data.firebaseConfig) {
            const ready = hydrateFirebaseRuntimeConfig(data.firebaseConfig);
            setFirebaseRuntimeReady(ready);
          }
          const key =
            typeof data.googleMapsApiKey === 'string'
              ? data.googleMapsApiKey.trim()
              : '';
          if (key && !MAPS_API_KEY) setRuntimeMapsApiKey(key);
          const mapIdFromRuntime =
            typeof data.googleMapsMapId === 'string'
              ? data.googleMapsMapId.trim()
              : '';
          if (mapIdFromRuntime) setRuntimeMapsMapId(mapIdFromRuntime);
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Live Global Default View & Style Settings from Firebase Firestore (works for guests & signed-in users)
  const [firebaseAppDefaults, setFirebaseAppDefaults] =
    useState<Partial<AppAppearanceDefaults> | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured()) return;
    const unsub = subscribeToAppAppearanceDefaults((remoteDefaults) => {
      if (!remoteDefaults) return;
      const mergedDefaults: AppAppearanceDefaults = {
        ...BUILTIN_APP_DEFAULTS,
        ...remoteDefaults,
      };
      setFirebaseAppDefaults(mergedDefaults);
      setLocalAppDefaultsCache(mergedDefaults);
      saveLocalAppDefaults(mergedDefaults);
    });
    const unsubCommerce = subscribeToCommerceConfigFromFirestore((remoteCfg) => {
      if (!remoteCfg) return;
      setFirebaseCommerceConfig(remoteCfg);
      const merged = mergeCommerceConfig(remoteCfg);
      saveLocalCommerceConfig(merged);
      setLocalCommerceCache(merged);
    });
    return () => {
      unsub();
      unsubCommerce();
    };
  }, [firebaseRuntimeReady]);

  // Effective Global Appearance & Startup Values (User Override ?? Firebase DB Default ?? Local Cache ?? Built-in 450 DPI)
  const sheetAppDefaults = useMemo(() => {
    const base = parseSheetAppearanceDefaults(publicConfig, localAppDefaultsCache);
    if (!firebaseAppDefaults) return base;
    return {
      ...base,
      ...firebaseAppDefaults,
    };
  }, [publicConfig, localAppDefaultsCache, firebaseAppDefaults]);

  const dpiScale: AppDpiScale = userOverrides.dpiScale ?? sheetAppDefaults.dpiScale;
  const themeMode: ThemeMode = userOverrides.themeMode ?? sheetAppDefaults.themeMode;
  const accentTheme: AccentTheme = userOverrides.accentTheme ?? sheetAppDefaults.accentTheme;
  const textStyle: TextStylePreset = userOverrides.textStyle ?? sheetAppDefaults.textStyle;
  const cardStyle: CardStylePreset = userOverrides.cardStyle ?? sheetAppDefaults.cardStyle;
  const layoutDensity: LayoutDensity = userOverrides.layoutDensity ?? sheetAppDefaults.layoutDensity;
  const bottomNavStyle: BottomNavStyle =
    userOverrides.bottomNavStyle ?? sheetAppDefaults.bottomNavStyle;
  const headerStyle: HeaderStyle = userOverrides.headerStyle ?? sheetAppDefaults.headerStyle;
  const sidebarStyle: SidebarStyle = userOverrides.sidebarStyle ?? sheetAppDefaults.sidebarStyle;
  const reducedMotion: boolean = userOverrides.reducedMotion ?? sheetAppDefaults.reducedMotion;
  const tactileFeedback: boolean =
    userOverrides.tactileFeedback ?? sheetAppDefaults.tactileFeedback;
  const notifSoundEnabled: boolean =
    userOverrides.notifSoundEnabled ?? sheetAppDefaults.notifSoundEnabled;
  const effectiveStartTab: DefaultStartTab =
    userOverrides.defaultStartTab ?? sheetAppDefaults.defaultStartTab;
  const effectiveMapView: DefaultMapView =
    userOverrides.defaultMapView ?? sheetAppDefaults.defaultMapView;

  const effectiveWorkPrefs = useMemo<LocalWorkPrefs>(
    () => ({
      ...workPrefs,
      defaultStartTab: effectiveStartTab,
      defaultMapView: effectiveMapView,
    }),
    [workPrefs, effectiveStartTab, effectiveMapView]
  );

  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initialNotifLoadedRef = useRef(false);
  const notifSoundRef = useRef<boolean>(notifSoundEnabled);
  notifSoundRef.current = notifSoundEnabled;
  const dataVersionRef = useRef<string>('');
  const uidRef = useRef<string>('');
  const [cacheQuickIndex, setCacheQuickIndex] = useState<LocalCacheQuickIndex | null>(() =>
    readCacheQuickIndex()
  );
  const [syncDeltaSummary, setSyncDeltaSummary] = useState<SyncDeltaSummary | null>(
    () => readCacheQuickIndex()?.lastSummary || null
  );
  const cachedSnapshotRef = useRef<CachedWorkspaceSnapshot | null>(null);
  const lastSyncedAtRef = useRef<string>(readCacheQuickIndex()?.lastSyncedAt || '');
  const lastBgSyncAtRef = useRef<number>(0);
  const startupBootCompleteRef = useRef<boolean>(false);
  const processSyncQueueRef = useRef<
    ((opts?: { includeFailed?: boolean; skipRefresh?: boolean }) => Promise<number>) | null
  >(null);

  const isDark = themeMode === 'dark' || (themeMode === 'system' && systemDark);
  const t = useMemo(() => getTranslations(language), [language]);
  const uid = user?.uid || null;
  const isAdmin = Boolean(user?.isAdmin);
  const isPrimeAdmin = Boolean(user?.isPrimeAdmin || isPrimeAdminEmail(user?.email));
  uidRef.current = uid || '';

  const emitDeliveryPopupsForReferralRecords = useCallback(
    (records: InstantReferralTransferRecord[], fallbackSenderUid?: string) => {
      if (!Array.isArray(records) || records.length === 0) return;
      const emittedStorageKey = 'rm_emitted_ref_popups_v1';
      let emittedIds: string[] = [];
      try {
        const raw = window.localStorage.getItem(emittedStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) emittedIds = parsed.map(String);
        }
      } catch {
        emittedIds = [];
      }
      const emittedSet = new Set(emittedIds);
      const newlyEmitted: string[] = [];
      const sender = fallbackSenderUid || uid || '';
      if (!sender) return;

      for (const rec of records) {
        if (!rec || rec.status !== 'credited' || !rec.recipientUid) continue;
        const dedupKey = rec.id || rec.eventKey;
        if (!dedupKey || emittedSet.has(dedupKey)) continue;
        emittedSet.add(dedupKey);
        newlyEmitted.push(dedupKey);
        void enqueueDeliveryPopup(
          buildReferralRewardPopup({
            id: dedupKey,
            recipientUid: rec.recipientUid,
            senderUid: sender,
            referredName: rec.referredName || 'Member',
            referralCodeUsed: rec.referralCodeUsed || 'REFERRAL',
            amount: Number(rec.amount) || 0,
            triggerType: rec.triggerType,
            level: rec.referralLevel,
            percentApplied: rec.percentApplied,
            planName: rec.planName,
            recipientRole: rec.recipientRole,
          })
        );
      }

      if (newlyEmitted.length > 0) {
        try {
          window.localStorage.setItem(
            emittedStorageKey,
            JSON.stringify([...newlyEmitted, ...emittedIds].slice(0, 200))
          );
        } catch {
          // Non-fatal
        }
      }
    },
    [uid]
  );

  const commerceConfig = useMemo(() => {
    const sheetCfg = parseCommerceConfigFromPublicConfig(publicConfig);
    return mergeCommerceConfig({
      ...sheetCfg,
      ...localCommerceCache,
      ...(firebaseCommerceConfig || {}),
    });
  }, [publicConfig, localCommerceCache, firebaseCommerceConfig]);

  const myReferralCode = useMemo(() => {
    // Platform Admins manage operations and do not hold personal referral codes
    if (isAdmin) return '';
    const existing = myPublicProfile?.referralCode;
    if (existing) return existing;
    if (!uid) return '';
    return generatePermanentReferralCode(
      myPublicProfile?.displayName || user?.displayName || 'Member',
      uid
    );
  }, [isAdmin, myPublicProfile?.referralCode, myPublicProfile?.displayName, user?.displayName, uid]);

  const showToast = useCallback(
    (msg: string, action?: { label?: string; onClick: () => void }) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast(msg);
      setToastAction(action || null);
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        setToastAction(null);
        toastTimerRef.current = null;
      }, action ? 5500 : 3400);
    },
    []
  );

  const showErrorDialog = useCallback(
    (title: string, err: unknown, onRetry?: () => void | Promise<void>) => {
      const message =
        err instanceof Error && err.message
          ? err.message
          : typeof err === 'string' && err
          ? err
          : 'Something went wrong while completing this request. Please check your connection and try again.';
      setAppDialog({
        tone: 'error',
        title,
        description: message,
        confirmLabel: onRetry ? 'Try Again' : 'Close',
        cancelLabel: onRetry ? 'Dismiss' : undefined,
        onConfirm: onRetry,
      });
    },
    []
  );

  const openProfileHistory = useCallback(
    (targetUid: string, name?: string, authorizedPhone?: string | null) => {
      setProfileHistoryTarget({ uid: targetUid, name, authorizedPhone });
    },
    []
  );

  const updateAppearanceOverride = useCallback(
    (patch: Partial<UserAppearanceOverrides>) => {
      setUserOverrides((prev) => {
        const next: UserAppearanceOverrides = { ...prev, ...patch };
        saveUserAppearanceOverrides(next);
        return next;
      });
      if (uid && myPrivateUser) {
        void updateUserProfile(uid, {}, patch).catch(() => {});
      }
    },
    [uid, myPrivateUser]
  );

  const handleToggleNotifSound = useCallback(() => {
    const next = !notifSoundEnabled;
    updateAppearanceOverride({ notifSoundEnabled: next });
    if (next) {
      playNotificationChime();
    }
    showToast(next ? 'Notification sound chime enabled.' : 'Notification sound chime muted.');
  }, [notifSoundEnabled, updateAppearanceOverride, showToast]);

  const handleResetAppearanceToDefaults = useCallback(() => {
    clearUserAppearanceOverrides();
    setUserOverrides({});
    try {
      localStorage.removeItem('rm_theme');
      localStorage.removeItem('rm_accent');
      localStorage.removeItem('rm_density');
    } catch {
      // Ignore
    }
    if (uid && myPrivateUser) {
      void updateUserProfile(
        uid,
        {},
        {
          dpiScale: '' as AppDpiScale,
          themeMode: '' as ThemeMode,
          accentTheme: '' as AccentTheme,
          textStyle: '' as TextStylePreset,
          cardStyle: '' as CardStylePreset,
          layoutDensity: '' as LayoutDensity,
          bottomNavStyle: '' as BottomNavStyle,
          headerStyle: '' as HeaderStyle,
          sidebarStyle: '' as SidebarStyle,
          defaultStartTab: '' as DefaultStartTab,
          defaultMapView: '' as DefaultMapView,
        }
      ).catch(() => {});
    }
    showToast(`Reset display to App Controller defaults (${sheetAppDefaults.dpiScale} DPI).`);
  }, [uid, myPrivateUser, sheetAppDefaults.dpiScale, showToast]);

  const requestConfirmDialog = useCallback(
    (opts: {
      title: string;
      message?: string;
      description?: string;
      details?: string[];
      confirmLabel?: string;
      cancelLabel?: string;
      tone?: 'danger' | 'brand' | 'warning' | 'confirm' | 'destructive' | 'info';
      onConfirm: () => Promise<void> | void;
    }) => {
      const mappedTone =
        opts.tone === 'danger' || opts.tone === 'destructive'
          ? 'destructive'
          : opts.tone === 'warning' || opts.tone === 'info'
          ? 'info'
          : 'confirm';
      setAppDialog({
        tone: mappedTone,
        title: opts.title,
        description: opts.description ?? opts.message ?? '',
        details: opts.details,
        confirmLabel: opts.confirmLabel || 'Confirm',
        cancelLabel: opts.cancelLabel || 'Cancel',
        onConfirm: opts.onConfirm,
      });
    },
    []
  );

  const openAuthModal = useCallback(
    (opts?: { initialTab?: 'signin' | 'signup'; context?: string | null; pendingJob?: Job | null }) => {
      const defaultTab: 'signin' | 'signup' = pendingReferralCode ? 'signup' : 'signin';
      setAuthModalInitialTab(opts?.initialTab || defaultTab);
      setAuthModalContext(opts?.context ?? null);
      if (opts?.pendingJob !== undefined) {
        setPendingApplyJob(opts.pendingJob);
      }
      setAuthModalOpen(true);
    },
    [pendingReferralCode]
  );

  // Clean ?ref= params from URL once captured; open Registration right AFTER onboarding pages complete
  useEffect(() => {
    if (!initialUrlReferralCode) return;
    try {
      const url = new URL(window.location.href);
      ['ref', 'referral', 'code', 'invite', 'r'].forEach((k) => url.searchParams.delete(k));
      window.history.replaceState(window.history.state, '', url.toString());
    } catch {
      // Ignore history errors
    }
  }, [initialUrlReferralCode]);

  useEffect(() => {
    if (introOpen) return;
    if (autoOpenedReferralModalRef.current) return;
    const activeRefCode = (initialUrlReferralCode || pendingReferralCode || '').trim().toUpperCase();
    if (!activeRefCode || !initialUrlReferralCode) return;
    if (user) {
      autoOpenedReferralModalRef.current = true;
      return;
    }
    autoOpenedReferralModalRef.current = true;
    setAuthModalInitialTab('signup');
    setAuthModalContext(
      `Referral code ${activeRefCode} applied — continue with Google & complete your profile to activate instant wallet rewards!`
    );
    setAuthModalOpen(true);
  }, [introOpen, initialUrlReferralCode, pendingReferralCode, user]);

  const appShellRef = useRef<HTMLDivElement | null>(null);
  const routeRef = useRef<NavRouteState>({
    view: activeView,
    section: settingsSection,
    workTab: myWorkTab,
    jobId: selectedJob?.id || null,
    resumeUid: activeResumeUid,
    applyJobId: activeApplyJobId,
  });
  routeRef.current = {
    view: activeView,
    section: settingsSection,
    workTab: myWorkTab,
    jobId: selectedJob?.id || null,
    resumeUid: activeResumeUid,
    applyJobId: activeApplyJobId,
  };

  const activePortalCount = useActiveOverlayCount();
  const isAnyOverlayOpen = Boolean(
    activePortalCount > 0 ||
      authModalOpen ||
      postModalOpen ||
      selectedJob ||
      notifOpen ||
      syncQueueOpen ||
      mobileDrawerOpen ||
      settlementModal ||
      shareAppModalOpen ||
      profileHistoryTarget ||
      inviteWorkerTarget ||
      ratingTarget ||
      activeMessageTarget ||
      startupSheetOpen ||
      appDialog ||
      workspaceConfirm
  );

  // Strict scroll lock & inert isolation on background page whenever any overlay is open
  useBodyScrollLock(isAnyOverlayOpen);

  useEffect(() => {
    const el = appShellRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (!el) return;
    if (isAnyOverlayOpen) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && el.contains(active)) {
        active.blur();
      }
    }
    el.inert = isAnyOverlayOpen;
  }, [isAnyOverlayOpen]);

  const navigateTo = useCallback(
    (
      nextView: AppView,
      opts?: {
        section?: SettingsSection;
        workTab?: 'hiring' | 'shifts';
        resumeUid?: string | null;
        applyJobId?: string | null;
        replace?: boolean;
        keepJobDrawer?: boolean;
      }
    ) => {
      const nextSection: SettingsSection =
        nextView === 'settings' || nextView === 'profile' ? opts?.section ?? 'menu' : 'menu';
      const nextWorkTab: 'hiring' | 'shifts' =
        nextView === 'my_work' ? opts?.workTab ?? routeRef.current.workTab : routeRef.current.workTab;
      const nextResumeUid: string | null =
        nextView === 'resume' ? opts?.resumeUid ?? routeRef.current.resumeUid ?? null : null;
      const nextApplyJobId: string | null =
        nextView === 'apply_job' ? opts?.applyJobId ?? routeRef.current.applyJobId ?? null : null;

      const prev = routeRef.current;
      const nextRouteCandidate: NavRouteState = {
        view: nextView,
        section: nextSection,
        workTab: nextWorkTab,
        jobId: null,
        resumeUid: nextResumeUid,
        applyJobId: nextApplyJobId,
        overlay: null,
      };
      const isSameRoute = areNavRoutesEqual(prev, nextRouteCandidate);
      const goingHome = isHomeRoute({ view: nextView, section: nextSection }) && !opts?.keepJobDrawer;

      if (!opts?.replace) {
        userNavigatedRef.current = true;
      }

      if (goingHome) {
        // Arriving at Home always resets the entire back-navigation stack
        setNavHistory([]);
      } else if (!opts?.replace && !isSameRoute) {
        setNavHistory((stack) => {
          const cleanPrev: NavRouteState = { ...prev, jobId: null, overlay: null };
          if (stack.length > 0 && areNavRoutesEqual(stack[stack.length - 1], cleanPrev)) {
            return stack;
          }
          return [...stack.slice(-24), cleanPrev];
        });
      }

      // Clear overlay return contexts on page navigation so Back never jumps to stale drawers
      messageReturnTargetRef.current = null;
      setMessageBackLabel(null);
      jobReturnTargetRef.current = null;

      if (!opts?.keepJobDrawer) {
        setSelectedJob(null);
      }

      // Close any open drawers or transient overlays cleanly before switching pages so nothing overlaps
      setMobileDrawerOpen(false);
      setNotifOpen(false);
      setSyncQueueOpen(false);
      setProfileHistoryTarget(null);
      setShareAppModalOpen(false);
      setActiveMessageTarget(null);
      setInviteWorkerTarget(null);
      setRatingTarget(null);
      setPostModalOpen(false);
      setSettlementModal(null);

      setActiveView(nextView);
      setSettingsSection(nextSection);
      setActiveResumeUid(nextResumeUid);
      setActiveApplyJobId(nextApplyJobId);
      if (nextView === 'my_work' && opts?.workTab) {
        setMyWorkTab(opts.workTab);
      }

      const nextRoute: NavRouteState = {
        view: nextView,
        section: nextSection,
        workTab: nextWorkTab,
        jobId: opts?.keepJobDrawer ? prev.jobId : null,
        resumeUid: nextResumeUid,
        applyJobId: nextApplyJobId,
        overlay: opts?.keepJobDrawer && prev.jobId ? 'job' : null,
      };

      if (typeof window !== 'undefined') {
        const nextUrl = buildUrlForRoute(nextRoute);
        try {
          if (goingHome || opts?.replace || isSameRoute) {
            window.history.replaceState(nextRoute, '', nextUrl);
          } else {
            window.history.pushState(nextRoute, '', nextUrl);
          }
        } catch {
          // Ignore constrained sandbox history restrictions
        }
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    },
    []
  );

  const openSettingsSubscreen = useCallback(
    (section: SettingsSection) => {
      const targetView: AppView = PROFILE_SECTIONS.has(section) ? 'profile' : 'settings';
      navigateTo(targetView, { section });
    },
    [navigateTo]
  );

  const openResumePage = useCallback(
    (targetUid: string) => {
      setProfileHistoryTarget(null);
      setSelectedJob(null);
      navigateTo('resume', { resumeUid: targetUid });
    },
    [navigateTo]
  );

  const openApplyJobPage = useCallback(
    (job: Job) => {
      if (user && !isAdmin && !hasVerifiedAadhaarKyc(myPublicProfile, myPrivateUser)) {
        const status =
          myPrivateUser?.verificationStatus || myPublicProfile?.verificationStatus || 'unverified';
        setAppDialog({
          tone: status === 'pending' ? 'info' : 'confirm',
          title:
            status === 'pending'
              ? 'KYC Verification Pending Approval'
              : status === 'rejected'
              ? 'KYC Re-Verification Required'
              : 'Verify KYC to Apply for Jobs',
          description:
            status === 'pending'
              ? 'Your KYC documents are under Admin review. You can browse all jobs freely and apply as soon as Admin approves your KYC.'
              : 'Please complete quick Aadhaar KYC verification (saved securely in Google Sheets & Drive) before applying to this job.',
          confirmLabel: status === 'pending' ? 'View KYC Status' : 'Complete KYC Now',
          cancelLabel: 'Keep Browsing',
          onConfirm: () => openSettingsSubscreen('verification'),
        });
        return;
      }
      setSelectedJob(null);
      navigateTo('apply_job', { applyJobId: job.id });
    },
    [user, isAdmin, myPublicProfile, myPrivateUser, navigateTo, openSettingsSubscreen]
  );

  const pushOverlayHistory = useCallback((overlay: NonNullable<NavRouteState['overlay']>) => {
    if (typeof window === 'undefined') return;
    const nextRoute: NavRouteState = { ...routeRef.current, overlay };
    try {
      window.history.pushState(nextRoute, '', buildUrlForRoute(nextRoute));
    } catch {
      // Ignore history restrictions
    }
  }, []);

  const openNotificationsDrawer = useCallback(() => {
    setNotifOpen(true);
    pushOverlayHistory('notifications');
  }, [pushOverlayHistory]);

  const closeNotificationsDrawer = useCallback((opts?: { fromPopState?: boolean }) => {
    setNotifOpen(false);
    if (!opts?.fromPopState && typeof window !== 'undefined') {
      const nextRoute: NavRouteState = { ...routeRef.current, overlay: null };
      try {
        window.history.replaceState(nextRoute, '', buildUrlForRoute(nextRoute));
      } catch {
        // Ignore history restrictions
      }
    }
  }, []);

  const openMessageDrawer = useCallback(
    (target: ActiveJobMessageTarget, opts?: { fromNotifications?: boolean }) => {
      if (opts?.fromNotifications) {
        messageReturnTargetRef.current = 'notifications';
        setMessageBackLabel('Notifications');
        setNotifOpen(false);
      } else {
        messageReturnTargetRef.current = null;
        setMessageBackLabel(null);
      }
      setActiveMessageTarget(target);
      pushOverlayHistory('chat');
    },
    [pushOverlayHistory]
  );

  const closeMessageDrawer = useCallback((opts?: { fromPopState?: boolean; skipReturn?: boolean }) => {
    const returnTarget = opts?.skipReturn ? null : messageReturnTargetRef.current;
    messageReturnTargetRef.current = null;
    setMessageBackLabel(null);
    setActiveMessageTarget(null);

    if (returnTarget === 'notifications') {
      setNotifOpen(true);
      if (typeof window !== 'undefined') {
        const nextRoute: NavRouteState = { ...routeRef.current, overlay: 'notifications' };
        try {
          window.history.replaceState(nextRoute, '', buildUrlForRoute(nextRoute));
        } catch {
          // Ignore history restrictions
        }
      }
      return;
    }

    if (!opts?.fromPopState && typeof window !== 'undefined') {
      const nextRoute: NavRouteState = { ...routeRef.current, overlay: null };
      try {
        window.history.replaceState(nextRoute, '', buildUrlForRoute(nextRoute));
      } catch {
        // Ignore history restrictions
      }
    }
  }, []);

  const openJobDetails = useCallback((job: Job, opts?: { fromNotifications?: boolean }) => {
    if (opts?.fromNotifications) {
      jobReturnTargetRef.current = 'notifications';
      setNotifOpen(false);
    } else {
      jobReturnTargetRef.current = null;
    }
    setSelectedJob(job);
    if (typeof window !== 'undefined') {
      const nextRoute: NavRouteState = { ...routeRef.current, jobId: job.id, overlay: 'job' };
      try {
        window.history.pushState(nextRoute, '', buildUrlForRoute(nextRoute));
      } catch {
        // Ignore history restrictions
      }
    }
  }, []);

  const closeJobDetails = useCallback((opts?: { fromPopState?: boolean; skipReturn?: boolean }) => {
    const returnTarget = opts?.skipReturn ? null : jobReturnTargetRef.current;
    jobReturnTargetRef.current = null;
    setSelectedJob(null);
    setAutoResumeApply(false);

    if (returnTarget === 'notifications') {
      setNotifOpen(true);
      if (typeof window !== 'undefined') {
        const nextRoute: NavRouteState = { ...routeRef.current, jobId: null, overlay: 'notifications' };
        try {
          window.history.replaceState(nextRoute, '', buildUrlForRoute(nextRoute));
        } catch {
          // Ignore history restrictions
        }
      }
      return;
    }

    if (!opts?.fromPopState && typeof window !== 'undefined') {
      const nextRoute: NavRouteState = { ...routeRef.current, jobId: null, overlay: null };
      try {
        window.history.replaceState(nextRoute, '', buildUrlForRoute(nextRoute));
      } catch {
        // Ignore history restrictions
      }
    }
  }, []);

  const overlayStateRef = useRef({
    appDialog,
    workspaceConfirm,
    settlementModal,
    ratingTarget,
    inviteWorkerTarget,
    profileHistoryTarget,
    activeMessageTarget,
    selectedJob,
    shareAppModalOpen,
    syncQueueOpen,
    notifOpen,
    mobileDrawerOpen,
    postModalOpen,
    authModalOpen,
  });
  overlayStateRef.current = {
    appDialog,
    workspaceConfirm,
    settlementModal,
    ratingTarget,
    inviteWorkerTarget,
    profileHistoryTarget,
    activeMessageTarget,
    selectedJob,
    shareAppModalOpen,
    syncQueueOpen,
    notifOpen,
    mobileDrawerOpen,
    postModalOpen,
    authModalOpen,
  };

  // Global Form Shield: tracks whether any modal or dirty inline form is active so
  // background syncs pause cleanly until Submit/Close and resume automatically afterwards.
  const deferredSyncPendingRef = useRef(false);
  const deferredSyncTimerRef = useRef<number | null>(null);

  const isAnyFormActive = useCallback((): boolean => {
    if (hasActiveFormLock()) return true;
    const o = overlayStateRef.current;
    return Boolean(
      o.postModalOpen ||
        o.authModalOpen ||
        o.inviteWorkerTarget ||
        o.ratingTarget ||
        o.settlementModal
    );
  }, []);

  const dismissTopmostOverlay = useCallback((): boolean => {
    const o = overlayStateRef.current;
    if (o.appDialog) {
      setAppDialog(null);
      return true;
    }
    if (o.workspaceConfirm) {
      setWorkspaceConfirm(null);
      return true;
    }
    if (o.settlementModal) {
      setSettlementModal(null);
      return true;
    }
    if (o.authModalOpen) {
      setAuthModalOpen(false);
      return true;
    }
    if (o.ratingTarget) {
      setRatingTarget(null);
      return true;
    }
    if (o.inviteWorkerTarget) {
      setInviteWorkerTarget(null);
      return true;
    }
    if (o.activeMessageTarget) {
      closeMessageDrawer();
      return true;
    }
    if (o.profileHistoryTarget) {
      setProfileHistoryTarget(null);
      return true;
    }
    if (o.selectedJob) {
      closeJobDetails();
      return true;
    }
    if (o.shareAppModalOpen) {
      setShareAppModalOpen(false);
      return true;
    }
    if (o.syncQueueOpen) {
      setSyncQueueOpen(false);
      return true;
    }
    if (o.notifOpen) {
      closeNotificationsDrawer();
      return true;
    }
    if (o.mobileDrawerOpen) {
      setMobileDrawerOpen(false);
      return true;
    }
    if (o.postModalOpen) {
      setPostModalOpen(false);
      setActiveDraft(null);
      setEditingJob(null);
      return true;
    }
    return false;
  }, [closeJobDetails, closeMessageDrawer, closeNotificationsDrawer]);

  const handleResetHomeNavigation = useCallback(() => {
    messageReturnTargetRef.current = null;
    setMessageBackLabel(null);
    jobReturnTargetRef.current = null;
    setNavHistory([]);
    setSelectedJob(null);
    setActiveMessageTarget(null);
    setNotifOpen(false);
    setSyncQueueOpen(false);
    setMobileDrawerOpen(false);
    setShareAppModalOpen(false);
    setProfileHistoryTarget(null);
    setInviteWorkerTarget(null);
    setRatingTarget(null);
    setSettlementModal(null);
    setAppDialog(null);
    setWorkspaceConfirm(null);
    setPostModalOpen(false);
    setActiveDraft(null);
    setEditingJob(null);
    setActiveView('explore');
    setSettingsSection('menu');
    setMyWorkTab('hiring');
    setActiveResumeUid(null);
    setActiveApplyJobId(null);
    if (typeof window !== 'undefined') {
      const cleanRoute: NavRouteState = {
        view: 'explore',
        section: 'menu',
        workTab: 'hiring',
        jobId: null,
        resumeUid: null,
        applyJobId: null,
        overlay: null,
      };
      try {
        window.history.replaceState(cleanRoute, '', window.location.pathname || '/');
      } catch {
        // Ignore history restrictions
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    showToast('Home reset · Navigation history cleared.');
  }, [showToast]);

  const handleJobsHomeTap = useCallback(() => {
    const now = Date.now();
    const isDoubleTap = now - lastHomeTapRef.current <= 360;
    lastHomeTapRef.current = now;

    if (isDoubleTap) {
      lastHomeTapRef.current = 0;
      handleResetHomeNavigation();
      return;
    }

    if (activeView === 'explore' && settingsSection === 'menu') {
      messageReturnTargetRef.current = null;
      setMessageBackLabel(null);
      jobReturnTargetRef.current = null;
      setNavHistory([]);
      if (activeMessageTarget) closeMessageDrawer({ skipReturn: true });
      if (selectedJob) closeJobDetails({ skipReturn: true });
      if (notifOpen) closeNotificationsDrawer();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      navigateTo('explore', { section: 'menu' });
    }
  }, [
    activeView,
    settingsSection,
    activeMessageTarget,
    selectedJob,
    notifOpen,
    closeMessageDrawer,
    closeJobDetails,
    closeNotificationsDrawer,
    navigateTo,
    handleResetHomeNavigation,
  ]);

  const handleGoBack = useCallback(() => {
    if (dismissTopmostOverlay()) return;

    if ((activeView === 'settings' || activeView === 'profile') && settingsSection !== 'menu') {
      const menuRoute: NavRouteState = {
        view: activeView,
        section: 'menu',
        workTab: routeRef.current.workTab,
        jobId: null,
        resumeUid: null,
        applyJobId: null,
        overlay: null,
      };
      // Drop duplicate parent menu entry from navHistory so next Back goes straight to Home
      setNavHistory((stack) => {
        if (stack.length > 0 && areNavRoutesEqual(stack[stack.length - 1], menuRoute)) {
          return stack.slice(0, -1);
        }
        return stack;
      });
      setSettingsSection('menu');
      if (typeof window !== 'undefined') {
        try {
          window.history.replaceState(menuRoute, '', buildUrlForRoute(menuRoute));
        } catch {
          // Ignore
        }
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
      return;
    }

    if (navHistory.length > 0) {
      const prev = navHistory[navHistory.length - 1];
      const nextIsHome = isHomeRoute(prev);
      setNavHistory((stack) => (nextIsHome ? [] : stack.slice(0, -1)));
      setActiveView(prev.view);
      setSettingsSection(prev.section);
      setMyWorkTab(prev.workTab);
      setActiveResumeUid(prev.resumeUid || null);
      setActiveApplyJobId(prev.applyJobId || null);
      if (typeof window !== 'undefined') {
        const cleanPrev: NavRouteState = { ...prev, jobId: null, overlay: null };
        try {
          window.history.replaceState(cleanPrev, '', buildUrlForRoute(cleanPrev));
        } catch {
          // Ignore
        }
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
      return;
    }

    if (activeView !== 'explore' || settingsSection !== 'menu') {
      navigateTo('explore', { section: 'menu', replace: true });
    }
  }, [activeView, settingsSection, navHistory, dismissTopmostOverlay, navigateTo]);

  const refreshDriveFolders = useCallback(async () => {
    try {
      const folders = await listDriveFoldersViaScript();
      setDriveFolders(folders);
    } catch {
      // Non-blocking subfolder refresh
    }
  }, []);

  const applyWorkspaceSnapshotToState = useCallback((snap: CachedWorkspaceSnapshot) => {
    setSpreadsheetUrl(snap.spreadsheetUrl);
    setDriveFolderUrl(snap.folderUrl);
    setPublicJobs(snap.publicJobs);
    saveCachedJobs(snap.publicJobs);
    setPublicProfiles(snap.publicProfiles);
    setReviews(snap.reviews);
    setEmployerJobs(snap.employerJobs);
    setApplications(snap.applications);
    setMyTransactions(snap.transactions);
    setConnections(snap.connections);
    setDriveFiles(snap.driveFiles);
    setAdminUsers(snap.adminUsers);
    setAdminAllJobs(snap.adminAllJobs);
    setAdminTransactions(snap.adminTransactions);
    setPaymentRequests(snap.paymentRequests);
    setAdminPaymentRequests(snap.adminPaymentRequests);
    setReferralCommissions(snap.referralCommissions);
    setAdminReferralCommissions(snap.adminReferralCommissions);
    setPublicConfig(snap.publicConfig);
    setDeveloperApps(snap.developerApps);
    setNotifications(sortNotificationsForDisplay(snap.notifications));

    if (snap.spreadsheetId && snap.spreadsheetUrl) {
      setLastSheetSync({
        spreadsheetId: snap.spreadsheetId,
        spreadsheetUrl: snap.spreadsheetUrl,
        title: 'RozgarMap Database',
        tabs: [
          { name: 'Jobs', rowCount: snap.publicJobs.length },
          { name: 'Profiles', rowCount: snap.publicProfiles.length },
          { name: 'Applications', rowCount: snap.applications.length },
          { name: 'Transactions', rowCount: snap.transactions.length },
          { name: 'Reviews', rowCount: snap.reviews.length },
          { name: 'Drive_Files', rowCount: snap.driveFiles.length },
        ],
        syncedAt: snap.lastSyncedAt
          ? new Date(snap.lastSyncedAt).toLocaleTimeString()
          : new Date().toLocaleTimeString(),
      });
    }
  }, []);

  // Load all data from Apps Script with incremental IndexedDB reconciliation (add new, skip unchanged, prune deleted)
  const refreshAllData = useCallback(
    async (opts?: {
      silent?: boolean;
      force?: boolean;
      delta?: boolean;
      fullResync?: boolean;
      queueUploadedCount?: number;
    }) => {
      if (!opts?.silent) setWorkspaceLoading(true);
      try {
        const activeEndpoint = getAppsScriptUrl();
        const endpointKey = normalizeEndpointCacheKey(activeEndpoint);
        const currentUid = uidRef.current || '';

        if (opts?.fullResync) {
          dataVersionRef.current = '';
          lastSyncedAtRef.current = '';
          cachedSnapshotRef.current = null;
        }

        const existingSnap =
          !opts?.fullResync &&
          cachedSnapshotRef.current &&
          cachedSnapshotRef.current.endpointKey === endpointKey &&
          cachedSnapshotRef.current.uid === currentUid
            ? cachedSnapshotRef.current
            : null;

        const useVersionDelta = Boolean(
          opts?.delta && !opts?.force && !opts?.fullResync && dataVersionRef.current
        );
        const sinceTimestamp =
          !opts?.fullResync &&
          existingSnap &&
          lastSyncedAtRef.current &&
          (existingSnap.publicProfiles.length > 0 || existingSnap.publicJobs.length > 0)
            ? lastSyncedAtRef.current
            : undefined;

        const data = await fetchMarketplaceBootstrap({
          knownVersion: useVersionDelta ? dataVersionRef.current : undefined,
          knownUid: useVersionDelta ? currentUid : undefined,
          sinceTimestamp,
        });

        lastBgSyncAtRef.current = Date.now();

        if (data.unchanged) {
          const nowIso = data.syncedAt || new Date().toISOString();
          lastSyncedAtRef.current = nowIso;
          const existingIdx = readCacheQuickIndex();
          const totalCached = existingIdx
            ? Object.values(existingIdx.counts).reduce((a, b) => a + b, 0)
            : 0;
          const unchangedSummary: SyncDeltaSummary = {
            added: 0,
            updated: 0,
            skipped: totalCached,
            deleted: 0,
            totalCached,
            queueUploaded: opts?.queueUploadedCount || 0,
            deltaMode: true,
            syncedAt: nowIso,
          };
          setSyncDeltaSummary(unchangedSummary);
          if (existingIdx) {
            const nextIdx: LocalCacheQuickIndex = {
              ...existingIdx,
              lastSyncedAt: nowIso,
              lastSummary: unchangedSummary,
            };
            writeCacheQuickIndex(nextIdx);
            setCacheQuickIndex(nextIdx);
          }
          return;
        }

        if (data.dataVersion) {
          dataVersionRef.current = data.dataVersion;
        }

        const effectiveUid = data.user?.uid || currentUid;
        const { snapshot, summary, quickIndex } = await reconcileAndPersistWorkspace(
          {
            endpointUrl: activeEndpoint,
            uid: effectiveUid,
            dataVersion: data.dataVersion || dataVersionRef.current || String(Date.now()),
            syncedAt: data.syncedAt || new Date().toISOString(),
            deltaMode: Boolean(data.deltaMode),
            activeIds: data.activeIds,
            queueUploaded: opts?.queueUploadedCount || 0,
            spreadsheetId: data.spreadsheetId,
            spreadsheetUrl: data.spreadsheetUrl,
            folderId: data.folderId,
            folderUrl: data.folderUrl,
            publicJobs: data.publicJobs,
            publicProfiles: data.publicProfiles,
            reviews: data.reviews,
            publicConfig: data.publicConfig || {},
            developerApps: data.developerApps || [],
            employerJobs: data.employerJobs,
            applications: data.applications,
            transactions: data.transactions,
            notifications: data.notifications,
            connections: data.connections,
            driveFiles: data.driveFiles,
            paymentRequests: data.paymentRequests || [],
            adminPaymentRequests: data.adminPaymentRequests || [],
            referralCommissions: data.referralCommissions || [],
            adminReferralCommissions: data.adminReferralCommissions || [],
            adminUsers: data.adminUsers,
            adminAllJobs: data.adminAllJobs,
            adminTransactions: data.adminTransactions,
          },
          existingSnap
        );

        cachedSnapshotRef.current = snapshot;
        lastSyncedAtRef.current = snapshot.lastSyncedAt;
        setCacheQuickIndex(quickIndex);
        setSyncDeltaSummary(summary);
        applyWorkspaceSnapshotToState(snapshot);

        if (data.user) {
          setUser(data.user);
          setMyPublicProfile(data.myPublicProfile);
          setMyPrivateUser(data.myPrivateUser);
          markAppIntroSeen();
          if (!introManualReplay) setIntroOpen(false);
          syncAuthSessionSnapshot({
            user: data.user,
            publicProfile: data.myPublicProfile,
            privateUser: data.myPrivateUser,
          });
        } else if (hasActiveFirebaseSession()) {
          // Keep persisted Firebase Google Sign-In session active across refreshes and background polls
          // until the user explicitly logs out.
        } else if (getSessionToken()) {
          void checkSignInSession().then((sess) => {
            if (!sess.valid && !sess.offlineCached && !hasActiveFirebaseSession()) {
              setUser(null);
              setMyPublicProfile(null);
              setMyPrivateUser(null);
            } else if (sess.valid && sess.user) {
              setUser(sess.user);
              setMyPublicProfile(sess.publicProfile);
              setMyPrivateUser(sess.privateUser);
            }
          });
        } else {
          setUser(null);
          setMyPublicProfile(null);
          setMyPrivateUser(null);
        }

        if (initialNotifLoadedRef.current) {
          let hasNewUnread = false;
          for (const n of snapshot.notifications) {
            if (!n.read && !seenNotifIdsRef.current.has(n.id)) {
              hasNewUnread = true;
              fireBrowserNotification(n.title, n.message);
            }
          }
          if (hasNewUnread && notifSoundRef.current) {
            playNotificationChime();
          }
        }
        snapshot.notifications.forEach((n) => seenNotifIdsRef.current.add(n.id));
        initialNotifLoadedRef.current = true;

        if (!opts?.silent && opts?.fullResync) {
          showToast(
            `Full resync complete: ${summary.totalCached} items cached (+${summary.added} new, ${summary.deleted} removed).`
          );
        } else if (
          !opts?.silent &&
          (summary.added > 0 || summary.updated > 0 || summary.deleted > 0)
        ) {
          const parts: string[] = [];
          if (summary.added > 0) parts.push(`+${summary.added} new`);
          if (summary.updated > 0) parts.push(`${summary.updated} updated`);
          if (summary.deleted > 0) parts.push(`${summary.deleted} removed`);
          if (summary.skipped > 0) parts.push(`${summary.skipped} skipped`);
          showToast(`Synced: ${parts.join(' · ')}`);
        }
      } catch (err) {
        if (!opts?.silent) {
          showToast(err instanceof Error ? err.message : 'Unable to sync data from Server.');
        }
      } finally {
        setJobsLoading(false);
        if (!opts?.silent) setWorkspaceLoading(false);
      }
    },
    [applyWorkspaceSnapshotToState, showToast]
  );

  // Coalesced background delta sync: prevents back-to-back API bursts while keeping data fresh
  const scheduleBackgroundDeltaRefresh = useCallback(
    (opts?: { force?: boolean }) => {
      const now = Date.now();
      if (!opts?.force && !shouldTriggerCoalescedSync(lastBgSyncAtRef.current, now, 1500)) {
        return;
      }
      lastBgSyncAtRef.current = now;
      window.setTimeout(() => {
        void refreshAllData({ silent: true, delta: true, force: Boolean(opts?.force) });
      }, 120);
    },
    [refreshAllData]
  );

  // Idle pre-fetch & QR chunk warmer for instant OTP / Resume / Apply opening
  useEffect(() => {
    if (!isOnline) return;
    const warm = () => {
      void import('qrcode').catch(() => {});
      void import('jsqr').catch(() => {});
      if (shouldTriggerCoalescedSync(lastBgSyncAtRef.current, Date.now(), 20000)) {
        scheduleBackgroundDeltaRefresh();
      }
    };
    const timerId = window.setTimeout(warm, 1400);
    return () => window.clearTimeout(timerId);
  }, [isOnline, scheduleBackgroundDeltaRefresh]);

  // Subscribe to persistent IndexedDB Sync Queue updates across tabs/restarts
  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeSyncQueue(() => {
      void listSyncTasks().then((tasks) => {
        if (active) setSyncQueueTasks(tasks);
      });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Strict Startup Pipeline:
  // 1) Instant 0ms IndexedDB cache hydration
  // 2) Restore durable login session
  // 3) Upload any pending Sync Queue tasks FIRST (online)
  // 4) Incremental delta fetch & reconcile (add new, skip unchanged, delete removed)
  useEffect(() => {
    let cancelled = false;
    startupBootCompleteRef.current = false;
    const activeEndpoint = getAppsScriptUrl();
    const endpointKey = normalizeEndpointCacheKey(activeEndpoint);

    void (async () => {
      // Step 1: Hydrate cached Sheets & Drive data from IndexedDB immediately (0ms perceived startup)
      let hydratedSnap: CachedWorkspaceSnapshot | null = null;
      try {
        hydratedSnap = await loadCachedWorkspaceSnapshot(activeEndpoint, uidRef.current || '');
        if (!cancelled && hydratedSnap) {
          cachedSnapshotRef.current = hydratedSnap;
          if (hydratedSnap.dataVersion) {
            dataVersionRef.current = hydratedSnap.dataVersion;
          }
          if (hydratedSnap.lastSyncedAt) {
            lastSyncedAtRef.current = hydratedSnap.lastSyncedAt;
          }
          applyWorkspaceSnapshotToState(hydratedSnap);
          setJobsLoading(false);
          const idx = readCacheQuickIndex();
          if (idx) {
            setCacheQuickIndex(idx);
            if (idx.lastSummary) setSyncDeltaSummary(idx.lastSummary);
          }
        }
      } catch {
        // Non-fatal: continue to online bootstrap
      }

      // Step 2: Restore durable login session (stays signed in offline and online)
      try {
        const session = await checkSignInSession();
        if (!cancelled && session.valid && session.user) {
          uidRef.current = session.user.uid;
          setUser(session.user);
          setMyPublicProfile(session.publicProfile);
          setMyPrivateUser(session.privateUser);
          markAppIntroSeen();
          setIntroOpen(false);

          // If private cache wasn't hydrated yet because uid wasn't ready, hydrate it now
          if (!hydratedSnap || hydratedSnap.uid !== session.user.uid) {
            const userSnap = await loadCachedWorkspaceSnapshot(activeEndpoint, session.user.uid);
            if (!cancelled && userSnap) {
              hydratedSnap = userSnap;
              cachedSnapshotRef.current = userSnap;
              applyWorkspaceSnapshotToState(userSnap);
              setJobsLoading(false);
            }
          }
        }
      } catch {
        // Ignore session check error during offline startup
      }

      // Step 3: Recover interrupted Queue tasks & upload pending Queue FIRST before fetching Sheets
      let queueUploadedCount = 0;
      try {
        await recoverInterruptedQueueTasks();
        const tasks = await listSyncTasks();
        if (!cancelled) setSyncQueueTasks(tasks);

        const isBrowserOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
        const activeUid = uidRef.current;
        const hasPendingForUser = Boolean(
          activeUid &&
            tasks.some(
              (t) =>
                (!t.uid || t.uid === activeUid) &&
                (t.status === 'queued' || t.status === 'paused_offline')
            )
        );

        if (!cancelled && isBrowserOnline && activeUid && hasPendingForUser) {
          await requeuePausedAndFailedTasks(activeUid);
          if (processSyncQueueRef.current) {
            queueUploadedCount = await processSyncQueueRef.current({ skipRefresh: true });
          }
        }
      } catch {
        // Queue stays safely persisted in IndexedDB for retry
      }

      // Step 4: Fetch online Sheets & Drive updates incrementally & reconcile local cache
      if (!cancelled) {
        startupBootCompleteRef.current = true;
        const isBrowserOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
        const hasCachedNetworkWorkers = Boolean(
          hydratedSnap &&
            hydratedSnap.endpointKey === endpointKey &&
            hydratedSnap.publicProfiles.length > 0
        );
        if (isBrowserOnline) {
          await refreshAllData({
            silent: Boolean(hydratedSnap),
            // If Queue uploaded new writes OR cached profiles were empty, force fresh reconciliation
            force: queueUploadedCount > 0 || !hasCachedNetworkWorkers,
            delta: Boolean(hydratedSnap && queueUploadedCount === 0 && hasCachedNetworkWorkers),
            queueUploadedCount,
          });
        } else {
          setJobsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [appsScriptUrl, applyWorkspaceSnapshotToState, refreshAllData]);

  // Throttled member activity ping so Google Sheets lastLoginAt stays up-to-date
  useEffect(() => {
    if (!uid || !isOnline) return;
    const maybePing = () => {
      if (document.visibilityState !== 'visible') return;
      if (isAnyFormActive()) return;
      const now = Date.now();
      if (now - lastActivityPingAtRef.current < 15 * 60 * 1000) return;
      lastActivityPingAtRef.current = now;
      void pingMemberActivity(uid).catch(() => {});
    };
    maybePing();
    document.addEventListener('visibilitychange', maybePing);
    return () => document.removeEventListener('visibilitychange', maybePing);
  }, [uid, isOnline, isAnyFormActive]);

  // Auto background delta refresh when returning to app (throttled 45s) + periodic visible check
  // Automatically pauses whenever any form is open/dirty so user edits are NEVER reset mid-fill.
  useEffect(() => {
    if (!appsScriptUrl || !isOnline) return;

    const triggerBackgroundDelta = async (bypassThrottle = false) => {
      if (!startupBootCompleteRef.current) return;
      if (document.visibilityState !== 'visible') return;
      if (isAnyFormActive()) {
        deferredSyncPendingRef.current = true;
        return;
      }
      const now = Date.now();
      if (!bypassThrottle && now - lastBgSyncAtRef.current < 45_000) return;
      lastBgSyncAtRef.current = now;
      deferredSyncPendingRef.current = false;

      let queueCount = 0;
      if (uidRef.current && processSyncQueueRef.current) {
        const tasks = await listSyncTasks(uidRef.current);
        const hasRunnable = tasks.some(
          (t) => t.status === 'queued' || t.status === 'paused_offline'
        );
        if (hasRunnable) {
          await requeuePausedAndFailedTasks(uidRef.current);
          queueCount = await processSyncQueueRef.current({ skipRefresh: true });
        }
      }
      // Double-check before applying state in case user opened a form while queue ran
      if (isAnyFormActive()) {
        deferredSyncPendingRef.current = true;
        return;
      }
      await refreshAllData({
        silent: true,
        delta: queueCount === 0,
        force: queueCount > 0,
        queueUploadedCount: queueCount,
      });
    };

    const scheduleDeferredResume = () => {
      if (!deferredSyncPendingRef.current || isAnyFormActive()) return;
      if (deferredSyncTimerRef.current !== null) {
        window.clearTimeout(deferredSyncTimerRef.current);
      }
      deferredSyncTimerRef.current = window.setTimeout(() => {
        deferredSyncTimerRef.current = null;
        if (!isAnyFormActive() && deferredSyncPendingRef.current) {
          void triggerBackgroundDelta(true);
        }
      }, 900);
    };

    const onReturnToApp = () => {
      void triggerBackgroundDelta(false);
    };

    document.addEventListener('visibilitychange', onReturnToApp);
    window.addEventListener('focus', onReturnToApp);
    const unsubscribeLocks = subscribeFormLock((activeCount) => {
      if (activeCount === 0) {
        scheduleDeferredResume();
      }
    });

    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void triggerBackgroundDelta(false);
      }
    }, 60_000);

    return () => {
      document.removeEventListener('visibilitychange', onReturnToApp);
      window.removeEventListener('focus', onReturnToApp);
      unsubscribeLocks();
      window.clearInterval(id);
      if (deferredSyncTimerRef.current !== null) {
        window.clearTimeout(deferredSyncTimerRef.current);
        deferredSyncTimerRef.current = null;
      }
    };
  }, [appsScriptUrl, isOnline, refreshAllData, isAnyFormActive]);

  // Also resume any deferred background sync once overlay form modals close cleanly
  useEffect(() => {
    if (!isOnline || !appsScriptUrl || !deferredSyncPendingRef.current) return;
    if (isAnyFormActive()) return;
    const timer = window.setTimeout(() => {
      if (!isAnyFormActive() && deferredSyncPendingRef.current) {
        deferredSyncPendingRef.current = false;
        void refreshAllData({ silent: true, delta: true });
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [
    postModalOpen,
    authModalOpen,
    inviteWorkerTarget,
    ratingTarget,
    settlementModal,
    isOnline,
    appsScriptUrl,
    isAnyFormActive,
    refreshAllData,
  ]);

  // Honor PWA manifest shortcut ?action=post after user signs in
  useEffect(() => {
    if (!user || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'post') {
      params.delete('action');
      const nextUrl = params.toString()
        ? `${window.location.pathname}?${params.toString()}`
        : window.location.pathname;
      window.history.replaceState({}, '', nextUrl);
      if (checkEmployerJobPostAadhaar(myPublicProfile, myPrivateUser).allowed) {
        setPostModalOpen(true);
      } else {
        const check = checkEmployerJobPostAadhaar(myPublicProfile, myPrivateUser);
        setAppDialog({
          tone: check.status === 'pending' ? 'info' : 'confirm',
          title: check.title,
          description: check.description,
          confirmLabel: check.ctaLabel,
          cancelLabel: 'Later',
          onConfirm: () => openSettingsSubscreen('verification'),
        });
      }
    }
  }, [user, myPublicProfile, myPrivateUser, openSettingsSubscreen]);

  // Hydrate signed-in user's personal appearance overrides if stored on their Sheet row
  useEffect(() => {
    if (!myPrivateUser) return;
    setUserOverrides((prev) => {
      const next: UserAppearanceOverrides = { ...prev };
      let changed = false;
      if (next.dpiScale === undefined && myPrivateUser.dpiScale) {
        next.dpiScale = myPrivateUser.dpiScale;
        changed = true;
      }
      if (next.themeMode === undefined && myPrivateUser.themeMode) {
        next.themeMode = myPrivateUser.themeMode;
        changed = true;
      }
      if (next.accentTheme === undefined && myPrivateUser.accentTheme) {
        next.accentTheme = myPrivateUser.accentTheme;
        changed = true;
      }
      if (next.textStyle === undefined && myPrivateUser.textStyle) {
        next.textStyle = myPrivateUser.textStyle;
        changed = true;
      }
      if (next.cardStyle === undefined && myPrivateUser.cardStyle) {
        next.cardStyle = myPrivateUser.cardStyle;
        changed = true;
      }
      if (next.layoutDensity === undefined && myPrivateUser.layoutDensity) {
        next.layoutDensity = myPrivateUser.layoutDensity;
        changed = true;
      }
      if (next.bottomNavStyle === undefined && myPrivateUser.bottomNavStyle) {
        next.bottomNavStyle = myPrivateUser.bottomNavStyle;
        changed = true;
      }
      if (next.headerStyle === undefined && myPrivateUser.headerStyle) {
        next.headerStyle = myPrivateUser.headerStyle;
        changed = true;
      }
      if (next.sidebarStyle === undefined && myPrivateUser.sidebarStyle) {
        next.sidebarStyle = myPrivateUser.sidebarStyle;
        changed = true;
      }
      if (next.reducedMotion === undefined && typeof myPrivateUser.reducedMotion === 'boolean') {
        next.reducedMotion = myPrivateUser.reducedMotion;
        changed = true;
      }
      if (next.tactileFeedback === undefined && typeof myPrivateUser.tactileFeedback === 'boolean') {
        next.tactileFeedback = myPrivateUser.tactileFeedback;
        changed = true;
      }
      if (next.defaultStartTab === undefined && myPrivateUser.defaultStartTab) {
        next.defaultStartTab = myPrivateUser.defaultStartTab;
        changed = true;
      }
      if (next.defaultMapView === undefined && myPrivateUser.defaultMapView) {
        next.defaultMapView = normalizeMapView(myPrivateUser.defaultMapView);
        changed = true;
      }
      if (changed) {
        saveUserAppearanceOverrides(next);
        return next;
      }
      return prev;
    });
  }, [myPrivateUser]);

  // Honor default Startup Tab once initial data/config loads when no deep-link URL was opened
  useEffect(() => {
    if (
      jobsLoading ||
      startupTabAppliedRef.current ||
      hasExplicitUrlViewRef.current ||
      userNavigatedRef.current
    ) {
      return;
    }
    startupTabAppliedRef.current = true;
    if (isAdmin) {
      const targetAdminTab: AppView =
        effectiveStartTab &&
        effectiveStartTab !== 'my_work' &&
        effectiveStartTab !== 'explore'
          ? effectiveStartTab
          : 'admin';
      navigateTo(targetAdminTab, { section: 'menu', replace: true });
      return;
    }
    if (effectiveStartTab && effectiveStartTab !== 'explore' && effectiveStartTab !== 'admin') {
      navigateTo(effectiveStartTab, { section: 'menu', replace: true });
    }
  }, [jobsLoading, isAdmin, effectiveStartTab, navigateTo]);

  // Apply Dark Mode, DPI Scale (400-600), Nav Chrome Styles, Text Style, Card Style, Accent Theme, Motion, Tactile, Distance Unit, Theme-Color & RTL globally
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('dark', isDark);
    html.setAttribute('data-dpi', dpiScale);
    html.setAttribute('data-accent', accentTheme);
    html.setAttribute('data-text-style', textStyle);
    html.setAttribute('data-card-style', cardStyle);
    html.setAttribute('data-density', layoutDensity);
    html.setAttribute('data-bottom-nav-style', bottomNavStyle);
    html.setAttribute('data-header-style', headerStyle);
    html.setAttribute('data-sidebar-style', sidebarStyle);
    html.setAttribute('data-reduced-motion', reducedMotion ? 'true' : 'false');
    html.setAttribute('data-tactile', tactileFeedback ? 'on' : 'off');
    html.setAttribute('data-distance-unit', workPrefs.showDistanceInMeters ? 'meters' : 'auto');
    html.setAttribute('dir', getLanguageDir(language));
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', getAccentHex(accentTheme, isDark));
    }
    try {
      localStorage.setItem('rm_lang', language);
    } catch {
      // Ignore storage errors
    }
  }, [
    isDark,
    dpiScale,
    accentTheme,
    textStyle,
    cardStyle,
    layoutDensity,
    bottomNavStyle,
    headerStyle,
    sidebarStyle,
    reducedMotion,
    tactileFeedback,
    workPrefs.showDistanceInMeters,
    language,
  ]);

  // Merged Jobs & Worker Applications (Firebase Firestore real-time primary + lifecycle-safe merge)
  const mergedJobs = useMemo(
    () =>
      mergeMarketplaceJobs({
        publicJobs,
        firestoreJobs,
        employerJobs,
      }),
    [publicJobs, firestoreJobs, employerJobs]
  );

  // Merged Applications (Firebase Firestore real-time primary + lifecycle-safe merge)
  const mergedApplications = useMemo(
    () =>
      mergeApplicationLists({
        baseApps: applications,
        firestoreApps: firestoreApplications,
      }),
    [applications, firestoreApplications]
  );

  // Merged Reviews (Firebase Firestore real-time primary + local/Apps Script fallback)
  const mergedReviews = useMemo(() => {
    const map: Record<string, Review> = {};
    for (const r of reviews) {
      if (r?.id) map[r.id] = r;
    }
    for (const r of firestoreReviews) {
      if (r?.id) map[r.id] = map[r.id] ? { ...map[r.id], ...r } : r;
    }
    return Object.values(map).sort(
      (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
    );
  }, [reviews, firestoreReviews]);

  // Merged Public Profiles (Apps Script + live Firestore /users_public + own optimistic profile)
  const mergedPublicProfiles = useMemo(() => {
    const map: Record<string, PublicProfile> = {};
    for (const p of publicProfiles) {
      if (p?.uid) map[p.uid] = p;
    }
    for (const p of firestorePublicProfiles) {
      if (!p?.uid) continue;
      map[p.uid] = map[p.uid]
        ? {
            ...map[p.uid],
            ...p,
            email: p.email || map[p.uid].email,
            displayName: p.displayName || map[p.uid].displayName,
            avatarUrl: p.avatarUrl || map[p.uid].avatarUrl,
            city: p.city || map[p.uid].city,
            businessName: p.businessName || map[p.uid].businessName,
            skills: p.skills && p.skills.length > 0 ? p.skills : map[p.uid].skills,
          }
        : p;
    }
    if (myPublicProfile?.uid && myPublicProfile.isPublic !== false) {
      const ownEmail = (myPublicProfile.email || myPrivateUser?.email || user?.email || '')
        .trim()
        .toLowerCase();
      map[myPublicProfile.uid] = map[myPublicProfile.uid]
        ? {
            ...map[myPublicProfile.uid],
            ...myPublicProfile,
            email: ownEmail || map[myPublicProfile.uid].email,
          }
        : {
            ...myPublicProfile,
            ...(ownEmail ? { email: ownEmail } : {}),
          };
    }
    return Object.values(map);
  }, [publicProfiles, firestorePublicProfiles, myPublicProfile, myPrivateUser?.email, user?.email]);

  // Merged Admin Users (Apps Script Sheet + real-time Firestore /users + mergedPublicProfiles)
  const mergedAdminUsers = useMemo(() => {
    const map: Record<string, PrivateUser> = {};
    for (const u of adminUsers) {
      if (u?.uid) map[u.uid] = u;
    }
    for (const fu of firestoreAdminUsers) {
      if (!fu?.uid) continue;
      const existing = map[fu.uid];
      map[fu.uid] = existing
        ? {
            ...existing,
            ...fu,
            email: fu.email || existing.email,
            phone: fu.phone || existing.phone,
            fullAddress: fu.fullAddress || existing.fullAddress,
            upiId: fu.upiId || existing.upiId,
            aadhaarMasked: fu.aadhaarMasked || existing.aadhaarMasked,
            aadhaarFrontFileId: fu.aadhaarFrontFileId || existing.aadhaarFrontFileId,
            aadhaarFrontUrl: fu.aadhaarFrontUrl || existing.aadhaarFrontUrl,
            aadhaarBackFileId: fu.aadhaarBackFileId || existing.aadhaarBackFileId,
            aadhaarBackUrl: fu.aadhaarBackUrl || existing.aadhaarBackUrl,
            kycDocuments:
              fu.kycDocuments && fu.kycDocuments.length > 0
                ? fu.kycDocuments
                : existing.kycDocuments,
            hasPin: fu.hasPin ?? existing.hasPin,
            pinHash: fu.pinHash || existing.pinHash,
            pinSalt: fu.pinSalt || existing.pinSalt,
            pinSetAt: fu.pinSetAt || existing.pinSetAt,
          }
        : fu;
    }
    for (const p of mergedPublicProfiles) {
      if (!p?.uid) continue;
      const existing = map[p.uid];
      if (existing) {
        if (!existing.email && p.email) {
          map[p.uid] = { ...existing, email: p.email };
        }
        continue;
      }
      map[p.uid] = {
        uid: p.uid,
        email: p.email || '',
        role: p.isAdmin || p.isPrimeAdmin || p.role === 'admin' ? 'admin' : 'user',
        networkIdentity: p.networkIdentity || 'worker',
        isAdmin: p.isAdmin,
        isPrimeAdmin: p.isPrimeAdmin,
        phone: '',
        fullAddress: p.city || '',
        idType: 'none',
        verificationStatus: p.verificationStatus || 'unverified',
        accountStatus: p.accountStatus || 'active',
        language: 'en',
        pushEnabled: false,
        lastLoginAt: p.lastLoginAt,
        lastWorkAt: p.lastWorkAt,
        createdAt: p.createdAt || '',
        updatedAt: p.updatedAt || '',
      };
    }
    return Object.values(map);
  }, [adminUsers, firestoreAdminUsers, mergedPublicProfiles]);

  // Merged Drive Media (Apps Script Drive + Firestore drive_media mirror)
  const mergedDriveFiles = useMemo(() => {
    const map: Record<string, DriveStoredFile> = {};
    for (const f of driveFiles) {
      if (f?.id) map[f.id] = f;
    }
    for (const f of firestoreDriveMedia) {
      if (!f?.id) continue;
      map[f.id] = map[f.id]
        ? {
            ...map[f.id],
            ...f,
            thumbnailLink: f.thumbnailLink || map[f.id].thumbnailLink,
            webViewLink: f.webViewLink || map[f.id].webViewLink,
          }
        : f;
    }
    return Object.values(map).sort(
      (a, b) => Date.parse(b.createdTime || '') - Date.parse(a.createdTime || '')
    );
  }, [driveFiles, firestoreDriveMedia]);

  // Merged Payment Requests (Owner + Admin via Sheets & live Firestore)
  const mergedPaymentRequests = useMemo(() => {
    const map: Record<string, PaymentVerificationRequest> = {};
    for (const r of paymentRequests) {
      if (r?.id) map[r.id] = r;
    }
    for (const r of firestorePaymentRequests) {
      if (r?.id && (!uid || r.uid === uid)) {
        map[r.id] = map[r.id] ? { ...map[r.id], ...r } : r;
      }
    }
    return Object.values(map).sort(
      (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
    );
  }, [paymentRequests, firestorePaymentRequests, uid]);

  const mergedAdminPaymentRequests = useMemo(() => {
    const map: Record<string, PaymentVerificationRequest> = {};
    for (const r of adminPaymentRequests) {
      if (r?.id) map[r.id] = r;
    }
    for (const r of firestorePaymentRequests) {
      if (r?.id) map[r.id] = map[r.id] ? { ...map[r.id], ...r } : r;
    }
    return Object.values(map).sort(
      (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
    );
  }, [adminPaymentRequests, firestorePaymentRequests]);

  // Honor shared job deep links (?job=<id>) once jobs load
  useEffect(() => {
    if (!pendingDeepLinkJobId || mergedJobs.length === 0) return;
    const target = mergedJobs.find((j) => j.id === pendingDeepLinkJobId);
    if (target) {
      setSelectedJob(target);
      setPendingDeepLinkJobId(null);
    }
  }, [pendingDeepLinkJobId, mergedJobs]);

  // Sync browser/hardware Back & Forward buttons (popstate) with overlays, chat->notifications return, and Home reset
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = (e: PopStateEvent) => {
      const o = overlayStateRef.current;
      // 1. If a topmost modal/overlay is open, close it cleanly before changing route
      if (
        o.appDialog ||
        o.workspaceConfirm ||
        o.settlementModal ||
        o.authModalOpen ||
        o.ratingTarget ||
        o.inviteWorkerTarget ||
        o.profileHistoryTarget ||
        o.shareAppModalOpen ||
        o.syncQueueOpen ||
        o.mobileDrawerOpen ||
        o.postModalOpen
      ) {
        dismissTopmostOverlay();
        return;
      }
      if (o.activeMessageTarget) {
        closeMessageDrawer({ fromPopState: true });
        return;
      }
      if (o.selectedJob) {
        closeJobDetails({ fromPopState: true });
        return;
      }
      if (o.notifOpen) {
        closeNotificationsDrawer({ fromPopState: true });
        return;
      }

      const state = (e.state as NavRouteState | null) || parseRouteFromUrl();
      if (isHomeRoute(state)) {
        setNavHistory([]);
      } else {
        setNavHistory((stack) => {
          for (let i = stack.length - 1; i >= 0; i -= 1) {
            if (areNavRoutesEqual(stack[i], state)) {
              return stack.slice(0, i);
            }
          }
          return stack;
        });
      }
      setActiveView(state.view);
      setSettingsSection(state.section);
      setMyWorkTab(state.workTab);
      setActiveResumeUid(state.resumeUid || null);
      setActiveApplyJobId(state.applyJobId || null);
      if (state.jobId) {
        const matched = mergedJobs.find((j) => j.id === state.jobId);
        setSelectedJob(matched || null);
      } else {
        setSelectedJob(null);
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [dismissTopmostOverlay, closeMessageDrawer, closeJobDetails, closeNotificationsDrawer, mergedJobs]);

  // Keyboard Escape key closes topmost overlay/drawer (returns Chat -> Notifications automatically)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (dismissTopmostOverlay()) {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismissTopmostOverlay]);

  const appliedJobIds = useMemo(
    () => new Set(applications.filter((a) => a.workerId === uid).map((a) => a.jobId)),
    [applications, uid]
  );

  const savedJobIds = useMemo(() => new Set(savedJobIdsList), [savedJobIdsList]);

  const savedJobs = useMemo(
    () => mergedJobs.filter((j) => savedJobIds.has(j.id)),
    [mergedJobs, savedJobIds]
  );

  // Start resilient background referral retry scheduler & live local cache listener
  useEffect(() => {
    const stopScheduler = startInstantReferralBackgroundScheduler();
    const unsub = subscribeInstantReferralUpdates(() => {
      setInstantReferralTransfers(readCachedInstantReferralLedger());
      setInstantReferralRules(readCachedInstantReferralRules(commerceConfig));
      setInstantReferralRetryQueue(readInstantReferralRetryQueue());
    });
    return () => {
      stopScheduler();
      unsub();
    };
  }, [commerceConfig]);

  const refreshInstantReferralsData = useCallback(async () => {
    setInstantReferralsLoading(true);
    try {
      const [rules, ledger] = await Promise.all([
        fetchInstantReferralRules(commerceConfig),
        fetchInstantReferralLedger({ pageSize: 200 }),
      ]);
      setInstantReferralRules(rules);
      setInstantReferralTransfers(ledger);
      setInstantReferralRetryQueue(readInstantReferralRetryQueue());
    } finally {
      setInstantReferralsLoading(false);
    }
  }, [commerceConfig]);

  // Hydrate live instant referral rules & ledger whenever session/endpoint changes
  useEffect(() => {
    void refreshInstantReferralsData();
  }, [uid, appsScriptUrl, refreshInstantReferralsData]);

  // Silent Admin background worker: mirror instant signup ledger credits into core Transactions
  // so server-side UPI withdrawal checks recognize instant credits (1x idempotent by coreWalletRef)
  useEffect(() => {
    if (!isAdmin || !uid || !isOnline) return;
    const hasPendingCoreSync = instantReferralTransfers.some(
      (r) =>
        r &&
        r.status === 'credited' &&
        r.settlementChannel === 'instant_ledger' &&
        !r.syncedToCoreWallet
    );
    if (!hasPendingCoreSync) return;
    const timer = window.setTimeout(() => {
      void syncInstantTransfersToCoreWallet({
        records: instantReferralTransfers,
        existingTransactions: adminTransactions,
        maxPerPass: 6,
      })
        .then((res) => {
          if (res.syncedCount > 0) {
            void refreshAllData({ silent: true, force: true });
          }
        })
        .catch(() => {});
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [isAdmin, uid, isOnline, instantReferralTransfers, adminTransactions, refreshAllData]);

  // Silent Zero-Approval Background Auto-Settlement for ANY signed-in member:
  // Ensures both the member's own referral signup AND anyone directly referred by them
  // automatically receive instant Wallet credits in the background even if the signup device went offline.
  useEffect(() => {
    if (!uid || isAdmin || !isOnline || instantReferralsLoading) return;
    if (!instantReferralRules.enabled || !instantReferralRules.signupBonusEnabled) return;
    if (publicProfiles.length === 0) return;

    const creditedKeys = new Set(instantReferralTransfers.map((r) => r.eventKey));
    const candidates: PublicProfile[] = [];

    // 1. Check if current member joined via a referrer and hasn't been credited yet
    if (
      myPublicProfile &&
      (myPublicProfile.referredByUid || myPrivateUser?.referredByCode) &&
      !creditedKeys.has(`signup_${myPublicProfile.uid}_L1`)
    ) {
      candidates.push(myPublicProfile);
    }

    // 2. Check any direct referrals of current member who haven't been credited yet
    for (const p of publicProfiles) {
      if (!p?.uid || p.uid === uid) continue;
      if (p.referredByUid === uid && !creditedKeys.has(`signup_${p.uid}_L1`)) {
        if (!candidates.some((c) => c.uid === p.uid)) {
          candidates.push(p);
        }
      }
    }

    if (candidates.length === 0) return;
    const passSignature = `${uid}:${candidates.map((c) => c.uid).sort().join(',')}`;
    if (memberAutoCreditPassRef.current === passSignature) return;
    memberAutoCreditPassRef.current = passSignature;

    const timer = window.setTimeout(() => {
      void (async () => {
        let settledAny = false;
        let rollingLedger = [...instantReferralTransfers];
        const emittedRecords: InstantReferralTransferRecord[] = [];
        for (const member of candidates.slice(0, 6)) {
          try {
            const res = await processSignupInstantReferral({
              referredProfile: member,
              referredPrivate: member.uid === uid ? myPrivateUser || undefined : undefined,
              referralCodeUsed: member.uid === uid ? myPrivateUser?.referredByCode : undefined,
              profiles: publicProfiles,
              privateUsers: myPrivateUser ? [myPrivateUser] : [],
              existingLedger: rollingLedger,
              rulesOverride: instantReferralRules,
              commerceConfig,
            });
            if (res.settledCount > 0) settledAny = true;
            if (res.records.length > 0) {
              rollingLedger = [...res.records, ...rollingLedger];
              emittedRecords.push(...res.records);
            }
          } catch {
            // Retry queue handles transient failures automatically
          }
        }
        if (emittedRecords.length > 0) {
          emitDeliveryPopupsForReferralRecords(emittedRecords);
        }
        if (settledAny) {
          void refreshInstantReferralsData();
        }
      })();
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [
    uid,
    isAdmin,
    isOnline,
    instantReferralsLoading,
    instantReferralRules,
    publicProfiles,
    myPublicProfile,
    myPrivateUser,
    instantReferralTransfers,
    commerceConfig,
    refreshInstantReferralsData,
    emitDeliveryPopupsForReferralRecords,
  ]);

  const mergedReferralCommissions = useMemo(
    () => mergeInstantTransfersIntoCommissions(referralCommissions, instantReferralTransfers),
    [referralCommissions, instantReferralTransfers]
  );

  const mergedAdminReferralCommissions = useMemo(
    () => mergeInstantTransfersIntoCommissions(adminReferralCommissions, instantReferralTransfers),
    [adminReferralCommissions, instantReferralTransfers]
  );

  const mergedMyTransactions = useMemo(() => {
    const mineFromFb = uid
      ? firestoreTransactions.filter(
          (t) =>
            t.toUid === uid ||
            t.fromUid === uid ||
            (Array.isArray(t.participantIds) && t.participantIds.includes(uid))
        )
      : [];
    return deduplicateTransactions([...myTransactions, ...mineFromFb]);
  }, [myTransactions, firestoreTransactions, uid]);

  const mergedAdminTransactions = useMemo(
    () => deduplicateTransactions([...adminTransactions, ...firestoreTransactions]),
    [adminTransactions, firestoreTransactions]
  );

  // Reconcile any credited referral commission & instant transfer records into Wallet ledger & metrics
  const reconciledMyTransactions = useMemo(
    () =>
      reconcileReferralTransactions(
        uid || '',
        mergedMyTransactions,
        referralCommissions,
        instantReferralTransfers
      ),
    [mergedMyTransactions, referralCommissions, instantReferralTransfers, uid]
  );

  // Double-entry Wallet Ledger Balance Calculation (with guaranteed referral reconciliation & pending withdrawal holds)
  const walletMetrics = useMemo(
    () =>
      computeWalletMetrics(
        uid || '',
        mergedMyTransactions,
        referralCommissions,
        mergedPaymentRequests,
        instantReferralTransfers
      ),
    [mergedMyTransactions, referralCommissions, mergedPaymentRequests, instantReferralTransfers, uid]
  );

  // Single Unified Shared Admin Treasury Wallet across all active Admins
  const adminTreasuryMetrics = useMemo(
    () =>
      isAdmin
        ? computeSharedAdminTreasury(
            mergedAdminTransactions,
            mergedAdminPaymentRequests,
            adminReferralCommissions,
            mergedPublicProfiles,
            mergedAdminUsers,
            instantReferralTransfers
          )
        : null,
    [
      isAdmin,
      mergedAdminTransactions,
      mergedAdminPaymentRequests,
      adminReferralCommissions,
      mergedPublicProfiles,
      mergedAdminUsers,
      instantReferralTransfers,
    ]
  );

  const effectiveWalletDisplayBalance =
    isAdmin && adminTreasuryMetrics
      ? adminTreasuryMetrics.netTreasuryBalance
      : walletMetrics.availableBalance;

  const handleToggleSaveJob = useCallback(
    (jobId: string) => {
      setSavedJobIdsList((prev) => {
        const exists = prev.includes(jobId);
        const next = exists ? prev.filter((id) => id !== jobId) : [jobId, ...prev];
        saveSavedJobIds(next);
        showToast(exists ? 'Removed from Saved Jobs' : 'Saved job for quick access');
        return next;
      });
    },
    [showToast]
  );

  const handleChangeWorkPrefs = useCallback(
    (next: LocalWorkPrefs) => {
      setWorkPrefs(next);
      saveWorkPrefs(next);
      showToast('Work preferences updated.');
    },
    [showToast]
  );

  const handleExportAccountData = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'RozgarMap',
      backend: appsScriptUrl ? 'Connected Cloud Server' : 'Local Preview',
      profile: myPublicProfile,
      account: myPrivateUser
        ? {
            email: myPrivateUser.email,
            role: myPrivateUser.role,
            verificationStatus: myPrivateUser.verificationStatus,
          }
        : null,
      walletSummary: walletMetrics,
      transactionsCount: myTransactions.length,
      postedJobsCount: employerJobs.length,
      applicationsCount: applications.filter((a) => a.workerId === uid).length,
      savedJobIds: savedJobIdsList,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rozgarmap-account-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Account summary exported as JSON.');
  }, [
    appsScriptUrl,
    myPublicProfile,
    myPrivateUser,
    walletMetrics,
    myTransactions.length,
    employerJobs.length,
    applications,
    uid,
    savedJobIdsList,
    showToast,
  ]);

  // Apps Script URL management & Sign-In Checking
  const handleSaveAppsScriptUrl = async (rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      await signOutSimple();
      saveAppsScriptUrl('');
      setAppsScriptUrl('');
      setSpreadsheetUrl(null);
      setDriveFolderUrl(null);
      setLastSheetSync(null);
      if (!hasActiveFirebaseSession()) {
        setUser(null);
        setMyPublicProfile(null);
        setMyPrivateUser(null);
      }
      showToast('Disconnected Server URL. Running in Local Preview Mode.');
      return;
    }

    // Validate URL syntax first, then test live health endpoint before persisting
    const health = await testAppsScriptConnection(trimmed);
    const saved = saveAppsScriptUrl(trimmed);
    await signOutSimple();
    if (!hasActiveFirebaseSession()) {
      setUser(null);
      setMyPublicProfile(null);
      setMyPrivateUser(null);
    }
    setAppsScriptUrl(saved);
    setSpreadsheetUrl(health.spreadsheetUrl);
    setDriveFolderUrl(health.folderUrl);
    showToast('Connected to Cloud Server! Live sync active.');
  };

  const handleTestAppsScript = async () => {
    if (!appsScriptUrl) {
      openSettingsSubscreen('google_storage');
      return;
    }
    setWorkspaceLoading(true);
    try {
      const health = await testAppsScriptConnection();
      setSpreadsheetUrl(health.spreadsheetUrl);
      setDriveFolderUrl(health.folderUrl);
      await refreshAllData({ silent: true });
      showToast('Server connection healthy — live data synced.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Server health check failed.');
    } finally {
      setWorkspaceLoading(false);
    }
  };

  const handleCheckSession = async () => {
    const fbUser = getCurrentFirebaseUser();
    if (fbUser) {
      const cached = readFirebaseSessionCache();
      const email = (fbUser.email || cached?.user?.email || '').trim().toLowerCase();
      const [existing, adminAccess] = await Promise.all([
        fetchUserFromFirestore(fbUser.uid),
        resolveFirestoreAdminAccess(fbUser.uid, email),
      ]);
      const isPrime = isPrimeAdminEmail(email) || adminAccess.isPrimeAdmin;
      const resolvedAdmin = isPrime || adminAccess.isAdmin || Boolean(existing.publicProfile?.isAdmin);
      const nextUser: AuthUser = {
        uid: fbUser.uid,
        email,
        displayName:
          existing.publicProfile?.displayName ||
          cached?.user?.displayName ||
          fbUser.displayName ||
          'Work Workers Member',
        photoURL:
          existing.publicProfile?.avatarUrl ||
          cached?.user?.photoURL ||
          fbUser.photoURL ||
          null,
        isAdmin: resolvedAdmin,
        isPrimeAdmin: isPrime,
      };
      const basePub = existing.publicProfile || cached?.publicProfile || null;
      const basePriv = existing.privateUser || cached?.privateUser || null;
      const nextPub = basePub && resolvedAdmin
        ? { ...basePub, role: 'admin' as const, isAdmin: true, isPrimeAdmin: isPrime }
        : basePub;
      const nextPriv = basePriv && resolvedAdmin
        ? { ...basePriv, role: 'admin' as const, isAdmin: true, isPrimeAdmin: isPrime }
        : basePriv;
      setUser(nextUser);
      setMyPublicProfile(nextPub);
      setMyPrivateUser(nextPriv);
      saveFirebaseSessionCache({
        user: nextUser,
        publicProfile: nextPub,
        privateUser: nextPriv,
      });
      if (isPrime && appsScriptUrl) {
        void syncFirebaseBridgeEnvToAppsScript();
      }
      showToast(`Google session active (${nextUser.email}).`);
      return;
    }
    const res = await checkSignInSession();
    if (res.valid && res.user) {
      setUser(res.user);
      setMyPublicProfile(res.publicProfile);
      setMyPrivateUser(res.privateUser);
      showToast(
        appsScriptUrl
          ? `Sign-in session verified by Server (${res.user.email}).`
          : `Local sign-in session active (${res.user.email}).`
      );
    } else if (!hasActiveFirebaseSession()) {
      setUser(null);
      setMyPublicProfile(null);
      setMyPrivateUser(null);
      showToast('No active session. Continue with Google to log in.');
    }
  };

  const handleLockController = useCallback(() => {
    lockAppController();
    setControllerUnlocked(false);
  }, []);

  const handleSignOut = async (opts?: { reason?: 'manual' | 'expired' }) => {
    const signingOutUid = uid;
    try {
      if (signingOutUid) {
        await setRealtimeStatusOffline(signingOutUid).catch(() => {});
      }
    } catch {
      // Non-fatal presence update
    }

    // Clear React auth state FIRST so all Firestore/RTDB listeners unsubscribe
    // cleanly before the Firebase Auth token is revoked (prevents permission-denied errors).
    lockAppController();
    setControllerUnlocked(false);
    setUser(null);
    setMyPublicProfile(null);
    setMyPrivateUser(null);
    setEmployerJobs([]);
    setApplications([]);
    setMyTransactions([]);
    setNotifications([]);
    setPendingDeliveryPopups([]);
    setIncomingJobMessages([]);
    messageReturnTargetRef.current = null;
    setMessageBackLabel(null);
    jobReturnTargetRef.current = null;
    setNotifOpen(false);
    setActiveMessageTarget(null);
    setFirestoreApplications([]);
    setFirestoreWalletPayments([]);
    setFirestorePublicProfiles([]);
    setConnections([]);
    setDriveFiles([]);
    setPaymentRequests([]);
    setAdminPaymentRequests([]);
    setReferralCommissions([]);
    setAdminReferralCommissions([]);
    setAdminUsers([]);
    setAdminAllJobs([]);
    setAdminTransactions([]);
    memberAutoCreditPassRef.current = '';
    if (cachedSnapshotRef.current) {
      cachedSnapshotRef.current = {
        ...cachedSnapshotRef.current,
        uid: '',
        employerJobs: [],
        applications: [],
        transactions: [],
        notifications: [],
        connections: [],
        driveFiles: [],
        paymentRequests: [],
        adminPaymentRequests: [],
        referralCommissions: [],
        adminReferralCommissions: [],
        adminUsers: [],
        adminAllJobs: [],
        adminTransactions: [],
      };
    }
    initialNotifLoadedRef.current = false;
    seenNotifIdsRef.current.clear();

    // Yield one tick so React flushes effect cleanups before revoking auth
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));

    clearSessionStartedAt();
    clearFirebaseSessionCache();
    await Promise.allSettled([
      signOutFirebase(),
      signOutSimple(),
      clearPrivateLocalCache(getAppsScriptUrl()),
    ]);
    setCacheQuickIndex(readCacheQuickIndex());
    showToast(
      opts?.reason === 'expired'
        ? 'Your 1-week session expired. Please sign in again.'
        : 'Signed out of Work Workers.'
    );
    void refreshAllData({ silent: true });
  };

  const handleSignOutRef = useRef(handleSignOut);
  handleSignOutRef.current = handleSignOut;

  // Enforce strict 1-week (7-day) session TTL with automatic logout
  useEffect(() => {
    setSessionExpiredHandler(() => {
      if (uidRef.current) {
        void handleSignOutRef.current({ reason: 'expired' });
      }
    });
    return () => {
      setSessionExpiredHandler(null);
    };
  }, []);

  useEffect(() => {
    if (!uid) return;
    const checkExpiry = () => {
      const startedAt = getSessionStartedAt();
      if (startedAt && isSessionExpired(startedAt)) {
        void handleSignOutRef.current({ reason: 'expired' });
      }
    };
    checkExpiry();
    const timer = window.setInterval(checkExpiry, 60_000);
    return () => window.clearInterval(timer);
  }, [uid]);

  const requestSignOutConfirm = () => {
    setAppDialog({
      tone: 'destructive',
      title: 'Sign Out of Work Workers?',
      description:
        'You will be signed out of this device and App Controller will be locked. Your jobs, wallet ledger, and reviews remain safely stored.',
      details: [
        `Account: ${myPublicProfile?.displayName || user?.displayName || 'Member'}`,
        user?.email ? `Email: ${user.email}` : 'Session: Local Preview',
      ],
      confirmLabel: 'Sign Out',
      cancelLabel: 'Stay Signed In',
      onConfirm: async () => {
        await handleSignOut();
      },
    });
  };

  const executeAppDialogConfirm = async () => {
    if (!appDialog) return;
    const action = appDialog.onConfirm;
    if (!action) {
      setAppDialog(null);
      return;
    }
    setAppDialogBusy(true);
    try {
      const currentDialog = appDialog;
      await action();
      setAppDialog((prev) => (prev === currentDialog ? null : prev));
    } catch (err) {
      showErrorDialog('Action Could Not Be Completed', err);
    } finally {
      setAppDialogBusy(false);
    }
  };

  const executeWorkspaceConfirm = async () => {
    if (!workspaceConfirm) return;
    setWorkspaceConfirmBusy(true);
    try {
      await workspaceConfirm.onConfirm();
      setWorkspaceConfirm(null);
    } catch (err) {
      showErrorDialog('Server Sync Failed', err);
    } finally {
      setWorkspaceConfirmBusy(false);
    }
  };

  const handleRequestSaveUserDetails = () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    setWorkspaceConfirm({
      title: 'Save Private Account Backup to Server?',
      description: appsScriptUrl
        ? 'This writes a private JSON backup of your Work Workers account details into "/Account_Backups" on your connected Server.'
        : 'Saves a local preview account backup inside Account_Backups. Connect your Server URL anytime for live cloud storage.',
      details: [
        `Account: ${myPublicProfile?.displayName || user.displayName} (${user.email})`,
        'Subfolder: /Account_Backups (Private)',
        'Server Log: Recorded inside Drive_Files index',
      ],
      confirmLabel: 'Save Backup',
      onConfirm: async () => {
        const savedFile = await saveUserBackupViaScript();
        setDriveFiles((prev) => [savedFile, ...prev.filter((f) => f.id !== savedFile.id)]);
        void refreshDriveFolders();
        showToast('Private account backup saved to /Account_Backups!');
      },
    });
  };

  const handleRequestUploadDriveFile = (
    file: File,
    category: DriveFileCategory,
    setAsAvatar = false,
    folderName?: string
  ) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('Please select a file smaller than 15 MB.');
      return;
    }

    const sizeKb =
      file.size < 1024 * 1024
        ? `${(file.size / 1024).toFixed(1)} KB`
        : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
    const isPrivate = category === 'kyc_document' || category === 'user_record';
    const targetSubfolder = folderName?.trim() || DRIVE_CATEGORY_FOLDERS[category];

    setWorkspaceConfirm({
      title: 'Upload File to Server?',
      description: `Confirm uploading "${file.name}" into "/${targetSubfolder}". Large photos auto-compress to ≤ 50 KB for fast transfer.`,
      details: [
        `File: ${file.name} (${sizeKb})`,
        `Subfolder: /${targetSubfolder}`,
        isPrivate
          ? 'Privacy: Strictly private on your Server (no public link).'
          : 'Preview: Enabled so it renders cleanly inside Work Workers.',
      ],
      confirmLabel: 'Upload File',
      onConfirm: async () => {
        const uploaded = await uploadDriveFileViaScript({
          file,
          category,
          folderName: folderName?.trim() || undefined,
          setAsAvatar,
        });
        setDriveFiles((prev) => [uploaded, ...prev]);
        void refreshDriveFolders();
        if (setAsAvatar) {
          await refreshAllData({ silent: true, force: true });
        }
        showToast(`Uploaded "${uploaded.name}" to /${uploaded.folderName || targetSubfolder}.`);
      },
    });
  };

  const handleRequestUploadAvatar = (file: File) => {
    handleRequestUploadDriveFile(file, 'profile_photo', true);
  };

  const handleCreateDriveFolder = async (folderName: string) => {
    const created = await ensureDriveFolderViaScript(folderName);
    setDriveFolders((prev) =>
      prev.some((f) => f.name.toLowerCase() === created.name.toLowerCase())
        ? prev
        : [...prev, created]
    );
    showToast(`Server folder "/${created.name}" ready!`);
  };

  const handleUpdateDriveFile = async (params: {
    fileId: string;
    name?: string;
    category?: DriveFileCategory;
    folderName?: string;
  }) => {
    const updated = await updateDriveFileViaScript(params);
    if (updated) {
      setDriveFiles((prev) => prev.map((f) => (f.id === params.fileId ? updated : f)));
    }
    void refreshDriveFolders();
    showToast('Server file renamed / moved successfully.');
  };

  const handleUseDriveFileAsAvatar = async (file: DriveStoredFile) => {
    if (!uid) return;
    const nextUrl = file.thumbnailLink || getDriveImageSrc(file.id);
    await updateUserProfile(uid, { avatarUrl: nextUrl });
    await refreshAllData({ silent: true, force: true });
    showToast('Profile photo updated from Server.');
  };

  const handleRequestDeleteDriveFile = (file: DriveStoredFile) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    setWorkspaceConfirm({
      title: 'Delete File from Server?',
      description: `Are you sure you want to remove "${file.name}" from your Server storage?`,
      details: [
        `File name: ${file.name}`,
        `Subfolder: /${file.folderName || DRIVE_CATEGORY_FOLDERS[file.category]}`,
        'Removes the file from Server storage and clears its index entry.',
      ],
      confirmLabel: 'Delete File',
      destructive: true,
      onConfirm: async () => {
        await deleteDriveFileViaScript(file.id);
        setDriveFiles((prev) => prev.filter((f) => f.id !== file.id));
        void refreshDriveFolders();
        showToast(`Deleted "${file.name}" from Server.`);
      },
    });
  };

  const handleRequestLocationAsync = useCallback(async (): Promise<boolean> => {
    setLocatingGps(true);
    try {
      const res = await requestResilientLiveLocation();
      if (res.ok && res.coords) {
        setUserCoords(res.coords);
        saveCachedLiveCoords(res.coords);
        showToast(res.message);
        return true;
      }
      showToast(res.message);
      return false;
    } finally {
      setLocatingGps(false);
    }
  }, [showToast]);

  const handleRequestLocation = () => {
    void handleRequestLocationAsync();
  };

  // Automatically center map on the user's live location on startup (silent fallback if denied)
  useEffect(() => {
    if (startupSheetOpen || introOpen || autoLiveGeoTriedRef.current) return;
    autoLiveGeoTriedRef.current = true;
    void requestSilentStartupLocation().then((res) => {
      if (res.ok && res.coords) {
        setUserCoords(res.coords);
        saveCachedLiveCoords(res.coords);
      }
    });
  }, [startupSheetOpen, introOpen]);

  const syncPrefToBackend = (updates: {
    dpiScale?: AppDpiScale;
    themeMode?: ThemeMode;
    accentTheme?: AccentTheme;
    textStyle?: TextStylePreset;
    cardStyle?: CardStylePreset;
    layoutDensity?: LayoutDensity;
    reducedMotion?: boolean;
    tactileFeedback?: boolean;
    defaultStartTab?: DefaultStartTab;
    defaultMapView?: DefaultMapView;
    language?: LanguageCode;
    pushEnabled?: boolean;
  }) => {
    if (uid && myPrivateUser) {
      void updateUserProfile(uid, {}, updates).catch(() => {});
    }
  };

  const refreshPushDiagnostics = useCallback(async () => {
    const diag = await collectPushDiagnostics(uid || undefined, sseConnected);
    setPushDiagnostics(diag);
    setPushStatus(diag.notificationPermission);
  }, [uid, sseConnected]);

  const handleEnableBackgroundPush = useCallback(async () => {
    if (!uid) {
      const perm = await requestBrowserPushPermission();
      setPushStatus(perm);
      const diag = await collectPushDiagnostics(undefined, sseConnected);
      setPushDiagnostics(diag);
      const msg =
        perm === 'granted'
          ? 'Device notifications allowed! Sign in to link background push alerts to your account.'
          : 'Notification permission was not granted.';
      showToast(msg);
      return { ok: perm === 'granted', permission: perm, message: msg };
    }

    const res = await subscribeDeviceToWebPush({
      uid,
      coords: userCoords,
      prefs: notifPrefsRef.current,
      requestPermissionIfNeeded: true,
    });
    setPushStatus(res.permission);
    syncPrefToBackend({ pushEnabled: res.permission === 'granted' });
    await refreshPushDiagnostics();
    showToast(res.message);
    return { ok: res.ok, permission: res.permission, message: res.message };
  }, [uid, userCoords, sseConnected, refreshPushDiagnostics, showToast]);

  const handleDisableBackgroundPush = useCallback(async () => {
    if (uid) {
      await unsubscribeDeviceFromWebPush(uid);
      syncPrefToBackend({ pushEnabled: false });
    }
    await refreshPushDiagnostics();
    showToast('Background device push paused for this device.');
  }, [uid, refreshPushDiagnostics, showToast]);

  const handleChangeNotifPrefs = useCallback(
    (next: NotificationPreferences) => {
      setNotifPrefs(next);
      saveNotificationPrefs(next);
      if (uid) {
        void syncPushPreferencesToServer({
          uid,
          coords: userCoords,
          prefs: next,
        });
      }
    },
    [uid, userCoords]
  );

  const handleScheduleTestPush = useCallback(
    async (delaySec: number) => {
      if (!uid) {
        return { ok: false, message: 'Sign in first to test background push alerts.' };
      }
      if (!pushDiagnostics.pushSubscribed && Notification.permission === 'granted') {
        await subscribeDeviceToWebPush({
          uid,
          coords: userCoords,
          prefs: notifPrefsRef.current,
          requestPermissionIfNeeded: false,
        });
        await refreshPushDiagnostics();
      }
      const res = await scheduleDelayedTestPush(uid, delaySec);
      if (res.ok && delaySec === 0) {
        showToast('Test push alert sent to your device!');
      }
      return res;
    },
    [uid, pushDiagnostics.pushSubscribed, userCoords, refreshPushDiagnostics, showToast]
  );

  // Show Guided Startup Permissions Sheet once after sign-in (only after App Intro finishes)
  useEffect(() => {
    if (introOpen || !uid) return;
    if (hasCompletedStartupPermissions()) return;
    const timer = window.setTimeout(() => {
      setStartupSheetOpen(true);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [introOpen, uid]);

  // Refresh push diagnostics whenever user / SSE / permission changes
  useEffect(() => {
    void refreshPushDiagnostics();
  }, [refreshPushDiagnostics]);

  // Keep VAPID push subscription & GPS location synced automatically when permission is granted
  useEffect(() => {
    if (!uid) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    void subscribeDeviceToWebPush({
      uid,
      coords: userCoords,
      prefs: notifPrefsRef.current,
      requestPermissionIfNeeded: false,
    }).then(() => refreshPushDiagnostics());
  }, [uid, userCoords, refreshPushDiagnostics]);

  const openNotificationTarget = useCallback(
    (params: {
      target?: string;
      type?: string;
      jobId?: string;
      jobTitle?: string;
      senderUid?: string;
      senderName?: string;
      title?: string;
      url?: string;
      fromNotifications?: boolean;
    }) => {
      let parsedView = params.target || '';
      let parsedJobId = params.jobId || '';
      let parsedPeerUid = params.senderUid || '';
      let parsedPeerName = params.senderName || '';
      let parsedJobTitle = params.jobTitle || '';
      let parsedSection = '';
      let parsedWorkTab: 'hiring' | 'shifts' | undefined;

      if (params.url) {
        try {
          const parsedUrl = new URL(params.url, window.location.origin);
          if (!parsedView) parsedView = parsedUrl.searchParams.get('view') || '';
          if (!parsedJobId) parsedJobId = parsedUrl.searchParams.get('job') || '';
          if (!parsedPeerUid) parsedPeerUid = parsedUrl.searchParams.get('peer') || '';
          if (!parsedPeerName) parsedPeerName = parsedUrl.searchParams.get('peerName') || '';
          if (!parsedJobTitle) parsedJobTitle = parsedUrl.searchParams.get('jobTitle') || '';
          parsedSection = parsedUrl.searchParams.get('section') || '';
          const wt = parsedUrl.searchParams.get('workTab');
          if (wt === 'hiring' || wt === 'shifts') parsedWorkTab = wt;
        } catch {
          // Ignore malformed relative URL
        }
      }

      const rawType = (params.type || '').toLowerCase();
      const isChatNotif =
        rawType === 'job_message' ||
        rawType === 'message' ||
        parsedView === 'chat' ||
        parsedView === 'messages';

      // 1. Direct message notification -> open exact JobMessageDrawer chat thread
      if (isChatNotif && parsedPeerUid && parsedPeerUid !== 'system' && parsedPeerUid !== uid) {
        const peerProfile = mergedPublicProfiles.find((p) => p.uid === parsedPeerUid);
        const matchedJob =
          parsedJobId && parsedJobId !== 'direct'
            ? mergedJobs.find((j) => j.id === parsedJobId)
            : undefined;
        const resolvedPeerName =
          parsedPeerName ||
          peerProfile?.displayName ||
          (params.title
            ? params.title.replace(/^New message from\s+/i, '').split('·')[0].trim()
            : '') ||
          'Member';
        const resolvedJobTitle = parsedJobTitle || matchedJob?.title || 'Direct Chat';
        openMessageDrawer(
          {
            jobId: parsedJobId || 'direct',
            jobTitle: resolvedJobTitle,
            recipientUid: parsedPeerUid,
            recipientName: resolvedPeerName,
          },
          { fromNotifications: params.fromNotifications }
        );
        return;
      }

      // 2. Notification with explicit settings section (e.g. notifications test push)
      if ((parsedView === 'settings' || parsedView === 'profile') && parsedSection) {
        openSettingsSubscreen(parsedSection as SettingsSection);
        return;
      }
      if (parsedView === 'notifications') {
        openSettingsSubscreen('notifications');
        return;
      }

      // 3. Job-linked notification -> open exact job details drawer
      if (parsedJobId && parsedJobId !== 'direct') {
        const matchedJob = mergedJobs.find((j) => j.id === parsedJobId);
        if (parsedView === 'work' || parsedView === 'my_work') {
          navigateTo('my_work', { workTab: parsedWorkTab, keepJobDrawer: true });
        } else if (parsedView === 'explore') {
          navigateTo('explore', { keepJobDrawer: true });
        }
        if (matchedJob) {
          openJobDetails(matchedJob, { fromNotifications: params.fromNotifications });
        } else {
          setPendingDeepLinkJobId(parsedJobId);
        }
        return;
      }

      // 4. Generic target view navigation
      if (parsedView === 'profile') {
        openSettingsSubscreen('profile');
      } else if (parsedView === 'verification' || parsedView === 'kyc') {
        openSettingsSubscreen('verification');
      } else if (parsedView === 'work' || parsedView === 'my_work') {
        navigateTo('my_work', { workTab: parsedWorkTab });
      } else if (
        parsedView === 'explore' ||
        parsedView === 'wallet' ||
        parsedView === 'subscriptions' ||
        parsedView === 'referrals' ||
        parsedView === 'network' ||
        parsedView === 'admin' ||
        parsedView === 'settings'
      ) {
        navigateTo(parsedView as AppView, { section: 'menu' });
      } else if (parsedView && VALID_VIEWS.includes(parsedView as AppView)) {
        navigateTo(parsedView as AppView);
      }
    },
    [uid, mergedPublicProfiles, mergedJobs, navigateTo, openJobDetails, openMessageDrawer, openSettingsSubscreen]
  );

  // Open exact chat drawer if app was launched from a closed-app push notification URL (?view=chat&peer=...)
  const coldStartChatHandledRef = useRef(false);
  useEffect(() => {
    if (coldStartChatHandledRef.current || !uid || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qView = params.get('view');
    const qPeer = params.get('peer');
    if (qView === 'chat' && qPeer && qPeer !== uid) {
      coldStartChatHandledRef.current = true;
      openNotificationTarget({
        target: 'chat',
        type: 'job_message',
        jobId: params.get('job') || 'direct',
        jobTitle: params.get('jobTitle') || undefined,
        senderUid: qPeer,
        senderName: params.get('peerName') || undefined,
      });
    }
  }, [uid, openNotificationTarget]);

  // Live SSE Event Stream for instant foreground notifications & direct employer-worker messages
  useEffect(() => {
    if (!uid) {
      setSseConnected(false);
      return;
    }
    const disconnect = connectLiveEventStream(uid, {
      onConnected: () => setSseConnected(true),
      onDisconnected: () => setSseConnected(false),
      onNotification: (payload) => {
        const inQuiet = isCurrentlyInQuietHours(notifPrefsRef.current);
        const allowSound =
          notifSoundRef.current &&
          (!inQuiet || (payload.urgent && notifPrefsRef.current.allowUrgentInQuietHours));
        if (allowSound) {
          playNotificationChime();
        }
        const openIt = () =>
          openNotificationTarget({
            target: payload.targetView,
            type: payload.type || (payload.category === 'messages' ? 'job_message' : undefined),
            jobId: payload.jobId,
            jobTitle: payload.jobTitle,
            senderUid: payload.senderUid,
            senderName: payload.senderName,
            title: payload.title,
            url: payload.url,
          });
        showToast(`${payload.title}: ${payload.body}`, {
          label:
            payload.type === 'job_message' || payload.category === 'messages'
              ? 'Open Chat'
              : 'View',
          onClick: openIt,
        });
        if (typeof document !== 'undefined' && document.hidden) {
          void showClickableBrowserNotification({
            title: payload.title,
            body: payload.body,
            type: payload.type || (payload.category === 'messages' ? 'job_message' : 'system'),
            jobId: payload.jobId,
            jobTitle: payload.jobTitle,
            senderUid: payload.senderUid,
            senderName: payload.senderName,
            targetView: payload.targetView,
            url: payload.url,
            urgent: payload.urgent,
            onClick: openIt,
          });
        }
        if (isAnyFormActive()) {
          deferredSyncPendingRef.current = true;
        } else {
          void refreshAllData({ silent: true, force: true });
        }
      },
      onJobMessage: (msg) => {
        setIncomingJobMessages((prev) =>
          prev.some((x) => x.id === msg.id) ? prev : [...prev.slice(-100), msg]
        );
        if (msg.senderUid !== uid) {
          const inQuiet = isCurrentlyInQuietHours(notifPrefsRef.current);
          if (
            notifSoundRef.current &&
            (!inQuiet || notifPrefsRef.current.allowUrgentInQuietHours)
          ) {
            playNotificationChime();
          }
          const openChat = () => {
            openMessageDrawer({
              jobId: msg.jobId || 'direct',
              jobTitle: msg.jobTitle || 'Direct Chat',
              recipientUid: msg.senderUid,
              recipientName: msg.senderName || 'Member',
            });
          };
          showToast(`Message from ${msg.senderName}: ${msg.text}`, {
            label: 'Reply',
            onClick: openChat,
          });
          if (typeof document !== 'undefined' && document.hidden) {
            void showClickableBrowserNotification({
              title: `${msg.senderName} · ${msg.jobTitle || 'Direct Chat'}`,
              body: msg.text,
              type: 'job_message',
              jobId: msg.jobId || 'direct',
              jobTitle: msg.jobTitle || 'Direct Chat',
              senderUid: msg.senderUid,
              senderName: msg.senderName,
              targetView: 'chat',
              urgent: true,
              onClick: openChat,
            });
          }
        }
      },
    });
    return disconnect;
  }, [uid, refreshAllData, showToast, isAnyFormActive, openNotificationTarget, openMessageDrawer]);

  // Listen for Service Worker deep-link route commands when user taps a mobile push notification
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker) return;
    const sw = navigator.serviceWorker;
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as
        | {
            type?: string;
            url?: string;
            jobId?: string;
            jobTitle?: string;
            category?: string;
            notifType?: string;
            senderUid?: string;
            senderName?: string;
            targetView?: string;
            title?: string;
          }
        | undefined;
      if (!data) return;
      if (data.type === 'PUSH_RECEIVED') {
        if (isAnyFormActive()) {
          deferredSyncPendingRef.current = true;
        } else {
          void refreshAllData({ silent: true, force: true });
        }
        return;
      }
      if (data.type === 'NAVIGATE_FROM_NOTIFICATION') {
        openNotificationTarget({
          target: data.targetView,
          type: data.notifType || (data.category === 'messages' ? 'job_message' : undefined),
          jobId: data.jobId,
          jobTitle: data.jobTitle,
          senderUid: data.senderUid,
          senderName: data.senderName,
          title: data.title,
          url: data.url,
        });
      }
    };
    sw.addEventListener('message', handleSwMessage);
    return () => {
      sw.removeEventListener('message', handleSwMessage);
    };
  }, [openNotificationTarget, refreshAllData, isAnyFormActive]);

  const handleNotificationNavigate = (
    target: string,
    jobId?: string,
    notif?: AppNotification
  ) => {
    openNotificationTarget({
      target: notif?.targetView || target,
      type: notif?.type,
      jobId: notif?.jobId || jobId,
      jobTitle: notif?.jobTitle,
      senderUid: notif?.senderUid,
      senderName: notif?.senderName,
      title: notif?.title,
      fromNotifications: true,
    });
  };

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  // Keep installed PWA home-screen unread icon badge in sync
  useEffect(() => {
    void updateAppUnreadBadge(unreadNotifCount, notifPrefs.appBadgeEnabled);
  }, [unreadNotifCount, notifPrefs.appBadgeEnabled]);

  // Real-Time Delivery Popups (persisted in Firestore ONLY until delivered, then deleted immediately)
  useEffect(() => {
    if (!uid) {
      setPendingDeliveryPopups([]);
      deliveredPopupIdsRef.current = new Set();
      return;
    }
    try {
      const raw = window.sessionStorage.getItem(`rm_delivered_popups_${uid}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          deliveredPopupIdsRef.current = new Set(parsed.map(String));
        }
      }
    } catch {
      deliveredPopupIdsRef.current = new Set();
    }
    const unsub = subscribeToDeliveryPopups(uid, (popups) => {
      setPendingDeliveryPopups(popups);
    });
    return () => unsub();
  }, [uid, firebaseRuntimeReady]);

  useEffect(() => {
    if (
      !uid ||
      introOpen ||
      authModalOpen ||
      profileOnboardingOpen ||
      appDialog ||
      workspaceConfirm ||
      hiredPopupData ||
      employerReqPopupData
    ) {
      return;
    }
    const nextPopup = pickNextPendingDeliveryPopup(
      pendingDeliveryPopups,
      deliveredPopupIdsRef.current
    );
    if (!nextPopup) return;

    deliveredPopupIdsRef.current.add(nextPopup.id);
    try {
      window.sessionStorage.setItem(
        `rm_delivered_popups_${uid}`,
        JSON.stringify(Array.from(deliveredPopupIdsRef.current).slice(-120))
      );
    } catch {
      // Non-fatal
    }

    // Delete immediately from Firestore once delivered to the intended user so storage is never wasted
    setPendingDeliveryPopups((prev) => prev.filter((p) => p.id !== nextPopup.id));
    void deleteDeliveryPopup(nextPopup.id);

    const secondaryLabel =
      nextPopup.targetView === 'profile' && nextPopup.targetSection === 'verification'
        ? nextPopup.category === 'kyc_rejected'
          ? 'Update KYC'
          : 'View KYC Status'
        : nextPopup.targetView === 'wallet'
        ? 'Open Wallet'
        : nextPopup.targetView === 'subscriptions'
        ? 'View Membership'
        : nextPopup.targetView === 'referrals'
        ? 'View Referrals'
        : undefined;

    setAppDialog({
      tone: nextPopup.tone,
      title: nextPopup.title,
      description: nextPopup.description,
      details: nextPopup.details,
      confirmLabel: 'Got It',
      hideCancel: true,
      ...(secondaryLabel
        ? {
            secondaryLabel,
            onSecondary: () => {
              if (nextPopup.targetView === 'profile') {
                navigateTo('profile', {
                  section: (nextPopup.targetSection as SettingsSection) || 'verification',
                });
              } else if (nextPopup.targetView) {
                navigateTo(nextPopup.targetView as AppView);
              }
            },
          }
        : {}),
    });
  }, [
    uid,
    introOpen,
    authModalOpen,
    profileOnboardingOpen,
    appDialog,
    workspaceConfirm,
    hiredPopupData,
    employerReqPopupData,
    pendingDeliveryPopups,
    navigateTo,
  ]);

  // Firebase Real-Time Notifications Subscription
  useEffect(() => {
    if (!uid) return;
    let initialized = false;
    const seenAlertIds = new Set<string>();
    const unsub = subscribeToUserNotifications(uid, (list) => {
      if (list && list.length > 0) {
        const normalizedIncoming: AppNotification[] = [];
        for (const rawItem of list) {
          const item = rawItem as Record<string, any>;
          const id = String(item.id || '');
          if (!id) continue;
          const rawCreated = item.createdAt as { toDate?: () => Date } | string | undefined;
          const createdAtIso =
            rawCreated && typeof rawCreated === 'object' && typeof rawCreated.toDate === 'function'
              ? rawCreated.toDate().toISOString()
              : typeof rawCreated === 'string'
                ? rawCreated
                : new Date().toISOString();
          const rawType = String(item.type || 'system');
          const normalizedType = (rawType === 'message' ? 'job_message' : rawType) as AppNotification['type'];
          normalizedIncoming.push({
            id,
            recipientUid: String(item.userId || uid),
            senderUid: String(item.senderUid || 'system'),
            senderName: typeof item.senderName === 'string' && item.senderName ? item.senderName : undefined,
            title: String(item.title || 'Notification'),
            message: String(item.message || ''),
            type: normalizedType,
            read: Boolean(item.read),
            jobId: typeof item.jobId === 'string' && item.jobId ? item.jobId : undefined,
            jobTitle: typeof item.jobTitle === 'string' && item.jobTitle ? item.jobTitle : undefined,
            targetView:
              typeof item.targetView === 'string' && item.targetView ? item.targetView : undefined,
            createdAt: createdAtIso,
            pinned: Boolean(item.pinned),
            saved: Boolean(item.saved),
          });
        }

        if (!initialized) {
          for (const n of normalizedIncoming) seenAlertIds.add(n.id);
          initialized = true;
        } else {
          for (const n of normalizedIncoming) {
            if (seenAlertIds.has(n.id)) continue;
            seenAlertIds.add(n.id);
            if (!n.read && n.senderUid !== uid) {
              const inQuiet = isCurrentlyInQuietHours(notifPrefsRef.current);
              if (notifSoundRef.current && !inQuiet) {
                playNotificationChime();
              }
              const openIt = () => {
                void markFirebaseNotificationRead(n.id);
                openNotificationTarget({
                  target: n.targetView,
                  type: n.type,
                  jobId: n.jobId,
                  jobTitle: n.jobTitle,
                  senderUid: n.senderUid,
                  senderName: n.senderName,
                  title: n.title,
                });
              };
              showToast(`${n.title}: ${n.message.slice(0, 90)}`, {
                label: n.type === 'job_message' ? 'Open Chat' : 'View',
                onClick: openIt,
              });
              if (typeof document !== 'undefined' && document.hidden) {
                void showClickableBrowserNotification({
                  title: n.title,
                  body: n.message,
                  type: n.type,
                  jobId: n.jobId,
                  jobTitle: n.jobTitle,
                  senderUid: n.senderUid,
                  senderName: n.senderName,
                  targetView: n.targetView,
                  onClick: openIt,
                });
              }
            }
          }
        }

        setNotifications((prev) => {
          const seen = new Set(prev.map((n) => n.id));
          const merged = [...prev];
          let added = false;
          for (const incoming of normalizedIncoming) {
            if (seen.has(incoming.id)) continue;
            seen.add(incoming.id);
            merged.unshift(incoming);
            added = true;
          }
          return added ? merged : prev;
        });
      } else {
        initialized = true;
      }
    });
    return () => {
      unsub();
    };
  }, [uid, firebaseRuntimeReady, openNotificationTarget, showToast]);

  const activeMessageRecipientRef = useRef<string | null>(null);
  activeMessageRecipientRef.current = activeMessageTarget?.recipientUid || null;

  // Global Firebase Real-Time Chat Messages Subscription (last 4 days)
  useEffect(() => {
    if (!uid || !isFirebaseConfigured()) {
      setIncomingJobMessages([]);
      return;
    }
    let initialized = false;
    const seenIds = new Set<string>();
    const unsub = subscribeToAllUserChatMessages((list) => {
      const normalized: JobDirectMessage[] = list
        .map((m) => ({
          id: String(m.id || ''),
          jobId: String(m.jobId || 'direct'),
          jobTitle: String(m.jobTitle || 'Direct Chat'),
          senderUid: String(m.senderUid || ''),
          senderName: String(m.senderName || 'Member'),
          recipientUid: String(m.recipientUid || ''),
          recipientName: String(m.recipientName || 'Member'),
          text: String(m.text || ''),
          read: Boolean(m.read),
          deliveredAt: toIsoTimestamp(m.deliveredAt),
          readAt: toIsoTimestamp(m.readAt),
          editedAt: toIsoTimestamp(m.editedAt),
          editCount: typeof m.editCount === 'number' && m.editCount > 0 ? m.editCount : undefined,
          replyToId: typeof m.replyToId === 'string' && m.replyToId ? m.replyToId : undefined,
          replyToText:
            typeof m.replyToText === 'string' && m.replyToText ? m.replyToText : undefined,
          replyToSenderUid:
            typeof m.replyToSenderUid === 'string' && m.replyToSenderUid
              ? m.replyToSenderUid
              : undefined,
          replyToSenderName:
            typeof m.replyToSenderName === 'string' && m.replyToSenderName
              ? m.replyToSenderName
              : undefined,
          createdAt: toIsoTimestamp(m.createdAt) || new Date().toISOString(),
        }))
        .filter((m) => Boolean(m.id));

      setIncomingJobMessages(normalized);

      // Automatically acknowledge delivery for any message arriving at this signed-in device
      for (const msg of normalized) {
        if (msg.recipientUid === uid && !msg.deliveredAt && !msg.read) {
          void markFirebaseChatMessageDelivered(msg.id);
        }
      }

      if (!initialized) {
        for (const msg of normalized) seenIds.add(msg.id);
        initialized = true;
        return;
      }

      for (const msg of normalized) {
        if (seenIds.has(msg.id)) continue;
        seenIds.add(msg.id);
        if (
          msg.recipientUid === uid &&
          !msg.read &&
          activeMessageRecipientRef.current !== msg.senderUid
        ) {
          const inQuiet = isCurrentlyInQuietHours(notifPrefsRef.current);
          if (
            notifSoundRef.current &&
            (!inQuiet || notifPrefsRef.current.allowUrgentInQuietHours)
          ) {
            playNotificationChime();
          }
          const openChat = () => {
            openMessageDrawer({
              jobId: msg.jobId || 'direct',
              jobTitle: msg.jobTitle || 'Direct Chat',
              recipientUid: msg.senderUid,
              recipientName: msg.senderName || 'Member',
            });
          };
          showToast(`New message from ${msg.senderName}: ${msg.text.slice(0, 75)}`, {
            label: 'Open Chat',
            onClick: openChat,
          });
          if (typeof document !== 'undefined' && document.hidden) {
            void showClickableBrowserNotification({
              title: `${msg.senderName} · ${msg.jobTitle || 'Direct Chat'}`,
              body: msg.text,
              type: 'job_message',
              jobId: msg.jobId || 'direct',
              jobTitle: msg.jobTitle || 'Direct Chat',
              senderUid: msg.senderUid,
              senderName: msg.senderName,
              targetView: 'chat',
              urgent: true,
              onClick: openChat,
            });
          }
        }
      }
    });
    return () => {
      unsub();
    };
  }, [uid, firebaseRuntimeReady, showToast, openMessageDrawer]);

  // Real-time Firestore marketplace jobs subscription (structured metadata + Drive image URLs)
  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setFirestoreJobs([]);
      return;
    }
    const unsubJobs = subscribeToFirestoreJobs(
      (jobs) => {
        setFirestoreJobs(jobs);
      },
      { uid, isAdmin }
    );
    return () => {
      unsubJobs();
    };
  }, [firebaseRuntimeReady, uid, isAdmin]);

  // Real-time Firestore directory profiles subscription (shows completed Google users live in Network)
  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setFirestorePublicProfiles([]);
      return;
    }
    const unsubProfiles = subscribeToFirestorePublicProfiles((list) => {
      setFirestorePublicProfiles(list);
    });
    return () => {
      unsubProfiles();
    };
  }, [firebaseRuntimeReady, uid]);

  // Real-time Firestore Applications, Reviews & Optional Wallet Payments
  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setFirestoreReviews([]);
      setFirestoreApplications([]);
      setFirestoreWalletPayments([]);
      return;
    }
    const unsubReviews = subscribeToFirestoreReviews((list) => {
      setFirestoreReviews(list);
    });
    let unsubApps: (() => void) | null = null;
    let unsubWPay: (() => void) | null = null;
    let unsubTxs: (() => void) | null = null;
    let unsubAdminUsers: (() => void) | null = null;
    let unsubPayReqs: (() => void) | null = null;
    let unsubDriveMedia: (() => void) | null = null;
    if (uid) {
      unsubApps = subscribeToFirestoreApplications(uid, isAdmin, (list) => {
        setFirestoreApplications(list);
      });
      unsubWPay = subscribeToFirestoreWalletPayments(uid, isAdmin, (list) => {
        setFirestoreWalletPayments(list);
      });
      unsubTxs = subscribeToFirestoreTransactions(uid, isAdmin, (list) => {
        setFirestoreTransactions(list);
      });
      if (isAdmin) {
        unsubAdminUsers = subscribeToFirestoreAdminUsers(true, (list) => {
          setFirestoreAdminUsers(list);
        });
      } else {
        setFirestoreAdminUsers([]);
      }
      unsubPayReqs = subscribeToFirestorePaymentRequests(uid, isAdmin, (list) => {
        setFirestorePaymentRequests(list);
      });
      unsubDriveMedia = subscribeToFirestoreDriveMedia(uid, isAdmin, (list) => {
        setFirestoreDriveMedia(list);
      });
    } else {
      setFirestoreApplications([]);
      setFirestoreWalletPayments([]);
      setFirestoreTransactions([]);
      setFirestoreAdminUsers([]);
      setFirestorePaymentRequests([]);
      setFirestoreDriveMedia([]);
    }
    const rtdbTimerRef = { current: 0 as number | null };
    const triggerRtdbSync = () => {
      if (!appsScriptUrl || rtdbTimerRef.current) return;
      rtdbTimerRef.current = window.setTimeout(() => {
        rtdbTimerRef.current = null;
        void refreshAllData({ silent: true, delta: true });
      }, 900);
    };
    const unsubRtdbUsers = subscribeRealtimeEvents('users', triggerRtdbSync);
    const unsubRtdbKyc = subscribeRealtimeEvents('kyc', triggerRtdbSync);
    const unsubRtdbPayments = subscribeRealtimeEvents('payments', triggerRtdbSync);
    const unsubRtdbTransactions = subscribeRealtimeEvents('transactions', triggerRtdbSync);
    const unsubRtdbMedia = subscribeRealtimeEvents('drive_media', triggerRtdbSync);
    return () => {
      unsubReviews();
      unsubApps?.();
      unsubWPay?.();
      unsubTxs?.();
      unsubAdminUsers?.();
      unsubPayReqs?.();
      unsubDriveMedia?.();
      unsubRtdbUsers();
      unsubRtdbKyc();
      unsubRtdbPayments();
      unsubRtdbTransactions();
      unsubRtdbMedia();
      if (rtdbTimerRef.current) window.clearTimeout(rtdbTimerRef.current);
    };
  }, [firebaseRuntimeReady, uid, isAdmin, appsScriptUrl, refreshAllData]);

  // Firebase Auth — Restore & keep Google Sign-In session persisted until explicit logout
  useEffect(() => {
    if (!isFirebaseConfigured()) return;
    let active = true;

    void completeGoogleRedirectSignIn().then((res) => {
      if (!active) return;
      if (res.errorCode === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        showToast(
          `Add "${host}" to Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (res.errorCode === 'auth/operation-not-allowed') {
        showToast(
          'Enable Google Sign-In in Firebase Console → Authentication → Sign-in method.'
        );
      }
    });

    let cleanupTimer: number | null = null;
    const clearCleanupTimer = () => {
      if (cleanupTimer !== null) {
        window.clearTimeout(cleanupTimer);
        cleanupTimer = null;
      }
    };

    const unsubAuth = subscribeFirebaseAuthState((fbUser) => {
      if (!active) return;
      clearCleanupTimer();
      if (fbUser) {
        const expectedUid = fbUser.uid;
        const existingSessionStart = getSessionStartedAt();
        if (existingSessionStart && isSessionExpired(existingSessionStart)) {
          void handleSignOutRef.current({ reason: 'expired' });
          return;
        }
        if (!existingSessionStart) {
          markSessionStartedNow();
        }
        // Defer 4-day retention cleanup slightly so it never competes with login/profile sync
        cleanupTimer = window.setTimeout(() => {
          cleanupTimer = null;
          if (!active || getCurrentFirebaseUser()?.uid !== expectedUid) return;
          void cleanupExpiredFirebaseRecords(expectedUid);
        }, 3000);
        const cached = readFirebaseSessionCache();
        const email = (fbUser.email || cached?.user?.email || '').trim().toLowerCase();
        const isPrime = isPrimeAdminEmail(email);
        const initialUser: AuthUser = {
          uid: fbUser.uid,
          email,
          displayName:
            cached?.publicProfile?.displayName ||
            cached?.user?.displayName ||
            fbUser.displayName ||
            email.split('@')[0] ||
            'Work Workers Member',
          photoURL:
            cached?.publicProfile?.avatarUrl ||
            cached?.user?.photoURL ||
            fbUser.photoURL ||
            null,
          isAdmin: isPrime || Boolean(cached?.publicProfile?.isAdmin),
          isPrimeAdmin: isPrime || Boolean(cached?.publicProfile?.isPrimeAdmin),
        };
        setUser((prev) => (prev?.uid === fbUser.uid ? prev : initialUser));
        markAppIntroSeen();
        if (!introManualReplay) setIntroOpen(false);

        void Promise.all([
          fetchUserFromFirestore(fbUser.uid),
          resolveFirestoreAdminAccess(fbUser.uid, email),
        ]).then(([existing, adminAccess]) => {
          if (!active || getCurrentFirebaseUser()?.uid !== expectedUid) return;
          const latestCached = readFirebaseSessionCache();
          const rawPub =
            existing.publicProfile ||
            (latestCached?.uid === fbUser.uid ? latestCached.publicProfile : null);
          const rawPriv =
            existing.privateUser ||
            (latestCached?.uid === fbUser.uid ? latestCached.privateUser : null);
          const resolvedPrime =
            isPrime || adminAccess.isPrimeAdmin || Boolean(rawPub?.isPrimeAdmin);
          const resolvedAdmin =
            resolvedPrime || adminAccess.isAdmin || Boolean(rawPub?.isAdmin);
          const mergedPub = rawPub && resolvedAdmin
            ? {
                ...rawPub,
                role: 'admin' as const,
                isAdmin: true,
                isPrimeAdmin: resolvedPrime,
                ...(resolvedPrime ? { verificationStatus: 'verified' as const } : {}),
              }
            : rawPub;
          const mergedPriv = rawPriv && resolvedAdmin
            ? {
                ...rawPriv,
                role: 'admin' as const,
                isAdmin: true,
                isPrimeAdmin: resolvedPrime,
                ...(resolvedPrime ? { verificationStatus: 'verified' as const } : {}),
              }
            : rawPriv;
          const mergedUser: AuthUser = {
            uid: fbUser.uid,
            email,
            displayName: mergedPub?.displayName || initialUser.displayName,
            photoURL: mergedPub?.avatarUrl || initialUser.photoURL,
            isAdmin: resolvedAdmin,
            isPrimeAdmin: resolvedPrime,
          };
          setUser(mergedUser);
          if (mergedPub) setMyPublicProfile(mergedPub);
          if (mergedPriv) setMyPrivateUser(mergedPriv);
          saveFirebaseSessionCache({
            user: mergedUser,
            publicProfile: mergedPub,
            privateUser: mergedPriv,
          });
          if (resolvedPrime && appsScriptUrl) {
            void syncFirebaseBridgeEnvToAppsScript();
          }
        });
      } else if (!getSessionToken()) {
        // Firebase confirmed no persisted Google user and no Apps Script session exists
        const cached = readFirebaseSessionCache();
        if (cached) {
          clearFirebaseSessionCache();
          setUser(null);
          setMyPublicProfile(null);
          setMyPrivateUser(null);
        }
      }
    });
    return () => {
      active = false;
      clearCleanupTimer();
      unsubAuth();
    };
  }, [firebaseRuntimeReady, introManualReplay]);

  // Keep durable Firebase session cache updated whenever profile/role/availability changes
  useEffect(() => {
    if (!user?.uid) return;
    if (!hasActiveFirebaseSession()) return;
    saveFirebaseSessionCache({
      user,
      publicProfile: myPublicProfile,
      privateUser: myPrivateUser,
    });
  }, [user, myPublicProfile, myPrivateUser]);

  // Firebase Realtime Database / Firestore — Subscribe to live member statuses
  useEffect(() => {
    const unsubAll = subscribeAllRealtimeStatuses((map) => {
      setLiveMemberStatuses(map);
    });
    return () => {
      unsubAll();
    };
  }, [uid, firebaseRuntimeReady]);

  const adminLiveCounts = useMemo(() => {
    const pendingKyc = mergedAdminUsers.filter(
      (u) =>
        !u.isAdmin &&
        !u.isPrimeAdmin &&
        !isPrimeAdminEmail(u.email) &&
        (u.verificationStatus === 'pending' || hasPendingExtraKycDocs(u))
    ).length;
    const pendingWithdrawals = mergedAdminPaymentRequests.filter(
      (r) => r.purpose === 'withdrawal_request' && r.status === 'pending'
    ).length;
    const pendingPayments = mergedAdminPaymentRequests.filter(
      (r) => r.purpose !== 'withdrawal_request' && r.status === 'pending'
    ).length;
    const pendingQuals = mergedPublicProfiles.reduce(
      (acc, p) =>
        acc +
        (p.qualifications || []).filter(
          (q) => q.status !== 'approved' && q.status !== 'rejected'
        ).length,
      0
    );
    const pendingCommissions = adminReferralCommissions.filter(
      (c) => c.payoutStatus !== 'upi_transferred'
    ).length;
    const activeAdminJobs = adminAllJobs.length > 0 ? adminAllJobs : mergedJobs;
    const disputes = activeAdminJobs.filter((j) => j.escrowStatus === 'disputed').length;
    return {
      pendingKyc,
      pendingWithdrawals,
      pendingPayments,
      pendingQuals,
      pendingCommissions,
      disputes,
      totalApprovals: pendingKyc + pendingWithdrawals + pendingPayments + pendingQuals,
    };
  }, [
    mergedAdminUsers,
    mergedAdminPaymentRequests,
    mergedPublicProfiles,
    adminReferralCommissions,
    adminAllJobs,
    mergedJobs,
  ]);

  const handleAdminNavTarget = useCallback(
    (target: AdminNavTarget) => {
      if (target.consoleTab) {
        setAdminConsoleTab(target.consoleTab);
      }
      if (target.inspectUid) {
        setInspectUserRequest({
          uid: target.inspectUid,
          tab: target.inspectTab || 'overview',
          nonce: Date.now(),
        });
      }
      if (target.view === 'settings' || target.view === 'profile') {
        if (target.controllerTab) {
          setRequestedControllerTab({ tab: target.controllerTab, nonce: Date.now() });
        }
        openSettingsSubscreen(target.settingsSection || 'menu');
      } else {
        navigateTo(target.view, { section: 'menu' });
      }
    },
    [navigateTo, openSettingsSubscreen]
  );

  // Global Cmd+K / Ctrl+K shortcut for Admin Quick Jump Command Palette
  useEffect(() => {
    if (!isAdmin) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAdmin]);

  const showSubscriptionUiForCurrentUser = useMemo(
    () => shouldShowSubscriptionUiForUser(myPublicProfile, myPrivateUser, commerceConfig),
    [myPublicProfile, myPrivateUser, commerceConfig]
  );

  const requireSubscriptionAccess = useCallback(
    (service: SubscriptionServiceKey): boolean => {
      if (!uid) return true;
      const evaluation = evaluateUserSubscriptionAccess(
        myPublicProfile,
        myPrivateUser,
        commerceConfig,
        service
      );
      if (evaluation.locked) {
        setSubscriptionLockModal(evaluation);
        return false;
      }
      return true;
    },
    [uid, myPublicProfile, myPrivateUser, commerceConfig]
  );

  // Just-In-Time KYC Verification Gate: prompts ONLY when worker applies or employer posts a job
  const requireKycForAction = useCallback(
    (action: 'post_job' | 'apply_job'): boolean => {
      if (!uid || isAdmin) return true;

      if (action === 'post_job') {
        const postCheck = checkEmployerJobPostAadhaar(myPublicProfile, myPrivateUser);
        if (postCheck.allowed) return true;
        setAppDialog({
          tone: postCheck.status === 'pending' ? 'info' : 'confirm',
          title: postCheck.title,
          description: postCheck.description,
          confirmLabel: postCheck.ctaLabel,
          cancelLabel: 'Later',
          onConfirm: () => openSettingsSubscreen('verification'),
        });
        return false;
      }

      if (hasVerifiedAadhaarKyc(myPublicProfile, myPrivateUser)) return true;

      const status =
        myPrivateUser?.verificationStatus || myPublicProfile?.verificationStatus || 'unverified';
      const isPending = status === 'pending';
      const isRejected = status === 'rejected';

      setAppDialog({
        tone: isPending ? 'info' : 'confirm',
        title: isPending
          ? 'KYC Verification Pending Approval'
          : isRejected
          ? 'KYC Re-Verification Required'
          : 'KYC Verification Required',
        description: isPending
          ? 'Your KYC documents are saved in Google Drive and waiting for Admin approval. Once verified, you can apply for a job.'
          : isRejected
          ? `Your previous KYC was rejected${myPrivateUser?.verificationNote ? `: "${myPrivateUser.verificationNote}"` : ''}. Please resubmit clear ID details to apply for a job.`
          : 'To keep Work Workers safe and trusted, please complete quick Aadhaar KYC verification before you apply for a job. You can still browse all jobs freely!',
        confirmLabel: isPending ? 'View KYC Status' : 'Complete KYC Now',
        cancelLabel: 'Later',
        onConfirm: () => openSettingsSubscreen('verification'),
      });
      return false;
    },
    [uid, isAdmin, myPublicProfile, myPrivateUser, openSettingsSubscreen]
  );

  const currentNetworkIdentity =
    user && myPublicProfile
      ? resolveEffectiveNetworkIdentity(myPublicProfile)
      : guestRoleChoice.identity;
  const effectiveWorkIntent: WorkIntent =
    currentNetworkIdentity === 'worker'
      ? 'work'
      : currentNetworkIdentity === 'shop_owner' || currentNetworkIdentity === 'contractor'
      ? 'hire'
      : guestRoleChoice.workIntent;

  // Firebase Realtime Database — Live Presence & Role/Availability Status for signed-in user
  useEffect(() => {
    if (!uid) return;
    const stopPresence = startPresenceTracking(uid, {
      displayName: myPublicProfile?.displayName || user?.displayName || 'Member',
      avatarUrl: myPublicProfile?.avatarUrl || user?.photoURL || '',
      networkIdentity: currentNetworkIdentity,
      workIntent: effectiveWorkIntent,
      availableForWork: Boolean(myPublicProfile?.availableForWork ?? true),
    });
    return () => {
      stopPresence();
    };
  }, [
    uid,
    firebaseRuntimeReady,
    myPublicProfile?.displayName,
    myPublicProfile?.avatarUrl,
    myPublicProfile?.availableForWork,
    user?.displayName,
    user?.photoURL,
    currentNetworkIdentity,
    effectiveWorkIntent,
  ]);

  const workspacePersona = resolveWorkspacePersona({
    isAdmin,
    networkIdentity: currentNetworkIdentity,
    workIntent: effectiveWorkIntent,
    profile: myPublicProfile,
  });
  const canPostJobs = workspacePersona === 'employer';
  const personaSidebarSpec = useMemo(
    () => getPersonaSidebarSpec(workspacePersona),
    [workspacePersona]
  );

  const sidebarItems: Array<{ key: AppView; label: string; icon: React.ReactNode }> = isAdmin
    ? [
        { key: 'admin', label: 'Admin Hub', icon: <LayoutDashboard className="w-4 h-4" /> },
        { key: 'wallet', label: 'Admin Treasury', icon: <Wallet className="w-4 h-4" /> },
        { key: 'referrals', label: 'All Referrals', icon: <GitFork className="w-4 h-4" /> },
        { key: 'explore', label: t.navExplore, icon: <Compass className="w-4 h-4" /> },
        { key: 'network', label: t.navNetwork, icon: <Users className="w-4 h-4" /> },
        { key: 'settings', label: t.navSettings, icon: <Settings className="w-4 h-4" /> },
      ]
    : [
        { key: 'explore', label: personaSidebarSpec.explore, icon: <Compass className="w-4 h-4" /> },
        { key: 'my_work', label: personaSidebarSpec.myWork, icon: <Briefcase className="w-4 h-4" /> },
        { key: 'wallet', label: t.navWallet, icon: <Wallet className="w-4 h-4" /> },
        { key: 'referrals', label: 'Referral Tree', icon: <GitFork className="w-4 h-4" /> },
        ...(showSubscriptionUiForCurrentUser
          ? [{ key: 'subscriptions' as AppView, label: 'Pro Plans', icon: <Crown className="w-4 h-4" /> }]
          : []),
        { key: 'network', label: personaSidebarSpec.network, icon: <Users className="w-4 h-4" /> },
        { key: 'profile', label: 'Profile', icon: <UserCircle className="w-4 h-4" /> },
        { key: 'settings', label: t.navSettings, icon: <Settings className="w-4 h-4" /> },
      ];

  const mapsLanguage = language === 'hinglish' ? 'en' : language;
  const effectiveEnvMapsKey = MAPS_API_KEY || runtimeMapsApiKey;
  const mapsKeyPool = useMemo(
    () => resolveMapsKeyPool(publicConfig, effectiveEnvMapsKey),
    [publicConfig, effectiveEnvMapsKey]
  );
  const [mapsKeyIndex, setMapsKeyIndex] = useState<number>(0);
  const failedMapsKeysRef = useRef<Set<string>>(new Set());

  // Advance Maps API key slot once per app open when 2+ keys are configured
  useEffect(() => {
    failedMapsKeysRef.current.clear();
    if (mapsKeyPool.length <= 1) {
      setMapsKeyIndex(0);
      return;
    }
    const nextIdx = getInitialMapsKeyIndex(mapsKeyPool.length);
    setMapsKeyIndex(nextIdx);
  }, [mapsKeyPool]);

  // Single-pass auto-failover if a stored Maps key fails configuration while another key exists
  useEffect(() => {
    if (mapsKeyPool.length <= 1) return;
    const onKeyFailed = (ev: Event) => {
      const failedKey = (ev as CustomEvent<{ key?: string }>).detail?.key || '';
      if (failedKey) failedMapsKeysRef.current.add(failedKey);
      const nextIdx = mapsKeyPool.findIndex(
        (item) => !failedMapsKeysRef.current.has(item.key)
      );
      if (nextIdx >= 0) {
        persistMapsKeyIndex(nextIdx, mapsKeyPool.length);
        setMapsKeyIndex(nextIdx);
      }
    };
    window.addEventListener('gmp-key-failed', onKeyFailed);
    return () => window.removeEventListener('gmp-key-failed', onKeyFailed);
  }, [mapsKeyPool]);

  // Rotate to the next Maps API key automatically every 10 minutes when 2+ keys are configured
  useEffect(() => {
    if (mapsKeyPool.length <= 1) return;
    const timer = window.setInterval(() => {
      setMapsKeyIndex((prev) => {
        const next = (prev + 1) % mapsKeyPool.length;
        persistMapsKeyIndex(next, mapsKeyPool.length);
        return next;
      });
    }, MAPS_ROTATION_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [mapsKeyPool.length]);

  const safeMapsKeyIndex = mapsKeyPool.length > 0 ? mapsKeyIndex % mapsKeyPool.length : 0;
  const effectiveMapsApiKey = mapsKeyPool.length > 0 ? mapsKeyPool[safeMapsKeyIndex].key : '';
  const rawMapId = (
    publicConfig.GOOGLE_MAPS_MAP_ID ||
    import.meta.env.VITE_GOOGLE_MAPS_MAP_ID ||
    runtimeMapsMapId ||
    ''
  ).trim();
  const effectiveMapId = rawMapId && !rawMapId.startsWith('AIza') ? rawMapId : 'DEMO_MAP_ID';
  const effectiveAppShareUrl = (publicConfig.APP_SHARE_URL || '').trim();
  const announcementText = (publicConfig.APP_ANNOUNCEMENT || '').trim();
  const supportWhatsappDigits = (publicConfig.SUPPORT_WHATSAPP || '').replace(/\D+/g, '').slice(0, 15);

  const handleShiftMapsKey = useCallback(() => {
    if (mapsKeyPool.length <= 1) return;
    setMapsKeyIndex((prev) => {
      const next = (prev + 1) % mapsKeyPool.length;
      persistMapsKeyIndex(next, mapsKeyPool.length);
      showToast(`Shifted to ${mapsKeyPool[next].label} (Slot #${next + 1}/${mapsKeyPool.length}).`);
      return next;
    });
  }, [mapsKeyPool, showToast]);

  const handleConfigUpdated = useCallback(
    (nextPublicConfig: Record<string, string>) => {
      setPublicConfig(nextPublicConfig);
      void refreshAllData({ silent: true, force: true });
    },
    [refreshAllData]
  );

  const handleAppDefaultsSaved = useCallback(
    (nextPublicConfig: Record<string, string>, savedDefaults: AppAppearanceDefaults) => {
      setPublicConfig((prev) => ({ ...prev, ...nextPublicConfig }));
      saveLocalAppDefaults(savedDefaults);
      setLocalAppDefaultsCache(savedDefaults);
      setFirebaseAppDefaults(savedDefaults);
    },
    []
  );

  const handleApplyDefaultsToMyView = useCallback(
    (defaults: AppAppearanceDefaults) => {
      saveLocalAppDefaults(defaults);
      setLocalAppDefaultsCache(defaults);
      clearUserAppearanceOverrides();
      setUserOverrides({});
      showToast(`Applied global ${defaults.dpiScale} DPI & style to your current view.`);
    },
    [showToast]
  );

  const handleCommerceConfigSaved = useCallback(
    (
      nextPublicConfig: Record<string, string>,
      savedCommerce: PlatformCommerceConfig
    ) => {
      setPublicConfig(nextPublicConfig);
      saveLocalCommerceConfig(savedCommerce);
      setLocalCommerceCache(savedCommerce);
      setFirebaseCommerceConfig(savedCommerce);
      void refreshAllData({ silent: true, force: true });
    },
    [refreshAllData]
  );

  const handleSubmitWalletTopupProof = useCallback(
    async (payload: { amount: number; utrNumber: string; receiptImageUrl: string }) => {
      if (!uid) {
        openAuthModal({ initialTab: 'signin' });
        return;
      }
      const reqPayload = {
        uid,
        userName: getPublicDisplayName(myPublicProfile, user?.displayName || 'Member'),
        userEmail: user?.email || myPrivateUser?.email || '',
        purpose: 'wallet_topup' as const,
        originalAmount: payload.amount,
        discountAmount: 0,
        finalAmount: payload.amount,
        adminUpiId: commerceConfig.adminUpiId,
        utrNumber: payload.utrNumber,
        receiptImageUrl: payload.receiptImageUrl,
      };
      const nowIso = new Date().toISOString();
      // Optimistic local state so user sees their submitted top-up immediately
      setPaymentRequests((prev) => [
        {
          id: `temp_pay_${Date.now().toString(36)}`,
          ...reqPayload,
          status: 'pending',
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        ...prev,
      ]);
      await enqueueSyncTask({
        kind: 'payment_request',
        label: `UPI Wallet Top-Up (${formatINR(payload.amount)})`,
        uid,
        payload: reqPayload as unknown as Record<string, unknown>,
        attachments: [],
        initialStatus: isOnline ? 'queued' : 'paused_offline',
      });
      if (isOnline) {
        showToast(`UPI Top-Up (${formatINR(payload.amount)}) submitted! Syncing in background…`);
        void processSyncQueueRef.current?.();
      } else {
        showToast('Offline — UPI top-up proof saved to Sync Queue and will auto-submit online.');
      }
    },
    [uid, isOnline, myPublicProfile, user, myPrivateUser, commerceConfig.adminUpiId, openAuthModal, showToast]
  );

  const handleSubmitSubscriptionPayment = useCallback(
    async (payload: {
      plan: SubscriptionPlan;
      originalAmount: number;
      discountAmount: number;
      finalAmount: number;
      couponCodeUsed?: string;
      referralCodeUsed?: string;
      utrNumber: string;
      receiptImageUrl: string;
    }) => {
      if (!uid) {
        openAuthModal({ initialTab: 'signin' });
        return;
      }

      // Instant ₹0 free plan activation — never require Admin UPI approval when finalAmount <= 0
      if (payload.finalAmount <= 0) {
        const nowIso = new Date().toISOString();
        const durationDays = Math.max(1, Math.round(Number(payload.plan.durationDays) || 30));
        const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
        const subPubPatch: Partial<PublicProfile> = {
          subscriptionStatus: 'active',
          subscriptionPlanId: payload.plan.id,
          subscriptionPlanName: payload.plan.name,
          subscriptionStartsAt: nowIso,
          subscriptionExpiresAt: expiresAt,
        };
        setMyPublicProfile((prev) => (prev ? { ...prev, ...subPubPatch } : prev));
        setPublicProfiles((prev) =>
          prev.map((p) => (p.uid === uid ? { ...p, ...subPubPatch } : p))
        );
        await enqueueSyncTask({
          kind: 'profile_update',
          label: `Activate Free ${payload.plan.name}`,
          uid,
          payload: { uid, pub: subPubPatch, priv: {} },
          attachments: [],
          initialStatus: isOnline ? 'queued' : 'paused_offline',
        });
        showToast(`${payload.plan.name} activated free for ${durationDays} days!`);
        if (isOnline) void processSyncQueueRef.current?.();
        return;
      }

      const reqPayload = {
        uid,
        userName: getPublicDisplayName(myPublicProfile, user?.displayName || 'Member'),
        userEmail: user?.email || myPrivateUser?.email || '',
        purpose: 'subscription' as const,
        planId: payload.plan.id,
        planName: payload.plan.name,
        durationDays: payload.plan.durationDays,
        originalAmount: payload.originalAmount,
        discountAmount: payload.discountAmount,
        finalAmount: payload.finalAmount,
        couponCodeUsed: payload.couponCodeUsed,
        referralCodeUsed: payload.referralCodeUsed,
        adminUpiId: commerceConfig.adminUpiId,
        utrNumber: payload.utrNumber,
        receiptImageUrl: payload.receiptImageUrl,
      };
      const nowIso = new Date().toISOString();
      setPaymentRequests((prev) => [
        {
          id: `temp_sub_${Date.now().toString(36)}`,
          ...reqPayload,
          status: 'pending',
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        ...prev,
      ]);
      await enqueueSyncTask({
        kind: 'payment_request',
        label: `${payload.plan.name} Payment Proof`,
        uid,
        payload: reqPayload as unknown as Record<string, unknown>,
        attachments: [],
        initialStatus: isOnline ? 'queued' : 'paused_offline',
      });
      if (isOnline) {
        showToast(`${payload.plan.name} payment submitted! Syncing in background…`);
        void processSyncQueueRef.current?.();
      } else {
        showToast(`Offline — ${payload.plan.name} proof saved to Sync Queue and will auto-submit online.`);
      }
    },
    [uid, isOnline, myPublicProfile, user, myPrivateUser, commerceConfig.adminUpiId, openAuthModal, showToast]
  );

  const handleSubmitWithdrawalRequest = useCallback(
    async (amount: number, upiId: string) => {
      if (!uid) {
        openAuthModal({ initialTab: 'signin' });
        return;
      }
      if (!requireSubscriptionAccess('walletWithdrawals')) {
        return;
      }
      const created = await submitWithdrawalRequest({
        uid,
        userName: getPublicDisplayName(myPublicProfile, user?.displayName || 'Member'),
        userEmail: user?.email || myPrivateUser?.email || '',
        amount,
        upiId,
      });
      void createFirestorePaymentRequest(created);
      setPaymentRequests((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      if (isAdmin) {
        setAdminPaymentRequests((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      }
      if (upiId && myPrivateUser && myPrivateUser.upiId !== upiId) {
        setMyPrivateUser((prev) => (prev ? { ...prev, upiId } : prev));
      }
      showToast(
        `Withdrawal request for ${formatINR(amount)} to ${upiId} sent to Admin for UPI payout.`
      );
      void refreshAllData({ silent: true, force: true });
    },
    [
      uid,
      isAdmin,
      myPublicProfile,
      user,
      myPrivateUser,
      openAuthModal,
      requireSubscriptionAccess,
      refreshAllData,
      showToast,
    ]
  );

  const handleReviewPaymentRequest = useCallback(
    async (
      requestId: string,
      decision: 'approved' | 'rejected',
      adminNote?: string,
      payoutReference?: string
    ) => {
      // Optimistically update local lists so Admin can act on next request immediately
      let prevAdminReq: PaymentVerificationRequest | null = null;
      let prevUserReq: PaymentVerificationRequest | null = null;
      const reviewedAt = new Date().toISOString();
      const applyLocal = (list: PaymentVerificationRequest[]) =>
        list.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: decision,
                adminNote:
                  payoutReference && decision === 'approved'
                    ? `${adminNote ? `${adminNote} · ` : ''}UTR: ${payoutReference}`
                    : adminNote || r.adminNote,
                reviewedAt,
                updatedAt: reviewedAt,
              }
            : r
        );
      setAdminPaymentRequests((prev) => {
        prevAdminReq = prev.find((r) => r.id === requestId) || null;
        return applyLocal(prev);
      });
      setPaymentRequests((prev) => {
        prevUserReq = prev.find((r) => r.id === requestId) || null;
        return applyLocal(prev);
      });

      const knownReq = mergedAdminPaymentRequests.find((r) => r.id === requestId) || null;
      const noteText =
        payoutReference && decision === 'approved'
          ? `${adminNote ? `${adminNote} · ` : ''}UTR: ${payoutReference}`
          : adminNote;
      const fbReviewed = await reviewFirestorePaymentRequest(
        requestId,
        decision,
        noteText,
        knownReq || undefined
      );

      let res: Awaited<ReturnType<typeof adminReviewPaymentRequest>>;
      try {
        res = await adminReviewPaymentRequest({
          requestId,
          decision,
          adminNote,
          payoutReference,
          reviewerEmail: user?.email || undefined,
          commerceConfig,
          fallbackRequest: knownReq || undefined,
        });
      } catch (err) {
        if (fbReviewed && knownReq) {
          res = {
            request: { ...knownReq, status: decision, adminNote: noteText, reviewedAt },
            commissionCreated: null,
            commissionsCreated: [],
          };
        } else {
          if (prevAdminReq) {
            const restore = prevAdminReq;
            setAdminPaymentRequests((prev) => prev.map((r) => (r.id === requestId ? restore : r)));
          }
          if (prevUserReq) {
            const restore = prevUserReq;
            setPaymentRequests((prev) => prev.map((r) => (r.id === requestId ? restore : r)));
          }
          throw err;
        }
      }

      const finalReq = res.request || knownReq;
      if (decision === 'approved' && finalReq?.uid && finalReq.purpose === 'wallet_topup') {
        const creditAmt = Math.max(0, Number(finalReq.finalAmount || finalReq.originalAmount) || 0);
        if (creditAmt > 0) {
          const cleanUtr = String(finalReq.utrNumber || '').trim();
          const topupTx: Transaction = {
            id: `tx_topup_${requestId}`,
            fromUid: 'upi_topup',
            toUid: finalReq.uid,
            participantIds: [finalReq.uid],
            type: 'deposit',
            method: 'upi',
            amount: creditAmt,
            status: 'completed',
            reference: cleanUtr ? `UTR-${cleanUtr.slice(-8).toUpperCase()}` : `REQ-${requestId.slice(-6).toUpperCase()}`,
            label: cleanUtr
              ? `UPI Wallet Top-Up Approved (UTR: ${cleanUtr})`
              : 'UPI Wallet Top-Up Approved',
            createdAt: reviewedAt,
          };
          setAdminTransactions((prev) => deduplicateTransactions([topupTx, ...prev]));
          if (finalReq.uid === uid) {
            setMyTransactions((prev) => deduplicateTransactions([topupTx, ...prev]));
          }
          setFirestoreTransactions((prev) => deduplicateTransactions([topupTx, ...prev]));
          void createFirestoreTransaction(topupTx);
          const topupProfile = publicProfiles.find((p) => p.uid === finalReq.uid);
          void notifyWalletTransactionEmail({
            tx: topupTx,
            knownEmails: topupProfile?.email ? { [finalReq.uid]: topupProfile.email } : undefined,
            knownNames: topupProfile?.displayName ? { [finalReq.uid]: topupProfile.displayName } : undefined,
          });
        }
      }
      if (finalReq?.uid && (finalReq.purpose === 'withdrawal_request' || (finalReq.purpose === 'subscription' && decision === 'approved'))) {
        const reqAmt = Math.max(0, Number(finalReq.finalAmount || finalReq.originalAmount) || 0);
        if (reqAmt > 0) {
          const isWd = finalReq.purpose === 'withdrawal_request';
          const reqTx: Transaction = {
            id: `tx_req_${requestId}_${decision}`,
            fromUid: isWd ? (decision === 'approved' ? finalReq.uid : 'upi_payout') : finalReq.uid,
            toUid: isWd ? (decision === 'approved' ? 'upi_payout' : finalReq.uid) : 'platform_treasury',
            participantIds: [finalReq.uid],
            type: isWd ? 'withdrawal' : 'subscription_payment',
            method: 'upi',
            amount: reqAmt,
            status: isWd && decision === 'rejected' ? 'refunded' : 'completed',
            reference: payoutReference || finalReq.utrNumber || `REQ-${requestId.slice(-6).toUpperCase()}`,
            label: isWd
              ? decision === 'approved'
                ? `UPI Withdrawal Approved to ${finalReq.userUpiId || 'your UPI'}${payoutReference ? ` (UTR: ${payoutReference})` : ''}`
                : `UPI Withdrawal Declined — ${adminNote || 'Amount refunded back to wallet'}`
              : `${finalReq.planName || 'Pro Plan'} Subscription Approved`,
            createdAt: reviewedAt,
          };
          const reqProfile = publicProfiles.find((p) => p.uid === finalReq.uid);
          void notifyWalletTransactionEmail({
            tx: reqTx,
            knownEmails: reqProfile?.email ? { [finalReq.uid]: reqProfile.email } : undefined,
            knownNames: reqProfile?.displayName ? { [finalReq.uid]: reqProfile.displayName } : undefined,
          });
        }
      }
      if (uid && res.request?.uid) {
        const isWithdrawal = res.request.purpose === 'withdrawal_request';
        void dispatchServerPush({
          callerUid: uid,
          recipientUid: res.request.uid,
          category: 'payments',
          title:
            decision === 'approved'
              ? isWithdrawal
                ? `UPI Payout Sent: ${formatINR(res.request.finalAmount)}`
                : res.request.purpose === 'subscription'
                ? `${res.request.planName || 'Pro Plan'} Activated!`
                : `Wallet Credited ${formatINR(res.request.finalAmount)}`
              : isWithdrawal
              ? 'Withdrawal Request Declined'
              : 'UPI Verification Update',
          message:
            decision === 'approved'
              ? isWithdrawal
                ? `Admin transferred ${formatINR(res.request.finalAmount)} to ${res.request.userUpiId || res.request.adminUpiId}${payoutReference ? ` (UTR: ${payoutReference})` : ''}.`
                : `Your UPI payment (${res.request.utrNumber}) was approved by Admin.`
              : adminNote ||
                (isWithdrawal
                  ? 'Your withdrawal request was declined and funds were released back to your wallet.'
                  : `Your UPI payment request (${res.request.utrNumber}) was rejected.`),
          url: res.request.purpose === 'subscription' ? '/?view=subscriptions' : '/?view=wallet',
          urgent: true,
        });
      }
      if (uid && finalReq?.uid) {
        void enqueueDeliveryPopup(
          buildPaymentDecisionPopup({
            requestId,
            recipientUid: finalReq.uid,
            senderUid: uid,
            senderName: user?.displayName || 'Platform Admin',
            purpose: finalReq.purpose,
            decision,
            amount: Number(finalReq.finalAmount || finalReq.originalAmount) || 0,
            utrNumber: finalReq.utrNumber,
            payoutReference,
            userUpiId: finalReq.userUpiId,
            planName: finalReq.planName,
            adminNote,
          })
        );
      }
      const treeComms =
        res.commissionsCreated && res.commissionsCreated.length > 0
          ? res.commissionsCreated
          : res.commissionCreated
          ? [res.commissionCreated]
          : [];
      if (uid && decision === 'approved' && treeComms.length > 0) {
        for (const comm of treeComms) {
          if (!comm.referrerUid) continue;
          const lvl = comm.referralLevel || 1;
          void dispatchServerPush({
            callerUid: uid,
            recipientUid: comm.referrerUid,
            category: 'payments',
            title: `L${lvl} Referral Bonus +${formatINR(comm.commissionAmount)}!`,
            message: `${comm.referredName} activated ${comm.subscriptionPlanName}. Level ${lvl} (${comm.commissionPercent}%) tree commission credited to your wallet!`,
            url: '/?view=subscriptions',
            urgent: true,
          });
          void enqueueDeliveryPopup(
            buildReferralRewardPopup({
              id: `pro_${requestId}_L${lvl}_${comm.referrerUid}`,
              recipientUid: comm.referrerUid,
              senderUid: uid,
              referredName: comm.referredName || 'Member',
              referralCodeUsed: res.request?.referralCodeUsed || finalReq?.referralCodeUsed || 'REFERRAL',
              amount: Number(comm.commissionAmount) || 0,
              triggerType: 'pro_plan',
              level: (lvl === 2 ? 2 : lvl === 3 ? 3 : 1) as 1 | 2 | 3,
              percentApplied: comm.commissionPercent,
              planName: comm.subscriptionPlanName,
              recipientRole: 'referrer',
            })
          );
          const refProfile = publicProfiles.find((p) => p.uid === comm.referrerUid);
          void notifyWalletTransactionEmail({
            tx: {
              id: `tx_ref_${requestId}_L${lvl}_${comm.referrerUid}`,
              fromUid: 'platform_treasury',
              toUid: comm.referrerUid,
              participantIds: [comm.referrerUid],
              type: 'referral_commission',
              method: 'wallet',
              amount: Number(comm.commissionAmount) || 0,
              status: 'completed',
              reference: `REF-L${lvl}-${requestId.slice(-5).toUpperCase()}`,
              label: `Level ${lvl} (${comm.commissionPercent}%) referral bonus from ${comm.referredName || 'Member'} (${comm.subscriptionPlanName})`,
              createdAt: reviewedAt,
            },
            knownEmails: refProfile?.email ? { [comm.referrerUid]: refProfile.email } : undefined,
            knownNames: refProfile?.displayName ? { [comm.referrerUid]: refProfile.displayName } : undefined,
          });
        }
      }
      if (decision === 'approved' && res.request?.purpose === 'subscription') {
        const payerProfile = publicProfiles.find((p) => p.uid === res.request?.uid);
        const payerPrivate = adminUsers.find((u) => u.uid === res.request?.uid);
        if (payerProfile) {
          void processProPlanInstantReferral({
            payerProfile,
            payerPrivate,
            planName: res.request.planName || 'Pro Plan',
            planAmount: res.request.finalAmount,
            sourceRefId: requestId,
            referralCodeUsed: res.request.referralCodeUsed,
            serverCommissionsCreated: treeComms,
            alreadySettledOnCoreServer: isLiveAppsScriptSession(),
            profiles: publicProfiles,
            privateUsers: adminUsers,
            existingLedger: instantReferralTransfers,
            rulesOverride: instantReferralRules,
            commerceConfig,
          })
            .then((refRes) => {
              if (refRes?.records?.length) {
                emitDeliveryPopupsForReferralRecords(refRes.records);
              }
            })
            .catch(() => {});
        }
      }
      void refreshAllData({ silent: true, force: true });
      if (decision === 'approved') {
        const isWithdrawal = res.request?.purpose === 'withdrawal_request';
        showToast(
          isWithdrawal
            ? `Withdrawal payout (${formatINR(res.request.finalAmount)}) marked paid!`
            : treeComms.length > 0
            ? `Payment approved! ${treeComms.length} referral tree commission${treeComms.length > 1 ? 's' : ''} credited.`
            : 'UPI payment approved & account credited.'
        );
      } else {
        showToast(
          res.request?.purpose === 'withdrawal_request'
            ? 'Withdrawal request rejected & balance released.'
            : 'UPI payment request rejected.'
        );
      }
    },
    [
      uid,
      user?.displayName,
      user?.email,
      commerceConfig,
      mergedAdminPaymentRequests,
      publicProfiles,
      adminUsers,
      instantReferralTransfers,
      instantReferralRules,
      refreshAllData,
      showToast,
      emitDeliveryPopupsForReferralRecords,
    ]
  );

  // Admin 3-Way Storage Breakdown, 1-Year Inactive Account Purge & Pre-Launch Hyper Reset
  const handleRefreshStorageBreakdown = useCallback(async () => {
    if (!isAdmin) return;
    setStorageBreakdownLoading(true);
    try {
      const protectedEmails = Array.from(
        new Set(
          mergedAdminUsers
            .filter((u) => u.isAdmin || u.isPrimeAdmin || u.role === 'admin')
            .map((u) => String(u.email || '').trim().toLowerCase())
            .filter(Boolean)
        )
      );
      const protectedUids = Array.from(
        new Set(
          mergedAdminUsers
            .filter((u) => u.isAdmin || u.isPrimeAdmin || u.role === 'admin')
            .map((u) => u.uid)
            .filter(Boolean)
        )
      );
      const report = await fetchAdminStorageBreakdown({
        publicUsers: mergedPublicProfiles,
        privateUsers: mergedAdminUsers,
        jobs: adminAllJobs.length > 0 ? adminAllJobs : mergedJobs,
        applications: mergedApplications,
        transactions: mergedAdminTransactions,
        paymentRequests: mergedAdminPaymentRequests,
        reviews: mergedReviews,
        notifications,
        driveFiles: mergedDriveFiles,
        protectedEmails,
        protectedUids,
      });
      setStorageBreakdown(report);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Storage analysis failed.');
    } finally {
      setStorageBreakdownLoading(false);
    }
  }, [
    isAdmin,
    mergedAdminUsers,
    mergedPublicProfiles,
    adminAllJobs,
    mergedJobs,
    mergedApplications,
    mergedAdminTransactions,
    mergedAdminPaymentRequests,
    mergedReviews,
    notifications,
    mergedDriveFiles,
    showToast,
  ]);

  const handleCleanupOneYearInactiveUsers = useCallback(async () => {
    if (!isAdmin) return;
    const protectedEmails = Array.from(
      new Set(
        mergedAdminUsers
          .filter((u) => u.isAdmin || u.isPrimeAdmin || u.role === 'admin')
          .map((u) => String(u.email || '').trim().toLowerCase())
          .filter(Boolean)
      )
    );
    const protectedUids = Array.from(
      new Set(
        mergedAdminUsers
          .filter((u) => u.isAdmin || u.isPrimeAdmin || u.role === 'admin')
          .map((u) => u.uid)
          .filter(Boolean)
      )
    );
    const result = await runAdminOneYearInactiveCleanup({
      publicUsers: mergedPublicProfiles,
      privateUsers: mergedAdminUsers,
      protectedEmails,
      protectedUids,
    });
    if (result.deletedUserUids.length > 0) {
      const deadSet = new Set(result.deletedUserUids);
      setAdminUsers((prev) => prev.filter((u) => !deadSet.has(u.uid)));
      setFirestoreAdminUsers((prev) => prev.filter((u) => !deadSet.has(u.uid)));
      setPublicProfiles((prev) => prev.filter((p) => !deadSet.has(p.uid)));
      setFirestorePublicProfiles((prev) => prev.filter((p) => !deadSet.has(p.uid)));
    }
    showToast(
      `Cleaned ${result.deletedUsersCount} 1-year inactive user(s) & ${result.deletedDriveFilesCount} Drive file(s) (~${formatStorageBytes(result.freedEstimatedBytes)} freed).`
    );
    void refreshAllData({ silent: true, force: true });
    return result;
  }, [isAdmin, mergedAdminUsers, mergedPublicProfiles, showToast, refreshAllData]);

  const handleHyperResetPlatform = useCallback(async () => {
    if (!isAdmin) return;
    const adminEmails = Array.from(
      new Set(
        [
          user?.email || '',
          ...mergedAdminUsers
            .filter((u) => u.isAdmin || u.isPrimeAdmin || u.role === 'admin')
            .map((u) => u.email || ''),
        ]
          .map((e) => String(e || '').trim().toLowerCase())
          .filter(Boolean)
      )
    );
    const protectedAdminUids = Array.from(
      new Set(
        [
          uid || '',
          ...mergedAdminUsers
            .filter((u) => u.isAdmin || u.isPrimeAdmin || u.role === 'admin')
            .map((u) => u.uid),
        ].filter(Boolean)
      )
    );
    const res = await runAdminHyperReset({
      adminEmails,
      protectedAdminUids,
    });
    const keepAdminSet = new Set(protectedAdminUids);
    const keepEmailSet = new Set(adminEmails);
    setPublicJobs([]);
    setFirestoreJobs([]);
    setEmployerJobs([]);
    setAdminAllJobs([]);
    setApplications([]);
    setFirestoreApplications([]);
    setReviews([]);
    setFirestoreReviews([]);
    setMyTransactions([]);
    setFirestoreTransactions([]);
    setAdminTransactions([]);
    setPaymentRequests([]);
    setFirestorePaymentRequests([]);
    setAdminPaymentRequests([]);
    setReferralCommissions([]);
    setAdminReferralCommissions([]);
    setNotifications([]);
    setDriveFiles([]);
    setFirestoreDriveMedia([]);
    setFirestoreWalletPayments([]);
    setAdminUsers((prev) =>
      prev.filter(
        (u) =>
          keepAdminSet.has(u.uid) ||
          keepEmailSet.has(String(u.email || '').trim().toLowerCase()) ||
          u.isAdmin ||
          u.isPrimeAdmin ||
          u.role === 'admin'
      )
    );
    setPublicProfiles((prev) =>
      prev.filter(
        (p) =>
          keepAdminSet.has(p.uid) ||
          keepEmailSet.has(String(p.email || '').trim().toLowerCase()) ||
          p.isAdmin ||
          p.isPrimeAdmin ||
          p.role === 'admin'
      )
    );
    showToast(
      `Hyper Reset complete! Cleared ${res.deletedCounts.firebaseDocs} Firebase docs, ${res.deletedCounts.sheetRows} Sheet rows & ${res.deletedCounts.driveFiles} Drive files. Admins & settings preserved.`
    );
    void refreshAllData({ silent: true, force: true });
    return res;
  }, [isAdmin, uid, user?.email, mergedAdminUsers, showToast, refreshAllData]);

  // One-Time Worker "You're Hired!" Popup when an application is approved
  useEffect(() => {
    if (!uid || isAdmin || authModalOpen || introOpen) return;
    if (hiredPopupData) return;
    const acceptedApps = mergedApplications
      .filter((a) => a.workerId === uid && a.status === 'accepted')
      .sort((a, b) => Date.parse(b.updatedAt || b.createdAt || '') - Date.parse(a.updatedAt || a.createdAt || ''));
    if (acceptedApps.length === 0) return;

    const storageKey = `rm_seen_hired_popup_v1_${uid}`;
    let seenIds: string[] = [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) seenIds = parsed.map(String);
      }
    } catch {
      seenIds = [];
    }
    const seenSet = new Set(seenIds);
    const unseenApp = acceptedApps.find((a) => !seenSet.has(a.id));
    if (!unseenApp) return;

    const nextSeen = Array.from(new Set([unseenApp.id, ...seenIds])).slice(0, 100);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextSeen));
    } catch {
      // Non-fatal
    }
    const matchedJob = mergedJobs.find((j) => j.id === unseenApp.jobId);
    setHiredPopupData({ app: unseenApp, job: matchedJob });
  }, [uid, isAdmin, authModalOpen, introOpen, hiredPopupData, mergedApplications, mergedJobs]);

  // Delayed One-Time Employer "New Worker Request" Summary Popup (~2.2s after open)
  useEffect(() => {
    if (!uid || isAdmin || authModalOpen || introOpen) return;
    if (employerReqPopupData) return;
    const myJobIds = new Set(mergedJobs.filter((j) => j.employerId === uid).map((j) => j.id));
    if (myJobIds.size === 0) return;

    const pendingForMe = mergedApplications
      .filter((a) => a.status === 'pending' && (myJobIds.has(a.jobId) || a.employerId === uid))
      .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
    if (pendingForMe.length === 0) return;

    const storageKey = `rm_seen_emp_req_popup_v1_${uid}`;
    let seenIds: string[] = [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) seenIds = parsed.map(String);
      }
    } catch {
      seenIds = [];
    }
    const seenSet = new Set(seenIds);
    const unseenPending = pendingForMe.filter((a) => !seenSet.has(a.id));
    if (unseenPending.length === 0) return;

    const timer = window.setTimeout(() => {
      const nextSeen = Array.from(
        new Set([...unseenPending.map((a) => a.id), ...seenIds])
      ).slice(0, 200);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(nextSeen));
      } catch {
        // Non-fatal
      }
      const primaryJob = mergedJobs.find((j) => j.id === unseenPending[0]?.jobId);
      setEmployerReqPopupData({ apps: unseenPending, primaryJob });
    }, 2200);

    return () => window.clearTimeout(timer);
  }, [uid, isAdmin, authModalOpen, introOpen, employerReqPopupData, mergedJobs, mergedApplications]);

  const handleMarkCommissionPaid = useCallback(
    async (commissionId: string, payoutReference: string) => {
      let prevComm: ReferralCommissionRecord | null = null;
      setAdminReferralCommissions((prev) => {
        prevComm = prev.find((c) => c.id === commissionId) || null;
        return prev.map((c) =>
          c.id === commissionId
            ? { ...c, status: 'paid', payoutReference, paidAt: new Date().toISOString() }
            : c
        );
      });
      let comm: Awaited<ReturnType<typeof adminMarkCommissionUpiTransferred>>;
      try {
        comm = await adminMarkCommissionUpiTransferred({ commissionId, payoutReference });
      } catch (err) {
        if (prevComm) {
          const restore = prevComm;
          setAdminReferralCommissions((prev) =>
            prev.map((c) => (c.id === commissionId ? restore : c))
          );
        }
        throw err;
      }
      if (uid && comm?.referrerUid) {
        void dispatchServerPush({
          callerUid: uid,
          recipientUid: comm.referrerUid,
          category: 'payments',
          title: `UPI Commission Paid: ${formatINR(comm.commissionAmount)}`,
          message: `Transferred to your UPI ID (Ref: ${payoutReference}).`,
          url: '/?view=subscriptions',
          urgent: true,
        });
        void enqueueDeliveryPopup(
          buildWalletAdjustedPopup({
            recipientUid: comm.referrerUid,
            senderUid: uid,
            senderName: user?.displayName || 'Platform Admin',
            actionType: 'upi_payout',
            amount: Number(comm.commissionAmount) || 0,
            label: `Referral Commission Paid (${comm.referredName || 'Member'} · Ref: ${payoutReference})`,
          })
        );
      }
      void refreshAllData({ silent: true, force: true });
      showToast('Referral commission marked as transferred to member UPI.');
    },
    [uid, user?.displayName, refreshAllData, showToast]
  );

  const handlePaySubscriptionWithWallet = useCallback(
    async (payload: {
      plan: SubscriptionPlan;
      originalAmount: number;
      discountAmount: number;
      finalAmount: number;
      couponCodeUsed?: string;
      referralCodeUsed?: string;
    }) => {
      if (!uid) {
        openAuthModal({ initialTab: 'signin' });
        return;
      }
      const amt = Math.max(0, Math.round(Number(payload.finalAmount) * 100) / 100);
      if (walletMetrics.availableBalance < amt) {
        throw new Error('Insufficient wallet balance for this subscription plan.');
      }
      const refId = `WSUB-${Date.now().toString(36).toUpperCase()}`;
      const nowIso = new Date().toISOString();
      const payerName = getPublicDisplayName(myPublicProfile, user?.displayName || 'Member');
      const durationDays = Math.max(1, Math.round(Number(payload.plan.durationDays) || 30));
      const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();

      await recordFirestoreWalletPayment({
        payerUid: uid,
        payerName,
        recipientUid: 'platform_subscription',
        recipientName: 'Work Workers Subscription',
        purpose: 'subscription',
        amount: amt,
        status: 'completed',
        reference: refId,
        planId: payload.plan.id,
        planName: payload.plan.name,
        note: `Paid ${formatINR(amt)} from Wallet${payload.couponCodeUsed ? ` (Coupon ${payload.couponCodeUsed})` : ''}`,
      });

      const txEntry: Transaction = {
        id: `tx_wsub_${Date.now().toString(36)}`,
        fromUid: uid,
        toUid: 'platform_subscription',
        participantIds: [uid],
        type: 'subscription_payment',
        method: 'wallet',
        amount: amt,
        status: 'completed',
        reference: refId,
        label: `${payload.plan.name} paid via Wallet (Firebase)`,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setMyTransactions((prev) => [txEntry, ...prev]);

      const subPubPatch: Partial<PublicProfile> = {
        subscriptionStatus: 'active',
        subscriptionPlanId: payload.plan.id,
        subscriptionPlanName: payload.plan.name,
        subscriptionStartsAt: nowIso,
        subscriptionExpiresAt: expiresAt,
      };
      setMyPublicProfile((prev) => (prev ? { ...prev, ...subPubPatch } : prev));
      setPublicProfiles((prev) =>
        prev.map((p) => (p.uid === uid ? { ...p, ...subPubPatch } : p))
      );

      await enqueueSyncTask({
        kind: 'profile_update',
        label: `Activate ${payload.plan.name} (Wallet)`,
        uid,
        payload: { uid, pub: subPubPatch, priv: {} },
        attachments: [],
        initialStatus: isOnline ? 'queued' : 'paused_offline',
      });
      if (myPublicProfile && amt > 0) {
        void processProPlanInstantReferral({
          payerProfile: { ...myPublicProfile, ...subPubPatch },
          payerPrivate: myPrivateUser || undefined,
          planName: payload.plan.name,
          planAmount: amt,
          sourceRefId: refId,
          referralCodeUsed: payload.referralCodeUsed || myPrivateUser?.referredByCode,
          alreadySettledOnCoreServer: false,
          profiles: mergedPublicProfiles,
          privateUsers: myPrivateUser ? [...adminUsers, myPrivateUser] : adminUsers,
          existingLedger: instantReferralTransfers,
          rulesOverride: instantReferralRules,
          commerceConfig,
        })
          .then((refRes) => {
            if (refRes?.records?.length) {
              emitDeliveryPopupsForReferralRecords(refRes.records);
              if (refRes.settledCount > 0) void refreshInstantReferralsData();
            }
          })
          .catch(() => {});
      }

      if (isOnline) void processSyncQueueRef.current?.();
      showToast(`${payload.plan.name} activated using Wallet (${formatINR(amt)})!`);
    },
    [
      uid,
      walletMetrics.availableBalance,
      myPublicProfile,
      myPrivateUser,
      user?.displayName,
      mergedPublicProfiles,
      adminUsers,
      instantReferralTransfers,
      instantReferralRules,
      commerceConfig,
      emitDeliveryPopupsForReferralRecords,
      refreshInstantReferralsData,
      isOnline,
      showToast,
    ]
  );

  const handleDeleteUserKyc = useCallback(
    async (targetUid: string) => {
      let prevAdminUser: PrivateUser | null = null;
      let prevPub: PublicProfile | null = null;
      setAdminUsers((prev) => {
        prevAdminUser = prev.find((u) => u.uid === targetUid) || null;
        return prev.map((u) =>
          u.uid === targetUid
            ? {
                ...u,
                idType: 'none',
                idLastFour: '',
                aadhaarMasked: '',
                aadhaarFrontFileId: '',
                aadhaarFrontUrl: '',
                aadhaarBackFileId: '',
                aadhaarBackUrl: '',
                verificationStatus: 'unverified',
                aadhaarLocked: false,
                verificationNote: 'KYC details & images cleared by Admin.',
              }
            : u
        );
      });
      setPublicProfiles((prev) => {
        prevPub = prev.find((p) => p.uid === targetUid) || null;
        return prev.map((p) => (p.uid === targetUid ? { ...p, verificationStatus: 'unverified' } : p));
      });
      const targetUser = mergedAdminUsers.find((u) => u.uid === targetUid);
      const driveIdsToDelete = [
        targetUser?.aadhaarFrontFileId,
        targetUser?.aadhaarBackFileId,
      ].filter((id): id is string => Boolean(id && !id.startsWith('local-')));
      const fbDeleted = await adminDeleteUserKycInFirestore(targetUid);
      for (const fid of driveIdsToDelete) {
        void deleteDriveMediaRecordFromFirestore(fid);
        void deleteDriveFileViaScript(fid).catch(() => {});
      }
      try {
        await adminDeleteUserKyc(targetUid);
      } catch (err) {
        if (!fbDeleted) {
          if (prevAdminUser) {
            const restore = prevAdminUser;
            setAdminUsers((prev) => prev.map((u) => (u.uid === targetUid ? restore : u)));
          }
          if (prevPub) {
            const restore = prevPub;
            setPublicProfiles((prev) => prev.map((p) => (p.uid === targetUid ? restore : p)));
          }
          throw err;
        }
      }
      void refreshAllData({ silent: true, force: true });
      showToast('Member KYC details & Drive images deleted.');
    },
    [mergedAdminUsers, refreshAllData, showToast]
  );

  const handleDeletePaymentRequest = useCallback(
    async (requestId: string) => {
      let prevAdminReq: PaymentVerificationRequest | null = null;
      let prevUserReq: PaymentVerificationRequest | null = null;
      setAdminPaymentRequests((prev) => {
        prevAdminReq = prev.find((r) => r.id === requestId) || null;
        return prev.filter((r) => r.id !== requestId);
      });
      setPaymentRequests((prev) => {
        prevUserReq = prev.find((r) => r.id === requestId) || null;
        return prev.filter((r) => r.id !== requestId);
      });
      const fbDeleted = await deleteFirestorePaymentRequest(requestId);
      try {
        await adminDeletePaymentRequest(requestId);
      } catch (err) {
        if (!fbDeleted) {
          if (prevAdminReq) {
            const restore = prevAdminReq;
            setAdminPaymentRequests((prev) => [restore, ...prev]);
          }
          if (prevUserReq) {
            const restore = prevUserReq;
            setPaymentRequests((prev) => [restore, ...prev]);
          }
          throw err;
        }
      }
      void refreshAllData({ silent: true, force: true });
      showToast('Payment request & Drive receipt deleted.');
    },
    [refreshAllData, showToast]
  );

  const handleDeleteReferralCommission = useCallback(
    async (commissionId: string) => {
      let prevAdminComm: ReferralCommissionRecord | null = null;
      let prevUserComm: ReferralCommissionRecord | null = null;
      setAdminReferralCommissions((prev) => {
        prevAdminComm = prev.find((c) => c.id === commissionId) || null;
        return prev.filter((c) => c.id !== commissionId);
      });
      setReferralCommissions((prev) => {
        prevUserComm = prev.find((c) => c.id === commissionId) || null;
        return prev.filter((c) => c.id !== commissionId);
      });
      try {
        await adminDeleteReferralCommission(commissionId);
      } catch (err) {
        if (prevAdminComm) {
          const restore = prevAdminComm;
          setAdminReferralCommissions((prev) => [restore, ...prev]);
        }
        if (prevUserComm) {
          const restore = prevUserComm;
          setReferralCommissions((prev) => [restore, ...prev]);
        }
        throw err;
      }
      void refreshAllData({ silent: true, force: true });
      showToast('Referral commission record deleted.');
    },
    [refreshAllData, showToast]
  );

  // Employer Pinned / Starred Priority Workers
  const pinnedWorkerIds = useMemo(() => {
    const set = new Set<string>();
    if (!uid) return set;
    for (const id of loadLocalPinnedWorkerIds(uid)) {
      set.add(id);
    }
    for (const c of connections) {
      if (c.followerUid === uid && c.isPinned) {
        set.add(c.targetUid);
      }
    }
    return set;
  }, [uid, connections, pinnedVersion]);

  const handleTogglePinWorker = useCallback(
    async (target: { uid: string; displayName: string; role?: UserRole }) => {
      if (!uid) {
        setAuthModalOpen(true);
        return;
      }
      try {
        const nextPinned = await togglePinWorker({
          followerUid: uid,
          targetUid: target.uid,
          targetName: target.displayName,
          targetRole: normalizeAccountRole(target.role),
        });
        setPinnedVersion((v) => v + 1);
        void refreshAllData({ silent: true, force: true });
        showToast(
          nextPinned
            ? `★ Pinned ${target.displayName} to your top priority workers.`
            : `Removed ${target.displayName} from pinned priority.`
        );
      } catch (err) {
        showErrorDialog('Could Not Update Pin', err);
      }
    },
    [uid, refreshAllData, showToast, showErrorDialog]
  );

  // Aadhaar KYC Upload (<= 50 KB), Save Draft, and Delete (locked after Admin approval)
  const handleUploadAadhaarPhoto = useCallback(
    async (
      side: 'front' | 'back',
      file: File
    ): Promise<{ fileId: string; url: string; sizeBytes: number } | null> => {
      if (!uid) {
        setAuthModalOpen(true);
        return null;
      }
      if (myPrivateUser?.verificationStatus === 'verified' || myPrivateUser?.aadhaarLocked) {
        showToast('Aadhaar KYC is locked after Admin verification and cannot be modified.');
        return null;
      }
      try {
        const compressed = await compressImageToMaxKb(file);
        let fileId = `local-aadhaar-${side}-${Date.now()}`;
        let url = compressed.dataUrl;

        if (isLiveAppsScriptSession()) {
          const renamed = new File(
            [compressed.file],
            `aadhaar_${side}_${uid.slice(-6)}.jpg`,
            { type: 'image/jpeg' }
          );
          const uploaded = await uploadDriveFileViaScript({
            file: renamed,
            category: 'kyc_document',
            folderName: DRIVE_CATEGORY_FOLDERS.kyc_document,
          });
          fileId = uploaded.id;
          url = uploaded.thumbnailLink || getDriveImageSrc(uploaded.id);
        }

        const draftPatch =
          side === 'front'
            ? { aadhaarFrontFileId: fileId, aadhaarFrontUrl: url }
            : { aadhaarBackFileId: fileId, aadhaarBackUrl: url };
        await updateAadhaarKycDraft({ uid, ...draftPatch });
        if (getCurrentFirebaseUser()) {
          await syncUserToFirestore({
            uid,
            email: user?.email || myPrivateUser?.email || '',
            displayName: myPublicProfile?.displayName || user?.displayName || 'Member',
            publicProfile: myPublicProfile || {},
            privateUser: { ...(myPrivateUser || {}), ...draftPatch },
          }).catch(() => {});
        }
        await refreshAllData({ silent: true, force: true });
        showToast(
          `Aadhaar ${side === 'front' ? 'Front' : 'Back'} photo saved (${Math.max(
            1,
            Math.round(compressed.compressedBytes / 1024)
          )} KB).`
        );
        return { fileId, url, sizeBytes: compressed.compressedBytes };
      } catch (err) {
        showErrorDialog('Aadhaar Photo Upload Failed', err);
        return null;
      }
    },
    [uid, user, myPublicProfile, myPrivateUser, refreshAllData, showToast, showErrorDialog]
  );

  const handleSaveAadhaarDraft = useCallback(
    async (data: {
      idLastFour: string;
      aadhaarMasked: string;
      aadhaarFrontFileId?: string;
      aadhaarFrontUrl?: string;
      aadhaarBackFileId?: string;
      aadhaarBackUrl?: string;
      businessRegNote?: string;
    }) => {
      if (!uid) return;
      try {
        await updateAadhaarKycDraft({ uid, ...data });
        if (getCurrentFirebaseUser()) {
          await syncUserToFirestore({
            uid,
            email: user?.email || myPrivateUser?.email || '',
            displayName: myPublicProfile?.displayName || user?.displayName || 'Member',
            publicProfile: myPublicProfile || {},
            privateUser: { ...(myPrivateUser || {}), ...data },
          }).catch(() => {});
        }
        await refreshAllData({ silent: true, force: true });
        showToast('Aadhaar KYC draft saved. You can still edit or delete until Admin approves.');
      } catch (err) {
        showErrorDialog('Could Not Save Aadhaar KYC', err);
        throw err;
      }
    },
    [uid, user, myPublicProfile, myPrivateUser, refreshAllData, showToast, showErrorDialog]
  );

  const handleDeleteAadhaarData = useCallback(
    async (target: 'front' | 'back' | 'all') => {
      if (!uid) return;
      try {
        const removeIds: string[] = [];
        if ((target === 'front' || target === 'all') && myPrivateUser?.aadhaarFrontFileId) {
          removeIds.push(myPrivateUser.aadhaarFrontFileId);
        }
        if ((target === 'back' || target === 'all') && myPrivateUser?.aadhaarBackFileId) {
          removeIds.push(myPrivateUser.aadhaarBackFileId);
        }
        for (const fid of removeIds) {
          if (!fid.startsWith('local-')) {
            void deleteDriveMediaRecordFromFirestore(fid);
          }
        }
        await deleteAadhaarKycData({ uid, target });
        const clearedPatch: Partial<PrivateUser> = {
          ...(target === 'front' || target === 'all'
            ? { aadhaarFrontFileId: '', aadhaarFrontUrl: '' }
            : {}),
          ...(target === 'back' || target === 'all'
            ? { aadhaarBackFileId: '', aadhaarBackUrl: '' }
            : {}),
          ...(target === 'all'
            ? { idType: 'none', idLastFour: '', aadhaarMasked: '', verificationStatus: 'unverified' }
            : {}),
        };
        if (getCurrentFirebaseUser()) {
          await syncUserToFirestore({
            uid,
            email: user?.email || myPrivateUser?.email || '',
            displayName: myPublicProfile?.displayName || user?.displayName || 'Member',
            publicProfile: {
              ...(myPublicProfile || {}),
              ...(target === 'all' ? { verificationStatus: 'unverified' } : {}),
            },
            privateUser: {
              ...(myPrivateUser || {}),
              ...clearedPatch,
            },
          }).catch(() => {});
        }
        await refreshAllData({ silent: true, force: true });
        showToast(
          target === 'all'
            ? 'All Aadhaar KYC details and photos deleted.'
            : `Aadhaar ${target === 'front' ? 'Front' : 'Back'} photo deleted.`
        );
      } catch (err) {
        showErrorDialog('Could Not Delete Aadhaar Data', err);
        throw err;
      }
    },
    [uid, user, myPublicProfile, myPrivateUser, refreshAllData, showToast, showErrorDialog]
  );

  const handleBulkSyncUsersToDriveAndSheet = useCallback(async () => {
    const profileMap = new Map<string, PublicProfile>();
    for (const p of mergedPublicProfiles) {
      if (p?.uid) profileMap.set(p.uid, p);
    }
    const payloadUsers = mergedAdminUsers
      .map((u) => {
        const prof = profileMap.get(u.uid);
        const resolvedEmail = (u.email || prof?.email || (u.uid === uid ? user?.email : '') || '')
          .trim()
          .toLowerCase();
        if (!u.uid || !resolvedEmail) return null;
        return {
          uid: u.uid,
          email: resolvedEmail,
          displayName: prof?.displayName || resolvedEmail.split('@')[0] || 'Member',
          role: u.role,
          networkIdentity: u.networkIdentity || prof?.networkIdentity || 'worker',
          phone: u.phone || '',
          city: prof?.city || '',
          fullAddress: u.fullAddress || '',
          upiId: u.upiId || '',
          idType: u.idType || 'none',
          idLastFour: u.idLastFour || '',
          aadhaarMasked: u.aadhaarMasked || '',
          aadhaarFrontFileId: u.aadhaarFrontFileId || '',
          aadhaarFrontUrl: u.aadhaarFrontUrl || '',
          aadhaarBackFileId: u.aadhaarBackFileId || '',
          aadhaarBackUrl: u.aadhaarBackUrl || '',
          kycDocuments: u.kycDocuments || [],
          businessRegNote: u.businessRegNote || '',
          verificationNote: u.verificationNote || '',
          verificationStatus: u.verificationStatus || prof?.verificationStatus || 'unverified',
          accountStatus: u.accountStatus || prof?.accountStatus || 'active',
          avatarUrl: prof?.avatarUrl || '',
          pinHash: u.pinHash || '',
          pinSalt: u.pinSalt || '',
          hasPin: Boolean(u.hasPin),
          pinSetAt: u.pinSetAt || '',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const res = await bulkSyncUsersToDriveAndSheet(payloadUsers);
    await refreshAllData({ silent: true, force: true });
    showToast(
      `Synced ${res.syncedCount} user(s) to Sheet (${res.createdCount} created, ${res.updatedCount} updated) & ${res.folderCount} Drive media folders.`
    );
    return res;
  }, [mergedAdminUsers, mergedPublicProfiles, uid, user?.email, refreshAllData, showToast]);

  const executeSingleQueuedTask = useCallback(
    async (task: QueuedSyncTask) => {
      const taskUid = task.uid || uidRef.current;
      if (!taskUid) {
        throw new Error('Sign in required to sync this saved task.');
      }
      const p = task.payload as Record<string, unknown>;

      if (
        task.kind === 'profile_update' ||
        task.kind === 'profile_avatar' ||
        task.kind === 'profile_gallery' ||
        task.kind === 'qualifications_save'
      ) {
        const pub = { ...((p.pub as Record<string, unknown>) || {}) };
        const priv = { ...((p.priv as Record<string, unknown>) || {}) };
        const avatarAtt = task.attachments.find((att) => att.key === 'avatar');
        if (avatarAtt) {
          const avatarFile = attachmentToFile(avatarAtt);
          const compactAvatar = await compressImageToMaxKb(avatarFile, {
            maxBytes: 31 * 1024,
            initialMaxDim: 512,
          });
          pub.avatarUrl = compactAvatar.dataUrl;
          if (appsScriptUrl) {
            try {
              const uploaded = await uploadDriveFileViaScript({
                file: avatarFile,
                category: 'profile_photo',
                setAsAvatar: false,
              });
              setDriveFiles((prev) => [uploaded, ...prev]);
            } catch {
              // Non-fatal Drive backup
            }
          }
        }
        const hasAppsScriptSession = isLiveAppsScriptSession();
        const fbUser = getCurrentFirebaseUser();
        if (hasAppsScriptSession && Array.isArray(pub.profilePhotos)) {
          const nextGallery: ProfileGalleryPhoto[] = [];
          for (let i = 0; i < (pub.profilePhotos as ProfileGalleryPhoto[]).length; i += 1) {
            const photo = (pub.profilePhotos as ProfileGalleryPhoto[])[i];
            if (photo?.url && photo.url.startsWith('data:image/')) {
              const file = dataUrlToJpegFile(photo.url, `gallery_${photo.id || i}.jpg`);
              if (file) {
                try {
                  const uploaded = await uploadDriveFileViaScript({
                    file,
                    category: 'shop_photo',
                    setAsAvatar: false,
                  });
                  setDriveFiles((prev) => [uploaded, ...prev]);
                  nextGallery.push({
                    ...photo,
                    driveFileId: uploaded.id,
                    url: uploaded.thumbnailLink || getDriveImageSrc(uploaded.id),
                  });
                  continue;
                } catch {
                  // Non-fatal Drive gallery fallback
                }
              }
            }
            nextGallery.push(photo);
          }
          pub.profilePhotos = nextGallery;
        }
        if (hasAppsScriptSession && Array.isArray(pub.qualifications)) {
          const nextQuals: QualificationRecord[] = [];
          for (let i = 0; i < (pub.qualifications as QualificationRecord[]).length; i += 1) {
            const q = (pub.qualifications as QualificationRecord[])[i];
            if (q?.marksheetUrl && q.marksheetUrl.startsWith('data:image/')) {
              const file = dataUrlToJpegFile(q.marksheetUrl, `marksheet_${q.id || i}.jpg`);
              if (file) {
                try {
                  const uploaded = await uploadDriveFileViaScript({
                    file,
                    category: 'work_proof',
                    setAsAvatar: false,
                  });
                  setDriveFiles((prev) => [uploaded, ...prev]);
                  nextQuals.push({
                    ...q,
                    marksheetFileId: uploaded.id,
                    marksheetUrl: uploaded.thumbnailLink || getDriveImageSrc(uploaded.id),
                  });
                  continue;
                } catch {
                  // Non-fatal Drive marksheet fallback
                }
              }
            }
            nextQuals.push(q);
          }
          pub.qualifications = nextQuals;
        }

        let fbProfileSaved = false;
        if (isFirebaseConfigured() && fbUser && fbUser.uid === taskUid) {
          fbProfileSaved = await syncUserToFirestore({
            uid: taskUid,
            email: (priv.email as string) || myPrivateUser?.email || fbUser.email || '',
            displayName: (pub.displayName as string) || myPublicProfile?.displayName || fbUser.displayName || 'Member',
            photoURL: (pub.avatarUrl as string) || myPublicProfile?.avatarUrl || fbUser.photoURL || undefined,
            publicProfile: {
              ...(myPublicProfile || {}),
              ...(pub as Partial<PublicProfile>),
            },
            privateUser: {
              ...(myPrivateUser || {}),
              ...(priv as Partial<PrivateUser>),
            },
          });
        }

        let scriptProfileSaved = false;
        if (hasAppsScriptSession || !fbProfileSaved) {
          try {
            await updateUserProfile(taskUid, pub as never, priv as never);
            scriptProfileSaved = true;
          } catch (err) {
            if (!fbProfileSaved) throw err;
          }
        }
        if (!fbProfileSaved && !scriptProfileSaved) {
          throw new Error('Could not save profile changes. Please try again.');
        }
        return;
      }

      if (task.kind === 'payment_request') {
        const payData = { ...(p as unknown as Parameters<typeof submitPaymentVerificationRequest>[0]), uid: taskUid };
        if (isLiveAppsScriptSession() && typeof payData.receiptImageUrl === 'string' && payData.receiptImageUrl.startsWith('data:image/')) {
          const receiptFile = dataUrlToJpegFile(payData.receiptImageUrl, `upi_receipt_${Date.now()}.jpg`);
          if (receiptFile) {
            try {
              const uploaded = await uploadDriveFileViaScript({
                file: receiptFile,
                category: 'work_proof',
                setAsAvatar: false,
              });
              setDriveFiles((prev) => [uploaded, ...prev]);
              payData.receiptImageUrl = uploaded.thumbnailLink || getDriveImageSrc(uploaded.id);
            } catch {
              // Keep compact dataUrl fallback if Drive upload fails
            }
          }
        }
        const savedReq = await submitPaymentVerificationRequest(payData);
        await createFirestorePaymentRequest(savedReq);
        return;
      }

      if (task.kind === 'kyc_submit') {
        const payloadData: Record<string, unknown> = { ...p, uid: taskUid };
        const frontAtt = task.attachments.find((att) => att.key === 'kyc_front');
        const backAtt = task.attachments.find((att) => att.key === 'kyc_back');
        const hasLiveScript = isLiveAppsScriptSession();
        if (frontAtt && hasLiveScript) {
          try {
            const uploaded = await uploadDriveFileViaScript({
              file: attachmentToFile(frontAtt),
              category: 'kyc_document',
              folderName: DRIVE_CATEGORY_FOLDERS.kyc_document,
            });
            payloadData.aadhaarFrontFileId = uploaded.id;
            payloadData.aadhaarFrontUrl = uploaded.thumbnailLink || getDriveImageSrc(uploaded.id);
            setDriveFiles((prev) => [uploaded, ...prev.filter((f) => f.id !== uploaded.id)]);
          } catch (driveErr) {
            console.warn('[KYC Front Drive Upload] Keeping compressed backup for Firebase/Sheet:', driveErr);
          }
        }
        if (backAtt && hasLiveScript) {
          try {
            const uploaded = await uploadDriveFileViaScript({
              file: attachmentToFile(backAtt),
              category: 'kyc_document',
              folderName: DRIVE_CATEGORY_FOLDERS.kyc_document,
            });
            payloadData.aadhaarBackFileId = uploaded.id;
            payloadData.aadhaarBackUrl = uploaded.thumbnailLink || getDriveImageSrc(uploaded.id);
            setDriveFiles((prev) => [uploaded, ...prev.filter((f) => f.id !== uploaded.id)]);
          } catch (driveErr) {
            console.warn('[KYC Back Drive Upload] Keeping compressed backup for Firebase/Sheet:', driveErr);
          }
        }
        if (Array.isArray(payloadData.kycDocuments) && payloadData.kycDocuments.length > 0) {
          const docs = [...(payloadData.kycDocuments as KycDocumentItem[])];
          docs[0] = {
            ...docs[0],
            frontFileId: (payloadData.aadhaarFrontFileId as string | undefined) || docs[0].frontFileId,
            frontUrl: (payloadData.aadhaarFrontUrl as string | undefined) || docs[0].frontUrl,
            backFileId: (payloadData.aadhaarBackFileId as string | undefined) || docs[0].backFileId,
            backUrl: (payloadData.aadhaarBackUrl as string | undefined) || docs[0].backUrl,
          };
          payloadData.kycDocuments = docs;
        }
        const fbUser = getCurrentFirebaseUser();
        let fbKycSaved = false;
        if (fbUser) {
          fbKycSaved = await syncUserToFirestore({
            uid: taskUid,
            email: fbUser.email || myPrivateUser?.email || '',
            displayName: myPublicProfile?.displayName || fbUser.displayName || 'Member',
            publicProfile: {
              ...(myPublicProfile || {}),
              verificationStatus: 'pending',
            },
            privateUser: {
              ...(myPrivateUser || {}),
              idType: payloadData.idType as IdDocType | undefined,
              idLastFour: payloadData.idLastFour as string | undefined,
              aadhaarMasked: (payloadData.aadhaarMasked as string | undefined) ?? myPrivateUser?.aadhaarMasked,
              aadhaarFrontFileId:
                (payloadData.aadhaarFrontFileId as string | undefined) ?? myPrivateUser?.aadhaarFrontFileId,
              aadhaarFrontUrl:
                (payloadData.aadhaarFrontUrl as string | undefined) ?? myPrivateUser?.aadhaarFrontUrl,
              aadhaarBackFileId:
                (payloadData.aadhaarBackFileId as string | undefined) ?? myPrivateUser?.aadhaarBackFileId,
              aadhaarBackUrl:
                (payloadData.aadhaarBackUrl as string | undefined) ?? myPrivateUser?.aadhaarBackUrl,
              kycDocuments:
                (payloadData.kycDocuments as KycDocumentItem[] | undefined) ?? myPrivateUser?.kycDocuments,
              businessRegNote:
                (payloadData.businessRegNote as string | undefined) ?? myPrivateUser?.businessRegNote,
              verificationStatus: 'pending',
            },
          });
        }
        if (hasLiveScript || !fbKycSaved) {
          try {
            await submitVerificationRequest(payloadData as never);
          } catch (sheetErr) {
            if (!fbKycSaved) throw sheetErr;
            console.warn('[KYC Sheet Mirror] Saved to Firebase; Sheet mirror deferred:', sheetErr);
          }
        }
        return;
      }

      if (task.kind === 'kyc_docs_save') {
        const docs = Array.isArray(p.docs) ? [...(p.docs as KycDocumentItem[])] : [];
        const opts = (p.opts as {
          businessRegNote?: string;
          markPending?: boolean;
          targetDocId?: string;
        }) || {};
        const frontAtt = task.attachments.find((att) => att.key === 'opt_front');
        const backAtt = task.attachments.find((att) => att.key === 'opt_back');
        const hasLiveScript = isLiveAppsScriptSession();
        let uploadedFrontId: string | undefined;
        let uploadedFrontUrl: string | undefined;
        let uploadedBackId: string | undefined;
        let uploadedBackUrl: string | undefined;
        if (frontAtt && hasLiveScript) {
          try {
            const uploaded = await uploadDriveFileViaScript({
              file: attachmentToFile(frontAtt),
              category: 'kyc_document',
              folderName: DRIVE_CATEGORY_FOLDERS.kyc_document,
            });
            uploadedFrontId = uploaded.id;
            uploadedFrontUrl = uploaded.thumbnailLink || getDriveImageSrc(uploaded.id);
            setDriveFiles((prev) => [uploaded, ...prev.filter((f) => f.id !== uploaded.id)]);
          } catch (driveErr) {
            console.warn('[KYC Optional Front Drive] Keeping backup:', driveErr);
          }
        }
        if (backAtt && hasLiveScript) {
          try {
            const uploaded = await uploadDriveFileViaScript({
              file: attachmentToFile(backAtt),
              category: 'kyc_document',
              folderName: DRIVE_CATEGORY_FOLDERS.kyc_document,
            });
            uploadedBackId = uploaded.id;
            uploadedBackUrl = uploaded.thumbnailLink || getDriveImageSrc(uploaded.id);
            setDriveFiles((prev) => [uploaded, ...prev.filter((f) => f.id !== uploaded.id)]);
          } catch (driveErr) {
            console.warn('[KYC Optional Back Drive] Keeping backup:', driveErr);
          }
        }
        const nextDocs = docs.map((doc) =>
          opts.targetDocId && doc.id === opts.targetDocId
            ? {
                ...doc,
                frontFileId: uploadedFrontId || doc.frontFileId,
                frontUrl: uploadedFrontUrl || doc.frontUrl,
                backFileId: uploadedBackId || doc.backFileId,
                backUrl: uploadedBackUrl || doc.backUrl,
              }
            : doc
        );
        const nextVerifStatus =
          nextDocs.length === 0 ? 'unverified' : opts.markPending ? 'pending' : undefined;
        const fbUser = getCurrentFirebaseUser();
        let fbDocsSaved = false;
        if (fbUser) {
          fbDocsSaved = await syncUserToFirestore({
            uid: taskUid,
            email: fbUser.email || myPrivateUser?.email || '',
            displayName: myPublicProfile?.displayName || fbUser.displayName || 'Member',
            publicProfile: {
              ...(myPublicProfile || {}),
              ...(nextVerifStatus ? { verificationStatus: nextVerifStatus } : {}),
            },
            privateUser: {
              ...(myPrivateUser || {}),
              kycDocuments: nextDocs,
              ...(opts.businessRegNote !== undefined ? { businessRegNote: opts.businessRegNote } : {}),
              ...(nextVerifStatus ? { verificationStatus: nextVerifStatus } : {}),
            },
          });
        }
        if (hasLiveScript || !fbDocsSaved) {
          try {
            await saveKycDocuments({
              uid: taskUid,
              kycDocuments: nextDocs,
              businessRegNote: opts.businessRegNote,
              verificationStatus: nextVerifStatus,
            });
          } catch (sheetErr) {
            if (!fbDocsSaved) throw sheetErr;
            console.warn('[KYC Docs Sheet Mirror] Saved to Firebase; Sheet deferred:', sheetErr);
          }
        }
        return;
      }

      if (task.kind === 'job_post' || task.kind === 'job_update') {
        const hasAppsScriptSession = isLiveAppsScriptSession();
        const fbUser = getCurrentFirebaseUser();
        const effectiveUid = fbUser?.uid || taskUid;
        const jobData = { ...((p.jobData as Record<string, unknown>) || {}) };
        const existingPhotos = Array.isArray(jobData.workPhotos)
          ? ([...jobData.workPhotos] as JobWorkPhoto[])
          : [];
        if (hasAppsScriptSession && existingPhotos.length > 0) {
          for (let i = 0; i < existingPhotos.length; i += 1) {
            const photo = existingPhotos[i];
            if (photo.driveFileId && !photo.url.startsWith('data:image/')) continue;
            // Reuse in-flight/completed eager Drive pre-upload first to avoid double uploads
            const eagerRes = await awaitEagerUploadIfInFlight(photo.id, 6000);
            if (eagerRes) {
              setDriveFiles((prev) => [eagerRes.driveFile, ...prev]);
              existingPhotos[i] = {
                ...photo,
                id: eagerRes.driveFileId,
                driveFileId: eagerRes.driveFileId,
                url: eagerRes.url,
              };
              continue;
            }
            const att = task.attachments.find((a) => a.key === `work_photo_${photo.id}`);
            if (!att) continue;
            try {
              const uploaded = await uploadDriveFileViaScript({
                file: attachmentToFile(att),
                category: 'shop_photo',
              });
              setDriveFiles((prev) => [uploaded, ...prev]);
              existingPhotos[i] = {
                ...photo,
                id: uploaded.id,
                driveFileId: uploaded.id,
                url: uploaded.thumbnailLink || getDriveImageSrc(uploaded.id),
              };
            } catch (uploadErr) {
              console.warn('[Job Photo Drive Upload] Skipping non-fatal error:', uploadErr);
            }
          }
          jobData.workPhotos = existingPhotos;
        }
        if (task.kind === 'job_post') {
          const targetJobId =
            typeof p.clientJobId === 'string' && p.clientJobId.trim()
              ? p.clientJobId.trim()
              : `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

          // Firestore-first so the canonical job ID is immediately live with zero duplicates
          let fbSaved = false;
          if (isFirebaseConfigured() && fbUser) {
            fbSaved = await syncJobToFirestore(targetJobId, {
              ...(jobData as Partial<Job>),
              employerId: fbUser.uid,
              employerName: (p.employerName as string) || 'Employer',
              employerVerified: Boolean(p.employerVerified),
            });
          }

          let scriptSaved = false;
          if (hasAppsScriptSession || !fbSaved) {
            try {
              await createJobPosting({
                ...jobData,
                employerId: effectiveUid,
                employerName: (p.employerName as string) || 'Employer',
                employerVerified: Boolean(p.employerVerified),
              } as Parameters<typeof createJobPosting>[0]);
              scriptSaved = true;
            } catch (scriptErr) {
              if (!fbSaved) throw scriptErr;
              console.warn('[Apps Script Job Post] Saved in Firestore; Sheet sync deferred:', scriptErr);
            }
          }

          if (!fbSaved && !scriptSaved) {
            throw new Error('Unable to save job posting right now. Please try again.');
          }

          void broadcastNearbyJobPush({
            callerUid: effectiveUid,
            jobId: targetJobId,
            title: String(jobData.title || ''),
            shopName: String(jobData.shopName || ''),
            wageLabel: formatJobWage({
              payAmount: Number(jobData.payAmount) || 0,
              payUnit: (jobData.payUnit as Job['payUnit']) || 'daily',
              wage_range: jobData.wage_range as Job['wage_range'],
            }).full,
            city: String(jobData.city || ''),
            lat: Number(jobData.lat) || 0,
            lng: Number(jobData.lng) || 0,
          });
        } else {
          const targetJobId = String(p.jobId || '');
          let fbSaved = false;
          if (isFirebaseConfigured() && fbUser) {
            fbSaved = await syncJobToFirestore(targetJobId, {
              ...(jobData as Partial<Job>),
              employerId: fbUser.uid,
            });
          }

          let scriptSaved = false;
          if (hasAppsScriptSession || !fbSaved) {
            try {
              await updateJobPosting(
                targetJobId,
                jobData as Parameters<typeof updateJobPosting>[1]
              );
              scriptSaved = true;
            } catch (scriptErr) {
              if (!fbSaved) throw scriptErr;
              console.warn('[Apps Script Job Update] Saved in Firestore; Sheet sync deferred:', scriptErr);
            }
          }

          if (!fbSaved && !scriptSaved) {
            throw new Error('Unable to update job posting right now. Please try again.');
          }
        }
        return;
      }

      if (task.kind === 'job_apply') {
        const applyParams = p as unknown as Parameters<typeof applyToJob>[0] & {
          isReapply?: boolean;
          alreadySavedInFirestore?: boolean;
        };
        let savedAppId: string | undefined;
        if (!applyParams.alreadySavedInFirestore) {
          // Save Job Applications in Firebase Firestore (not Apps Script)
          const fbApp = await createFirestoreApplication({
            jobId: applyParams.job?.id || '',
            jobTitle: applyParams.job?.title || '',
            employerId: applyParams.job?.employerId || '',
            workerId: applyParams.workerId || taskUid,
            workerName: applyParams.workerName || 'Worker',
            workerVerified: Boolean(applyParams.workerVerified),
            workerPhone: applyParams.workerPhone,
            note: applyParams.note || '',
            eta: applyParams.eta || '',
            otpVerified: true,
            isReapply: Boolean(applyParams.isReapply),
          });
          savedAppId = fbApp?.id;
          if (!fbApp) {
            // Graceful fallback only if Firebase isn't ready
            await applyToJob(applyParams);
          }
        }
        if (applyParams.job?.employerId) {
          void sendFirebaseNotification({
            userId: applyParams.job.employerId,
            senderUid: taskUid,
            senderName: applyParams.workerName,
            type: 'job_applied',
            title: `New Applicant: ${applyParams.workerName}`,
            message: `Applied for "${applyParams.job.title}" (ETA: ${applyParams.eta}). Tap to review & approve.`,
            read: false,
            jobId: applyParams.job.id,
            jobTitle: applyParams.job.title,
            targetView: 'my_work',
          });
          void dispatchServerPush({
            callerUid: taskUid,
            recipientUid: applyParams.job.employerId,
            category: 'jobs',
            title: `New Applicant: ${applyParams.workerName}`,
            message: `Applied for "${applyParams.job.title}" (ETA: ${applyParams.eta}). Tap to review & approve.`,
            url: `/?view=my_work&workTab=hiring&job=${encodeURIComponent(applyParams.job.id)}`,
            jobId: applyParams.job.id,
            urgent: true,
          });
          void notifyJobApplicationReceivedEmail({
            employerUid: applyParams.job.employerId,
            employerName: applyParams.job.employerName,
            workerName: applyParams.workerName || 'Worker',
            workerPhone: applyParams.workerPhone,
            jobId: applyParams.job.id,
            jobTitle: applyParams.job.title,
            shopName: applyParams.job.shopName,
            eta: applyParams.eta,
            note: applyParams.note,
            applicationId: savedAppId,
          });
        }
        return;
      }

      if (task.kind === 'review_submit') {
        const revParams = p as unknown as Parameters<typeof submitReview>[0];
        // Save Reviews in Firebase Firestore (not Apps Script)
        const fbRev = await createFirestoreReview({
          jobId: revParams.jobId,
          jobTitle: revParams.jobTitle,
          reviewerId: revParams.reviewerId || taskUid,
          reviewerName: revParams.reviewerName || 'Member',
          targetUid: revParams.targetUid,
          targetName: revParams.targetName || 'Member',
          rating: revParams.rating,
          tags: revParams.tags || [],
          comment: revParams.comment,
        });
        if (!fbRev) {
          await submitReview(revParams);
        }
        return;
      }

      if (task.kind === 'wallet_transaction') {
        const walletParams = p as unknown as Parameters<typeof recordWalletTransaction>[0];
        const wTx: Transaction = {
          id: `tx_w_${task.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(-16) || Date.now().toString(36)}`,
          fromUid: walletParams.type === 'deposit' ? 'external' : walletParams.uid,
          toUid: walletParams.type === 'deposit' ? walletParams.uid : 'external_upi',
          participantIds: [walletParams.uid],
          type: walletParams.type,
          method: walletParams.method,
          amount: Math.max(1, Math.min(500000, Math.round(Number(walletParams.amount) || 0))),
          status: 'completed',
          reference: walletParams.reference,
          label: walletParams.label,
          createdAt: new Date().toISOString(),
        };
        const fbSaved = await createFirestoreTransaction(wTx);
        try {
          await recordWalletTransaction(walletParams);
        } catch (err) {
          if (!fbSaved || isSessionExpiredError(err)) throw err;
          if (!isTransientTokenVerifyError(err)) throw err;
        }
        void notifyWalletTransactionEmail({
          tx: wTx,
          knownEmails:
            walletParams.uid === uidRef.current && user?.email
              ? { [walletParams.uid]: user.email }
              : undefined,
          knownNames:
            walletParams.uid === uidRef.current && (myPublicProfile?.displayName || user?.displayName)
              ? { [walletParams.uid]: myPublicProfile?.displayName || user?.displayName || '' }
              : undefined,
        });
        return;
      }

      if (task.kind === 'invite_worker') {
        const inviteParams = p as unknown as Parameters<typeof sendJobInvite>[0];
        if (inviteParams.workerUid && inviteParams.job) {
          const inviteNotif = buildJobInviteNotificationPayload({
            job: inviteParams.job,
            workerUid: inviteParams.workerUid,
            employerId: inviteParams.employerId || taskUid,
            employerName:
              inviteParams.employerName ||
              myPublicProfile?.displayName ||
              inviteParams.job.shopName ||
              'Employer',
            note: inviteParams.note,
          });
          // Primary delivery via Firebase Firestore (avoids Apps Script Google token errors)
          const fbNotifId = await sendFirebaseNotification(inviteNotif);
          void dispatchServerPush({
            callerUid: taskUid,
            recipientUid: inviteParams.workerUid,
            category: 'jobs',
            title: `Direct Shift Invite: ${inviteParams.job.title}`,
            message: `${inviteParams.job.shopName} invited you (${formatJobWage(inviteParams.job).full}). Tap to accept now!`,
            url: `/?job=${encodeURIComponent(inviteParams.job.id)}`,
            jobId: inviteParams.job.id,
            urgent: true,
          });
          if (!fbNotifId) {
            await sendJobInvite(inviteParams);
          }
        }
      }
    },
    [appsScriptUrl, myPublicProfile, myPrivateUser]
  );

  const processSyncQueue = useCallback(
    async (opts?: { includeFailed?: boolean; skipRefresh?: boolean }): Promise<number> => {
      if (syncQueueProcessingRef.current) return 0;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;
      if (!uidRef.current) return 0;

      syncQueueProcessingRef.current = true;
      setSyncQueueProcessing(true);
      let completedCount = 0;
      try {
        if (opts?.includeFailed) {
          await requeuePausedAndFailedTasks(uidRef.current);
        }
        // Sequential FIFO processing for data consistency
        for (let guard = 0; guard < 40; guard += 1) {
          const allTasks = await listSyncTasks(uidRef.current);
          const nextTask = allTasks.find((t) => t.status === 'queued');
          if (!nextTask) break;

          await updateSyncTask(nextTask.id, { status: 'uploading', lastError: undefined });
          try {
            await executeSingleQueuedTask(nextTask);
            await removeSyncTask(nextTask.id);
            completedCount += 1;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Sync failed';
            const offlineErr =
              (typeof navigator !== 'undefined' && !navigator.onLine) ||
              isLikelyNetworkFailure(err);
            await updateSyncTask(nextTask.id, {
              status: offlineErr ? 'paused_offline' : 'failed',
              attempts: nextTask.attempts + 1,
              lastError: msg,
            });
            if (offlineErr) break;
          }
        }
        if (completedCount > 0) {
          showToast(
            `${completedCount} queued ${completedCount === 1 ? 'task' : 'tasks'} synced successfully!`
          );
          if (!opts?.skipRefresh) {
            if (isAnyFormActive()) {
              deferredSyncPendingRef.current = true;
            } else {
              await refreshAllData({
                silent: true,
                force: true,
                queueUploadedCount: completedCount,
              });
            }
          }
        }
        return completedCount;
      } finally {
        syncQueueProcessingRef.current = false;
        setSyncQueueProcessing(false);
        const latest = await listSyncTasks();
        setSyncQueueTasks(latest);
      }
    },
    [executeSingleQueuedTask, refreshAllData, showToast, isAnyFormActive]
  );

  processSyncQueueRef.current = processSyncQueue;

  // Auto-resume Sync Queue when online & signed in (after startup boot pipeline completes)
  useEffect(() => {
    if (!startupBootCompleteRef.current) return;
    if (!uid || !isOnline) return;
    const hasRunnable = syncQueueTasks.some(
      (t) => (!t.uid || t.uid === uid) && (t.status === 'queued' || t.status === 'paused_offline')
    );
    if (!hasRunnable) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        await requeuePausedAndFailedTasks(uid);
        await processSyncQueue();
      })();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [uid, isOnline, syncQueueTasks, processSyncQueue]);

  useEffect(() => {
    const onOnline = () => {
      if (isAnyFormActive()) {
        deferredSyncPendingRef.current = true;
        return;
      }
      void (async () => {
        let uploaded = 0;
        if (uidRef.current) {
          await requeuePausedAndFailedTasks(uidRef.current);
          uploaded = await processSyncQueue({ skipRefresh: true });
        }
        if (isAnyFormActive()) {
          deferredSyncPendingRef.current = true;
          return;
        }
        await refreshAllData({
          silent: true,
          force: uploaded > 0,
          delta: uploaded === 0,
          queueUploadedCount: uploaded,
        });
      })();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [processSyncQueue, refreshAllData, isAnyFormActive]);

  const handleSaveKycDocuments = useCallback(
    async (
      docs: KycDocumentItem[],
      opts?: {
        businessRegNote?: string;
        markPending?: boolean;
        aadhaarHash?: string;
        optFrontFile?: File | null;
        optBackFile?: File | null;
        targetDocId?: string;
      }
    ) => {
      if (!uid) return;
      const attachments: QueuedBinaryAttachment[] = [];
      if (opts?.optFrontFile) {
        attachments.push(await fileToAttachment(opts.optFrontFile, 'opt_front'));
      }
      if (opts?.optBackFile) {
        attachments.push(await fileToAttachment(opts.optBackFile, 'opt_back'));
      }

      const cleanOpts = {
        businessRegNote: opts?.businessRegNote,
        markPending: opts?.markPending,
        aadhaarHash: opts?.aadhaarHash,
        targetDocId: opts?.targetDocId,
      };

      // Optimistic local state update so UI reflects KYC change immediately
      setMyPrivateUser((prev) =>
        prev
          ? {
              ...prev,
              kycDocuments: docs,
              businessRegNote: opts?.businessRegNote ?? prev.businessRegNote,
              verificationStatus:
                docs.length === 0
                  ? 'unverified'
                  : opts?.markPending
                  ? 'pending'
                  : prev.verificationStatus,
            }
          : prev
      );

      // Instant Firebase text save so KYC metadata/status persists even while binary images upload in background
      if (isFirebaseConfigured()) {
        const stripDataUrl = (val?: string) => (val && val.startsWith('data:image/') ? '' : val);
        const fbDocs = docs.map((d) => ({
          ...d,
          frontUrl: stripDataUrl(d.frontUrl),
          backUrl: stripDataUrl(d.backUrl),
        }));
        void syncUserToFirestore({
          uid,
          email: user?.email || myPrivateUser?.email || '',
          displayName: getPublicDisplayName(myPublicProfile, user?.displayName || 'Member'),
          publicProfile: {
            verificationStatus:
              docs.length === 0 ? 'unverified' : opts?.markPending ? 'pending' : myPublicProfile?.verificationStatus,
          },
          privateUser: {
            kycDocuments: fbDocs,
            businessRegNote: opts?.businessRegNote ?? myPrivateUser?.businessRegNote,
            verificationStatus:
              docs.length === 0 ? 'unverified' : opts?.markPending ? 'pending' : myPrivateUser?.verificationStatus,
          },
        });
      }

      const label =
        docs.length === 0 ? 'Remove Primary KYC Document' : 'Save Supporting KYC Documents';
      await enqueueSyncTask({
        kind: 'kyc_docs_save',
        label,
        uid,
        payload: { uid, docs, opts: cleanOpts },
        attachments,
        initialStatus: isOnline ? 'queued' : 'paused_offline',
      });
      if (isOnline) {
        showToast(
          docs.length === 0
            ? 'KYC document removed! Syncing in background…'
            : 'KYC documents saved! Syncing in background…'
        );
        void processSyncQueueRef.current?.();
      } else {
        showToast('Saved KYC update to Sync Queue — will upload automatically when online.');
      }
    },
    [uid, isOnline, showToast, user?.email, user?.displayName, myPrivateUser, myPublicProfile]
  );

  // Live Drive Storage Stats & 7-Day Completed Job Photo Cleanup
  const handleRefreshStorageStats = useCallback(async () => {
    const stats = await fetchDriveStorageStats(driveFiles);
    setStorageStats(stats);
  }, [driveFiles]);

  const handleSetupCleanupTrigger = useCallback(async () => {
    try {
      const res = await setupAutoCleanupTrigger();
      await handleRefreshStorageStats();
      setAppDialog({
        tone: 'success',
        title: '7-Day Auto-Cleanup Trigger Enabled',
        description: res.message,
        confirmLabel: 'Done',
      });
    } catch (err) {
      showErrorDialog('Could Not Configure Auto-Cleanup Trigger', err);
    }
  }, [handleRefreshStorageStats, showErrorDialog]);

  const handleRunManualCleanup = useCallback(async () => {
    setAppDialog({
      tone: 'destructive',
      title: 'Delete Expired Completed Job Photos?',
      description:
        'This permanently deletes Server photos for jobs completed more than 7 days ago. Job records, wages, and ratings stay untouched.',
      confirmLabel: 'Run Cleanup Now',
      cancelLabel: 'Cancel',
      onConfirm: async () => {
        const result = await runExpiredJobPhotosCleanup();
        await refreshAllData({ silent: true, force: true });
        await handleRefreshStorageStats();
        const freedKb = Math.round((result.freedBytes || 0) / 1024);
        showToast(
          result.deletedFilesCount > 0 || result.cleanedJobsCount > 0
            ? `Cleaned ${result.cleanedJobsCount} completed job(s) · deleted ${result.deletedFilesCount} photo(s) (${freedKb} KB freed).`
            : 'No completed job photos are past the 7-day retention window yet.'
        );
      },
    });
  }, [refreshAllData, handleRefreshStorageStats, showToast]);

  const canGoBack =
    navHistory.length > 0 ||
    activeView !== 'explore' ||
    settingsSection !== 'menu' ||
    Boolean(activeMessageTarget) ||
    notifOpen ||
    Boolean(selectedJob) ||
    Boolean(profileHistoryTarget);

  const currentViewLabel =
    activeView === 'resume'
      ? 'Public Resume'
      : activeView === 'apply_job'
      ? 'Apply for Job'
      : activeView === 'profile'
      ? 'Profile'
      : sidebarItems.find((i) => i.key === activeView)?.label || t.navExplore;
  const subBreadcrumbLabel =
    activeView === 'admin' && adminConsoleTab !== 'overview'
      ? ADMIN_CONSOLE_TAB_LABELS[adminConsoleTab]
      : (activeView === 'settings' || activeView === 'profile') && settingsSection !== 'menu'
      ? SETTINGS_SECTION_LABELS[settingsSection]
      : activeView === 'my_work'
      ? myWorkTab === 'shifts'
        ? 'My Shifts'
        : 'Hiring'
      : null;

  const sidebarSurfaceClass: Record<SidebarStyle, string> = {
    glass_rail: 'glass-3d-sidebar',
    floating_drawer: 'app-sidebar-floating-drawer md:m-2.5 md:rounded-3xl md:h-[calc(100vh-20px)]',
    deep_slate: 'app-sidebar-deep-slate text-slate-100',
    bevel_tiles: 'app-sidebar-bevel-tiles',
    minimal_rail: 'app-sidebar-minimal-rail',
  };

  const headerSurfaceClass: Record<HeaderStyle, string> = {
    glass_3d: 'glass-3d-header sticky top-0 z-30',
    floating_card: 'app-header-floating-card sticky top-2 z-30 mx-2.5 sm:mx-4 rounded-2xl',
    gradient_accent: 'app-header-gradient-accent sticky top-0 z-30 text-white',
    layered_ribbon: 'app-header-layered-ribbon sticky top-0 z-30',
    minimal_crisp: 'app-header-minimal-crisp sticky top-0 z-30',
  };

  const isDeepSlateSidebar = sidebarStyle === 'deep_slate';
  const isGradientHeader = headerStyle === 'gradient_accent';

  const renderSidebarInner = (isMobileDrawer: boolean) => (
    <>
      <div
        className={`h-14 px-4 sm:px-5 flex items-center justify-between gap-2 border-b ${
          isDeepSlateSidebar
            ? 'border-slate-700/80'
            : 'border-blue-200/70 dark:border-blue-500/20'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            if (isMobileDrawer) setMobileDrawerOpen(false);
            handleJobsHomeTap();
          }}
          title="Tap for Home · Double-tap to reset navigation"
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <img
            src="/pwa-192x192.png"
            alt={t.appName}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-xl shadow-[0_4px_10px_-3px_rgba(29,78,216,0.35)] ring-1 ring-blue-200/80 dark:ring-blue-500/30 shrink-0 object-cover"
          />
          <div className="min-w-0 leading-tight">
            <span
              className={`block font-display text-base font-extrabold tracking-tight whitespace-nowrap truncate ${
                isDeepSlateSidebar ? 'text-white' : 'text-slate-900 dark:text-white'
              }`}
            >
              {t.appName}
            </span>
            <span
              className={`block text-[10px] font-semibold tracking-wide truncate ${
                isDeepSlateSidebar ? 'text-sky-300/90' : 'text-blue-700 dark:text-sky-400'
              }`}
            >
              Betul, Madhya Pradesh
            </span>
          </div>
        </button>
        {isMobileDrawer && (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close slide menu"
            className={`min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center shrink-0 ${
              isDeepSlateSidebar
                ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'btn-3d-surface text-slate-700 dark:text-slate-200'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto" aria-label="Main navigation">
        {isAdmin ? (
          <div className="space-y-4">
            {/* Quick-Jump Search Trigger inside Admin Sidebar */}
            <button
              type="button"
              onClick={() => {
                if (isMobileDrawer) setMobileDrawerOpen(false);
                setCommandPaletteOpen(true);
              }}
              className={`w-full min-h-[38px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 transition-colors ${
                isDeepSlateSidebar
                  ? 'border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Quick jump or member…</span>
              </span>
              <span className="text-[10px] font-mono tabular-nums opacity-70 shrink-0">⌘K</span>
            </button>

            {(
              [
                {
                  title: 'Command',
                  items: [
                    {
                      id: 'cmd-overview',
                      label: 'Action Center',
                      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'overview',
                      count: 0,
                      onClick: () =>
                        handleAdminNavTarget({ view: 'admin', consoleTab: 'overview' }),
                    },
                  ],
                },
                {
                  title: 'Approvals',
                  items: [
                    {
                      id: 'app-kyc',
                      label: 'KYC Vault',
                      icon: <Shield className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'kyc',
                      count: adminLiveCounts.pendingKyc,
                      urgent: true,
                      onClick: () => handleAdminNavTarget({ view: 'admin', consoleTab: 'kyc' }),
                    },
                    {
                      id: 'app-wallets',
                      label: 'User Payouts',
                      icon: <Wallet className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'wallets',
                      count: adminLiveCounts.pendingWithdrawals,
                      urgent: true,
                      onClick: () =>
                        handleAdminNavTarget({ view: 'admin', consoleTab: 'wallets' }),
                    },
                    {
                      id: 'app-payments',
                      label: 'UPI Payments',
                      icon: <QrCode className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'payments',
                      count: adminLiveCounts.pendingPayments,
                      urgent: true,
                      onClick: () =>
                        handleAdminNavTarget({ view: 'admin', consoleTab: 'payments' }),
                    },
                    {
                      id: 'app-quals',
                      label: 'Qualifications',
                      icon: <Award className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'qualifications',
                      count: adminLiveCounts.pendingQuals,
                      urgent: true,
                      onClick: () =>
                        handleAdminNavTarget({ view: 'admin', consoleTab: 'qualifications' }),
                    },
                  ],
                },
                {
                  title: 'Finance & Network',
                  items: [
                    {
                      id: 'fin-treasury',
                      label: 'Admin Treasury',
                      icon: <Wallet className="w-4 h-4 shrink-0" />,
                      active: activeView === 'wallet',
                      count: 0,
                      onClick: () => handleAdminNavTarget({ view: 'wallet' }),
                    },
                    {
                      id: 'fin-all-tree',
                      label: 'All Referrals',
                      icon: <GitFork className="w-4 h-4 shrink-0" />,
                      active: activeView === 'referrals',
                      count: 0,
                      onClick: () => handleAdminNavTarget({ view: 'referrals' }),
                    },
                    {
                      id: 'fin-ref-payouts',
                      label: 'Referral Payouts',
                      icon: <Gift className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'referrals',
                      count: adminLiveCounts.pendingCommissions,
                      urgent: false,
                      onClick: () =>
                        handleAdminNavTarget({ view: 'admin', consoleTab: 'referrals' }),
                    },
                    {
                      id: 'fin-instant-ref',
                      label: 'Instant Referrals',
                      icon: <Zap className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'instant_referrals',
                      count: instantReferralRetryQueue.length,
                      urgent: instantReferralRetryQueue.length > 0,
                      onClick: () =>
                        handleAdminNavTarget({ view: 'admin', consoleTab: 'instant_referrals' }),
                    },
                  ],
                },
                {
                  title: 'Operations',
                  items: [
                    {
                      id: 'ops-users',
                      label: 'Members',
                      icon: <Users className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'users',
                      count: 0,
                      onClick: () => handleAdminNavTarget({ view: 'admin', consoleTab: 'users' }),
                    },
                    {
                      id: 'ops-jobs',
                      label: 'Jobs Moderation',
                      icon: <Briefcase className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'jobs',
                      count: 0,
                      onClick: () => handleAdminNavTarget({ view: 'admin', consoleTab: 'jobs' }),
                    },
                    {
                      id: 'ops-disputes',
                      label: 'Escrow Disputes',
                      icon: <Scale className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'disputes',
                      count: adminLiveCounts.disputes,
                      urgent: true,
                      onClick: () =>
                        handleAdminNavTarget({ view: 'admin', consoleTab: 'disputes' }),
                    },
                    {
                      id: 'ops-explore',
                      label: 'Live Explore Map',
                      icon: <Compass className="w-4 h-4 shrink-0" />,
                      active: activeView === 'explore',
                      count: 0,
                      onClick: () => handleAdminNavTarget({ view: 'explore' }),
                    },
                  ],
                },
                {
                  title: 'Platform Control',
                  items: [
                    {
                      id: 'ctl-subscriptions',
                      label: 'Subscription Control',
                      icon: <Crown className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'subscriptions',
                      count: 0,
                      onClick: () =>
                        handleAdminNavTarget({ view: 'admin', consoleTab: 'subscriptions' }),
                    },
                    {
                      id: 'ctl-commerce',
                      label: 'Plans, Coupons & UPI',
                      icon: <Sliders className="w-4 h-4 shrink-0" />,
                      active:
                        activeView === 'settings' &&
                        settingsSection === 'controller' &&
                        requestedControllerTab?.tab === 'commerce',
                      count: 0,
                      onClick: () =>
                        handleAdminNavTarget({
                          view: 'settings',
                          settingsSection: 'controller',
                          controllerTab: 'commerce',
                        }),
                    },
                    {
                      id: 'ctl-config',
                      label: 'API Keys & Config',
                      icon: <KeyRound className="w-4 h-4 shrink-0" />,
                      active: activeView === 'admin' && adminConsoleTab === 'config',
                      count: 0,
                      onClick: () =>
                        handleAdminNavTarget({ view: 'admin', consoleTab: 'config' }),
                    },
                    {
                      id: 'ctl-team',
                      label: 'Admin Team & System',
                      icon: <Sliders className="w-4 h-4 shrink-0" />,
                      active:
                        activeView === 'settings' &&
                        settingsSection === 'controller' &&
                        requestedControllerTab?.tab !== 'commerce',
                      count: 0,
                      onClick: () =>
                        handleAdminNavTarget({
                          view: 'settings',
                          settingsSection: 'controller',
                          controllerTab: 'controls',
                        }),
                    },
                    {
                      id: 'ctl-storage',
                      label: 'Server & Storage',
                      icon: <Database className="w-4 h-4 shrink-0" />,
                      active: activeView === 'settings' && settingsSection === 'google_storage',
                      count: 0,
                      onClick: () =>
                        handleAdminNavTarget({
                          view: 'settings',
                          settingsSection: 'google_storage',
                        }),
                    },
                    {
                      id: 'ctl-profile',
                      label: 'My Admin Profile',
                      icon: <UserCircle className="w-4 h-4 shrink-0" />,
                      active: activeView === 'profile',
                      count: 0,
                      onClick: () =>
                        handleAdminNavTarget({ view: 'profile', settingsSection: 'profile' }),
                    },
                    {
                      id: 'ctl-settings',
                      label: 'System Settings',
                      icon: <Settings className="w-4 h-4 shrink-0" />,
                      active:
                        activeView === 'settings' &&
                        settingsSection !== 'controller' &&
                        settingsSection !== 'google_storage' &&
                        settingsSection !== 'profile' &&
                        settingsSection !== 'about_developer',
                      count: 0,
                      onClick: () =>
                        handleAdminNavTarget({ view: 'settings', settingsSection: 'menu' }),
                    },
                  ],
                },
              ] as Array<{
                title: string;
                items: Array<{
                  id: string;
                  label: string;
                  icon: React.ReactNode;
                  active: boolean;
                  count: number;
                  urgent?: boolean;
                  onClick: () => void;
                }>;
              }>
            ).map((group) => (
              <div key={group.title} className="space-y-0.5">
                <p
                  className={`px-3 pb-1 text-[10px] font-bold uppercase tracking-wider ${
                    isDeepSlateSidebar
                      ? 'text-slate-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {group.title}
                </p>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onPointerEnter={() => prefetchAppView('admin')}
                    onFocus={() => prefetchAppView('admin')}
                    onClick={() => {
                      if (isMobileDrawer) setMobileDrawerOpen(false);
                      item.onClick();
                    }}
                    aria-current={item.active ? 'page' : undefined}
                    className={`w-full min-h-[38px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] transition-colors whitespace-nowrap ${
                      item.active
                        ? isDeepSlateSidebar
                          ? 'bg-slate-800 text-white font-semibold border border-slate-700'
                          : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold'
                        : isDeepSlateSidebar
                        ? 'text-slate-300 hover:bg-slate-800/70 hover:text-white font-medium'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white font-medium'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0 truncate">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.count > 0 && (
                      <span
                        className={`text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                          item.active
                            ? 'text-amber-300 dark:text-amber-600'
                            : item.urgent
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : (
          sidebarItems.map((item) => {
            const active = activeView === item.key;
            const isHome = item.key === 'explore';
            return (
              <button
                key={item.key}
                type="button"
                onPointerEnter={() => prefetchAppView(item.key)}
                onFocus={() => prefetchAppView(item.key)}
                onClick={() => {
                  if (isMobileDrawer) setMobileDrawerOpen(false);
                  if (isHome) {
                    handleJobsHomeTap();
                  } else {
                    navigateTo(item.key, { section: 'menu' });
                  }
                }}
                title={isHome ? 'Jobs Home · Double-tap to reset navigation' : item.label}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium app-row-tap transition-all whitespace-nowrap ${
                  active
                    ? 'nav-3d-active font-bold'
                    : sidebarStyle === 'bevel_tiles'
                    ? 'btn-3d-surface text-slate-700 dark:text-slate-200'
                    : isDeepSlateSidebar
                    ? 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-blue-50/70 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })
        )}

        {!isAdmin && canPostJobs && personaSidebarSpec.postJobCta && (
          <button
            type="button"
            onClick={() => {
              if (isMobileDrawer) setMobileDrawerOpen(false);
              if (!user) {
                openAuthModal({
                  initialTab: 'signup',
                  context: 'Continue with Google to post a new job or shift on Work Workers.',
                });
                return;
              }
              if (!requireKycForAction('post_job')) {
                return;
              }
              if (!requireSubscriptionAccess('postJobs')) {
                return;
              }
              setActiveDraft(null);
              setEditingJob(null);
              setPostModalOpen(true);
            }}
            className="w-full min-h-[44px] mt-1.5 flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow-[0_8px_18px_-6px_rgba(245,158,11,0.75)] transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="truncate">{personaSidebarSpec.postJobCta}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (isMobileDrawer) setMobileDrawerOpen(false);
            setShareAppModalOpen(true);
          }}
          className={`w-full min-h-[42px] mt-2 flex items-center gap-2.5 px-3.5 py-2 rounded-2xl text-sm font-semibold whitespace-nowrap ${
            isDeepSlateSidebar
              ? 'bg-indigo-950/80 border border-white/10 text-sky-300 shadow-[inset_2px_2px_6px_rgba(255,255,255,0.06),inset_-2px_-2px_6px_rgba(2,5,18,0.65)] hover:bg-indigo-900/70'
              : 'btn-3d-surface brand-text'
          }`}
        >
          <Share2 className="w-4 h-4 shrink-0" />
          <span className="truncate">Share App</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isMobileDrawer) setMobileDrawerOpen(false);
            openSettingsSubscreen('about_developer');
          }}
          className={`w-full min-h-[42px] flex items-center gap-2.5 px-3.5 py-2 rounded-2xl text-sm font-semibold whitespace-nowrap ${
            activeView === 'settings' && settingsSection === 'about_developer'
              ? 'nav-3d-active'
              : isDeepSlateSidebar
              ? 'bg-indigo-950/80 border border-white/10 text-slate-200 shadow-[inset_2px_2px_6px_rgba(255,255,255,0.06),inset_-2px_-2px_6px_rgba(2,5,18,0.65)] hover:bg-indigo-900/70'
              : 'btn-3d-surface text-slate-700 dark:text-slate-200'
          }`}
        >
          <Code2 className="w-4 h-4 text-amber-500 shrink-0" />
          <span className="truncate">About Developer</span>
        </button>
        <div
          className={`px-2 pt-1 text-[11px] leading-snug ${
            isDeepSlateSidebar ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          By{' '}
          <span
            className={`font-semibold ${
              isDeepSlateSidebar ? 'text-slate-200' : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            Circuit Developer Studio
          </span>
        </div>

        <AnimeSidebarBuddy
          identity={currentNetworkIdentity}
          isAuthenticated={Boolean(user)}
          isDeepSlateSidebar={isDeepSlateSidebar}
          onAction={() => {
            if (isMobileDrawer) setMobileDrawerOpen(false);
            if (!user) {
              openAuthModal({ initialTab: 'signin' });
              return;
            }
            if (currentNetworkIdentity !== 'worker') {
              navigateTo('my_work');
            } else {
              navigateTo('wallet');
            }
          }}
        />
      </nav>

      {/* Sidebar Utility & Account Footer */}
      <div
        className={`p-3 border-t space-y-2.5 ${
          isDeepSlateSidebar
            ? 'border-white/10'
            : 'border-slate-200/70 dark:border-slate-700/40'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            if (isMobileDrawer) setMobileDrawerOpen(false);
            openSettingsSubscreen('appearance');
          }}
          title="Customize Appearance, Scale & Map Preferences"
          className={`w-full min-h-[38px] px-3 py-1.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
            isDeepSlateSidebar
              ? 'border-white/10 bg-indigo-950/80 text-slate-200 shadow-[inset_2px_2px_5px_rgba(255,255,255,0.06),inset_-2px_-2px_5px_rgba(2,5,18,0.65)] hover:bg-indigo-900/70'
              : 'border-slate-200 dark:border-slate-700 bg-white/85 dark:bg-slate-950/70 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <span>Display &amp; Theme</span>
          <span className="font-mono text-[11px] opacity-70 tabular-nums">{dpiScale} DPI</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const next = isDark ? 'light' : 'dark';
              updateAppearanceOverride({ themeMode: next });
            }}
            className={`min-w-[40px] min-h-[40px] rounded-2xl flex items-center justify-center ${
              isDeepSlateSidebar
                ? 'bg-indigo-950/80 border border-white/10 text-amber-300 shadow-[inset_2px_2px_5px_rgba(255,255,255,0.06),inset_-2px_-2px_5px_rgba(2,5,18,0.65)]'
                : 'btn-3d-surface text-slate-600 dark:text-slate-300'
            }`}
            title="Toggle Dark Mode"
            aria-label="Toggle Dark Mode"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              if (isMobileDrawer) setMobileDrawerOpen(false);
              setIntroManualReplay(true);
              setIntroOpen(true);
            }}
            className={`min-w-[40px] min-h-[40px] rounded-2xl flex items-center justify-center ${
              isDeepSlateSidebar
                ? 'bg-indigo-950/80 border border-white/10 text-sky-300 shadow-[inset_2px_2px_5px_rgba(255,255,255,0.06),inset_-2px_-2px_5px_rgba(2,5,18,0.65)]'
                : 'btn-3d-surface text-indigo-600 dark:text-sky-300'
            }`}
            title="Replay Intro"
            aria-label="Replay Intro"
          >
            <Sparkles className="w-4 h-4" />
          </button>

          <div className="relative flex-1">
            <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={language}
              onChange={(e) => {
                const next = e.target.value as LanguageCode;
                setLanguage(next);
                syncPrefToBackend({ language: next });
              }}
              aria-label="Language"
              className={`w-full min-h-[40px] pl-8 pr-2 py-1.5 text-xs font-medium rounded-xl border ${
                isDeepSlateSidebar
                  ? 'border-slate-700 bg-slate-800 text-slate-100'
                  : 'border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-950/90 text-slate-700 dark:text-slate-200'
              }`}
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>
        </div>

        <PWAInstallButton label={t.installApp} />

        {user ? (
          <div className="space-y-2 pt-1">
            {myPublicProfile && !isAdmin && (
              <button
                type="button"
                onClick={async () => {
                  if (!uid) return;
                  const nextAvail = !myPublicProfile.availableForWork;
                  setMyPublicProfile((prev) => (prev ? { ...prev, availableForWork: nextAvail } : prev));
                  void updateRealtimeStatus(uid, {
                    state: nextAvail ? 'online' : 'busy',
                    availableForWork: nextAvail,
                    networkIdentity: currentNetworkIdentity,
                    workIntent: effectiveWorkIntent,
                  });
                  await updateUserProfile(uid, { availableForWork: nextAvail }, {});
                  await refreshAllData({ silent: true, force: true });
                  showToast(
                    nextAvail
                      ? 'Availability ON — Live status synced as Available Now.'
                      : 'Availability paused — Live status updated to Busy.'
                  );
                }}
                className={`w-full min-h-[34px] px-3 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center justify-between gap-2 transition-colors ${
                  myPublicProfile.availableForWork
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : isDeepSlateSidebar
                    ? 'border-slate-700 bg-slate-800/80 text-slate-300'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-slate-600 dark:text-slate-300'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      myPublicProfile.availableForWork ? 'text-emerald-500' : 'text-slate-400'
                    }`}
                  />
                  {myPublicProfile.availableForWork
                    ? language === 'hi'
                      ? 'काम के लिए उपलब्ध'
                      : 'Available for Work'
                    : language === 'hi'
                    ? 'स्थिति: व्यस्त'
                    : 'Status: Busy'}
                </span>
                <span className="text-[10px] opacity-75 shrink-0">
                  {language === 'hi' ? 'बदलें' : 'Toggle'}
                </span>
              </button>
            )}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isMobileDrawer) setMobileDrawerOpen(false);
                  openSettingsSubscreen('profile');
                }}
                className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition-opacity"
              >
                <img
                  src={myPublicProfile?.avatarUrl || user.photoURL || ASSETS.workerAvatar}
                  alt={user.displayName || 'User'}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (e.currentTarget.src !== ASSETS.workerAvatar) {
                      e.currentTarget.src = ASSETS.workerAvatar;
                    }
                  }}
                  className="w-9 h-9 rounded-xl object-cover shrink-0 bg-slate-200"
                />
                <div className="min-w-0">
                  <div
                    className={`text-xs font-semibold truncate ${
                      isDeepSlateSidebar ? 'text-white' : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {myPublicProfile?.displayName || user.displayName}
                  </div>
                  <div
                    className={`text-[11px] truncate ${
                      isDeepSlateSidebar ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {isPrimeAdmin
                      ? 'Prime Super Admin · Profile'
                      : isAdmin
                      ? 'Admin · Profile'
                      : `${myPublicProfile?.role || 'Member'} · Profile`}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isMobileDrawer) setMobileDrawerOpen(false);
                  requestSignOutConfirm();
                }}
                className={`min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center shrink-0 ${
                  isDeepSlateSidebar
                    ? 'text-slate-300 hover:text-red-400 hover:bg-slate-800'
                    : 'text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title={t.signOut}
                aria-label={t.signOut}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (isMobileDrawer) setMobileDrawerOpen(false);
              openAuthModal({ initialTab: 'signin' });
            }}
            className="brand-btn w-full min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            <LogIn className="w-4 h-4" />
            {t.signIn}
          </button>
        )}
      </div>
    </>
  );

  const handleQuickSwitchNetworkIdentity = async (
    nextIdentity: NetworkIdentity,
    nextWorkIntent?: WorkIntent
  ) => {
    const resolvedIntent: WorkIntent =
      nextWorkIntent ??
      (nextIdentity === 'worker'
        ? 'work'
        : nextIdentity === 'shop_owner' || nextIdentity === 'contractor'
        ? 'hire'
        : guestRoleChoice.workIntent);
    const nextChoice: GuestRoleChoice = {
      identity: nextIdentity,
      workIntent: resolvedIntent,
    };
    saveGuestRoleChoice(nextChoice);
    setGuestRoleChoice(nextChoice);

    const nextTab: 'hiring' | 'shifts' = resolvedIntent === 'work' ? 'shifts' : 'hiring';
    setMyWorkTab(nextTab);
    const nextLabel = getNetworkIdentityLabel(nextIdentity);

    if (!uid) {
      if (!isAdmin) {
        navigateTo(resolvedIntent === 'hire' ? 'my_work' : 'explore', {
          workTab: nextTab,
          replace: true,
        });
      }
      showToast(
        resolvedIntent === 'hire'
          ? `Status switched to ${nextLabel} (Hiring Mode). Registration needed only when posting a job.`
          : `Status switched to ${nextLabel} (Work Mode). Registration needed only when accepting a job.`
      );
      return;
    }

    const pubPatch: Partial<PublicProfile> = {
      networkIdentity: nextIdentity,
    };
    const privPatch: Partial<PrivateUser> = {
      networkIdentity: nextIdentity,
    };

    setMyPublicProfile((prev) => (prev ? { ...prev, ...pubPatch } : prev));
    setPublicProfiles((prev) =>
      prev.map((p) => (p.uid === uid ? { ...p, ...pubPatch } : p))
    );
    setMyPrivateUser((prev) => (prev ? { ...prev, ...privPatch } : prev));

    // Push live status switch immediately to Firebase Realtime Database
    void updateRealtimeStatus(uid, {
      networkIdentity: nextIdentity,
      workIntent: resolvedIntent,
      availableForWork: Boolean(myPublicProfile?.availableForWork ?? true),
    });

    if (!isAdmin) {
      navigateTo(resolvedIntent === 'hire' ? 'my_work' : 'explore', {
        workTab: nextTab,
        replace: true,
      });
    }

    await enqueueSyncTask({
      kind: 'profile_update',
      label: `Switch Status to ${nextLabel}`,
      uid,
      payload: { uid, pub: pubPatch, priv: privPatch },
      attachments: [],
      initialStatus: isOnline ? 'queued' : 'paused_offline',
    });
    if (isOnline) {
      showToast(
        resolvedIntent === 'work'
          ? `Status switched to ${nextLabel}. Showing shifts dashboard.`
          : `Status switched to ${nextLabel}. Hiring dashboard & Post Job active.`
      );
      void processSyncQueueRef.current?.();
    } else {
      showToast(`Status switched to ${nextLabel} — auto-syncs when online.`);
    }
  };

  const appContent = (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 px-4 py-2 text-xs md:text-sm flex items-center justify-center gap-3 sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold hover:opacity-80"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
            <button
              type="button"
              onClick={() => setGmpQuotaExceeded(false)}
              aria-label="Dismiss map notice"
              className="shrink-0 px-2 py-0.5 rounded-md border border-amber-300 dark:border-amber-700 text-[11px] font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50"
            >
              Dismiss
            </button>
          </div>
        )}
        <div
          ref={appShellRef}
          className="flex flex-1 min-h-0 flex-col"
        >
        <div className="flex flex-1 min-h-0">
          {/* Desktop App Rail / Sidebar — 5 Dynamic 3D Styles */}
          <aside
            className={`no-print app-desktop-sidebar hidden md:flex md:w-64 shrink-0 flex-col sticky top-0 h-screen transition-colors ${sidebarSurfaceClass[sidebarStyle]}`}
          >
            {renderSidebarInner(false)}
          </aside>

          {/* Main App Viewport with Automatic Mobile & DPI Padding */}
          <div className="flex-1 flex flex-col min-w-0 app-main-viewport app-workspace-canvas">
            {/* Dynamic 5-Style 3D Top Header Bar with Mobile Slide Menu, Back, Share & Post Job */}
            <header
              className={`no-print h-14 px-2.5 sm:px-5 flex items-center justify-between gap-1.5 sm:gap-2 transition-colors ${headerSurfaceClass[headerStyle]}`}
            >
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  aria-label="Open slide menu"
                  title="Open Menu"
                  className={`md:hidden min-w-[36px] min-h-[36px] rounded-2xl flex items-center justify-center shrink-0 transition ${
                    isGradientHeader
                      ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                      : 'btn-3d-surface text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Menu className="w-4 h-4" />
                </button>

                {canGoBack ? (
                  <button
                    type="button"
                    onClick={handleGoBack}
                    aria-label="Go back"
                    title="Go back"
                    className={`min-w-[36px] min-h-[36px] rounded-2xl flex items-center justify-center shrink-0 transition ${
                      isGradientHeader
                        ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                        : 'btn-3d-surface text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleJobsHomeTap}
                    className="md:hidden w-8 h-8 rounded-2xl overflow-hidden shadow-[0_6px_14px_-4px_rgba(67,56,202,0.38)] ring-1 ring-white/85 dark:ring-indigo-400/30 flex items-center justify-center shrink-0"
                    aria-label={t.appName}
                    title="Tap for Home · Double-tap to reset"
                  >
                    <img
                      src="/pwa-192x192.png"
                      alt={t.appName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                )}

                <nav
                  aria-label="Breadcrumb"
                  className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden text-sm"
                >
                  {subBreadcrumbLabel ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeView === 'admin') {
                            setAdminConsoleTab('overview');
                          } else if (activeView === 'settings' || activeView === 'profile') {
                            navigateTo(activeView, { section: 'menu' });
                          } else {
                            navigateTo(activeView);
                          }
                        }}
                        className={`hidden sm:inline-block max-w-[150px] truncate text-xs sm:text-sm font-medium transition-colors ${
                          isGradientHeader
                            ? 'text-white/80 hover:text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {currentViewLabel}
                      </button>
                      <ChevronRight
                        className={`hidden sm:block w-3.5 h-3.5 shrink-0 ${
                          isGradientHeader ? 'text-white/60' : 'text-slate-400'
                        }`}
                      />
                      <span
                        className={`font-display text-sm sm:text-base font-bold truncate min-w-0 ${
                          isGradientHeader ? 'text-white' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {subBreadcrumbLabel}
                      </span>
                    </>
                  ) : (
                    <>
                      <span
                        className={`${
                          activeView === 'explore' ? 'hidden min-[430px]:inline' : 'inline'
                        } md:hidden font-display text-sm sm:text-base font-extrabold truncate whitespace-nowrap min-w-0 ${
                          isGradientHeader ? 'text-white' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {activeView === 'explore' ? t.appName : currentViewLabel}
                      </span>
                      <span
                        className={`hidden md:inline font-display text-base font-bold truncate min-w-0 ${
                          isGradientHeader ? 'text-white' : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {currentViewLabel}
                      </span>
                    </>
                  )}
                </nav>
              </div>

              <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setCommandPaletteOpen(true)}
                    className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      isGradientHeader
                        ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                    title="Admin Quick Jump & Member Search (Ctrl+K / ⌘K)"
                    aria-label="Open Admin Quick Jump"
                  >
                    <Search className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Quick Jump</span>
                    <span className="hidden md:inline text-[10px] font-mono tabular-nums opacity-65">
                      ⌘K
                    </span>
                  </button>
                )}
                {supportWhatsappDigits.length >= 10 && (
                  <a
                    href={`https://wa.me/${supportWhatsappDigits}`}
                    target="_blank"
                    rel="noreferrer"
                    className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                      isGradientHeader
                        ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                        : 'btn-3d-surface text-emerald-700 dark:text-emerald-300'
                    }`}
                    title="Help & Support on WhatsApp"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{language === 'hi' ? 'मदद' : 'Help'}</span>
                  </a>
                )}

                <div className="md:hidden">
                  <PWAInstallButton compact label={t.installApp} />
                </div>

                <button
                  type="button"
                  onClick={() => setShareAppModalOpen(true)}
                  className={`min-w-[38px] min-h-[38px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    isGradientHeader
                      ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                      : 'btn-3d-surface brand-text'
                  }`}
                  aria-label="Share Work Workers App"
                  title="Share Work Workers App Link"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span className="hidden lg:inline text-xs font-semibold">
                    {language === 'hi' ? 'शेयर' : 'Share'}
                  </span>
                </button>

                {!user && (
                  <button
                    type="button"
                    onClick={() => openAuthModal({ initialTab: 'signin' })}
                    className={`md:hidden min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 ${
                      isGradientHeader
                        ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                        : 'btn-3d-surface text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>{language === 'hi' ? 'जुड़ें' : 'Continue'}</span>
                  </button>
                )}

                {syncQueueTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSyncQueueOpen(true)}
                    className={`relative min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                      isGradientHeader
                        ? 'bg-amber-400/25 hover:bg-amber-400/35 text-white border border-amber-200/40'
                        : 'btn-3d-surface text-amber-700 dark:text-amber-300 border border-amber-300/60 dark:border-amber-700/60'
                    }`}
                    aria-label={`Open Sync Queue (${syncQueueTasks.length} tasks)`}
                    title="Open Persistent Upload & Form Sync Queue"
                  >
                    <CloudUpload
                      className={`w-3.5 h-3.5 shrink-0 ${syncQueueProcessing ? 'animate-bounce' : ''}`}
                    />
                    <span className="hidden sm:inline">Queue</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-mono font-bold tabular-nums">
                      {syncQueueTasks.length}
                    </span>
                  </button>
                )}

                {user && (
                  <button
                    type="button"
                    onClick={openNotificationsDrawer}
                    className={`relative min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center ${
                      isGradientHeader
                        ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                        : 'btn-3d-surface text-slate-600 dark:text-slate-300'
                    }`}
                    aria-label="Open notifications"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadNotifCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full brand-btn text-[10px] font-mono font-bold flex items-center justify-center shadow-sm">
                        {unreadNotifCount}
                      </span>
                    )}
                  </button>
                )}

                {!isAdmin && (
                  <HeaderStatusSwitcher
                    isAuthenticated={Boolean(user)}
                    currentIdentity={currentNetworkIdentity}
                    currentWorkIntent={effectiveWorkIntent}
                    isGradientHeader={isGradientHeader}
                    language={language}
                    onConfirmSwitchIdentity={handleQuickSwitchNetworkIdentity}
                  />
                )}
              </div>
            </header>

            {/* Compact Complete-Profile Prompt for Google-Authenticated Users Missing Mobile/City */}
            {user &&
              !profileOnboardingOpen &&
              !profileBannerDismissed &&
              activeView !== 'settings' &&
              activeView !== 'profile' &&
              ((myPrivateUser?.phone || '').replace(/\D+/g, '').length < 10 ||
                !(myPublicProfile?.city || '').trim()) && (
                <div className="no-print bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 text-white px-4 sm:px-6 py-2.5 fade-in-up">
                  <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2.5 text-xs font-medium">
                    <div className="flex items-center gap-2 min-w-0">
                      <UserCheck className="w-4 h-4 shrink-0" />
                      <span>
                        {language === 'hi'
                          ? 'आप Google से जुड़ चुके हैं — जॉब अप्लाई और चैट के लिए अपनी प्रोफ़ाइल (मोबाइल और शहर) पूरी करें।'
                          : 'Google connected! Complete your profile (mobile & city) to apply for jobs & chat.'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setProfileOnboardingOpen(true)}
                        className="min-h-[32px] px-3 py-1 rounded-lg bg-white text-blue-700 font-bold text-xs shadow-sm hover:bg-blue-50 cursor-pointer"
                      >
                        {language === 'hi' ? 'प्रोफ़ाइल भरें' : 'Complete Profile'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileBannerDismissed(true)}
                        className="p-1 rounded-lg hover:bg-white/15 shrink-0"
                        aria-label="Dismiss profile prompt"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

            {/* Live Admin Announcement Strip (controlled via App_Config -> APP_ANNOUNCEMENT) */}
            {announcementText && dismissedAnnouncement !== announcementText && (
              <div className="no-print bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 text-white px-4 sm:px-6 py-2.5 fade-in-up">
                <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3 text-xs font-medium">
                  <div className="flex items-center gap-2 min-w-0">
                    <Megaphone className="w-4 h-4 shrink-0" />
                    <span className="truncate sm:whitespace-normal">{announcementText}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissedAnnouncement(announcementText)}
                    className="p-1 rounded-lg hover:bg-white/15 shrink-0"
                    aria-label="Dismiss announcement"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Active Workspace View with Automatic Mobile & DPI Responsive Padding */}
            <main
              className={`flex-1 max-w-[1440px] w-full mx-auto app-auto-pad app-workspace-main isolate z-0 min-w-0 overflow-x-clip ${
                activeView === 'explore' ? '!pt-1' : ''
              }`}
            >
              {workspaceLoading &&
              activeView !== 'explore' &&
              activeView !== 'settings' &&
              mergedJobs.length === 0 &&
              publicProfiles.length === 0 ? (
                <ViewSkeleton view={activeView} />
              ) : null}
              <Suspense fallback={<ViewSkeleton view={activeView} />}>
              <div
                key={activeView}
                className={`view-enter-anim min-w-0 ${
                  workspaceLoading &&
                  activeView !== 'explore' &&
                  activeView !== 'settings' &&
                  mergedJobs.length === 0 &&
                  publicProfiles.length === 0
                    ? 'hidden'
                    : ''
                }`}
              >
              {activeView === 'explore' && (
                <ExploreJobsView
                  jobs={mergedJobs}
                  loading={jobsLoading}
                  userCoords={userCoords}
                  isDark={isDark}
                  appliedJobIds={appliedJobIds}
                  savedJobIds={savedJobIds}
                  workPrefs={effectiveWorkPrefs}
                  introOpen={introOpen}
                  currentProfile={myPublicProfile}
                  t={t}
                  onRequestLocation={handleRequestLocation}
                  onSelectJob={openJobDetails}
                  onToggleSaveJob={handleToggleSaveJob}
                  onOpenPostJob={() => {
                    if (!user) {
                      openAuthModal({
                        initialTab: 'signup',
                        context: 'Continue with Google to post a new job or shift on Work Workers.',
                      });
                      return;
                    }
                    if (!requireKycForAction('post_job')) {
                      return;
                    }
                    if (!requireSubscriptionAccess('postJobs')) {
                      return;
                    }
                    setActiveDraft(null);
                    setEditingJob(null);
                    setPostModalOpen(true);
                  }}
                  canPostJobs={canPostJobs}
                  activeNetworkIdentity={currentNetworkIdentity}
                  canSeed={Boolean(user)}
                  onSeedSamples={async () => {
                    if (!uid) return;
                    await seedSampleLocalJobs({
                      employerId: uid,
                      employerName:
                        myPublicProfile?.displayName || user?.displayName || 'Work Workers Host',
                      employerVerified: myPublicProfile?.verificationStatus === 'verified',
                      center: userCoords || DEFAULT_CENTER,
                    });
                    await refreshAllData({ silent: true });
                    showToast('5 local sample jobs added around your map.');
                  }}
                  mapId={effectiveMapId}
                  mapsApiKey={effectiveMapsApiKey}
                  mapsLanguage={mapsLanguage}
                  hasMapsKey={Boolean(effectiveMapsApiKey) && !gmpQuotaExceeded}
                  locatingGps={locatingGps}
                  isAdmin={isAdmin}
                  onOpenApiKeysConfig={() => openSettingsSubscreen('google_storage')}
                  appShareUrl={effectiveAppShareUrl}
                  accentHex={getAccentHex(accentTheme, isDark)}
                />
              )}

              {activeView === 'my_work' && (
                <MyWorkView
                  uid={uid}
                  userCoords={userCoords}
                  activeTab={myWorkTab}
                  onTabChange={(nextTab) => navigateTo('my_work', { workTab: nextTab })}
                  jobs={mergedJobs}
                  applications={mergedApplications}
                  transactions={mergedMyTransactions}
                  reviews={mergedReviews}
                  profiles={mergedPublicProfiles}
                  availableBalance={walletMetrics.availableBalance}
                  enableJobFees={areJobChargesEnabled(commerceConfig)}
                  offlineDrafts={offlineDrafts}
                  language={language}
                  onRequireAuth={() =>
                    openAuthModal({
                      initialTab: 'signup',
                      context: 'Continue with Google to manage your jobs and shifts.',
                    })
                  }
                  onOpenPostJob={() => {
                    if (!user) {
                      openAuthModal({
                        initialTab: 'signup',
                        context: 'Continue with Google to publish a new job post.',
                      });
                      return;
                    }
                    if (!requireKycForAction('post_job')) {
                      return;
                    }
                    if (!requireSubscriptionAccess('postJobs')) {
                      return;
                    }
                    setActiveDraft(null);
                    setEditingJob(null);
                    setPostModalOpen(true);
                  }}
                  onNavigateExplore={() => navigateTo('explore')}
                  onNavigateNetwork={() => navigateTo('network')}
                  onOpenProfileHistory={openProfileHistory}
                  onConfirmHire={async (job, app) => {
                    if (!uid) return;
                    if (!requireSubscriptionAccess('hireAndInvite')) {
                      return;
                    }
                    const workerProf = mergedPublicProfiles.find((p) => p.uid === app.workerId);
                    const workerKycOk = workerProf
                      ? hasVerifiedAadhaarKyc(workerProf, undefined)
                      : Boolean(app.workerVerified);
                    if (!workerKycOk) {
                      showErrorDialog(
                        'Aadhaar KYC Verification Required',
                        new Error(
                          `${app.workerName} has not completed minimum Aadhaar KYC verification yet. Only Aadhaar KYC-verified workers can be hired.`
                        )
                      );
                      return;
                    }
                    const chargesEnabled = areJobChargesEnabled(commerceConfig);
                    const feePct = resolveEffectiveJobFeePercent(commerceConfig);
                    const feeAmount = chargesEnabled
                      ? calculateJobAcceptanceFee(job.payAmount, feePct)
                      : 0;
                    setAppDialog({
                      tone: 'confirm',
                      title: `Approve & Hire ${app.workerName}?`,
                      description: chargesEnabled
                        ? 'Approving assigns this job to the worker, reserves the payout safely in escrow, and unlocks your contact mobile number for them.'
                        : 'Approving assigns this job to the worker immediately (Charges OFF — ₹0 wallet allowed) and unlocks your contact mobile number for them.',
                      details: [
                        `Job: ${job.title}`,
                        `Worker: ${app.workerName}${app.workerPhone ? ` (${app.workerPhone})` : ''}`,
                        !chargesEnabled
                          ? 'Escrow & Charges: Waived (Free Launch Mode ON)'
                          : job.escrowStatus === 'funded'
                          ? `Escrow: Already funded (${formatINR(job.payAmount)})`
                          : `Escrow Lock: ${formatINR(job.payAmount)} from your wallet`,
                        ...(chargesEnabled && feeAmount > 0
                          ? [
                              `Worker Wallet Fee: ${feePct}% (${formatINR(feeAmount)}) deducted from ${app.workerName}'s wallet upon hire`,
                            ]
                          : []),
                        'Contact Privacy: Your phone number will now be visible to this approved worker.',
                      ],
                      confirmLabel: 'Approve & Hire',
                      cancelLabel: 'Cancel',
                      onConfirm: async () => {
                        const prevPubJobs = publicJobs;
                        const prevEmpJobs = employerJobs;
                        const prevFbJobs = firestoreJobs;
                        const prevApps = applications;
                        const prevFbApps = firestoreApplications;
                        const prevTxs = myTransactions;

                        // 1. Instant Optimistic UI Update using mergedJobs/mergedApplications so Firestore-only jobs & apps ALWAYS move to Approved!
                        const opt = buildOptimisticHireState({
                          job,
                          application: app,
                          employerId: uid,
                          jobs: mergedJobs,
                          applications: mergedApplications,
                          transactions: mergedMyTransactions,
                          jobAcceptanceFeePercent: feePct,
                          enableJobFees: chargesEnabled,
                        });
                        const updatedJob = opt.jobs.find((j) => j.id === job.id);
                        const updatedApp = opt.applications.find((a) => a.id === app.id);
                        const existingTxIds = new Set(mergedMyTransactions.map((t) => t.id));
                        const createdTxs = opt.transactions.filter((t) => !existingTxIds.has(t.id));

                        if (updatedJob) {
                          setEmployerJobs((list) =>
                            list.some((j) => j.id === updatedJob.id)
                              ? list.map((j) => (j.id === updatedJob.id ? updatedJob : j))
                              : [updatedJob, ...list]
                          );
                          setFirestoreJobs((list) =>
                            list.some((j) => j.id === updatedJob.id)
                              ? list.map((j) => (j.id === updatedJob.id ? updatedJob : j))
                              : [updatedJob, ...list]
                          );
                          setPublicJobs((list) =>
                            updatedJob.isPublic
                              ? list.some((j) => j.id === updatedJob.id)
                                ? list.map((j) => (j.id === updatedJob.id ? updatedJob : j))
                                : [updatedJob, ...list]
                              : list.filter((j) => j.id !== updatedJob.id)
                          );
                        }
                        if (updatedApp) {
                          setApplications((list) =>
                            list.some((a) => a.id === updatedApp.id)
                              ? list.map((a) => (a.id === updatedApp.id ? updatedApp : a))
                              : [updatedApp, ...list]
                          );
                          setFirestoreApplications((list) =>
                            list.some((a) => a.id === updatedApp.id)
                              ? list.map((a) => (a.id === updatedApp.id ? updatedApp : a))
                              : [updatedApp, ...list]
                          );
                        }
                        if (createdTxs.length > 0) {
                          setMyTransactions((prev) => [...createdTxs, ...prev]);
                        }

                        // 2. Immediately show Approved confirmation
                        setAppDialog({
                          tone: 'success',
                          title: `${app.workerName} Approved & Hired!`,
                          description: chargesEnabled
                            ? 'Moved to Approved & Active Shifts. Escrow is locked, contact details are unlocked, and Shift Check-In PIN/QR is ready.'
                            : 'Moved to Approved & Active Shifts in Free Mode. Contact details are unlocked and Shift Check-In PIN/QR is ready.',
                          confirmLabel: 'Done',
                        });

                        // 3. Firebase Firestore primary persistence + notification + email (no blocking Apps Script dependency)
                        void (async () => {
                          let firestoreOk = false;
                          try {
                            const [appOk, jobOk] = await Promise.all([
                              updateFirestoreApplicationStatus(app.id, 'accepted'),
                              updatedJob
                                ? syncJobToFirestore(job.id, updatedJob)
                                : Promise.resolve(false),
                            ]);
                            if (createdTxs.length > 0) {
                              await Promise.allSettled(
                                createdTxs.map((tx) => createFirestoreTransaction(tx))
                              );
                            }
                            firestoreOk = Boolean(appOk || jobOk);

                            // Save in-app Firebase notification immediately for the worker
                            void sendFirebaseNotification({
                              userId: app.workerId,
                              senderUid: uid,
                              senderName: myPublicProfile?.displayName || user?.displayName || job.shopName,
                              type: 'job_approved',
                              title: `You're Hired! ${job.title}`,
                              message: `${job.shopName} approved your shift${chargesEnabled ? ` & locked ${formatINR(job.payAmount)} safely in escrow` : ''}. Open My Shifts to view your Check-In Pass.`,
                              read: false,
                              jobId: job.id,
                              jobTitle: job.title,
                              targetView: 'my_work',
                            });

                            // Best-effort legacy Apps Script mirror only when Firestore wasn't sufficient or session is active
                            if (!firestoreOk || (!isFirebaseConfigured() && isLiveAppsScriptSession())) {
                              await confirmHireAndLockEscrow({
                                job,
                                applicationId: app.id,
                                workerId: app.workerId,
                                workerName: app.workerName,
                                employerId: uid,
                                needsEscrowLock: chargesEnabled && job.escrowStatus !== 'funded',
                                jobAcceptanceFeePercent: feePct,
                                enableJobFees: chargesEnabled,
                              });
                            } else if (isLiveAppsScriptSession()) {
                              void confirmHireAndLockEscrow({
                                job,
                                applicationId: app.id,
                                workerId: app.workerId,
                                workerName: app.workerName,
                                employerId: uid,
                                needsEscrowLock: chargesEnabled && job.escrowStatus !== 'funded',
                                jobAcceptanceFeePercent: feePct,
                                enableJobFees: chargesEnabled,
                              }).catch((scriptErr) => {
                                if (isSessionExpiredError(scriptErr)) {
                                  void handleSignOutRef.current({ reason: 'expired' });
                                  return;
                                }
                                console.warn('[Hire Approval] Saved in Firestore; Apps Script mirror skipped:', scriptErr);
                              });
                            }

                            void dispatchServerPush({
                              callerUid: uid,
                              recipientUid: app.workerId,
                              category: 'jobs',
                              title: `You're Hired! ${job.title}`,
                              message: `${job.shopName} approved your shift${chargesEnabled ? ` & locked ${formatINR(job.payAmount)} safely in escrow` : ''}.${feeAmount > 0 ? ` (${formatINR(feeAmount)} job fee deducted from Wallet)` : ''} Contact unlocked!`,
                              url: `/?view=my_work&workTab=shifts&job=${encodeURIComponent(job.id)}`,
                              jobId: job.id,
                              urgent: true,
                            });
                            void notifyJobApplicationApprovedEmail({
                              workerUid: app.workerId,
                              workerEmail: workerProf?.email,
                              workerName: app.workerName,
                              employerName: myPublicProfile?.displayName || user?.displayName || job.employerName,
                              shopName: job.shopName,
                              jobId: job.id,
                              jobTitle: job.title,
                              payAmount: job.payAmount,
                              payUnit: job.payUnit,
                              shiftTime: job.shiftTime,
                              city: job.city,
                              escrowStatus: updatedJob?.escrowStatus,
                              feeDeducted: feeAmount > 0 ? feeAmount : undefined,
                              applicationId: app.id,
                            });
                            for (const tx of createdTxs) {
                              void notifyWalletTransactionEmail({
                                tx,
                                knownEmails: {
                                  ...(user?.email ? { [uid]: user.email } : {}),
                                  ...(workerProf?.email ? { [app.workerId]: workerProf.email } : {}),
                                },
                                knownNames: {
                                  [uid]: myPublicProfile?.displayName || user?.displayName || 'Employer',
                                  [app.workerId]: app.workerName,
                                },
                              });
                            }
                            if (firestoreOk) {
                              showToast(`${app.workerName} approved & saved to Firebase!`);
                            }
                          } catch (err) {
                            setPublicJobs(prevPubJobs);
                            setEmployerJobs(prevEmpJobs);
                            setFirestoreJobs(prevFbJobs);
                            setApplications(prevApps);
                            setFirestoreApplications(prevFbApps);
                            setMyTransactions(prevTxs);
                            const msg = err instanceof Error ? err.message : '';
                            if (/wallet|balance|acceptance fee/i.test(msg)) {
                              void dispatchServerPush({
                                callerUid: uid,
                                recipientUid: app.workerId,
                                category: 'payments',
                                title: 'Low Wallet Balance — Job Acceptance Blocked',
                                message: `${job.shopName} tried to hire you for "${job.title}". Add at least ${formatINR(feeAmount)} (${feePct}%) to your Wallet and ask them to re-confirm.`,
                                url: '/?view=wallet',
                                jobId: job.id,
                                urgent: true,
                              });
                            }
                            showErrorDialog('Hire Approval Could Not Sync', err);
                          }
                        })();
                      },
                    });
                  }}
                  onOpenJobMessage={(target) => openMessageDrawer(target)}
                  onCompleteRelease={async (job, app) => {
                    if (!uid || !job.assignedWorkerId) return;
                    setSettlementModal({ mode: 'confirm_completion', job, app });
                  }}
                  onRaiseDispute={async (job, reason) => {
                    if (!uid) return;
                    setAppDialog({
                      tone: 'destructive',
                      title: 'Submit Escrow Dispute for Admin Review?',
                      description:
                        'Escrow funds will be paused while an administrator reviews both sides and resolves the shift.',
                      details: [`Job: ${job.title}`, `Reason: ${reason}`],
                      confirmLabel: 'Submit Dispute',
                      cancelLabel: 'Cancel',
                      onConfirm: async () => {
                        const heldTx = mergedMyTransactions.find(
                          (tx) =>
                            tx.jobId === job.id &&
                            tx.type === 'escrow_lock' &&
                            tx.status === 'held'
                        );
                        const fbDisputed = await updateFirestoreJobFields(job.id, {
                          escrowStatus: 'disputed',
                        });
                        const disputedJob: Job = {
                          ...job,
                          escrowStatus: 'disputed',
                          updatedAt: new Date().toISOString(),
                        };
                        setFirestoreJobs((list) =>
                          list.some((j) => j.id === job.id)
                            ? list.map((j) => (j.id === job.id ? disputedJob : j))
                            : [disputedJob, ...list]
                        );
                        setEmployerJobs((list) =>
                          list.map((j) => (j.id === job.id ? disputedJob : j))
                        );
                        const counterpartyUid =
                          uid === job.employerId ? job.assignedWorkerId : job.employerId;
                        if (counterpartyUid) {
                          void sendFirebaseNotification({
                            userId: counterpartyUid,
                            senderUid: uid,
                            senderName: myPublicProfile?.displayName || user?.displayName || 'Member',
                            type: 'dispute_opened',
                            title: `Issue Reported: ${job.title}`,
                            message: reason.slice(0, 420),
                            read: false,
                            jobId: job.id,
                            jobTitle: job.title,
                            targetView: 'my_work',
                          });
                        }
                        if (!fbDisputed) {
                          await raiseJobDispute({
                            job,
                            reporterUid: uid,
                            reason,
                            heldTxId: heldTx?.id,
                          });
                        } else if (isLiveAppsScriptSession()) {
                          void raiseJobDispute({
                            job,
                            reporterUid: uid,
                            reason,
                            heldTxId: heldTx?.id,
                          }).catch(() => {});
                        }
                        showToast('Dispute flagged in Firebase for Admin review.');
                      },
                    });
                  }}
                  onOpenRating={setRatingTarget}
                  onOpenPostFromDraft={(draft) => {
                    if (!requireKycForAction('post_job')) {
                      return;
                    }
                    if (!requireSubscriptionAccess('postJobs')) {
                      return;
                    }
                    setActiveDraft(draft);
                    setPostModalOpen(true);
                  }}
                  onDeleteDraft={(savedAt) => {
                    removeOfflineJobDraft(savedAt);
                    setOfflineDrafts(loadOfflineJobDrafts());
                  }}
                  onOpenTopUp={() => {
                    setAppDialog({
                      tone: 'info',
                      title: 'Top Up Escrow Wallet First',
                      description:
                        'Your wallet balance is lower than this job’s payout. Add funds to lock escrow safely before approving a worker.',
                      confirmLabel: 'Go to Wallet Top-Up',
                      cancelLabel: 'Cancel',
                      onConfirm: () => {
                        navigateTo('wallet');
                        setForceDepositOpen(true);
                      },
                    });
                  }}
                  onEditJob={(job) => {
                    setActiveDraft(null);
                    setEditingJob(job);
                    setPostModalOpen(true);
                  }}
                  onToggleJobStatus={async (job, nextStatus) => {
                    const prevPub = publicJobs;
                    const prevEmp = employerJobs;
                    const prevFb = firestoreJobs;
                    const updatedAt = new Date().toISOString();
                    const patch = (list: Job[]) =>
                      list.map((j) =>
                        j.id === job.id
                          ? { ...j, status: nextStatus, isPublic: nextStatus === 'open', updatedAt }
                          : j
                      );
                    setEmployerJobs(patch);
                    setFirestoreJobs((list) =>
                      list.some((j) => j.id === job.id)
                        ? patch(list)
                        : [{ ...job, status: nextStatus, isPublic: nextStatus === 'open', updatedAt }, ...list]
                    );
                    setPublicJobs((list) =>
                      nextStatus === 'open'
                        ? list.some((j) => j.id === job.id)
                          ? patch(list)
                          : [{ ...job, status: 'open', isPublic: true, updatedAt }, ...list]
                        : list.filter((j) => j.id !== job.id)
                    );
                    try {
                      const fbUpdated = await syncJobToFirestore(job.id, {
                        ...job,
                        status: nextStatus,
                        isPublic: nextStatus === 'open',
                      });
                      const hasScriptSession = isLiveAppsScriptSession();
                      if (hasScriptSession || !fbUpdated) {
                        try {
                          await toggleEmployerJobStatus(job.id, nextStatus);
                        } catch (scriptErr) {
                          if (isSessionExpiredError(scriptErr)) {
                            void handleSignOutRef.current({ reason: 'expired' });
                            return;
                          }
                          if (!fbUpdated || !isTransientTokenVerifyError(scriptErr)) {
                            throw scriptErr;
                          }
                          console.warn('[Job Status] Saved in Firestore; Apps Script sync deferred:', scriptErr);
                        }
                      }
                      void refreshAllData({ silent: true, force: true });
                      showToast(
                        nextStatus === 'paused'
                          ? `Paused "${job.title}".`
                          : `Reopened "${job.title}" live on map.`
                      );
                    } catch (err) {
                      setPublicJobs(prevPub);
                      setEmployerJobs(prevEmp);
                      setFirestoreJobs(prevFb);
                      showErrorDialog('Unable to Update Job Status', err);
                    }
                  }}
                  onDeleteJob={async (job) => {
                    setAppDialog({
                      tone: 'destructive',
                      title: 'Delete Job Listing Permanently?',
                      description: `Are you sure you want to delete "${job.title}"? This removes the listing from Work Workers and your connected Server.`,
                      details: [`Shop: ${job.shopName}`, `City: ${job.city}`],
                      confirmLabel: 'Delete Permanently',
                      cancelLabel: 'Keep Job',
                      onConfirm: async () => {
                        const prevPub = publicJobs;
                        const prevEmp = employerJobs;
                        const prevFb = firestoreJobs;
                        setPublicJobs((list) => list.filter((j) => j.id !== job.id));
                        setEmployerJobs((list) => list.filter((j) => j.id !== job.id));
                        setFirestoreJobs((list) => list.filter((j) => j.id !== job.id));
                        try {
                          const fbDeleted = await deleteJobFromFirestore(job.id);
                          const hasScriptSession = isLiveAppsScriptSession();
                          if (hasScriptSession || !fbDeleted) {
                            try {
                              await deleteJobPosting(job.id);
                            } catch (err) {
                              if (!fbDeleted) throw err;
                              console.warn('[Job Delete] Deleted in Firestore; Apps Script sync deferred:', err);
                            }
                          }
                          void refreshAllData({ silent: true, force: true });
                          showToast(`Deleted "${job.title}".`);
                        } catch (err) {
                          setPublicJobs(prevPub);
                          setEmployerJobs(prevEmp);
                          setFirestoreJobs(prevFb);
                          throw err;
                        }
                      },
                    });
                  }}
                  onWithdrawApplication={async (app) => {
                    setAppDialog({
                      tone: 'destructive',
                      title: 'Withdraw Your Job Application?',
                      description: `You can re-apply later if "${app.jobTitle}" is still open.`,
                      confirmLabel: 'Withdraw Application',
                      cancelLabel: 'Keep Applied',
                      onConfirm: async () => {
                        const prevApps = applications;
                        const prevFbApps = firestoreApplications;
                        setApplications((list) => list.filter((a) => a.id !== app.id));
                        setFirestoreApplications((list) =>
                          list.map((a) =>
                            a.id === app.id
                              ? { ...a, status: 'withdrawn', updatedAt: new Date().toISOString() }
                              : a
                          )
                        );
                        try {
                          const fbOk = await updateFirestoreApplicationStatus(app.id, 'withdrawn');
                          if (!fbOk) {
                            await withdrawApplication(app.id);
                          } else if (isLiveAppsScriptSession()) {
                            void withdrawApplication(app.id).catch(() => {});
                          }
                          showToast(`Withdrew application for "${app.jobTitle}".`);
                        } catch (err) {
                          setApplications(prevApps);
                          setFirestoreApplications(prevFbApps);
                          throw err;
                        }
                      },
                    });
                  }}
                  onVerifyCheckIn={async (job, payload) => {
                    if (!uid) return;
                    const optCheck = validateAndApplyOptimisticOtpPass({
                      job,
                      phase: 'CHK',
                      enteredPin: payload.enteredPin,
                      scannedQr: payload.scannedQr,
                      jobs: mergedJobs,
                    });
                    if (!optCheck.valid) {
                      throw new Error(optCheck.error || 'Incorrect 4-digit Arrival PIN.');
                    }
                    const updatedJob = optCheck.jobs.find((o) => o.id === job.id) || {
                      ...job,
                      status: 'in_progress' as const,
                      checkedInAt: optCheck.verifiedAt,
                      updatedAt: optCheck.verifiedAt,
                    };

                    const fbSaved = await syncJobToFirestore(job.id, updatedJob);
                    if (!fbSaved) {
                      await verifyShiftCheckIn({
                        job,
                        enteredPin: payload.enteredPin,
                        scannedQr: payload.scannedQr,
                        employerId: uid,
                      });
                    } else if (isLiveAppsScriptSession()) {
                      void verifyShiftCheckIn({
                        job,
                        enteredPin: payload.enteredPin,
                        scannedQr: payload.scannedQr,
                        employerId: uid,
                      }).catch((scriptErr) => {
                        if (isSessionExpiredError(scriptErr)) {
                          void handleSignOutRef.current({ reason: 'expired' });
                        }
                      });
                    }

                    setFirestoreJobs((list) =>
                      list.some((j) => j.id === updatedJob.id)
                        ? list.map((j) => (j.id === updatedJob.id ? updatedJob : j))
                        : [updatedJob, ...list]
                    );
                    setEmployerJobs((list) =>
                      list.some((j) => j.id === updatedJob.id)
                        ? list.map((j) => (j.id === updatedJob.id ? updatedJob : j))
                        : [updatedJob, ...list]
                    );
                    setPublicJobs((list) =>
                      list.map((j) => (j.id === updatedJob.id ? updatedJob : j))
                    );
                    if (job.assignedWorkerId) {
                      void sendFirebaseNotification({
                        userId: job.assignedWorkerId,
                        senderUid: uid,
                        senderName: myPublicProfile?.displayName || user?.displayName || job.shopName,
                        type: 'shift_checked_in',
                        title: `Check-In Verified: ${job.title}`,
                        message: `${job.shopName} verified your arrival pass. Your shift is now In Progress.`,
                        read: false,
                        jobId: job.id,
                        jobTitle: job.title,
                        targetView: 'my_work',
                      });
                    }
                    showToast(`Arrival OTP verified! "${job.title}" is now In Progress.`);
                  }}
                  onVerifyEmployerPayout={async (job, payload) => {
                    if (!uid) return;
                    const optPay = validateAndApplyOptimisticOtpPass({
                      job,
                      phase: 'PAY',
                      enteredPin: payload.enteredPin,
                      scannedQr: payload.scannedQr,
                      jobs: mergedJobs,
                    });
                    if (!optPay.valid) {
                      throw new Error(optPay.error || 'Incorrect 4-digit Employer Payout PIN.');
                    }
                    const updatedJob = optPay.jobs.find((o) => o.id === job.id) || {
                      ...job,
                      payoutVerifiedAt: optPay.verifiedAt,
                      updatedAt: optPay.verifiedAt,
                    };

                    const fbSaved = await updateFirestoreJobFields(job.id, {
                      payoutVerifiedAt: optPay.verifiedAt,
                    });
                    if (!fbSaved) {
                      await verifyEmployerPayoutPass({
                        job,
                        enteredPin: payload.enteredPin,
                        scannedQr: payload.scannedQr,
                        workerId: uid,
                      });
                    } else if (isLiveAppsScriptSession()) {
                      void verifyEmployerPayoutPass({
                        job,
                        enteredPin: payload.enteredPin,
                        scannedQr: payload.scannedQr,
                        workerId: uid,
                      }).catch((scriptErr) => {
                        if (isSessionExpiredError(scriptErr)) {
                          void handleSignOutRef.current({ reason: 'expired' });
                        }
                      });
                    }

                    setFirestoreJobs((list) =>
                      list.some((j) => j.id === updatedJob.id)
                        ? list.map((j) => (j.id === updatedJob.id ? updatedJob : j))
                        : [updatedJob, ...list]
                    );
                    setPublicJobs((list) =>
                      list.map((j) => (j.id === updatedJob.id ? updatedJob : j))
                    );
                    setEmployerJobs((list) =>
                      list.map((j) => (j.id === updatedJob.id ? updatedJob : j))
                    );
                    showToast(`Employer Payout Pass verified for "${job.title}"!`);
                  }}
                  onNotify={showToast}
                  pinnedWorkerIds={pinnedWorkerIds}
                  onTogglePinWorker={handleTogglePinWorker}
                  onOpenReceipt={(job) => setSettlementModal({ mode: 'receipt', job })}
                  onRequestConfirm={requestConfirmDialog}
                />
              )}

              {activeView === 'wallet' && (
                <WalletView
                  uid={uid}
                  isAdmin={isAdmin}
                  transactions={reconciledMyTransactions}
                  allAdminTransactions={mergedAdminTransactions}
                  allAdminPaymentRequests={mergedAdminPaymentRequests}
                  allAdminReferralCommissions={adminReferralCommissions}
                  referralCommissions={mergedReferralCommissions}
                  instantReferralTransfers={instantReferralTransfers}
                  allProfiles={mergedPublicProfiles}
                  allUsers={mergedAdminUsers}
                  jobs={adminAllJobs.length > 0 ? adminAllJobs : mergedJobs}
                  availableBalance={walletMetrics.availableBalance}
                  pendingWithdrawalHold={walletMetrics.pendingWithdrawalHold}
                  escrowHeld={walletMetrics.escrowHeld}
                  totalEarned={walletMetrics.totalEarned}
                  referralEarned={walletMetrics.referralEarned}
                  userUpiId={myPrivateUser?.upiId || ''}
                  commerceConfig={commerceConfig}
                  paymentRequests={mergedPaymentRequests}
                  onRequireAuth={() => openAuthModal({ initialTab: 'signin' })}
                  onOpenSubscriptions={() => navigateTo('subscriptions')}
                  onOpenReferrals={() => navigateTo('referrals')}
                  onOpenAdminWallets={() => {
                    setAdminConsoleTab('wallets');
                    navigateTo('admin');
                  }}
                  forceOpenDeposit={forceDepositOpen}
                  onCloseForceDeposit={() => setForceDepositOpen(false)}
                  onSubmitWalletTopupProof={handleSubmitWalletTopupProof}
                  onSubmitWithdrawalRequest={handleSubmitWithdrawalRequest}
                  onDeposit={async (amount, method: PaymentMethod, reference) => {
                    if (!uid) return;
                    const nowIso = new Date().toISOString();
                    const txPayload = {
                      uid,
                      type: 'deposit' as const,
                      method,
                      amount,
                      reference,
                      label: `Wallet top-up via ${method.toUpperCase()}`,
                    };
                    setMyTransactions((prev) => [
                      {
                        id: `temp_tx_${Date.now().toString(36)}`,
                        fromUid: 'external',
                        toUid: uid,
                        participantIds: [uid],
                        type: 'deposit',
                        method,
                        amount,
                        status: 'completed',
                        reference,
                        label: txPayload.label,
                        createdAt: nowIso,
                        updatedAt: nowIso,
                      },
                      ...prev,
                    ]);
                    await enqueueSyncTask({
                      kind: 'wallet_transaction',
                      label: `Wallet Deposit (${formatINR(amount)})`,
                      uid,
                      payload: txPayload as unknown as Record<string, unknown>,
                      attachments: [],
                      initialStatus: isOnline ? 'queued' : 'paused_offline',
                    });
                    showToast(`₹${amount} deposit queued! Syncing in background…`);
                    if (isOnline) void processSyncQueueRef.current?.();
                  }}
                  onWithdraw={async (amount, upiId) => {
                    if (!uid) return;
                    if (!requireSubscriptionAccess('walletWithdrawals')) {
                      return;
                    }
                    const nowIso = new Date().toISOString();
                    const refCode = `WD-${Date.now().toString().slice(-6)}`;
                    const txPayload = {
                      uid,
                      type: 'withdrawal' as const,
                      method: 'upi' as const,
                      amount,
                      reference: refCode,
                      label: `UPI withdrawal to ${upiId}`,
                    };
                    setMyTransactions((prev) => [
                      {
                        id: `temp_wd_${Date.now().toString(36)}`,
                        fromUid: uid,
                        toUid: 'external_upi',
                        participantIds: [uid],
                        type: 'withdrawal',
                        method: 'upi',
                        amount,
                        status: 'completed',
                        reference: refCode,
                        label: txPayload.label,
                        createdAt: nowIso,
                        updatedAt: nowIso,
                      },
                      ...prev,
                    ]);
                    await enqueueSyncTask({
                      kind: 'wallet_transaction',
                      label: `UPI Withdrawal (${formatINR(amount)})`,
                      uid,
                      payload: txPayload as unknown as Record<string, unknown>,
                      attachments: [],
                      initialStatus: isOnline ? 'queued' : 'paused_offline',
                    });
                    showToast(`₹${amount} withdrawal submitted! Syncing in background…`);
                    if (isOnline) void processSyncQueueRef.current?.();
                  }}
                />
              )}

              {activeView === 'referrals' && (
                <ReferralTreeView
                  uid={uid}
                  isAdmin={isAdmin}
                  profile={myPublicProfile}
                  publicProfiles={mergedPublicProfiles}
                  commerceConfig={commerceConfig}
                  referralCommissions={mergedReferralCommissions}
                  allAdminReferralCommissions={mergedAdminReferralCommissions}
                  availableWalletBalance={effectiveWalletDisplayBalance}
                  appShareUrl={effectiveAppShareUrl}
                  onRequireAuth={() => openAuthModal({ initialTab: 'signup' })}
                  onOpenWallet={() => navigateTo('wallet')}
                  onOpenSubscriptions={() => navigateTo('subscriptions')}
                  onOpenAdminWallets={() => {
                    setAdminConsoleTab('wallets');
                    navigateTo('admin');
                  }}
                  onNotify={showToast}
                />
              )}

              {activeView === 'subscriptions' && (
                <SubscriptionsReferralsView
                  uid={uid}
                  profile={myPublicProfile}
                  privateUser={myPrivateUser}
                  publicProfiles={mergedPublicProfiles}
                  commerceConfig={commerceConfig}
                  appShareUrl={effectiveAppShareUrl}
                  paymentRequests={mergedPaymentRequests}
                  referralCommissions={mergedReferralCommissions}
                  onRequireAuth={() => openAuthModal({ initialTab: 'signup' })}
                  onOpenProfileSettings={() => openSettingsSubscreen('profile')}
                  onOpenWallet={() => navigateTo('wallet')}
                  onOpenReferrals={() => navigateTo('referrals')}
                  onSubmitSubscriptionPayment={handleSubmitSubscriptionPayment}
                  walletBalance={walletMetrics.availableBalance}
                  onPaySubscriptionWithWallet={handlePaySubscriptionWithWallet}
                  onNotify={showToast}
                />
              )}

              {activeView === 'resume' && (
                <PublicResumeView
                  profile={
                    (activeResumeUid
                      ? mergedPublicProfiles.find((p) => p.uid === activeResumeUid) ||
                        (myPublicProfile?.uid === activeResumeUid ? myPublicProfile : null)
                      : myPublicProfile) || null
                  }
                  jobs={mergedJobs}
                  reviews={mergedReviews}
                  profiles={mergedPublicProfiles}
                  referralCommissions={
                    isAdmin ? mergedAdminReferralCommissions : mergedReferralCommissions
                  }
                  commerceConfig={commerceConfig}
                  instantReferralRules={instantReferralRules}
                  appShareUrl={publicConfig.APP_SHARE_URL || undefined}
                  isOwnProfile={Boolean(uid && (activeResumeUid ? activeResumeUid === uid : true))}
                  onBack={handleGoBack}
                  onEditProfile={() => openSettingsSubscreen('profile')}
                  onSelectMember={(memberUid) => openProfileHistory(memberUid)}
                  onNotify={showToast}
                />
              )}

              {activeView === 'apply_job' && (() => {
                const applyTargetJob = activeApplyJobId
                  ? mergedJobs.find((j) => j.id === activeApplyJobId) || null
                  : null;
                const existingAppForApply =
                  applyTargetJob && uid
                    ? mergedApplications.find(
                        (a) => a.jobId === applyTargetJob.id && a.workerId === uid
                      ) || null
                    : null;
                return (
                  <AcceptApplyJobPage
                    job={applyTargetJob}
                    currentUserId={uid}
                    myPublicProfile={myPublicProfile}
                    myPrivateUser={myPrivateUser}
                    commerceConfig={commerceConfig}
                    existingApplication={existingAppForApply}
                    onBack={handleGoBack}
                    onRequireAuth={() => {
                      openAuthModal({
                        initialTab: 'signup',
                        pendingJob: applyTargetJob,
                        context: applyTargetJob
                          ? `Continue with Google to apply for "${applyTargetJob.title}" at ${applyTargetJob.shopName}.`
                          : 'Continue with Google to apply for jobs.',
                      });
                    }}
                    onOpenMyResume={() => {
                      if (uid) openResumePage(uid);
                    }}
                    onOpenAddQualifications={() => openSettingsSubscreen('profile')}
                    onOpenMyWork={() => navigateTo('my_work', { workTab: 'shifts' })}
                    onOpenKyc={() => openSettingsSubscreen('verification')}
                    onOpenSubscriptions={() => navigateTo('subscriptions')}
                    onSaveQualifications={async (nextQualifications) => {
                      if (!uid) return;
                      setMyPublicProfile((prev) =>
                        prev ? { ...prev, qualifications: nextQualifications } : prev
                      );
                      setPublicProfiles((prev) =>
                        prev.map((p) =>
                          p.uid === uid ? { ...p, qualifications: nextQualifications } : p
                        )
                      );
                      await enqueueSyncTask({
                        kind: 'qualifications_save',
                        label: 'Save Qualification Details',
                        uid,
                        payload: {
                          pub: { qualifications: nextQualifications },
                          priv: {},
                        },
                        attachments: [],
                        initialStatus: isOnline ? 'queued' : 'paused_offline',
                      });
                      showToast(
                        isOnline
                          ? 'Qualification saved! You can now apply for this job.'
                          : 'Qualification saved offline — will sync when online.'
                      );
                      if (isOnline) void processSyncQueueRef.current?.();
                    }}
                    onApplyJob={async (job, note, eta, workerPhone) => {
                      if (!uid) return;
                      const priorApps = mergedApplications.filter(
                        (a) => a.jobId === job.id && a.workerId === uid
                      );
                      const hasActiveApp = priorApps.some(
                        (a) => a.status !== 'withdrawn' && a.status !== 'rejected'
                      );
                      if (hasActiveApp) {
                        navigateTo('my_work', { workTab: 'shifts' });
                        showToast('You have already applied for this job.');
                        return;
                      }
                      const isReapply = priorApps.length > 0;
                      const qualGate = evaluateQualificationGate(
                        job,
                        myPublicProfile?.qualifications,
                        isAdmin
                      );
                      if (!qualGate.canApply) {
                        throw new Error(qualGate.reason);
                      }
                      const applicantName = getPublicDisplayName(
                        myPublicProfile,
                        user?.displayName || 'Worker'
                      );
                      const nowIso = new Date().toISOString();
                      const applyPayload = {
                        job,
                        workerId: uid,
                        workerName: applicantName,
                        workerVerified: myPublicProfile?.verificationStatus === 'verified',
                        workerPhone,
                        note,
                        eta,
                        isReapply,
                      };

                      // Save directly to Firebase Firestore first when online so errors stay visible on the form
                      let savedFbApp: Application | null = null;
                      if (isOnline && isFirebaseConfigured() && getCurrentFirebaseUser()) {
                        savedFbApp = await createFirestoreApplication({
                          jobId: job.id,
                          jobTitle: job.title,
                          employerId: job.employerId,
                          workerId: uid,
                          workerName: applicantName,
                          workerVerified: applyPayload.workerVerified,
                          workerPhone,
                          note,
                          eta,
                          otpVerified: true,
                          isReapply,
                        });
                        if (!savedFbApp) {
                          throw new Error(
                            'Unable to submit your application right now. Please check your connection and try again.'
                          );
                        }
                        setFirestoreApplications((prev) => [
                          savedFbApp!,
                          ...prev.filter((a) => a.id !== savedFbApp!.id),
                        ]);
                        setApplications((prev) => [
                          savedFbApp!,
                          ...prev.filter((a) => a.id !== savedFbApp!.id),
                        ]);
                      } else {
                        const tempApp: Application = {
                          id: `temp_app_${Date.now().toString(36)}`,
                          jobId: job.id,
                          jobTitle: job.title,
                          employerId: job.employerId,
                          workerId: uid,
                          workerName: applicantName,
                          workerVerified: applyPayload.workerVerified,
                          workerPhone,
                          note,
                          eta,
                          status: 'pending',
                          createdAt: nowIso,
                          updatedAt: nowIso,
                        };
                        setApplications((prev) => [tempApp, ...prev]);
                      }

                      if (savedFbApp) {
                        if (job.employerId) {
                          void sendFirebaseNotification({
                            userId: job.employerId,
                            senderUid: uid,
                            senderName: applicantName,
                            type: 'job_applied',
                            title: `New Applicant: ${applicantName}`,
                            message: `Applied for "${job.title}" (ETA: ${eta}). Tap to review & approve.`,
                            read: false,
                            jobId: job.id,
                            jobTitle: job.title,
                            targetView: 'my_work',
                          });
                          void dispatchServerPush({
                            callerUid: uid,
                            recipientUid: job.employerId,
                            category: 'jobs',
                            title: `New Applicant: ${applicantName}`,
                            message: `Applied for "${job.title}" (ETA: ${eta}). Tap to review & approve.`,
                            url: `/?view=my_work&workTab=hiring&job=${encodeURIComponent(job.id)}`,
                            jobId: job.id,
                            urgent: true,
                          });
                          void notifyJobApplicationReceivedEmail({
                            employerUid: job.employerId,
                            employerName: job.employerName,
                            workerName: applicantName,
                            workerPhone,
                            jobId: job.id,
                            jobTitle: job.title,
                            shopName: job.shopName,
                            eta,
                            note,
                            applicationId: savedFbApp.id,
                          });
                        }
                        showToast(`Applied for "${job.title}"! Track approval under My Shifts.`);
                        navigateTo('my_work', { workTab: 'shifts' });
                      } else {
                        showToast(
                          isOnline
                            ? `Applied instantly for "${job.title}"! Syncing in background…`
                            : `Offline — application for "${job.title}" saved to Sync Queue.`
                        );
                        navigateTo('my_work', { workTab: 'shifts' });
                        void enqueueSyncTask({
                          kind: 'job_apply',
                          label: `Apply: ${job.title}`,
                          uid,
                          payload: applyPayload as unknown as Record<string, unknown>,
                          attachments: [],
                          initialStatus: isOnline ? 'queued' : 'paused_offline',
                        }).then(() => {
                          if (isOnline) void processSyncQueueRef.current?.();
                        });
                      }
                    }}
                  />
                );
              })()}

              {activeView === 'network' && (() => {
                const networkAccess = uid
                  ? evaluateUserSubscriptionAccess(
                      myPublicProfile,
                      myPrivateUser,
                      commerceConfig,
                      'networkDirectory'
                    )
                  : null;
                return (
                  <div className="space-y-4">
                    {networkAccess?.locked && (
                      <SubscriptionLockGate
                        evaluation={networkAccess}
                        commerceConfig={commerceConfig}
                        variant="inline"
                        onOpenPlans={() => navigateTo('subscriptions')}
                      />
                    )}
                    <NetworkView
                      currentUid={uid}
                      currentProfile={myPublicProfile}
                      profiles={mergedPublicProfiles}
                      connections={connections}
                      reviews={reviews}
                      jobs={mergedJobs}
                      pinnedWorkerIds={pinnedWorkerIds}
                      liveStatuses={liveMemberStatuses}
                      language={language}
                      onRequireAuth={() => openAuthModal({ initialTab: 'signin' })}
                      onOpenProfileHistory={openProfileHistory}
                      onOpenResume={openResumePage}
                      onOpenDirectMessage={(member) => {
                        openMessageDrawer({
                          jobId: 'direct',
                          jobTitle: 'Direct Network Chat',
                          recipientUid: member.uid,
                          recipientName: getPublicDisplayName(member),
                        });
                      }}
                      onOpenInviteWorker={(worker) => {
                        if (!requireSubscriptionAccess('hireAndInvite')) return;
                        setInviteWorkerTarget(worker);
                      }}
                      onTogglePinWorker={handleTogglePinWorker}
                      onToggleMyAvailability={async () => {
                        if (!uid || !myPublicProfile || isAdmin) return;
                        const nextAvail = !myPublicProfile.availableForWork;
                        setMyPublicProfile((prev) => (prev ? { ...prev, availableForWork: nextAvail } : prev));
                        void updateRealtimeStatus(uid, {
                          state: nextAvail ? 'online' : 'busy',
                          availableForWork: nextAvail,
                          networkIdentity: currentNetworkIdentity,
                          workIntent: effectiveWorkIntent,
                        });
                        await updateUserProfile(uid, { availableForWork: nextAvail }, {});
                        await refreshAllData({ silent: true, force: true });
                        showToast(
                          nextAvail
                            ? 'Live status updated: Available for Work.'
                            : 'Live status updated: Busy.'
                        );
                      }}
                      onToggleConnect={async (target) => {
                        if (!uid) return;
                        if (!requireSubscriptionAccess('networkDirectory')) return;
                        const existingConn = connections.find((c) => c.targetUid === target.uid);
                        const added = await toggleConnection({
                          existingConnectionId: existingConn?.id,
                          followerUid: uid,
                          targetUid: target.uid,
                          targetName: target.displayName,
                          targetRole: target.role,
                        });
                        await refreshAllData({ silent: true });
                        showToast(
                          added
                            ? `Connected with ${target.displayName}`
                            : `Removed ${target.displayName} from network`
                        );
                      }}
                    />
                  </div>
                );
              })()}

              {activeView === 'admin' && (
                <AdminDashboardView
                  isAdmin={isAdmin}
                  isPrimeAdmin={isPrimeAdmin}
                  currentAdminUid={uid}
                  initialTab={adminConsoleTab}
                  onTabChange={setAdminConsoleTab}
                  onNavigateAdminTarget={(target) =>
                    handleAdminNavTarget({
                      view: target.view,
                      settingsSection: target.settingsSection,
                      controllerTab: target.controllerTab,
                    })
                  }
                  onOpenCommandPalette={() => setCommandPaletteOpen(true)}
                  inspectUserRequest={inspectUserRequest}
                  users={mergedAdminUsers}
                  profiles={mergedPublicProfiles}
                  jobs={adminAllJobs.length > 0 ? adminAllJobs : mergedJobs}
                  transactions={mergedAdminTransactions}
                  paymentRequests={mergedAdminPaymentRequests}
                  referralCommissions={adminReferralCommissions}
                  storageBreakdown={storageBreakdown}
                  storageBreakdownLoading={storageBreakdownLoading}
                  onRefreshStorageBreakdown={handleRefreshStorageBreakdown}
                  onCleanupInactiveUsers={handleCleanupOneYearInactiveUsers}
                  onHyperResetPlatform={handleHyperResetPlatform}
                  instantReferralTransfers={instantReferralTransfers}
                  instantReferralRules={instantReferralRules}
                  instantReferralRetryQueue={instantReferralRetryQueue}
                  instantReferralsLoading={instantReferralsLoading}
                  onSaveInstantReferralRules={async (nextRules, syncProToCommerce) => {
                    const saved = await saveInstantReferralRules(
                      nextRules,
                      user?.email || undefined
                    );
                    setInstantReferralRules(saved);
                    if (syncProToCommerce) {
                      const nextCommerce: PlatformCommerceConfig = {
                        ...commerceConfig,
                        referralCommissionPercent: saved.proL1Pct,
                        referralL2Percent: saved.proL2Pct,
                        referralL3Percent: saved.proL3Pct,
                        referredUserBonusPercent: saved.proBuyerBonusPct,
                      };
                      const commRes = await saveControllerCommerceConfig(nextCommerce);
                      setLocalCommerceCache(commRes.config);
                      setPublicConfig((prev) => ({ ...prev, ...commRes.publicConfig }));
                    }
                    showToast('Instant referral rules updated live.');
                  }}
                  onFlushInstantReferralQueue={async () => {
                    const res = await flushInstantReferralRetryQueue(true);
                    await refreshInstantReferralsData();
                    showToast(
                      res.processed > 0
                        ? `Settled ${res.processed} queued referral batch(es).`
                        : res.remaining === 0
                        ? 'Retry queue is already clear.'
                        : `${res.remaining} batch(es) still retrying.`
                    );
                  }}
                  onSyncInstantReferralsToCore={async () => {
                    const res = await syncInstantTransfersToCoreWallet({
                      records: instantReferralTransfers,
                      existingTransactions: adminTransactions,
                      maxPerPass: 15,
                    });
                    await refreshInstantReferralsData();
                    if (res.syncedCount > 0) {
                      void refreshAllData({ silent: true, force: true });
                    }
                    showToast(
                      res.syncedCount > 0
                        ? `Mirrored ${res.syncedCount} instant referral credit(s) into Core Wallet.`
                        : 'All instant referral credits are already synced.'
                    );
                  }}
                  onReconcileMissedReferrals={async () => {
                    const res = await reconcileMissedInstantReferrals({
                      profiles: mergedPublicProfiles,
                      privateUsers: mergedAdminUsers,
                      existingLedger: instantReferralTransfers,
                      rules: instantReferralRules,
                      commerceConfig,
                    });
                    await refreshInstantReferralsData();
                    showToast(
                      res.transfersSettled > 0
                        ? `Reconciled ${res.transfersSettled} missed referral transfer(s) (${formatINR(res.totalAmount)}).`
                        : `Scanned ${res.membersScanned} referred member(s) — all caught up.`
                    );
                  }}
                  onRefreshInstantReferrals={refreshInstantReferralsData}
                  driveFiles={mergedDriveFiles}
                  onBulkSyncUsersToDriveAndSheet={handleBulkSyncUsersToDriveAndSheet}
                  commerceConfig={commerceConfig}
                  onSaveCommerceConfig={async (nextCommerce) => {
                    const saved = await saveControllerCommerceConfig({
                      ...nextCommerce,
                      updatedBy: user?.email || undefined,
                    });
                    handleCommerceConfigSaved(saved.publicConfig, saved.config);
                  }}
                  appsScriptConnected={Boolean(appsScriptUrl)}
                  hasEnvMapsKey={Boolean(effectiveEnvMapsKey)}
                  publicConfig={publicConfig}
                  onConfigUpdated={handleConfigUpdated}
                  onNotify={showToast}
                  onReviewPaymentRequest={handleReviewPaymentRequest}
                  onMarkCommissionPaid={handleMarkCommissionPaid}
                  onDeleteUserKyc={handleDeleteUserKyc}
                  onDeletePaymentRequest={handleDeletePaymentRequest}
                  onDeleteReferralCommission={handleDeleteReferralCommission}
                  firestoreAppsCount={firestoreApplications.length}
                  firestoreReviewsCount={firestoreReviews.length}
                  firestoreWalletPaymentsCount={firestoreWalletPayments.length}
                  activeMapsKeyIndex={safeMapsKeyIndex}
                  onShiftMapsKey={handleShiftMapsKey}
                  onApproveVerification={async (targetUid) => {
                    if (!uid) return;
                    let prevUser: PrivateUser | null = null;
                    let prevPub: PublicProfile | null = null;
                    const decidedAtIso = new Date().toISOString();
                    const decidedLabel = formatExactKycTimestamp(decidedAtIso);
                    const reviewerName = user?.displayName || 'Platform Admin';
                    const approvalNote = 'Verified by platform admin.';
                    const targetSnapshot = mergedAdminUsers.find((u) => u.uid === targetUid);
                    const normalizedDocs = normalizePrivateKycDocuments(targetSnapshot);
                    const stampedDocs = stampKycDocumentsDecision(normalizedDocs, {
                      decision: 'verified',
                      decidedAtIso,
                      reviewedBy: reviewerName,
                      note: approvalNote,
                    });
                    const primaryDoc = stampedDocs[0] || targetSnapshot?.kycDocuments?.[0];
                    const docType = primaryDoc?.docType || targetSnapshot?.idType;
                    const docLabel = formatKycDocLabel(docType);
                    const docNumberMasked =
                      primaryDoc?.docNumberMasked ||
                      targetSnapshot?.aadhaarMasked ||
                      (targetSnapshot?.idLastFour ? `••••${targetSnapshot.idLastFour}` : undefined);
                    setAdminUsers((prev) => {
                      prevUser = prev.find((u) => u.uid === targetUid) || null;
                      return prev.map((u) =>
                        u.uid === targetUid
                          ? {
                              ...u,
                              verificationStatus: 'verified',
                              verificationNote: approvalNote,
                              aadhaarLocked: true,
                              ...(stampedDocs.length > 0 ? { kycDocuments: stampedDocs } : {}),
                            }
                          : u
                      );
                    });
                    if (targetUid === uid) {
                      setMyPrivateUser((prev) =>
                        prev
                          ? {
                              ...prev,
                              verificationStatus: 'verified',
                              verificationNote: approvalNote,
                              aadhaarLocked: true,
                              ...(stampedDocs.length > 0 ? { kycDocuments: stampedDocs } : {}),
                            }
                          : prev
                      );
                    }
                    setPublicProfiles((prev) => {
                      prevPub = prev.find((p) => p.uid === targetUid) || null;
                      return prev.map((p) => (p.uid === targetUid ? { ...p, verificationStatus: 'verified' } : p));
                    });
                    const fbApproved = await adminUpdateUserVerificationInFirestore({
                      targetUid,
                      status: 'verified',
                      note: approvalNote,
                      kycDocuments: stampedDocs.length > 0 ? stampedDocs : undefined,
                    });
                    try {
                      await adminUpdateVerification({
                        adminUid: uid,
                        targetUid,
                        status: 'verified',
                        note: approvalNote,
                      });
                    } catch (err) {
                      if (!fbApproved) {
                        if (prevUser) {
                          const restore = prevUser;
                          setAdminUsers((prev) => prev.map((u) => (u.uid === targetUid ? restore : u)));
                          if (targetUid === uid) setMyPrivateUser(restore);
                        }
                        if (prevPub) {
                          const restore = prevPub;
                          setPublicProfiles((prev) => prev.map((p) => (p.uid === targetUid ? restore : p)));
                        }
                        throw err;
                      }
                    }
                    void enqueueDeliveryPopup(
                      buildKycDecisionPopup({
                        recipientUid: targetUid,
                        senderUid: uid,
                        senderName: reviewerName,
                        decision: 'verified',
                        docType,
                        docNumberMasked,
                        note: approvalNote,
                        decidedAtIso,
                      })
                    );
                    void sendFirebaseNotification({
                      userId: targetUid,
                      senderUid: uid,
                      senderName: reviewerName,
                      type: 'verification_update',
                      title: `${docLabel} Approved ✓`,
                      message: `Your ${docLabel}${docNumberMasked ? ` (${docNumberMasked})` : ''} was verified and approved by ${reviewerName} on ${decidedLabel}. Your Verified badge is now live.`,
                      read: false,
                      targetView: 'profile',
                    });
                    void dispatchServerPush({
                      callerUid: uid,
                      recipientUid: targetUid,
                      category: 'jobs',
                      title: 'Your KYC is Approved! ✓',
                      message: `${docLabel} approved on ${decidedLabel}. Your Verified badge is now active.`,
                      url: '/?view=profile&section=verification',
                      urgent: true,
                    });
                    void refreshAllData({ silent: true });
                    showToast(`Member verified (${docLabel} approved at ${decidedLabel}).`);
                  }}
                  onRejectVerification={async (targetUid, note) => {
                    if (!uid) return;
                    let prevUser: PrivateUser | null = null;
                    let prevPub: PublicProfile | null = null;
                    const decidedAtIso = new Date().toISOString();
                    const decidedLabel = formatExactKycTimestamp(decidedAtIso);
                    const reviewerName = user?.displayName || 'Platform Admin';
                    const targetSnapshot = mergedAdminUsers.find((u) => u.uid === targetUid);
                    const normalizedDocs = normalizePrivateKycDocuments(targetSnapshot);
                    const stampedDocs = stampKycDocumentsDecision(normalizedDocs, {
                      decision: 'rejected',
                      decidedAtIso,
                      reviewedBy: reviewerName,
                      note,
                    });
                    const primaryDoc = stampedDocs[0] || targetSnapshot?.kycDocuments?.[0];
                    const docType = primaryDoc?.docType || targetSnapshot?.idType;
                    const docLabel = formatKycDocLabel(docType);
                    const docNumberMasked =
                      primaryDoc?.docNumberMasked ||
                      targetSnapshot?.aadhaarMasked ||
                      (targetSnapshot?.idLastFour ? `••••${targetSnapshot.idLastFour}` : undefined);
                    setAdminUsers((prev) => {
                      prevUser = prev.find((u) => u.uid === targetUid) || null;
                      return prev.map((u) =>
                        u.uid === targetUid
                          ? {
                              ...u,
                              verificationStatus: 'rejected',
                              verificationNote: note,
                              ...(stampedDocs.length > 0 ? { kycDocuments: stampedDocs } : {}),
                            }
                          : u
                      );
                    });
                    if (targetUid === uid) {
                      setMyPrivateUser((prev) =>
                        prev
                          ? {
                              ...prev,
                              verificationStatus: 'rejected',
                              verificationNote: note,
                              ...(stampedDocs.length > 0 ? { kycDocuments: stampedDocs } : {}),
                            }
                          : prev
                      );
                    }
                    setPublicProfiles((prev) => {
                      prevPub = prev.find((p) => p.uid === targetUid) || null;
                      return prev.map((p) => (p.uid === targetUid ? { ...p, verificationStatus: 'rejected' } : p));
                    });
                    const fbRejected = await adminUpdateUserVerificationInFirestore({
                      targetUid,
                      status: 'rejected',
                      note,
                      kycDocuments: stampedDocs.length > 0 ? stampedDocs : undefined,
                    });
                    try {
                      await adminUpdateVerification({
                        adminUid: uid,
                        targetUid,
                        status: 'rejected',
                        note,
                      });
                    } catch (err) {
                      if (!fbRejected) {
                        if (prevUser) {
                          const restore = prevUser;
                          setAdminUsers((prev) => prev.map((u) => (u.uid === targetUid ? restore : u)));
                          if (targetUid === uid) setMyPrivateUser(restore);
                        }
                        if (prevPub) {
                          const restore = prevPub;
                          setPublicProfiles((prev) => prev.map((p) => (p.uid === targetUid ? restore : p)));
                        }
                        throw err;
                      }
                    }
                    void enqueueDeliveryPopup(
                      buildKycDecisionPopup({
                        recipientUid: targetUid,
                        senderUid: uid,
                        senderName: reviewerName,
                        decision: 'rejected',
                        docType,
                        docNumberMasked,
                        note,
                        decidedAtIso,
                      })
                    );
                    void sendFirebaseNotification({
                      userId: targetUid,
                      senderUid: uid,
                      senderName: reviewerName,
                      type: 'verification_update',
                      title: `${docLabel} Needs Resubmission`,
                      message: `Reviewed by ${reviewerName} on ${decidedLabel}. ${note || 'Please update your KYC details and photo to complete verification.'}`,
                      read: false,
                      targetView: 'profile',
                    });
                    void dispatchServerPush({
                      callerUid: uid,
                      recipientUid: targetUid,
                      category: 'jobs',
                      title: 'KYC Needs Resubmission',
                      message: `${docLabel} reviewed on ${decidedLabel}. ${note || 'Please update your KYC details and photo.'}`,
                      url: '/?view=profile&section=verification',
                      urgent: true,
                    });
                    void refreshAllData({ silent: true });
                    showToast('Verification rejected with feedback and alert sent.');
                  }}
                  onReviewQualification={async (params) => {
                    await adminReviewQualification({
                      ...params,
                      reviewerEmail: user?.email || undefined,
                    });
                    if (uid) {
                      void dispatchServerPush({
                        callerUid: uid,
                        recipientUid: params.targetUid,
                        category: 'jobs',
                        title:
                          params.decision === 'approved'
                            ? 'Qualification Document Approved ✓'
                            : 'Qualification Document Needs Attention',
                        message:
                          params.decision === 'approved'
                            ? 'Admin approved your qualification document. It is now visible to employers.'
                            : params.rejectionReason || 'Admin rejected your uploaded qualification document.',
                        url: '/?view=settings',
                        urgent: true,
                      });
                    }
                    void refreshAllData({ silent: true, force: true });
                    showToast(
                      params.decision === 'approved'
                        ? 'Qualification approved & published to employers.'
                        : 'Qualification rejected with note.'
                    );
                  }}
                  onAdjustUserWallet={async (params) => {
                    const tx = await adminAdjustUserWallet(params);
                    setAdminTransactions((prev) => [tx, ...prev.filter((t) => t.id !== tx.id)]);
                    void createFirestoreTransaction(tx);
                    const targetProf = mergedPublicProfiles.find((p) => p.uid === params.targetUid);
                    void notifyWalletTransactionEmail({
                      tx,
                      knownEmails: targetProf?.email ? { [params.targetUid]: targetProf.email } : undefined,
                      knownNames: targetProf?.displayName ? { [params.targetUid]: targetProf.displayName } : undefined,
                    });
                    if (uid) {
                      void dispatchServerPush({
                        callerUid: uid,
                        recipientUid: params.targetUid,
                        category: 'payments',
                        title:
                          params.actionType === 'credit'
                            ? `Wallet Credited ${formatINR(params.amount)}`
                            : params.actionType === 'debit'
                            ? `Wallet Debited ${formatINR(params.amount)}`
                            : `Direct UPI Payout Issued ${formatINR(params.amount)}`,
                        message: tx.label,
                        url: '/?view=wallet',
                        urgent: true,
                      });
                      void enqueueDeliveryPopup(
                        buildWalletAdjustedPopup({
                          recipientUid: params.targetUid,
                          senderUid: uid,
                          senderName: user?.displayName || 'Platform Admin',
                          actionType: params.actionType,
                          amount: params.amount,
                          label: tx.label,
                        })
                      );
                    }
                    void refreshAllData({ silent: true, force: true });
                    showToast(
                      params.actionType === 'credit'
                        ? `Credited ${formatINR(params.amount)} to member Wallet.`
                        : params.actionType === 'debit'
                        ? `Debited ${formatINR(params.amount)} from member Wallet.`
                        : `Recorded direct UPI payout of ${formatINR(params.amount)}.`
                    );
                  }}
                  onUpdateUserMembership={async (params) => {
                    await adminUpdateUserMembership(params);
                    if (params.subscriptionStatus === 'active') {
                      const targetProf = publicProfiles.find((p) => p.uid === params.targetUid);
                      const targetPriv = adminUsers.find((u) => u.uid === params.targetUid);
                      const matchedPlan = commerceConfig.subscriptionPlans.find(
                        (pl) =>
                          (params.subscriptionPlanId && pl.id === params.subscriptionPlanId) ||
                          (params.subscriptionPlanName &&
                            pl.name.toLowerCase() === params.subscriptionPlanName.toLowerCase())
                      );
                      const planAmount = matchedPlan?.priceInr || 0;
                      if (targetProf && planAmount > 0) {
                        void processProPlanInstantReferral({
                          payerProfile: targetProf,
                          payerPrivate: targetPriv,
                          planName:
                            params.subscriptionPlanName || matchedPlan?.name || 'Pro Membership',
                          planAmount,
                          sourceRefId: `ADM-SUB-${params.targetUid.slice(-4).toUpperCase()}-${Date.now().toString().slice(-4)}`,
                          referralCodeUsed: targetPriv?.referredByCode,
                          alreadySettledOnCoreServer: isLiveAppsScriptSession(),
                          profiles: publicProfiles,
                          privateUsers: adminUsers,
                          existingLedger: instantReferralTransfers,
                          rulesOverride: instantReferralRules,
                          commerceConfig,
                        })
                          .then((refRes) => {
                            if (refRes?.records?.length) {
                              emitDeliveryPopupsForReferralRecords(refRes.records);
                            }
                          })
                          .catch(() => {});
                      }
                    }
                    if (uid) {
                      void dispatchServerPush({
                        callerUid: uid,
                        recipientUid: params.targetUid,
                        category: 'payments',
                        title: `Membership Updated: ${params.subscriptionStatus.toUpperCase()}`,
                        message:
                          params.subscriptionStatus === 'active'
                            ? `Admin activated ${params.subscriptionPlanName || 'Pro Membership'}.`
                            : `Admin updated your membership status to ${params.subscriptionStatus}.`,
                        url: '/?view=subscriptions',
                        urgent: true,
                      });
                    }
                    void refreshAllData({ silent: true, force: true });
                    showToast('Member subscription & role updated.');
                  }}
                  onToggleSuspend={async (targetUid, suspend) => {
                    setAdminUsers((prev) =>
                      prev.map((u) => (u.uid === targetUid ? { ...u, isSuspended: suspend, accountStatus: suspend ? 'suspended' : 'active' } : u))
                    );
                    const fbSuspended = await adminToggleSuspendUserInFirestore(targetUid, suspend);
                    try {
                      await adminToggleUserSuspension({ targetUid, suspend });
                    } catch (err) {
                      if (!fbSuspended) throw err;
                    }
                    void refreshAllData({ silent: true });
                    showToast(suspend ? 'Account suspended.' : 'Account restored.');
                  }}
                  onToggleCoAdmin={async (targetUser, makeAdmin) => {
                    if (!isPrimeAdmin) {
                      showToast('Only the Prime Super Admin can grant or revoke Co-Admin access.');
                      return;
                    }
                    const targetEmail = (
                      targetUser.email ||
                      mergedPublicProfiles.find((p) => p.uid === targetUser.uid)?.email ||
                      ''
                    )
                      .trim()
                      .toLowerCase();
                    if (!targetEmail || !targetEmail.includes('@')) {
                      showToast('This member needs a valid email before updating Co-Admin access.');
                      return;
                    }
                    if (isPrimeAdminEmail(targetEmail) && !makeAdmin) {
                      showToast('Prime Super Admin cannot be revoked.');
                      return;
                    }
                    const prof = mergedPublicProfiles.find((p) => p.uid === targetUser.uid);
                    if (makeAdmin) {
                      await registerAdminAccount({
                        uid: targetUser.uid,
                        displayName:
                          prof?.displayName || targetEmail.split('@')[0] || 'Co-Admin Member',
                        email: targetEmail,
                        phone: targetUser.phone || '',
                        designation: 'Co-Admin',
                        city: prof?.city || 'Betul, Madhya Pradesh',
                      });
                    } else {
                      await updateRegisteredAdminStatus(targetUser.uid, 'revoked', {
                        uid: targetUser.uid,
                        email: targetEmail,
                      });
                    }
                    const nextRole: UserRole = makeAdmin ? 'admin' : 'user';
                    setAdminUsers((prev) =>
                      prev.map((u) =>
                        u.uid === targetUser.uid
                          ? {
                              ...u,
                              role: nextRole,
                              isAdmin: makeAdmin,
                              verificationStatus: makeAdmin ? 'verified' : u.verificationStatus,
                            }
                          : u
                      )
                    );
                    setFirestoreAdminUsers((prev) =>
                      prev.map((u) =>
                        u.uid === targetUser.uid
                          ? {
                              ...u,
                              role: nextRole,
                              isAdmin: makeAdmin,
                              verificationStatus: makeAdmin ? 'verified' : u.verificationStatus,
                            }
                          : u
                      )
                    );
                    setPublicProfiles((prev) =>
                      prev.map((p) =>
                        p.uid === targetUser.uid
                          ? { ...p, role: nextRole, isAdmin: makeAdmin }
                          : p
                      )
                    );
                    setFirestorePublicProfiles((prev) =>
                      prev.map((p) =>
                        p.uid === targetUser.uid
                          ? { ...p, role: nextRole, isAdmin: makeAdmin }
                          : p
                      )
                    );
                    void refreshAllData({ silent: true, force: true });
                    showToast(
                      makeAdmin
                        ? `${prof?.displayName || targetEmail} promoted to Co-Admin!`
                        : `Co-Admin access revoked for ${prof?.displayName || targetEmail}.`
                    );
                  }}
                  onToggleProfileCoreLock={async (targetUid, locked) => {
                    const nowIso = new Date().toISOString();
                    const patch = {
                      profileCoreLocked: locked,
                      profileCoreLockUpdatedAt: nowIso,
                      profileCoreLockUpdatedBy: user?.email || 'Admin',
                    };
                    setAdminUsers((prev) =>
                      prev.map((u) =>
                        u.uid === targetUid
                          ? { ...u, extra: { ...(u.extra || {}), ...patch } }
                          : u
                      )
                    );
                    setPublicProfiles((prev) =>
                      prev.map((p) =>
                        p.uid === targetUid
                          ? { ...p, extra: { ...(p.extra || {}), ...patch } }
                          : p
                      )
                    );
                    if (targetUid === uid) {
                      setMyPublicProfile((prev) =>
                        prev ? { ...prev, extra: { ...(prev.extra || {}), ...patch } } : prev
                      );
                      setMyPrivateUser((prev) =>
                        prev ? { ...prev, extra: { ...(prev.extra || {}), ...patch } } : prev
                      );
                    }
                    await adminToggleProfileCoreLock({
                      targetUid,
                      locked,
                      adminEmail: user?.email || 'Admin',
                    });
                    void refreshAllData({ silent: true, force: true });
                    showToast(
                      locked
                        ? 'Legal Full Name, Contact & Location locked.'
                        : 'Legal Full Name, Contact & Location unlocked for member.'
                    );
                  }}
                  onDeleteUser={async (targetUid) => {
                    const targetUser = adminUsers.find((u) => u.uid === targetUid);
                    const targetProfile = publicProfiles.find((p) => p.uid === targetUid);
                    const targetName =
                      targetProfile?.displayName || targetUser?.email || 'Member';
                    const targetEmail = targetUser?.email || '';
                    const targetRefCode = (targetProfile?.referralCode || '').trim().toUpperCase();
                    const memberDriveFiles = driveFiles.filter((f) => f.ownerUid === targetUid);
                    const memberJobs = (
                      adminAllJobs.length > 0 ? adminAllJobs : publicJobs
                    ).filter((j) => j.employerId === targetUid);

                    const res = await adminDeleteUserCompletely({
                      targetUid,
                      targetName,
                      targetEmail,
                      memberDriveFiles,
                      memberJobs,
                    });

                    const instantPurgedCount = await purgeMemberInstantReferrals(targetUid, {
                      deleteRemoteRows: Boolean(res.needsScriptVersionBump),
                    });

                    // Immediately strip deleted member and all related records from local UI state
                    setAdminUsers((prev) =>
                      prev
                        .filter((u) => u.uid !== targetUid)
                        .map((u) => {
                          const refMatch =
                            u.referredByUid === targetUid ||
                            (Boolean(targetRefCode) &&
                              (u.referredByCode || '').trim().toUpperCase() === targetRefCode);
                          return refMatch
                            ? { ...u, referredByUid: undefined, referredByCode: undefined }
                            : u;
                        })
                    );
                    setPublicProfiles((prev) =>
                      prev
                        .filter((p) => p.uid !== targetUid)
                        .map((p) =>
                          p.referredByUid === targetUid
                            ? { ...p, referredByUid: undefined }
                            : p
                        )
                    );
                    setDriveFiles((prev) => prev.filter((f) => f.ownerUid !== targetUid));
                    setAdminAllJobs((prev) =>
                      prev
                        .filter((j) => j.employerId !== targetUid)
                        .map((j) =>
                          j.assignedWorkerId === targetUid
                            ? {
                                ...j,
                                assignedWorkerId: undefined,
                                assignedWorkerName: undefined,
                              }
                            : j
                        )
                    );
                    setPublicJobs((prev) =>
                      prev
                        .filter((j) => j.employerId !== targetUid)
                        .map((j) =>
                          j.assignedWorkerId === targetUid
                            ? {
                                ...j,
                                assignedWorkerId: undefined,
                                assignedWorkerName: undefined,
                              }
                            : j
                        )
                    );
                    setAdminTransactions((prev) =>
                      prev.filter(
                        (t) =>
                          t.fromUid !== targetUid &&
                          t.toUid !== targetUid &&
                          !(Array.isArray(t.participantIds) && t.participantIds.includes(targetUid))
                      )
                    );
                    setAdminPaymentRequests((prev) => prev.filter((r) => r.uid !== targetUid));
                    setAdminReferralCommissions((prev) =>
                      prev.filter(
                        (c) => c.referrerUid !== targetUid && c.referredUid !== targetUid
                      )
                    );
                    setInstantReferralTransfers((prev) =>
                      prev.filter(
                        (t) => t.recipientUid !== targetUid && t.referredUid !== targetUid
                      )
                    );

                    void refreshAllData({ silent: true, force: true });
                    void refreshInstantReferralsData();

                    if (res.needsScriptVersionBump) {
                      setAppDialog({
                        tone: 'info',
                        title: '1-Time Script Version Update Needed for Protected Rows',
                        description: `Cleaned ${res.counts.driveFilesTrashed} Drive file(s), ${res.counts.jobsDeleted} job(s), ${instantPurgedCount} instant referral record(s), and suspended ${res.deletedName}. Because Google Sheets core tabs (Users, Transactions, Referral Commissions) and verified KYC photos are server-protected, copy the updated Apps Script from Settings → Server & Storage and publish a New version on your existing deployment (same URL — no URL change needed) to physically delete protected rows.`,
                        confirmLabel: 'Open Server & Storage',
                        cancelLabel: 'Close',
                        onConfirm: () => {
                          navigateTo('settings', { section: 'google_storage' });
                        },
                      });
                    } else {
                      const totalSheetRows =
                        res.counts.usersDeleted +
                        res.counts.sessionsDeleted +
                        res.counts.jobsDeleted +
                        res.counts.applicationsDeleted +
                        res.counts.transactionsDeleted +
                        res.counts.reviewsDeleted +
                        res.counts.notificationsDeleted +
                        res.counts.connectionsDeleted +
                        res.counts.paymentRequestsDeleted +
                        res.counts.referralCommissionsDeleted +
                        res.counts.instantReferralsDeleted +
                        res.counts.driveRowsDeleted +
                        res.counts.adminsDeleted +
                        res.counts.dynamicRowsDeleted;
                      showToast(
                        `Permanently deleted ${res.deletedName}: ${totalSheetRows} Sheet row(s), ${res.counts.driveFilesTrashed} Drive file(s), and ${res.counts.unlinkedDownlines} downline link(s) removed.`
                      );
                    }
                  }}
                  onModerateJob={async (jobId, action) => {
                    const prevPubJob = publicJobs.find((j) => j.id === jobId) || null;
                    const prevEmpJob = employerJobs.find((j) => j.id === jobId) || null;
                    if (action === 'delete') {
                      setPublicJobs((prev) => prev.filter((j) => j.id !== jobId));
                      setEmployerJobs((prev) => prev.filter((j) => j.id !== jobId));
                    } else {
                      const nextStatus: Job['status'] = action === 'reopen' ? 'open' : 'paused';
                      const nextPublic = action === 'reopen';
                      const updatedAt = new Date().toISOString();
                      setPublicJobs((prev) =>
                        prev.map((j) =>
                          j.id === jobId ? { ...j, status: nextStatus, isPublic: nextPublic, updatedAt } : j
                        )
                      );
                      setEmployerJobs((prev) =>
                        prev.map((j) =>
                          j.id === jobId ? { ...j, status: nextStatus, isPublic: nextPublic, updatedAt } : j
                        )
                      );
                      setFirestoreJobs((prev) =>
                        prev.map((j) =>
                          j.id === jobId ? { ...j, status: nextStatus, isPublic: nextPublic, updatedAt } : j
                        )
                      );
                    }
                    const prevFbJob = firestoreJobs.find((j) => j.id === jobId) || null;
                    if (action === 'delete') {
                      setFirestoreJobs((prev) => prev.filter((j) => j.id !== jobId));
                    }
                    try {
                      let fbOk = false;
                      if (action === 'delete') {
                        fbOk = await deleteJobFromFirestore(jobId);
                      } else {
                        const baseJob = prevFbJob || prevPubJob || prevEmpJob;
                        if (baseJob) {
                          fbOk = await syncJobToFirestore(jobId, {
                            ...baseJob,
                            status: action === 'reopen' ? 'open' : 'paused',
                            isPublic: action === 'reopen',
                          });
                        }
                      }
                      if (!fbOk) {
                        await adminModerateJob({ jobId, action });
                      } else if (isLiveAppsScriptSession()) {
                        void adminModerateJob({ jobId, action }).catch((scriptErr) => {
                          console.warn('[Admin Moderate] Saved in Firestore; Sheet sync deferred:', scriptErr);
                        });
                      }
                    } catch (err) {
                      if (action === 'delete') {
                        if (prevPubJob) setPublicJobs((prev) => [prevPubJob, ...prev]);
                        if (prevEmpJob) setEmployerJobs((prev) => [prevEmpJob, ...prev]);
                        if (prevFbJob) setFirestoreJobs((prev) => [prevFbJob, ...prev]);
                      } else {
                        if (prevPubJob) {
                          setPublicJobs((prev) => prev.map((j) => (j.id === jobId ? prevPubJob : j)));
                        }
                        if (prevEmpJob) {
                          setEmployerJobs((prev) => prev.map((j) => (j.id === jobId ? prevEmpJob : j)));
                        }
                        if (prevFbJob) {
                          setFirestoreJobs((prev) => prev.map((j) => (j.id === jobId ? prevFbJob : j)));
                        }
                      }
                      throw err;
                    }
                    void refreshAllData({ silent: true });
                    const label =
                      action === 'delete'
                        ? 'Job deleted permanently.'
                        : action === 'reopen'
                          ? 'Job reopened live on map.'
                          : 'Job paused & hidden from Explore.';
                    showToast(label);
                  }}
                  onResolveDispute={async (job, resolution) => {
                    if (!uid) return;
                    const isRelease = resolution === 'release_worker';
                    const nextStatus = isRelease ? 'completed' : 'cancelled';
                    const nextEscrow = isRelease ? 'released' : 'refunded';
                    const updatedAt = new Date().toISOString();
                    const prevFbJobs = firestoreJobs;
                    const prevEmpJobs = employerJobs;
                    const patchJob = (j: Job): Job =>
                      j.id === job.id
                        ? { ...j, status: nextStatus, escrowStatus: nextEscrow, updatedAt }
                        : j;
                    setFirestoreJobs((prev) => prev.map(patchJob));
                    setEmployerJobs((prev) => prev.map(patchJob));
                    try {
                      const fbOk = await syncJobToFirestore(job.id, {
                        ...job,
                        status: nextStatus,
                        escrowStatus: nextEscrow,
                      });
                      if (!fbOk) {
                        await adminResolveDispute({ adminUid: uid, job, resolution });
                      } else if (isLiveAppsScriptSession()) {
                        void adminResolveDispute({ adminUid: uid, job, resolution }).catch((scriptErr) => {
                          console.warn('[Admin Dispute] Settled in Firestore; Sheet sync deferred:', scriptErr);
                        });
                      }
                      void refreshAllData({ silent: true });
                      showToast('Escrow dispute settled.');
                    } catch (err) {
                      setFirestoreJobs(prevFbJobs);
                      setEmployerJobs(prevEmpJobs);
                      throw err;
                    }
                  }}
                />
              )}

              {(activeView === 'profile' || activeView === 'settings') && (
                <SettingsView
                  mode={activeView === 'profile' ? 'profile' : 'settings'}
                  activeSection={settingsSection}
                  onSelectSection={(sec) =>
                    navigateTo(activeView === 'profile' ? 'profile' : 'settings', { section: sec })
                  }
                  uid={uid}
                  isAdmin={isAdmin}
                  isPrimeAdmin={isPrimeAdmin}
                  userDisplayName={user?.displayName || 'Work Workers Member'}
                  userEmail={user?.email || ''}
                  userPhotoURL={user?.photoURL}
                  publicProfile={myPublicProfile}
                  privateUser={myPrivateUser}
                  reviews={reviews}
                  allPublicProfiles={mergedPublicProfiles}
                  referralCommissions={
                    isAdmin ? mergedAdminReferralCommissions : mergedReferralCommissions
                  }
                  instantReferralRules={instantReferralRules}
                  appShareUrl={publicConfig.APP_SHARE_URL || undefined}
                  onInspectMember={(memberUid) => openProfileHistory(memberUid)}
                  savedJobs={savedJobs}
                  cachedJobsCount={publicJobs.length}
                  offlineDrafts={offlineDrafts}
                  availableBalance={effectiveWalletDisplayBalance}
                  unreadNotifCount={unreadNotifCount}
                  appDefaults={sheetAppDefaults}
                  userOverrides={userOverrides}
                  dpiScale={dpiScale}
                  themeMode={themeMode}
                  accentTheme={accentTheme}
                  textStyle={textStyle}
                  cardStyle={cardStyle}
                  layoutDensity={layoutDensity}
                  bottomNavStyle={bottomNavStyle}
                  headerStyle={headerStyle}
                  sidebarStyle={sidebarStyle}
                  reducedMotion={reducedMotion}
                  tactileFeedback={tactileFeedback}
                  notifSoundEnabled={notifSoundEnabled}
                  language={language}
                  workPrefs={effectiveWorkPrefs}
                  userCoords={userCoords}
                  pushStatus={pushStatus}
                  isOnline={isOnline}
                  onRequireAuth={() => openAuthModal({ initialTab: 'signin' })}
                  onRequestLocation={handleRequestLocation}
                  onSignOut={requestSignOutConfirm}
                  onNavigateView={(view) => navigateTo(view, { section: 'menu' })}
                  onOpenNotifications={openNotificationsDrawer}
                  onOpenJob={openJobDetails}
                  onToggleSaveJob={handleToggleSaveJob}
                  onChangeWorkPrefs={handleChangeWorkPrefs}
                  onChangeDpi={(d) => updateAppearanceOverride({ dpiScale: d })}
                  onChangeThemeMode={(m) => updateAppearanceOverride({ themeMode: m })}
                  onChangeAccent={(a) => updateAppearanceOverride({ accentTheme: a })}
                  onChangeTextStyle={(ts) => updateAppearanceOverride({ textStyle: ts })}
                  onChangeCardStyle={(cs) => updateAppearanceOverride({ cardStyle: cs })}
                  onChangeDensity={(d) => updateAppearanceOverride({ layoutDensity: d })}
                  onChangeBottomNavStyle={(bs) => updateAppearanceOverride({ bottomNavStyle: bs })}
                  onChangeHeaderStyle={(hs) => updateAppearanceOverride({ headerStyle: hs })}
                  onChangeSidebarStyle={(ss) => updateAppearanceOverride({ sidebarStyle: ss })}
                  onChangeReducedMotion={(val) => updateAppearanceOverride({ reducedMotion: val })}
                  onChangeTactileFeedback={(val) =>
                    updateAppearanceOverride({ tactileFeedback: val })
                  }
                  onToggleNotifSound={handleToggleNotifSound}
                  onChangeStartTab={(tab) => updateAppearanceOverride({ defaultStartTab: tab })}
                  onChangeMapView={(mv) => updateAppearanceOverride({ defaultMapView: mv })}
                  onResetAppearanceToDefaults={handleResetAppearanceToDefaults}
                  onChangeLanguage={(l) => {
                    setLanguage(l);
                    syncPrefToBackend({ language: l });
                  }}
                  onEnablePush={async () => {
                    await handleEnableBackgroundPush();
                  }}
                  notifPrefs={notifPrefs}
                  pushDiagnostics={pushDiagnostics}
                  onChangeNotifPrefs={handleChangeNotifPrefs}
                  onDisableBackgroundPush={handleDisableBackgroundPush}
                  onScheduleTestPush={handleScheduleTestPush}
                  onOpenStartupPermissions={() => setStartupSheetOpen(true)}
                  onRefreshPushDiagnostics={refreshPushDiagnostics}
                  queuedTasksCount={syncQueueTasks.length}
                  onOpenSyncQueue={() => setSyncQueueOpen(true)}
                  requestedControllerTab={requestedControllerTab}
                  onSaveProfile={async (pub, priv, opts) => {
                    if (!uid) return;
                    const taskLabel = opts?.taskLabel || 'Save Profile Changes';
                    const attachments: QueuedBinaryAttachment[] = [];
                    if (opts?.stagedAvatarFile) {
                      attachments.push(await fileToAttachment(opts.stagedAvatarFile, 'avatar'));
                    }
                    const taskKind = opts?.stagedAvatarFile
                      ? 'profile_avatar'
                      : pub.profilePhotos
                      ? 'profile_gallery'
                      : pub.qualifications
                      ? 'qualifications_save'
                      : 'profile_update';

                    // Optimistically update local profile immediately so user sees saved changes right away
                    if (Object.keys(pub).length > 0) {
                      setMyPublicProfile((prev) =>
                        prev
                          ? {
                              ...prev,
                              ...pub,
                              ...(pub.extra
                                ? { extra: { ...(prev.extra || {}), ...pub.extra } }
                                : {}),
                            }
                          : prev
                      );
                      setPublicProfiles((prev) =>
                        prev.map((p) =>
                          p.uid === uid
                            ? {
                                ...p,
                                ...pub,
                                ...(pub.extra
                                  ? { extra: { ...(p.extra || {}), ...pub.extra } }
                                  : {}),
                              }
                            : p
                        )
                      );
                    }
                    if (Object.keys(priv).length > 0) {
                      setMyPrivateUser((prev) =>
                        prev
                          ? {
                              ...prev,
                              ...priv,
                              ...(priv.extra
                                ? { extra: { ...(prev.extra || {}), ...priv.extra } }
                                : {}),
                            }
                          : prev
                      );
                    }

                    // Instant Firebase text save (strips inline base64 data URLs while binary uploads finish in background)
                    if (isFirebaseConfigured()) {
                      const cleanPubText = Object.fromEntries(
                        Object.entries(pub).filter(
                          ([, v]) => typeof v !== 'string' || !v.startsWith('data:image/')
                        )
                      ) as Partial<PublicProfile>;
                      const cleanPrivText = Object.fromEntries(
                        Object.entries(priv).filter(
                          ([, v]) => typeof v !== 'string' || !v.startsWith('data:image/')
                        )
                      ) as Partial<PrivateUser>;
                      void syncUserToFirestore({
                        uid,
                        email: user?.email || myPrivateUser?.email || '',
                        displayName: getPublicDisplayName(
                          { ...(myPublicProfile || {}), ...cleanPubText },
                          user?.displayName || 'Member'
                        ),
                        publicProfile: cleanPubText,
                        privateUser: cleanPrivText,
                      });
                    }

                    await enqueueSyncTask({
                      kind: taskKind,
                      label: taskLabel,
                      uid,
                      payload: { uid, pub, priv },
                      attachments,
                      initialStatus: isOnline ? 'queued' : 'paused_offline',
                    });
                    if (isOnline) {
                      showToast(`"${taskLabel}" saved! Syncing in background…`);
                      void processSyncQueueRef.current?.();
                    } else {
                      showToast(`"${taskLabel}" saved to Sync Queue — auto-syncs when online.`);
                    }
                  }}
                  onUploadAadhaarPhoto={handleUploadAadhaarPhoto}
                  onSaveAadhaarDraft={handleSaveAadhaarDraft}
                  onDeleteAadhaarData={handleDeleteAadhaarData}
                  onSaveKycDocuments={handleSaveKycDocuments}
                  onRequestConfirm={requestConfirmDialog}
                  onSubmitVerification={async (data) => {
                    if (!uid) return;
                    const { draftFrontFile, draftBackFile, ...cleanData } = data;
                    const attachments: QueuedBinaryAttachment[] = [];
                    if (draftFrontFile) {
                      attachments.push(await fileToAttachment(draftFrontFile, 'kyc_front'));
                    }
                    if (draftBackFile) {
                      attachments.push(await fileToAttachment(draftBackFile, 'kyc_back'));
                    }

                    // Optimistic local state update so KYC badge immediately moves to Pending
                    setMyPrivateUser((prev) =>
                      prev
                        ? {
                            ...prev,
                            idType: cleanData.idType,
                            idLastFour: cleanData.idLastFour,
                            aadhaarMasked: cleanData.aadhaarMasked ?? prev.aadhaarMasked,
                            aadhaarFrontUrl: cleanData.aadhaarFrontUrl ?? prev.aadhaarFrontUrl,
                            aadhaarBackUrl: cleanData.aadhaarBackUrl ?? prev.aadhaarBackUrl,
                            kycDocuments: cleanData.kycDocuments ?? prev.kycDocuments,
                            verificationStatus: 'pending',
                          }
                        : prev
                    );
                    setMyPublicProfile((prev) =>
                      prev ? { ...prev, verificationStatus: 'pending' } : prev
                    );

                    // Instant Firebase text save so KYC request details are visible to Admin immediately
                    if (isFirebaseConfigured()) {
                      const safeUrl = (v?: string) => (v && v.startsWith('data:image/') ? '' : v);
                      void syncUserToFirestore({
                        uid,
                        email: user?.email || myPrivateUser?.email || '',
                        displayName: getPublicDisplayName(myPublicProfile, user?.displayName || 'Member'),
                        publicProfile: { verificationStatus: 'pending' },
                        privateUser: {
                          idType: cleanData.idType,
                          idLastFour: cleanData.idLastFour,
                          aadhaarMasked: cleanData.aadhaarMasked ?? myPrivateUser?.aadhaarMasked,
                          aadhaarFrontUrl: safeUrl(cleanData.aadhaarFrontUrl) ?? myPrivateUser?.aadhaarFrontUrl,
                          aadhaarBackUrl: safeUrl(cleanData.aadhaarBackUrl) ?? myPrivateUser?.aadhaarBackUrl,
                          kycDocuments: (cleanData.kycDocuments || myPrivateUser?.kycDocuments || []).map((d) => ({
                            ...d,
                            frontUrl: safeUrl(d.frontUrl),
                            backUrl: safeUrl(d.backUrl),
                          })),
                          verificationStatus: 'pending',
                        },
                      });
                    }

                    await enqueueSyncTask({
                      kind: 'kyc_submit',
                      label: `Submit ${data.idType.toUpperCase()} KYC Verification`,
                      uid,
                      payload: { uid, ...cleanData },
                      attachments,
                      initialStatus: isOnline ? 'queued' : 'paused_offline',
                    });
                    if (isOnline) {
                      showToast('KYC verification submitted! Uploading & syncing in background…');
                      void processSyncQueueRef.current?.();
                    } else {
                      showToast('KYC submission saved to Sync Queue — auto-uploads when online.');
                    }
                  }}
                  onClearOfflineCache={async () => {
                    clearCachedJobs();
                    await clearAllLocalCache();
                    cachedSnapshotRef.current = null;
                    dataVersionRef.current = '';
                    lastSyncedAtRef.current = '';
                    setCacheQuickIndex(null);
                    setSyncDeltaSummary(null);
                    showToast('Local offline cache cleared (your login and Sync Queue remain safe).');
                  }}
                  onForceFullResync={async () => {
                    let uploaded = 0;
                    if (uidRef.current && isOnline) {
                      await requeuePausedAndFailedTasks(uidRef.current);
                      uploaded = await processSyncQueue({ skipRefresh: true });
                    }
                    await refreshAllData({
                      force: true,
                      fullResync: true,
                      queueUploadedCount: uploaded,
                    });
                  }}
                  cacheQuickIndex={cacheQuickIndex}
                  syncDeltaSummary={syncDeltaSummary}
                  onExportAccountData={handleExportAccountData}
                  appsScriptUrl={appsScriptUrl}
                  workspaceLoading={workspaceLoading}
                  spreadsheetUrl={spreadsheetUrl}
                  driveFolderUrl={driveFolderUrl}
                  driveFiles={mergedDriveFiles}
                  driveFolders={driveFolders}
                  lastSheetSync={lastSheetSync}
                  sheetCounts={{
                    jobs: isAdmin && adminAllJobs.length > 0 ? adminAllJobs.length : mergedJobs.length,
                    profiles: publicProfiles.length,
                    applications: applications.length,
                    transactions:
                      isAdmin && adminTransactions.length > 0
                        ? adminTransactions.length
                        : myTransactions.length,
                    reviews: reviews.length,
                  }}
                  onSaveAppsScriptUrl={handleSaveAppsScriptUrl}
                  onTestAppsScript={handleTestAppsScript}
                  onCheckSession={handleCheckSession}
                  onRefreshWorkspace={() => void refreshAllData({ force: true })}
                  onRequestSaveUserDetails={handleRequestSaveUserDetails}
                  onRequestUploadDriveFile={(file, category, folderName) =>
                    handleRequestUploadDriveFile(file, category, false, folderName)
                  }
                  onRequestUploadAvatar={handleRequestUploadAvatar}
                  onRequestDeleteDriveFile={handleRequestDeleteDriveFile}
                  onUpdateDriveFile={handleUpdateDriveFile}
                  onCreateDriveFolder={handleCreateDriveFolder}
                  onRefreshDriveFolders={refreshDriveFolders}
                  onUseDriveFileAsAvatar={handleUseDriveFileAsAvatar}
                  publicConfig={publicConfig}
                  hasEnvMapsKey={Boolean(effectiveEnvMapsKey)}
                  onConfigUpdated={handleConfigUpdated}
                  onNotify={showToast}
                  controllerUnlocked={controllerUnlocked}
                  onControllerUnlocked={() => setControllerUnlocked(true)}
                  onLockController={handleLockController}
                  allJobs={isAdmin && adminAllJobs.length > 0 ? adminAllJobs : mergedJobs}
                  storageStats={storageStats}
                  onRefreshStorageStats={handleRefreshStorageStats}
                  onSetupCleanupTrigger={handleSetupCleanupTrigger}
                  onRunManualCleanup={handleRunManualCleanup}
                  activeMapsKeyIndex={safeMapsKeyIndex}
                  onShiftMapsKey={handleShiftMapsKey}
                  onOpenShareApp={() => setShareAppModalOpen(true)}
                  developerApps={developerApps}
                  onDeveloperAppsChanged={setDeveloperApps}
                  onAppDefaultsSaved={handleAppDefaultsSaved}
                  onApplyDefaultsToMyView={handleApplyDefaultsToMyView}
                  onOpenResume={openResumePage}
                  currentCommerceConfig={commerceConfig}
                  showSubscriptionUi={showSubscriptionUiForCurrentUser}
                  onCommerceConfigSaved={handleCommerceConfigSaved}
                  adminCandidateUsers={mergedAdminUsers
                    .filter((u) => Boolean(u.email || mergedPublicProfiles.find((p) => p.uid === u.uid)?.email))
                    .map((u) => {
                      const prof = mergedPublicProfiles.find((p) => p.uid === u.uid);
                      const resolvedEmail = (u.email || prof?.email || '').trim().toLowerCase();
                      return {
                        uid: u.uid,
                        displayName:
                          prof?.displayName || resolvedEmail.split('@')[0] || 'Work Workers Member',
                        email: resolvedEmail,
                        phone: u.phone || prof?.socialWhatsApp || '',
                        city: prof?.city || u.fullAddress || '',
                        role: u.role,
                        isAdmin: Boolean(
                          u.isAdmin || prof?.isAdmin || u.role === 'admin' || prof?.role === 'admin'
                        ),
                        isPrimeAdmin: Boolean(
                          u.isPrimeAdmin || prof?.isPrimeAdmin || isPrimeAdminEmail(resolvedEmail)
                        ),
                      };
                    })}
                />
              )}
              </div>
              </Suspense>
            </main>
          </div>
        </div>

        {/* Dynamic 6-Style 3D Mobile Bottom Navigation Bar */}
        {(() => {
          const bottomNavContainerClass: Record<BottomNavStyle, string> = {
            dock_glass: 'fixed bottom-0 inset-x-0 z-30 glass-3d-bottombar pb-safe',
            floating_capsule: 'fixed bottom-2.5 inset-x-3 z-30 bnav-floating-capsule rounded-3xl pb-safe',
            curved_notch: 'fixed bottom-0 inset-x-0 z-30 bnav-curved-notch pb-safe',
            neo_bevel: 'fixed bottom-0 inset-x-0 z-30 bnav-neo-bevel pb-safe',
            prism_ribbon: 'fixed bottom-0 inset-x-0 z-30 bnav-prism-ribbon pb-safe',
            minimal_bar: 'fixed bottom-0 inset-x-0 z-30 bnav-minimal-bar pb-safe',
          };
          const navItems: Array<{
            id: string;
            key: AppView;
            label: string;
            icon: React.ReactNode;
            isCenterHome?: boolean;
            isActive: boolean;
            badgeCount?: number;
            onTap: () => void;
          }> = isAdmin
            ? [
                {
                  id: 'adm-action',
                  key: 'admin',
                  label: 'Action',
                  icon: <LayoutDashboard className="w-5 h-5" />,
                  isActive: activeView === 'admin' && adminConsoleTab === 'overview',
                  onTap: () => handleAdminNavTarget({ view: 'admin', consoleTab: 'overview' }),
                },
                {
                  id: 'adm-approvals',
                  key: 'admin',
                  label: 'Approvals',
                  icon: <Shield className="w-5 h-5" />,
                  isActive:
                    activeView === 'admin' &&
                    (adminConsoleTab === 'kyc' ||
                      adminConsoleTab === 'wallets' ||
                      adminConsoleTab === 'payments' ||
                      adminConsoleTab === 'qualifications'),
                  badgeCount: adminLiveCounts.totalApprovals,
                  onTap: () =>
                    handleAdminNavTarget({
                      view: 'admin',
                      consoleTab:
                        adminLiveCounts.pendingKyc > 0
                          ? 'kyc'
                          : adminLiveCounts.pendingWithdrawals > 0
                          ? 'wallets'
                          : adminLiveCounts.pendingPayments > 0
                          ? 'payments'
                          : 'kyc',
                    }),
                },
                {
                  id: 'adm-treasury',
                  key: 'wallet',
                  label: 'Treasury',
                  isCenterHome: true,
                  icon: <Wallet className="w-6 h-6" />,
                  isActive: activeView === 'wallet',
                  onTap: () => handleAdminNavTarget({ view: 'wallet' }),
                },
                {
                  id: 'adm-members',
                  key: 'admin',
                  label: 'Members',
                  icon: <Users className="w-5 h-5" />,
                  isActive: activeView === 'admin' && adminConsoleTab === 'users',
                  onTap: () => handleAdminNavTarget({ view: 'admin', consoleTab: 'users' }),
                },
                {
                  id: 'adm-control',
                  key: 'settings',
                  label: 'Control',
                  icon: <Settings className="w-5 h-5" />,
                  isActive: activeView === 'settings',
                  onTap: () => handleAdminNavTarget({ view: 'settings', settingsSection: 'menu' }),
                },
              ]
            : [
                {
                  id: 'usr-work',
                  key: 'my_work',
                  label: 'Work',
                  icon: <Briefcase className="w-5 h-5" />,
                  isActive: activeView === 'my_work',
                  onTap: () => navigateTo('my_work', { section: 'menu' }),
                },
                {
                  id: 'usr-wallet',
                  key: 'wallet',
                  label: 'Wallet',
                  icon: <Wallet className="w-5 h-5" />,
                  isActive: activeView === 'wallet',
                  onTap: () => navigateTo('wallet', { section: 'menu' }),
                },
                {
                  id: 'usr-explore',
                  key: 'explore',
                  label: 'Jobs',
                  isCenterHome: true,
                  icon: <Compass className="w-6 h-6" />,
                  isActive: activeView === 'explore',
                  onTap: handleJobsHomeTap,
                },
                {
                  id: 'usr-network',
                  key: 'network',
                  label: 'Network',
                  icon: <Users className="w-5 h-5" />,
                  isActive: activeView === 'network',
                  onTap: () => navigateTo('network', { section: 'menu' }),
                },
                {
                  id: 'usr-profile',
                  key: 'profile',
                  label: 'Profile',
                  icon: <UserCircle className="w-5 h-5" />,
                  isActive: activeView === 'profile',
                  onTap: () => navigateTo('profile', { section: 'menu' }),
                },
              ];
          const isRaisedCenter =
            bottomNavStyle === 'dock_glass' ||
            bottomNavStyle === 'floating_capsule' ||
            bottomNavStyle === 'curved_notch';

          return (
            <nav
              aria-label="Mobile navigation"
              className={`no-print md:hidden transition-colors ${bottomNavContainerClass[bottomNavStyle]}`}
            >
              <div
                className={`grid grid-cols-5 items-end ${
                  bottomNavStyle === 'floating_capsule'
                    ? 'px-2 pt-1.5 pb-1.5'
                    : bottomNavStyle === 'neo_bevel'
                    ? 'px-2 py-1.5 gap-1.5'
                    : 'px-1.5 pt-1 pb-1.5'
                }`}
              >
                {navItems.map((item) => {
                  const active = item.isActive;

                  if (item.isCenterHome && isRaisedCenter) {
                    const orbShape =
                      bottomNavStyle === 'curved_notch'
                        ? 'w-14 h-14 rounded-full'
                        : bottomNavStyle === 'floating_capsule'
                        ? 'w-12 h-12 rounded-2xl'
                        : 'w-14 h-14 rounded-2xl';
                    const orbOffset =
                      bottomNavStyle === 'floating_capsule' ? '-mt-4' : '-mt-6';

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onPointerEnter={() => prefetchAppView(item.key)}
                        onFocus={() => prefetchAppView(item.key)}
                        onClick={item.onTap}
                        aria-current={active ? 'page' : undefined}
                        aria-label={
                          isAdmin
                            ? 'Admin Treasury Wallet'
                            : 'Jobs Home (Double-tap to reset navigation)'
                        }
                        title={
                          isAdmin
                            ? 'Shared Admin Treasury Wallet'
                            : 'Tap for Home · Double-tap to reset navigation'
                        }
                        className={`relative flex flex-col items-center justify-end min-h-[52px] ${orbOffset} group focus:outline-none`}
                      >
                        <span
                          className={`dock-3d-home ${orbShape} flex items-center justify-center text-white ring-4 ring-white/95 dark:ring-slate-900/95 ${
                            active
                              ? 'outline outline-2 outline-amber-400/95'
                              : 'opacity-95 hover:opacity-100'
                          }`}
                        >
                          {item.icon}
                        </span>
                        <span
                          className={`mt-1 text-[11px] leading-none tracking-tight ${
                            active
                              ? 'font-extrabold brand-text'
                              : 'font-semibold text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {item.label}
                        </span>
                      </button>
                    );
                  }

                  if (bottomNavStyle === 'neo_bevel') {
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onPointerEnter={() => prefetchAppView(item.key)}
                        onFocus={() => prefetchAppView(item.key)}
                        onClick={item.onTap}
                        aria-current={active ? 'page' : undefined}
                        className={`relative min-h-[50px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] transition-all active:scale-95 ${
                          active
                            ? 'nav-3d-active font-bold'
                            : 'btn-3d-surface text-slate-600 dark:text-slate-300 font-medium'
                        }`}
                      >
                        {item.icon}
                        <span className="leading-none">{item.label}</span>
                        {item.badgeCount && item.badgeCount > 0 ? (
                          <span className="absolute top-1 right-2 text-[9px] font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                            {item.badgeCount}
                          </span>
                        ) : null}
                      </button>
                    );
                  }

                  if (bottomNavStyle === 'prism_ribbon') {
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onPointerEnter={() => prefetchAppView(item.key)}
                        onFocus={() => prefetchAppView(item.key)}
                        onClick={item.onTap}
                        aria-current={active ? 'page' : undefined}
                        className={`relative min-h-[50px] pt-2 pb-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] transition-all active:scale-95 ${
                          active
                            ? 'text-white font-bold'
                            : 'text-slate-300/80 font-medium hover:text-white'
                        }`}
                      >
                        {active && (
                          <span className="absolute top-0 inset-x-3 h-[3px] rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-amber-300" />
                        )}
                        <span
                          className={`relative w-9 h-7 rounded-xl flex items-center justify-center transition-all ${
                            active ? 'bg-white/15 shadow-inner scale-105' : ''
                          }`}
                        >
                          {item.icon}
                          {item.badgeCount && item.badgeCount > 0 ? (
                            <span className="absolute -top-1 -right-1 text-[9px] font-mono font-bold tabular-nums text-amber-300">
                              {item.badgeCount}
                            </span>
                          ) : null}
                        </span>
                        <span className="leading-none">{item.label}</span>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onPointerEnter={() => prefetchAppView(item.key)}
                      onFocus={() => prefetchAppView(item.key)}
                      onClick={item.onTap}
                      aria-current={active ? 'page' : undefined}
                      className={`relative min-h-[50px] pt-1.5 pb-0.5 rounded-2xl flex flex-col items-center justify-center gap-1 text-[10px] transition-all active:scale-95 ${
                        active
                          ? 'brand-text font-bold'
                          : 'text-slate-500 dark:text-slate-400 font-medium hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <span
                        className={`relative w-9 h-7 rounded-xl flex items-center justify-center transition-all ${
                          active
                            ? 'brand-soft shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_2px_6px_-2px_rgba(var(--brand-primary-rgb),0.3)] scale-105'
                            : ''
                        }`}
                      >
                        {item.icon}
                        {item.badgeCount && item.badgeCount > 0 ? (
                          <span className="absolute -top-1 -right-1 text-[9px] font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                            {item.badgeCount}
                          </span>
                        ) : null}
                      </span>
                      <span className="leading-none">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          );
        })()}
        </div>

        {/* Mobile Slide-Out Menu Drawer matching the active 5-Style Sidebar Theme */}
        {mobileDrawerOpen && (
          <OverlayPortal>
            <div className={`md:hidden fixed inset-0 ${OVERLAY_Z.navDrawer} flex`}>
              <div
                className="fixed inset-0 bg-slate-950/60"
                onClick={() => setMobileDrawerOpen(false)}
                aria-hidden="true"
              />
              <aside
                role="dialog"
                aria-modal="true"
                aria-label="Mobile navigation menu"
                className={`relative z-10 w-[82vw] max-w-[300px] h-full flex flex-col shadow-2xl overflow-hidden ${sidebarSurfaceClass[sidebarStyle]}`}
              >
                {renderSidebarInner(true)}
              </aside>
            </div>
          </OverlayPortal>
        )}

        {/* Google-Only Authentication Modal (Step 1 of 2: Continue with Google) */}
        <SimpleAuthModal
          isOpen={authModalOpen}
          language={language}
          initialTab={authModalInitialTab}
          initialNetworkIdentity={guestRoleChoice.identity}
          contextBanner={authModalContext || undefined}
          initialReferralCode={pendingReferralCode}
          controllerCoupon={commerceConfig.controllerCoupon}
          referralCommissionPercent={commerceConfig.referralCommissionPercent}
          instantReferralRules={instantReferralRules}
          publicProfiles={mergedPublicProfiles}
          onClose={() => {
            setAuthModalOpen(false);
            setAuthModalContext(null);
          }}
          appsScriptUrl={appsScriptUrl}
          onOpenAppsScriptSetup={() => openSettingsSubscreen('google_storage')}
          onAuthenticated={({ user: nextUser, publicProfile, privateUser, mode, isNewAccount }) => {
            markSessionStartedNow();
            setUser(nextUser);
            markAppIntroSeen();
            setIntroOpen(false);
            setIntroManualReplay(false);
            const effectiveIdentity =
              publicProfile.networkIdentity || privateUser.networkIdentity || guestRoleChoice.identity;
            const resolvedProfile =
              isNewAccount && !publicProfile.isAdmin && effectiveIdentity && publicProfile.networkIdentity !== effectiveIdentity
                ? { ...publicProfile, networkIdentity: effectiveIdentity }
                : publicProfile;
            setMyPublicProfile(resolvedProfile);
            setMyPrivateUser(privateUser);
            setAuthModalOpen(false);
            setAuthModalContext(null);
            if (isNewAccount && !publicProfile.isAdmin && effectiveIdentity && publicProfile.networkIdentity !== effectiveIdentity) {
              void enqueueSyncTask({
                kind: 'profile_update',
                label: `Save Selected Status (${getNetworkIdentityLabel(effectiveIdentity)})`,
                uid: nextUser.uid,
                payload: {
                  uid: nextUser.uid,
                  pub: { networkIdentity: effectiveIdentity },
                  priv: { networkIdentity: effectiveIdentity },
                },
                attachments: [],
                initialStatus: isOnline ? 'queued' : 'paused_offline',
              });
            }
            if (nextUser.isPrimeAdmin && appsScriptUrl) {
              void syncFirebaseBridgeEnvToAppsScript();
            }
            if (!isNewAccount && isLiveAppsScriptSession() && getCurrentFirebaseUser()) {
              void updateUserProfile(
                nextUser.uid,
                {
                  displayName: resolvedProfile.displayName,
                  city: resolvedProfile.city,
                },
                {
                  email: nextUser.email,
                }
              ).catch(() => {});
            }
            void refreshAllData({ silent: true, force: true });

            // Always clear captured referral link code after auth so it never leaks to another login
            const hadPendingRefLink = Boolean((pendingReferralCode || initialUrlReferralCode || '').trim());
            clearPendingReferralCode();
            setPendingReferralCode('');
            if (!isNewAccount && hadPendingRefLink) {
              showToast(
                language === 'hi'
                  ? 'रेफरल कोड सिर्फ नए अकाउंट के लिए होता है — आपका पुराना अकाउंट पहले जैसा ही रहेगा।'
                  : 'Referral codes apply to new accounts only — your existing account stays unchanged.'
              );
            }
            const usedRefCode = privateUser?.referredByCode || '';
            const linkedRefUid = publicProfile?.referredByUid || privateUser?.referredByUid || '';
            if (isNewAccount && (usedRefCode || linkedRefUid)) {
              void (async () => {
                let profilesForReferral = [...publicProfiles, publicProfile];
                const hasReferrerLoaded = profilesForReferral.some(
                  (p) =>
                    (linkedRefUid && p.uid === linkedRefUid) ||
                    (usedRefCode &&
                      (p.referralCode || '').trim().toUpperCase() ===
                        usedRefCode.trim().toUpperCase())
                );
                if (!hasReferrerLoaded) {
                  try {
                    const freshSnap = await fetchMarketplaceBootstrap();
                    if (Array.isArray(freshSnap.publicProfiles) && freshSnap.publicProfiles.length > 0) {
                      profilesForReferral = [...freshSnap.publicProfiles, publicProfile];
                    }
                  } catch {
                    // Proceed with available profiles; background auto-reconciliation will also catch up
                  }
                }
                const res = await processSignupInstantReferral({
                  referredProfile: publicProfile,
                  referredPrivate: privateUser,
                  referralCodeUsed: usedRefCode,
                  profiles: profilesForReferral,
                  privateUsers: privateUser ? [...adminUsers, privateUser] : adminUsers,
                  existingLedger: instantReferralTransfers,
                  rulesOverride: instantReferralRules,
                  commerceConfig,
                });
                if (res.records.length > 0) {
                  emitDeliveryPopupsForReferralRecords(res.records, nextUser.uid);
                }
                const matchedReferrer = profilesForReferral.find(
                  (p) =>
                    p.uid !== publicProfile.uid &&
                    ((linkedRefUid && p.uid === linkedRefUid) ||
                      (usedRefCode &&
                        (p.referralCode || '').trim().toUpperCase() ===
                          usedRefCode.trim().toUpperCase()))
                );
                const hasCreditedReferrer =
                  matchedReferrer &&
                  res.records.some(
                    (r) => r.recipientUid === matchedReferrer.uid && r.status === 'credited'
                  );
                if (matchedReferrer && !hasCreditedReferrer) {
                  void enqueueDeliveryPopup(
                    buildReferralRewardPopup({
                      id: `signup_used_${publicProfile.uid}_${matchedReferrer.uid}`,
                      recipientUid: matchedReferrer.uid,
                      senderUid: nextUser.uid,
                      referredName: getPublicDisplayName(
                        publicProfile,
                        nextUser.displayName || 'New Member'
                      ),
                      referralCodeUsed: usedRefCode || matchedReferrer.referralCode || 'REFERRAL',
                      amount: 0,
                      triggerType: 'signup',
                      level: 1,
                      recipientRole: 'referrer',
                    })
                  );
                }
                if (res.settledCount > 0) {
                  void refreshInstantReferralsData();
                }
              })().catch(() => {});
            }

            if (isNewAccount) {
              setProfileBannerDismissed(false);
              setProfileOnboardingOpen(true);
              showToast(
                language === 'hi'
                  ? 'Google से जुड़ गए! अब अपनी प्रोफ़ाइल पूरी करें।'
                  : 'Google connected! Add your basic profile details.'
              );
              return;
            }

            if (pendingApplyJob) {
              const resumeJob = pendingApplyJob;
              setPendingApplyJob(null);
              setAutoResumeApply(false);
              openApplyJobPage(resumeJob);
              showToast(`Welcome back! Complete your application for "${resumeJob.title}".`);
              return;
            }

            showToast(language === 'hi' ? 'Google से लॉगिन सफल!' : 'Connected with Google!');
          }}
        />

        {/* Step 2 of 2: Focused Profile Setup Modal (after Google login or from banner) */}
        <ProfileOnboardingModal
          isOpen={profileOnboardingOpen}
          language={language}
          user={user}
          publicProfile={myPublicProfile}
          privateUser={myPrivateUser}
          initialReferralCode={pendingReferralCode}
          instantReferralRules={instantReferralRules}
          publicProfiles={mergedPublicProfiles}
          pendingJobTitle={pendingApplyJob?.title || null}
          onSkip={() => {
            setProfileOnboardingOpen(false);
            if (pendingApplyJob) {
              const resumeJob = pendingApplyJob;
              setPendingApplyJob(null);
              setAutoResumeApply(false);
              openApplyJobPage(resumeJob);
            }
          }}
          onSaved={({ authUser: nextAuth, publicProfile: nextPub, privateUser: nextPriv }) => {
            const enrichedPub: PublicProfile = {
              ...nextPub,
              email: (nextPub.email || nextPriv.email || nextAuth.email || '').trim().toLowerCase(),
              isPublic: true,
            };
            setUser(nextAuth);
            setMyPublicProfile(enrichedPub);
            setMyPrivateUser(nextPriv);
            setPublicProfiles((prev) => {
              const idx = prev.findIndex((p) => p.uid === enrichedPub.uid);
              if (idx >= 0) {
                const copy = [...prev];
                copy[idx] = { ...copy[idx], ...enrichedPub };
                return copy;
              }
              return [enrichedPub, ...prev];
            });
            setFirestorePublicProfiles((prev) => {
              const idx = prev.findIndex((p) => p.uid === enrichedPub.uid);
              if (idx >= 0) {
                const copy = [...prev];
                copy[idx] = { ...copy[idx], ...enrichedPub };
                return copy;
              }
              return [enrichedPub, ...prev];
            });
            setProfileOnboardingOpen(false);
            setProfileBannerDismissed(true);
            clearPendingReferralCode();
            setPendingReferralCode('');

            void enqueueSyncTask({
              kind: 'profile_update',
              label: `Save Profile (${enrichedPub.displayName})`,
              uid: nextAuth.uid,
              payload: {
                uid: nextAuth.uid,
                pub: {
                  displayName: enrichedPub.displayName,
                  email: enrichedPub.email,
                  businessName: enrichedPub.businessName,
                  networkIdentity: enrichedPub.networkIdentity,
                  city: enrichedPub.city,
                  skills: enrichedPub.skills,
                  isPublic: true,
                },
                priv: {
                  email: enrichedPub.email,
                  networkIdentity: nextPriv.networkIdentity,
                  phone: nextPriv.phone,
                  referredByCode: nextPriv.referredByCode,
                  ...(nextPriv.pinHash ? { pinHash: nextPriv.pinHash } : {}),
                  ...(nextPriv.pinSalt ? { pinSalt: nextPriv.pinSalt } : {}),
                  ...(typeof nextPriv.hasPin === 'boolean' ? { hasPin: nextPriv.hasPin } : {}),
                  ...(nextPriv.pinSetAt ? { pinSetAt: nextPriv.pinSetAt } : {}),
                },
              },
              attachments: [],
              initialStatus: isOnline ? 'queued' : 'paused_offline',
            });
            if (isOnline) {
              void processSyncQueueRef.current?.();
            }

            if (nextPriv.referredByCode) {
              const allProfilesForRef = [...mergedPublicProfiles, enrichedPub];
              void processSignupInstantReferral({
                referredProfile: enrichedPub,
                referredPrivate: nextPriv,
                referralCodeUsed: nextPriv.referredByCode,
                profiles: allProfilesForRef,
                privateUsers: [...adminUsers, nextPriv],
                existingLedger: instantReferralTransfers,
                rulesOverride: instantReferralRules,
                commerceConfig,
              })
                .then((res) => {
                  if (res.records.length > 0) {
                    emitDeliveryPopupsForReferralRecords(res.records, nextAuth.uid);
                  }
                  const normUsed = nextPriv.referredByCode?.trim().toUpperCase() || '';
                  const matchedReferrer = allProfilesForRef.find(
                    (p) =>
                      p.uid !== enrichedPub.uid &&
                      ((nextPriv.referredByUid && p.uid === nextPriv.referredByUid) ||
                        (normUsed && (p.referralCode || '').trim().toUpperCase() === normUsed))
                  );
                  const hasCreditedReferrer =
                    matchedReferrer &&
                    res.records.some(
                      (r) => r.recipientUid === matchedReferrer.uid && r.status === 'credited'
                    );
                  if (matchedReferrer && !hasCreditedReferrer) {
                    void enqueueDeliveryPopup(
                      buildReferralRewardPopup({
                        id: `signup_used_${enrichedPub.uid}_${matchedReferrer.uid}`,
                        recipientUid: matchedReferrer.uid,
                        senderUid: nextAuth.uid,
                        referredName: getPublicDisplayName(
                          enrichedPub,
                          nextAuth.displayName || 'New Member'
                        ),
                        referralCodeUsed: normUsed || matchedReferrer.referralCode || 'REFERRAL',
                        amount: 0,
                        triggerType: 'signup',
                        level: 1,
                        recipientRole: 'referrer',
                      })
                    );
                  }
                  if (res.settledCount > 0) void refreshInstantReferralsData();
                })
                .catch(() => {});
            }

            if (pendingApplyJob) {
              const resumeJob = pendingApplyJob;
              setPendingApplyJob(null);
              setAutoResumeApply(false);
              openApplyJobPage(resumeJob);
              showToast(`Profile saved! Continue applying for "${resumeJob.title}".`);
              return;
            }

            showToast(
              language === 'hi' ? 'प्रोफ़ाइल सेव हो गई! आपका स्वागत है।' : 'Profile saved! You are all set.'
            );
          }}
        />

        {/* Interactive Overlays */}
        {postModalOpen && (
          <Suspense fallback={null}>
            <PostJobModal
              key={editingJob?.id || activeDraft?.savedAt || 'new'}
              isOpen={postModalOpen}
              onClose={() => {
                setPostModalOpen(false);
                setActiveDraft(null);
                setEditingJob(null);
              }}
              profile={myPublicProfile}
              employerDefaultPhone={myPrivateUser?.phone || myPublicProfile?.socialWhatsApp || ''}
              availableBalance={walletMetrics.availableBalance}
              enableJobFees={areJobChargesEnabled(commerceConfig)}
              isOnline={isOnline}
              isDark={isDark}
              languageCode={language}
              initialCoords={userCoords}
              initialDraft={activeDraft}
              editingJob={editingJob}
              editingAcceptedCount={
                editingJob ? resolveJobEditPolicy(editingJob, applications).acceptedCount : 0
              }
              editingRestrictedAfterRequest={Boolean(
                editingJob &&
                  resolveJobEditPolicy(editingJob, applications).mode === 'restricted_after_request'
              )}
              onOpenTopUp={() => {
                setPostModalOpen(false);
                setEditingJob(null);
                navigateTo('wallet');
                setForceDepositOpen(true);
              }}
              onDraftSaved={() => {
                setOfflineDrafts(loadOfflineJobDrafts());
                showToast('Offline draft saved locally. Publish anytime from My Work.');
              }}
              appsScriptConnected={Boolean(appsScriptUrl)}
              shopDrivePhotos={driveFiles.filter((f) => f.category === 'shop_photo')}
              onOpenAppsScriptSetup={() => {
                setPostModalOpen(false);
                setEditingJob(null);
                openSettingsSubscreen('google_storage');
              }}
              onUploadWorkPhotoToDrive={async (file) => {
                try {
                  const uploaded = await uploadDriveFileViaScript({
                    file,
                    category: 'shop_photo',
                  });
                  setDriveFiles((prev) => [uploaded, ...prev]);
                  void refreshDriveFolders();
                  return uploaded;
                } catch {
                  return null;
                }
              }}
              mapId={effectiveMapId}
              mapsApiKey={effectiveMapsApiKey}
              hasMapsKey={Boolean(effectiveMapsApiKey) && !gmpQuotaExceeded}
              onSubmitJob={async (data) => {
                if (!uid) return;
                if (!requireKycForAction('post_job')) {
                  return;
                }
                const { stagedFiles, ...cleanJobData } = data;
                const attachments: QueuedBinaryAttachment[] = [];
                if (stagedFiles) {
                  for (const [photoId, file] of Object.entries(stagedFiles)) {
                    attachments.push(await fileToAttachment(file, `work_photo_${photoId}`));
                  }
                }
                const employerName =
                  myPublicProfile?.displayName || user?.displayName || 'Employer';
                const employerVerified = checkEmployerJobPostAadhaar(
                  myPublicProfile,
                  myPrivateUser
                ).allowed;
                const nowIso = new Date().toISOString();

                // Use a permanent Firestore-safe ID so optimistic & synced job never duplicate
                const generatedJobId = `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
                const optimisticJob: Job = {
                  id: generatedJobId,
                  employerId: uid,
                  employerName,
                  shopName: cleanJobData.shopName,
                  employerVerified,
                  title: cleanJobData.title,
                  category: cleanJobData.category,
                  customCategory: cleanJobData.customCategory,
                  extra: cleanJobData.customCategory
                    ? { customCategory: cleanJobData.customCategory }
                    : undefined,
                  description: cleanJobData.description,
                  payAmount: cleanJobData.payAmount,
                  payUnit: cleanJobData.payUnit,
                  wage_range: cleanJobData.wage_range,
                  workersNeeded: cleanJobData.workersNeeded,
                  shiftTime: cleanJobData.shiftTime,
                  address: cleanJobData.address,
                  landmark: cleanJobData.landmark,
                  city: cleanJobData.city,
                  lat: cleanJobData.lat,
                  lng: cleanJobData.lng,
                  skills: cleanJobData.skills,
                  requiredQualifications: cleanJobData.requiredQualifications,
                  qualificationNote: cleanJobData.qualificationNote,
                  contactVisibility: cleanJobData.contactVisibility,
                  employerContactPhone: cleanJobData.employerContactPhone,
                  workPhotos: cleanJobData.workPhotos || [],
                  status: 'open',
                  escrowStatus: cleanJobData.fundEscrowNow ? 'funded' : 'unfunded',
                  isPublic: true,
                  createdAt: nowIso,
                  updatedAt: nowIso,
                };
                setEmployerJobs((prev) => [optimisticJob, ...prev]);
                setPublicJobs((prev) => [optimisticJob, ...prev]);

                // Instant Firebase text save while staged job images upload calmly in background
                if (isFirebaseConfigured()) {
                  const safePhotos = (optimisticJob.workPhotos || []).filter(
                    (p) => p.url && !p.url.startsWith('data:image/')
                  );
                  void syncJobToFirestore(generatedJobId, {
                    ...optimisticJob,
                    workPhotos: safePhotos,
                  });
                }

                await enqueueSyncTask({
                  kind: 'job_post',
                  label: `Publish Job: ${cleanJobData.title}`,
                  uid,
                  payload: {
                    clientJobId: generatedJobId,
                    jobData: cleanJobData,
                    employerName,
                    employerVerified,
                  },
                  attachments,
                  initialStatus: isOnline ? 'queued' : 'paused_offline',
                });
                if (activeDraft) {
                  removeOfflineJobDraft(activeDraft.savedAt);
                  setOfflineDrafts(loadOfflineJobDrafts());
                }
                if (isOnline) {
                  showToast(`"${cleanJobData.title}" published! Syncing in background…`);
                  void processSyncQueueRef.current?.();
                } else {
                  showToast(`"${cleanJobData.title}" queued in Sync Queue — auto-publishes when online.`);
                }
              }}
              onUpdateJob={async (jobId, data) => {
                const { stagedFiles, ...cleanJobData } = data;
                const existingJob =
                  mergedJobs.find((j) => j.id === jobId) ||
                  employerJobs.find((j) => j.id === jobId) ||
                  editingJob;
                const policy = existingJob
                  ? resolveJobEditPolicy(existingJob, applications)
                  : null;
                if (policy?.mode === 'locked') {
                  showToast('This job is already in progress or completed and cannot be edited.');
                  return;
                }
                const safeJobData =
                  existingJob && policy
                    ? buildSafeJobUpdatePayload(
                        existingJob,
                        cleanJobData,
                        policy.mode,
                        policy.acceptedCount
                      )
                    : cleanJobData;
                if (!safeJobData) return;

                const attachments: QueuedBinaryAttachment[] = [];
                if (stagedFiles && policy?.mode !== 'restricted_after_request') {
                  for (const [photoId, file] of Object.entries(stagedFiles)) {
                    attachments.push(await fileToAttachment(file, `work_photo_${photoId}`));
                  }
                }

                const reopenedFromAssigned = Boolean(
                  existingJob &&
                    existingJob.status === 'assigned' &&
                    safeJobData.workersNeeded > (policy?.acceptedCount || 0)
                );

                // Optimistically update local jobs right away
                const patch = (list: Job[]) =>
                  list.map((j) =>
                    j.id === jobId
                      ? {
                          ...j,
                          ...safeJobData,
                          ...(reopenedFromAssigned ? { status: 'open' as const, isPublic: true } : {}),
                          extra: {
                            ...(j.extra || {}),
                            customCategory:
                              safeJobData.category === 'other'
                                ? safeJobData.customCategory || ''
                                : '',
                          },
                        }
                      : j
                  );
                setPublicJobs(patch);
                setEmployerJobs(patch);

                // Instant Firebase text edit save while any staged media uploads in background
                if (isFirebaseConfigured()) {
                  const safePhotos = Array.isArray(safeJobData.workPhotos)
                    ? safeJobData.workPhotos.filter((p) => p.url && !p.url.startsWith('data:image/'))
                    : existingJob?.workPhotos;
                  void syncJobToFirestore(jobId, {
                    ...(existingJob || {}),
                    ...safeJobData,
                    ...(reopenedFromAssigned ? { status: 'open' as const, isPublic: true } : {}),
                    employerId: existingJob?.employerId || uid || '',
                    workPhotos: safePhotos || [],
                  });
                }

                await enqueueSyncTask({
                  kind: 'job_update',
                  label: `Update Job: ${safeJobData.title}`,
                  uid: uid || '',
                  payload: { jobId, jobData: safeJobData },
                  attachments,
                  initialStatus: isOnline ? 'queued' : 'paused_offline',
                });
                if (isOnline) {
                  showToast(
                    policy?.mode === 'restricted_after_request'
                      ? 'Work details, location & contact preference updated!'
                      : `"${safeJobData.title}" updated! Syncing in background…`
                  );
                  void processSyncQueueRef.current?.();
                } else {
                  showToast(
                    `Job edits for "${safeJobData.title}" saved to Sync Queue — auto-syncs when online.`
                  );
                }
              }}
            />
          </Suspense>
        )}

        <JobDetailDrawer
          job={selectedJob}
          userCoords={userCoords}
          distanceKm={
            selectedJob && userCoords
              ? Math.round(
                  haversineKm(userCoords, { lat: selectedJob.lat, lng: selectedJob.lng }) * 10
                ) / 10
              : null
          }
          employerProfile={
            selectedJob
              ? publicProfiles.find((p) => p.uid === selectedJob.employerId) || null
              : null
          }
          employerReviews={
            selectedJob ? mergedReviews.filter((r) => r.targetUid === selectedJob.employerId) : []
          }
          employerJobsCount={
            selectedJob
              ? mergedJobs.filter((j) => j.employerId === selectedJob.employerId).length
              : 0
          }
          currentProfile={myPublicProfile}
          currentPrivateUser={myPrivateUser}
          currentUserId={uid}
          currentUserPhone={myPrivateUser?.phone || myPublicProfile?.socialWhatsApp || ''}
          isAdmin={isAdmin}
          alreadyApplied={selectedJob ? appliedJobIds.has(selectedJob.id) : false}
          hasApplicants={
            selectedJob
              ? resolveJobEditPolicy(selectedJob, applications).mode !== 'full'
              : false
          }
          isApprovedForJob={Boolean(
            selectedJob &&
              uid &&
              (selectedJob.assignedWorkerId === uid ||
                applications.some(
                  (a) =>
                    a.jobId === selectedJob.id &&
                    a.workerId === uid &&
                    (a.status === 'accepted' || a.status === 'completed')
                ))
          )}
          isSaved={selectedJob ? savedJobIds.has(selectedJob.id) : false}
          isConnectedEmployer={
            selectedJob ? connections.some((c) => c.targetUid === selectedJob.employerId) : false
          }
          autoResumeApply={autoResumeApply}
          onClose={closeJobDetails}
          onRequireAuth={(jobToResume) => {
            const targetJob = jobToResume || selectedJob || null;
            openAuthModal({
              initialTab: 'signup',
              pendingJob: targetJob,
              context: targetJob
                ? `Continue with Google to apply for "${targetJob.title}" at ${targetJob.shopName}.`
                : null,
            });
          }}
          onToggleSave={handleToggleSaveJob}
          onOpenProfileHistory={openProfileHistory}
          onOpenApplyPage={openApplyJobPage}
          onOpenResume={openResumePage}
          onOpenKyc={() => {
            closeJobDetails({ skipReturn: true });
            openSettingsSubscreen('verification');
          }}
          onOpenSubscriptions={() => {
            closeJobDetails({ skipReturn: true });
            navigateTo('subscriptions');
          }}
          onOpenJobMessage={(target) => {
            closeJobDetails({ skipReturn: true });
            openMessageDrawer(target);
          }}
          commerceConfig={commerceConfig}
          appShareUrl={effectiveAppShareUrl}
          onEditJob={(job) => {
            setActiveDraft(null);
            setEditingJob(job);
            setPostModalOpen(true);
          }}
          onApply={async (job, note, eta, workerPhone) => {
            if (!uid) return;
            const priorApps = mergedApplications.filter(
              (a) => a.jobId === job.id && a.workerId === uid
            );
            const hasActiveApp = priorApps.some(
              (a) => a.status !== 'withdrawn' && a.status !== 'rejected'
            );
            if (hasActiveApp) {
              closeJobDetails({ skipReturn: true });
              showToast('You have already applied for this job.');
              return;
            }
            const isReapply = priorApps.length > 0;
            const qualGate = evaluateQualificationGate(
              job,
              myPublicProfile?.qualifications,
              isAdmin
            );
            if (!qualGate.canApply) {
              showToast(qualGate.reason);
              closeJobDetails({ skipReturn: true });
              navigateTo('apply_job', { applyJobId: job.id });
              return;
            }
            const applicantName = getPublicDisplayName(
              myPublicProfile,
              user?.displayName || 'Worker'
            );
            const nowIso = new Date().toISOString();
            const applyPayload = {
              job,
              workerId: uid,
              workerName: applicantName,
              workerVerified: myPublicProfile?.verificationStatus === 'verified',
              workerPhone,
              note,
              eta,
              isReapply,
            };
            const tempId = `temp_app_${Date.now().toString(36)}`;
            setApplications((prev) => [
              {
                id: tempId,
                jobId: job.id,
                jobTitle: job.title,
                employerId: job.employerId,
                workerId: uid,
                workerName: applicantName,
                workerVerified: applyPayload.workerVerified,
                workerPhone,
                note,
                eta,
                status: 'pending',
                createdAt: nowIso,
                updatedAt: nowIso,
              },
              ...prev,
            ]);
            try {
              await enqueueSyncTask({
                kind: 'job_apply',
                label: `Apply: ${job.title}`,
                uid,
                payload: applyPayload as unknown as Record<string, unknown>,
                attachments: [],
                initialStatus: isOnline ? 'queued' : 'paused_offline',
              });
              closeJobDetails({ skipReturn: true });
              showToast(
                isOnline
                  ? `Application sent for "${job.title}"! Syncing in background…`
                  : `Offline — application for "${job.title}" saved to Sync Queue.`
              );
              if (isOnline) void processSyncQueueRef.current?.();
            } catch (err) {
              setApplications((prev) => prev.filter((a) => a.id !== tempId));
              throw err;
            }
          }}
          onToggleConnect={async (employerId, employerName) => {
            if (!uid) return;
            try {
              const existingConn = connections.find((c) => c.targetUid === employerId);
              await toggleConnection({
                existingConnectionId: existingConn?.id,
                followerUid: uid,
                targetUid: employerId,
                targetName: employerName,
                targetRole: 'user',
              });
              await refreshAllData({ silent: true, force: true });
              showToast(existingConn ? 'Removed from network' : `Connected with ${employerName}`);
            } catch (err) {
              showErrorDialog('Connection Update Failed', err);
            }
          }}
        />

        <NotificationsDrawer
          isOpen={notifOpen}
          onClose={() => closeNotificationsDrawer()}
          notifications={sortNotificationsForDisplay(notifications)}
          pushStatus={pushStatus}
          pushSubscribed={pushDiagnostics.pushSubscribed}
          soundEnabled={notifSoundEnabled}
          onToggleSound={handleToggleNotifSound}
          onEnablePush={async () => {
            await handleEnableBackgroundPush();
          }}
          onOpenPushSettings={() => openSettingsSubscreen('notifications')}
          onMarkRead={async (id) => {
            void markFirebaseNotificationRead(id);
            await markNotificationRead(id);
            await refreshAllData({ silent: true });
          }}
          onMarkAllRead={async () => {
            if (!uid) return;
            for (const n of notifications) {
              if (!n.read) void markFirebaseNotificationRead(n.id);
            }
            await markAllNotificationsRead(uid);
            await refreshAllData({ silent: true });
          }}
          onTogglePin={async (id) => {
            const target = notifications.find((x) => x.id === id);
            const nextPinned = !target?.pinned;
            const prev = notifications;
            setNotifications((list) => toggleNotificationPinFlag(list, id, nextPinned));
            try {
              await toggleNotificationPin(id, nextPinned);
              showToast(
                nextPinned
                  ? 'Notification pinned to top & protected from auto-delete.'
                  : 'Notification unpinned.'
              );
            } catch (err) {
              setNotifications(prev);
              showErrorDialog('Could Not Update Notification Pin', err);
            }
          }}
          onToggleSave={async (id) => {
            const target = notifications.find((x) => x.id === id);
            const nextSaved = !target?.saved;
            const prev = notifications;
            setNotifications((list) => toggleNotificationSaveFlag(list, id, nextSaved));
            try {
              await toggleNotificationSave(id, nextSaved);
              showToast(
                nextSaved
                  ? 'Notification saved & protected from auto-delete.'
                  : 'Notification removed from saved list.'
              );
            } catch (err) {
              setNotifications(prev);
              showErrorDialog('Could Not Save Notification', err);
            }
          }}
          onNavigate={handleNotificationNavigate}
        />

        <ProfileHistoryDrawer
          targetUid={profileHistoryTarget?.uid || null}
          fallbackName={profileHistoryTarget?.name}
          authorizedPhone={profileHistoryTarget?.authorizedPhone}
          currentUid={uid}
          profiles={publicProfiles}
          jobs={mergedJobs}
          applications={applications}
          reviews={reviews}
          referralCommissions={
            isAdmin ? mergedAdminReferralCommissions : mergedReferralCommissions
          }
          commerceConfig={commerceConfig}
          instantReferralRules={instantReferralRules}
          appShareUrl={publicConfig.APP_SHARE_URL || undefined}
          isConnected={Boolean(
            profileHistoryTarget &&
              connections.some((c) => c.targetUid === profileHistoryTarget.uid)
          )}
          isPinned={Boolean(
            profileHistoryTarget && pinnedWorkerIds.has(profileHistoryTarget.uid)
          )}
          onClose={() => setProfileHistoryTarget(null)}
          onOpenResume={openResumePage}
          onInspectMember={(memberUid) => openProfileHistory(memberUid)}
          onNotify={showToast}
          onTogglePinWorker={handleTogglePinWorker}
          onSelectJob={(job) => {
            setProfileHistoryTarget(null);
            openJobDetails(job);
          }}
          onInviteWorker={(target) => {
            if (!requireSubscriptionAccess('hireAndInvite')) {
              return;
            }
            setProfileHistoryTarget(null);
            setInviteWorkerTarget(target);
          }}
          onToggleConnect={async (target) => {
            if (!uid) {
              setAuthModalOpen(true);
              return;
            }
            const existingConn = connections.find((c) => c.targetUid === target.uid);
            await toggleConnection({
              existingConnectionId: existingConn?.id,
              followerUid: uid,
              targetUid: target.uid,
              targetName: target.displayName,
              targetRole: target.role,
            });
            await refreshAllData({ silent: true, force: true });
            showToast(
              existingConn
                ? `Removed ${target.displayName} from network`
                : `Connected with ${target.displayName}`
            );
          }}
        />

        <InviteWorkerModal
          worker={inviteWorkerTarget}
          employerOpenJobs={mergedJobs.filter(
            (j) => j.employerId === uid && j.status === 'open'
          )}
          onClose={() => setInviteWorkerTarget(null)}
          onPostJobInstead={() => {
            if (!user) {
              openAuthModal({
                initialTab: 'signup',
                context: 'Continue with Google to post a new job on Work Workers.',
              });
              return;
            }
            if (!requireKycForAction('post_job')) {
              return;
            }
            if (!requireSubscriptionAccess('postJobs')) {
              return;
            }
            setActiveDraft(null);
            setEditingJob(null);
            setPostModalOpen(true);
          }}
          onSendInvite={async (job, worker, note) => {
            if (!uid) return;
            const senderName =
              myPublicProfile?.displayName || user?.displayName || job.employerName || job.shopName;
            // Send directly via Firebase Firestore (instant, zero Apps Script Google-token error!)
            if (isOnline && isFirebaseConfigured()) {
              const notifPayload = buildJobInviteNotificationPayload({
                job,
                workerUid: worker.uid,
                employerId: uid,
                employerName: senderName,
                note,
              });
              const fbNotifId = await sendFirebaseNotification(notifPayload);
              if (fbNotifId) {
                void dispatchServerPush({
                  callerUid: uid,
                  recipientUid: worker.uid,
                  category: 'jobs',
                  title: `Direct Shift Invite: ${job.title}`,
                  message: `${job.shopName} invited you (${formatJobWage(job).full}). Tap to accept now!`,
                  url: `/?job=${encodeURIComponent(job.id)}`,
                  jobId: job.id,
                  urgent: true,
                });
                showToast(`Invite sent to ${worker.displayName} via Firebase!`);
                return;
              }
            }
            const invitePayload = {
              job,
              workerUid: worker.uid,
              workerName: worker.displayName,
              employerId: uid,
              employerName: senderName,
              note,
            };
            await enqueueSyncTask({
              kind: 'invite_worker',
              label: `Invite ${worker.displayName} (${job.title})`,
              uid,
              payload: invitePayload as unknown as Record<string, unknown>,
              attachments: [],
              initialStatus: isOnline ? 'queued' : 'paused_offline',
            });
            showToast(
              isOnline
                ? `Invite sent to ${worker.displayName}! Syncing in background…`
                : `Offline — invite to ${worker.displayName} saved to Sync Queue.`
            );
            if (isOnline) void processSyncQueueRef.current?.();
          }}
        />

        <RatingModal
          target={ratingTarget}
          onClose={() => setRatingTarget(null)}
          onSubmit={async (rating, tags, comment) => {
            if (!uid || !ratingTarget) return;
            const nowIso = new Date().toISOString();
            const reviewPayload = {
              jobId: ratingTarget.jobId,
              jobTitle: ratingTarget.jobTitle,
              reviewerId: uid,
              reviewerName: myPublicProfile?.displayName || user?.displayName || 'Member',
              targetUid: ratingTarget.targetUid,
              targetName: ratingTarget.targetName,
              rating,
              tags,
              comment,
            };
            setReviews((prev) => [
              {
                id: `temp_rev_${Date.now().toString(36)}`,
                ...reviewPayload,
                isPublic: true,
                createdAt: nowIso,
              },
              ...prev,
            ]);
            setPublicProfiles((prev) =>
              prev.map((p) => {
                if (p.uid !== ratingTarget.targetUid) return p;
                const oldCount = Number(p.ratingCount || 0);
                const oldTotal = (Number(p.ratingAvg) || 0) * oldCount;
                const nextCount = oldCount + 1;
                return {
                  ...p,
                  ratingCount: nextCount,
                  ratingAvg: Number(((oldTotal + rating) / nextCount).toFixed(2)),
                };
              })
            );
            showToast(
              isOnline
                ? `Your ${rating}-star review for ${ratingTarget.targetName} is live!`
                : `Offline — review saved to Sync Queue.`
            );
            void enqueueSyncTask({
              kind: 'review_submit',
              label: `Rate ${ratingTarget.targetName} (${rating}★)`,
              uid,
              payload: reviewPayload as unknown as Record<string, unknown>,
              attachments: [],
              initialStatus: isOnline ? 'queued' : 'paused_offline',
            }).then(() => {
              if (isOnline) void processSyncQueueRef.current?.();
            });
          }}
        />

        {settlementModal && (
          <JobSettlementModal
            mode={settlementModal.mode}
            job={settlementModal.job}
            workerName={
              settlementModal.job.assignedWorkerName ||
              publicProfiles.find((p) => p.uid === settlementModal.job.assignedWorkerId)
                ?.displayName ||
              'Assigned Worker'
            }
            employerName={settlementModal.job.shopName || settlementModal.job.employerName}
            onClose={() => {
              const finishedJob = settlementModal.mode === 'receipt' ? settlementModal.job : null;
              setSettlementModal(null);
              if (
                finishedJob &&
                uid &&
                finishedJob.employerId === uid &&
                finishedJob.assignedWorkerId &&
                !reviews.some(
                  (r) => r.jobId === finishedJob.id && r.reviewerId === uid
                )
              ) {
                showToast('Shift completed! You can also submit your rating under My Work.');
              }
            }}
            onConfirmComplete={
              settlementModal.mode === 'confirm_completion'
                ? async (adjustmentAmount, adjustmentNote) => {
                    const job = settlementModal.job;
                    const workerId = job.assignedWorkerId;
                    if (!uid || !workerId) return;
                    const app = settlementModal.app;
                    const heldTx = mergedMyTransactions.find(
                      (tx) =>
                        tx.jobId === job.id &&
                        tx.type === 'escrow_lock' &&
                        tx.status === 'held'
                    );
                    const prevPubJobs = publicJobs;
                    const prevEmpJobs = employerJobs;
                    const prevFbJobs = firestoreJobs;
                    const prevApps = applications;
                    const prevFbApps = firestoreApplications;
                    const prevTxs = myTransactions;

                    const optDone = buildOptimisticCompletionState({
                      job,
                      applicationId: app?.id,
                      employerId: uid,
                      workerId,
                      heldTxId: heldTx?.id,
                      finalAdjustmentAmount: adjustmentAmount,
                      finalAdjustmentNote: adjustmentNote,
                      jobs: mergedJobs,
                      applications: mergedApplications,
                      transactions: mergedMyTransactions,
                    });

                    setEmployerJobs((list) =>
                      list.some((j) => j.id === optDone.completedJob.id)
                        ? list.map((j) => (j.id === optDone.completedJob.id ? optDone.completedJob : j))
                        : [optDone.completedJob, ...list]
                    );
                    setFirestoreJobs((list) =>
                      list.some((j) => j.id === optDone.completedJob.id)
                        ? list.map((j) => (j.id === optDone.completedJob.id ? optDone.completedJob : j))
                        : [optDone.completedJob, ...list]
                    );
                    setPublicJobs((list) =>
                      list.map((j) => (j.id === optDone.completedJob.id ? optDone.completedJob : j))
                    );
                    if (app?.id) {
                      const doneApp = optDone.applications.find((a) => a.id === app.id);
                      if (doneApp) {
                        setApplications((list) =>
                          list.some((a) => a.id === doneApp.id)
                            ? list.map((a) => (a.id === doneApp.id ? doneApp : a))
                            : [doneApp, ...list]
                        );
                        setFirestoreApplications((list) =>
                          list.some((a) => a.id === doneApp.id)
                            ? list.map((a) => (a.id === doneApp.id ? doneApp : a))
                            : [doneApp, ...list]
                        );
                      }
                    }
                    setMyTransactions(optDone.transactions);

                    showToast(
                      `Shift completed & ₹${optDone.finalTotalPaid.toLocaleString('en-IN')} settled (Receipt #${optDone.completedReceiptId}).`
                    );
                    setSettlementModal({
                      mode: 'receipt',
                      job: optDone.completedJob,
                    });

                    void (async () => {
                      const prevTxIds = new Set(mergedMyTransactions.map((t) => t.id));
                      const releaseTxs = optDone.transactions.filter((t) => !prevTxIds.has(t.id));
                      let fbSaved = false;
                      try {
                        const jobOk = await syncJobToFirestore(job.id, optDone.completedJob);
                        const appOk = app?.id
                          ? await updateFirestoreApplicationStatus(app.id, 'completed')
                          : false;
                        await Promise.allSettled(
                          releaseTxs.map((tx) => createFirestoreTransaction(tx))
                        );
                        fbSaved = Boolean(jobOk || appOk);

                        let result = {
                          finalTotalPaid: optDone.finalTotalPaid,
                          completedReceiptId: optDone.completedReceiptId,
                        };
                        if (!fbSaved) {
                          result = await completeJobAndReleaseEscrow({
                            job,
                            applicationId: app?.id,
                            employerId: uid,
                            workerId,
                            heldTxId: heldTx?.id,
                            finalAdjustmentAmount: adjustmentAmount,
                            finalAdjustmentNote: adjustmentNote,
                          });
                        } else if (isLiveAppsScriptSession()) {
                          void completeJobAndReleaseEscrow({
                            job,
                            applicationId: app?.id,
                            employerId: uid,
                            workerId,
                            heldTxId: heldTx?.id,
                            finalAdjustmentAmount: adjustmentAmount,
                            finalAdjustmentNote: adjustmentNote,
                          }).catch((scriptErr) => {
                            if (isSessionExpiredError(scriptErr)) {
                              void handleSignOutRef.current({ reason: 'expired' });
                              return;
                            }
                            console.warn('[Complete Job] Saved in Firestore; Apps Script mirror skipped:', scriptErr);
                          });
                        }

                        void sendFirebaseNotification({
                          userId: workerId,
                          senderUid: uid,
                          senderName: myPublicProfile?.displayName || user?.displayName || job.shopName,
                          type: 'payment_released',
                          title: `Payout Released: ${formatINR(result.finalTotalPaid)}`,
                          message: `${job.shopName} completed "${job.title}" and released your payment (Receipt #${result.completedReceiptId}).`,
                          read: false,
                          jobId: job.id,
                          jobTitle: job.title,
                          targetView: 'wallet',
                        });

                        void dispatchServerPush({
                          callerUid: uid,
                          recipientUid: workerId,
                          category: 'payments',
                          title: `Payout Released: ${formatINR(result.finalTotalPaid)}`,
                          message: `${job.shopName} completed "${job.title}" and released your payment (Receipt #${result.completedReceiptId}).`,
                          url: '/?view=wallet',
                          jobId: job.id,
                          urgent: true,
                        });
                        const workerProf = mergedPublicProfiles.find((p) => p.uid === workerId);
                        for (const tx of releaseTxs) {
                          void notifyWalletTransactionEmail({
                            tx,
                            knownEmails: {
                              ...(user?.email ? { [uid]: user.email } : {}),
                              ...(workerProf?.email ? { [workerId]: workerProf.email } : {}),
                            },
                            knownNames: {
                              [uid]: myPublicProfile?.displayName || user?.displayName || 'Employer',
                              [workerId]: workerProf?.displayName || job.assignedWorkerName || 'Worker',
                            },
                          });
                        }
                        scheduleBackgroundDeltaRefresh({ force: true });
                      } catch (err) {
                        setPublicJobs(prevPubJobs);
                        setEmployerJobs(prevEmpJobs);
                        setFirestoreJobs(prevFbJobs);
                        setApplications(prevApps);
                        setFirestoreApplications(prevFbApps);
                        setMyTransactions(prevTxs);
                        showErrorDialog('Payout Release Failed to Sync', err);
                      }
                    })();
                  }
                : undefined
            }
          />
        )}

        {subscriptionLockModal && (
          <SubscriptionLockGate
            evaluation={subscriptionLockModal}
            commerceConfig={commerceConfig}
            variant="modal"
            onClose={() => setSubscriptionLockModal(null)}
            onOpenPlans={() => {
              setSubscriptionLockModal(null);
              navigateTo('subscriptions');
            }}
          />
        )}

        <AppDialogModal
          dialog={appDialog}
          busy={appDialogBusy}
          onClose={() => setAppDialog(null)}
          onConfirm={() => void executeAppDialogConfirm()}
        />

        <ShareAppModal
          isOpen={shareAppModalOpen}
          onClose={() => setShareAppModalOpen(false)}
          appShareUrl={effectiveAppShareUrl}
          referralCode={myReferralCode || undefined}
          commissionPercent={commerceConfig.referralCommissionPercent}
          onNotify={showToast}
        />

        <AdminCommandPalette
          open={isAdmin && commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          users={mergedAdminUsers}
          profiles={mergedPublicProfiles}
          paymentRequests={mergedAdminPaymentRequests}
          counts={adminLiveCounts}
          onSelectTarget={handleAdminNavTarget}
        />

        <WorkspaceConfirmModal
          request={workspaceConfirm}
          busy={workspaceConfirmBusy}
          onCancel={() => setWorkspaceConfirm(null)}
          onConfirm={() => void executeWorkspaceConfirm()}
        />

        <JobMessageDrawer
          open={Boolean(activeMessageTarget)}
          target={activeMessageTarget}
          currentUid={uid}
          currentName={getPublicDisplayName(myPublicProfile, user?.displayName || 'Work Workers Member')}
          incomingMessages={incomingJobMessages}
          backLabel={messageBackLabel}
          onClose={() => closeMessageDrawer()}
          onRequireAuth={() => {
            closeMessageDrawer({ skipReturn: true });
            openAuthModal({
              initialTab: 'signin',
              context: 'Continue with Google to chat directly with mobile push alerts.',
            });
          }}
        />

        <StartupPermissionsSheet
          open={startupSheetOpen}
          onClose={() => {
            markStartupPermissionsSeen();
            setStartupSheetOpen(false);
          }}
          isIOS={isIOSDevice}
          isStandalone={isStandalonePwa}
          isInstallable={isPwaInstallable}
          onInstallApp={async () => {
            await installPwaPrompt();
          }}
          onEnablePushAndSync={handleEnableBackgroundPush}
          onRequestLocation={handleRequestLocationAsync}
          onComplete={() => {
            markStartupPermissionsSeen();
            setStartupSheetOpen(false);
          }}
        />

        <SyncQueueDrawer
          isOpen={syncQueueOpen}
          onClose={() => setSyncQueueOpen(false)}
          tasks={syncQueueTasks}
          isOnline={isOnline}
          isProcessing={syncQueueProcessing}
          onResumeAll={() => void processSyncQueue({ includeFailed: true })}
          onRetryTask={async (taskId) => {
            await updateSyncTask(taskId, { status: 'queued', lastError: undefined });
            await processSyncQueue();
          }}
          onDiscardTask={(taskId) => {
            const task = syncQueueTasks.find((t) => t.id === taskId);
            requestConfirmDialog({
              title: 'Discard Queued Task?',
              description: `Discard "${task?.label || 'saved task'}"? Unsynced changes and attached staged files for this task will be removed.`,
              confirmLabel: 'Discard Task',
              tone: 'destructive',
              onConfirm: async () => {
                await removeSyncTask(taskId);
                showToast('Queued task discarded.');
              },
            });
          }}
        />

        <FloatingFormSubmitDock hasOpenOverlay={isAnyOverlayOpen} />

        <FloatingSyncChip
          tasks={syncQueueTasks}
          processing={syncQueueProcessing}
          isOnline={isOnline}
          suppress={Boolean(appDialog || workspaceConfirm || syncQueueOpen)}
          onOpenQueue={() => setSyncQueueOpen(true)}
        />

        <OfflineIndicator message={t.offlineBanner} />

        <IntroVideoModal
          open={introOpen}
          appName={t.appName}
          referralCode={pendingReferralCode || initialUrlReferralCode}
          onFinish={() => {
            markAppIntroSeen();
            setIntroOpen(false);
            setIntroManualReplay(false);
          }}
        />

        {/* One-Time Worker Hired Celebration Popup */}
        {hiredPopupData && (
          <OverlayPortal>
            <div
              className={`fixed inset-0 ${OVERLAY_Z.modal} bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4`}
              onClick={() => setHiredPopupData(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
              >
                <div className="p-5 bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                        Job Request Approved
                      </div>
                      <h3 className="text-lg font-extrabold leading-snug mt-0.5">
                        Congratulations! You&apos;re Hired!
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHiredPopupData(null)}
                    className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white"
                    aria-label="Close popup"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-3 text-sm">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-1.5">
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{hiredPopupData.job?.title || hiredPopupData.app.jobTitle || 'Assigned Shift'}</span>
                    </div>
                    {hiredPopupData.job?.shopName && (
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        Employer: <span className="font-semibold">{hiredPopupData.job.shopName}</span>
                      </div>
                    )}
                    {hiredPopupData.job && (
                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {hiredPopupData.job.city || hiredPopupData.job.address}
                        </span>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {formatJobWage(hiredPopupData.job).full}
                        </span>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Your employer confirmed your application. Employer contact &amp; Shift Check-In PIN/QR are now ready in <strong>My Work → Shifts</strong>.
                  </p>
                </div>

                <div className="px-5 pb-5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setHiredPopupData(null)}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHiredPopupData(null);
                      navigateTo('my_work', { workTab: 'shifts' });
                    }}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>View My Shift</span>
                  </button>
                </div>
              </div>
            </div>
          </OverlayPortal>
        )}

        {/* Delayed One-Time Employer New Applicant Request Summary Popup */}
        {employerReqPopupData && !hiredPopupData && (
          <OverlayPortal>
            <div
              className={`fixed inset-0 ${OVERLAY_Z.modal} bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4`}
              onClick={() => setEmployerReqPopupData(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
              >
                <div className="p-5 bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                      <Bell className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-100">
                        {employerReqPopupData.apps.length} Pending Applicant
                        {employerReqPopupData.apps.length > 1 ? 's' : ''}
                      </div>
                      <h3 className="text-lg font-extrabold leading-snug mt-0.5">
                        New Worker Request Received!
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEmployerReqPopupData(null)}
                    className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white"
                    aria-label="Close popup"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-3 text-sm">
                  {employerReqPopupData.primaryJob && (
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Job: <span className="text-slate-900 dark:text-white font-bold">{employerReqPopupData.primaryJob.title}</span>
                    </div>
                  )}
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {employerReqPopupData.apps.slice(0, 3).map((app) => (
                      <div
                        key={app.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {app.workerName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {app.jobTitle || employerReqPopupData.primaryJob?.title || 'Job Applicant'}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 shrink-0">
                          Pending
                        </span>
                      </div>
                    ))}
                    {employerReqPopupData.apps.length > 3 && (
                      <div className="text-[11px] text-slate-500 text-center">
                        +{employerReqPopupData.apps.length - 3} more applicant(s) waiting
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-5 pb-5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEmployerReqPopupData(null)}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Later
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmployerReqPopupData(null);
                      navigateTo('my_work', { workTab: 'hiring' });
                    }}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Review Applicants</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </OverlayPortal>
        )}

        {/* Transient Completion / Clickable Alert Toast (portaled non-blocking layer above dialogs) */}
        {toast && (
          <OverlayPortal lockScroll={false} countsAsOverlay={false}>
            {toastAction ? (
              <button
                type="button"
                role="status"
                aria-live="polite"
                onClick={() => {
                  const fn = toastAction.onClick;
                  if (toastTimerRef.current !== null) {
                    window.clearTimeout(toastTimerRef.current);
                    toastTimerRef.current = null;
                  }
                  setToast(null);
                  setToastAction(null);
                  fn();
                }}
                className={`fixed bottom-24 md:bottom-6 right-4 sm:right-5 ${OVERLAY_Z.toast} max-w-[calc(100vw-2rem)] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 text-left text-xs font-semibold shadow-xl flex items-center gap-3 hover:brightness-110 transition cursor-pointer`}
              >
                <span className="line-clamp-2">{toast}</span>
                <span className="shrink-0 rounded-lg bg-amber-400 px-2 py-1 text-[11px] font-bold text-slate-950 whitespace-nowrap">
                  {toastAction.label || 'Open'}
                </span>
              </button>
            ) : (
              <div
                role="status"
                aria-live="polite"
                className={`pointer-events-none fixed bottom-24 md:bottom-6 right-4 sm:right-5 ${OVERLAY_Z.toast} max-w-[calc(100vw-2rem)] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 text-xs font-semibold shadow-xl`}
              >
                {toast}
              </div>
            )}
          </OverlayPortal>
        )}
      </div>
  );

  // Google Maps APIProvider is mounted lazily strictly inside JobsMap when Map view is opened
  return appContent;
}
