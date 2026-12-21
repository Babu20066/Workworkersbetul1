export type UserRole = 'user' | 'admin';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';
export type AccountStatus = 'active' | 'suspended';
export type JobCategory = 'shops' | 'trades' | 'delivery' | 'cleaning' | 'office' | 'other';
export type PayUnit = 'hourly' | 'daily' | 'monthly' | 'fixed';

export interface WageRange {
  min: number;
  max: number;
  period: PayUnit;
  label: string;
}

export type ContactVisibility = 'after_approval' | 'public';

export interface JobWorkPhoto {
  id: string;
  url: string;
  caption?: string;
  driveFileId?: string;
  sizeBytes?: number;
}

export type JobStatus = 'open' | 'assigned' | 'in_progress' | 'completed' | 'paused' | 'cancelled';
export type EscrowStatus = 'unfunded' | 'funded' | 'released' | 'disputed' | 'refunded' | 'waived';
export type ApplicationStatus = 'pending' | 'accepted' | 'rejected' | 'completed' | 'withdrawn';
export type TransactionType =
  | 'deposit'
  | 'withdrawal'
  | 'escrow_lock'
  | 'escrow_release'
  | 'escrow_refund'
  | 'referral_commission'
  | 'subscription_payment'
  | 'platform_fee'
  | 'admin_credit'
  | 'admin_debit'
  | 'admin_payout';
export type PaymentMethod = 'upi' | 'card' | 'wallet';
export type TransactionStatus = 'completed' | 'held' | 'disputed' | 'refunded';
export type NotificationType =
  | 'job_accepted'
  | 'job_invite'
  | 'hire_confirmed'
  | 'job_message'
  | 'nearby_job'
  | 'payment_released'
  | 'verification_update'
  | 'new_review'
  | 'dispute'
  | 'system';

export type VibrationPatternPreset = 'standard' | 'double' | 'urgent' | 'silent';

export interface NotificationPreferences {
  jobsAndHires: boolean;
  directMessages: boolean;
  walletAndPayments: boolean;
  nearbyNewJobs: boolean;
  nearbyRadiusKm: number;
  quietHoursEnabled: boolean;
  quietStart: string; // "22:00"
  quietEnd: string; // "07:00"
  allowUrgentInQuietHours: boolean;
  vibrationPattern: VibrationPatternPreset;
  appBadgeEnabled: boolean;
}

export interface JobDirectMessage {
  id: string;
  jobId: string;
  jobTitle: string;
  senderUid: string;
  senderName: string;
  recipientUid: string;
  recipientName: string;
  text: string;
  read: boolean;
  deliveredAt?: string;
  readAt?: string;
  editedAt?: string;
  editCount?: number;
  replyToId?: string;
  replyToText?: string;
  replyToSenderUid?: string;
  replyToSenderName?: string;
  createdAt: string;
}

export interface PushDiagnosticsState {
  serviceWorkerReady: boolean;
  pushSupported: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  pushSubscribed: boolean;
  periodicSyncSupported: boolean;
  periodicSyncRegistered: boolean;
  persistentStorageGranted: boolean;
  sseConnected: boolean;
  isStandalonePwa: boolean;
  activeDevicesCount: number;
  lastPushDeliveredAt?: string | null;
  firebasePushReady?: boolean;
  pushMode?: 'hybrid' | 'firebase' | 'vapid' | 'off';
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentTheme =
  | 'royal'
  | 'saffron'
  | 'emerald'
  | 'teal'
  | 'rose'
  | 'indigo'
  | 'amber'
  | 'slate';
export type LayoutDensity = 'compact' | 'comfortable' | 'spacious';
export type AppDpiScale = '400' | '450' | '500' | '600';
export type TextStylePreset = 'modern' | 'classic' | 'rounded' | 'mono';
export type CardStylePreset = 'glass3d' | 'flat' | 'contrast';
export type DefaultStartTab = 'explore' | 'my_work' | 'wallet' | 'network' | 'admin';
export type DefaultMapView = 'split' | 'map' | 'list';
export type BottomNavStyle =
  | 'dock_glass'
  | 'floating_capsule'
  | 'curved_notch'
  | 'neo_bevel'
  | 'prism_ribbon'
  | 'minimal_bar';
export type HeaderStyle =
  | 'glass_3d'
  | 'floating_card'
  | 'gradient_accent'
  | 'layered_ribbon'
  | 'minimal_crisp';
export type SidebarStyle =
  | 'glass_rail'
  | 'floating_drawer'
  | 'deep_slate'
  | 'bevel_tiles'
  | 'minimal_rail';
export type CoverTheme = 'saffron' | 'indigo' | 'emerald' | 'teal' | 'rose' | 'slate';
export type LanguageCode = 'en' | 'hi' | 'hinglish' | 'mr' | 'es' | 'ar';
export type IdDocType =
  | 'none'
  | 'aadhaar'
  | 'pan'
  | 'voter_id'
  | 'driving_license'
  | 'passport'
  | 'gst'
  | 'trade_license'
  | 'udyam'
  | 'bank_passbook'
  | 'other';

export interface KycDocumentItem {
  id: string;
  docType: Exclude<IdDocType, 'none'>;
  customLabel?: string;
  docNumberMasked: string;
  idLastFour: string;
  frontFileId?: string;
  frontUrl?: string;
  backFileId?: string;
  backUrl?: string;
  note?: string;
  isPrimary: boolean;
  lockState: 'temporary' | 'permanent';
  reviewPending?: boolean;
  addedAt: string;
  submittedAt?: string;
  reviewedAt?: string;
  approvedAt?: string;
  rejectedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
}

export interface AppAppearanceDefaults {
  dpiScale: AppDpiScale;
  themeMode: ThemeMode;
  accentTheme: AccentTheme;
  textStyle: TextStylePreset;
  cardStyle: CardStylePreset;
  layoutDensity: LayoutDensity;
  bottomNavStyle: BottomNavStyle;
  headerStyle: HeaderStyle;
  sidebarStyle: SidebarStyle;
  defaultStartTab: DefaultStartTab;
  defaultMapView: DefaultMapView;
  reducedMotion: boolean;
  tactileFeedback: boolean;
  notifSoundEnabled: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export type AppView =
  | 'explore'
  | 'my_work'
  | 'wallet'
  | 'subscriptions'
  | 'referrals'
  | 'network'
  | 'admin'
  | 'profile'
  | 'settings'
  | 'resume'
  | 'apply_job';

export interface ProfileGalleryPhoto {
  id: string;
  url: string;
  caption?: string;
  driveFileId?: string;
  sizeBytes?: number;
  uploadedAt: string;
}

export type QualificationLevel =
  | '10th'
  | '12th'
  | 'iti'
  | 'diploma'
  | 'graduate'
  | 'post_graduate'
  | 'certification'
  | 'other';

export type QualificationReviewStatus = 'pending' | 'approved' | 'rejected';

export interface QualificationRecord {
  id: string;
  level: QualificationLevel;
  title: string;
  institute: string;
  rollNumber: string;
  passingYear: string;
  gradeOrPercent?: string;
  stream?: string;
  marksheetUrl?: string;
  marksheetFileId?: string;
  addedAt: string;
  status?: QualificationReviewStatus;
  submittedAt?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  tagline: string;
  durationDays: number;
  priceInr: number;
  badge?: string;
  features: string[];
  isActive: boolean;
}

export interface ControllerCouponConfig {
  code: string;
  discountPercent: number;
  showToNewUsers: boolean;
  validFrom: string;
  validUntil: string;
  description: string;
}

export type SubscriptionServiceKey =
  | 'applyJobs'
  | 'postJobs'
  | 'hireAndInvite'
  | 'networkDirectory'
  | 'walletWithdrawals';

export type SubscriptionLockTheme = 'indigo' | 'emerald' | 'amber' | 'slate';

export interface RoleSubscriptionPolicy {
  enabled: boolean;
  showPlanBannerAndNav: boolean;
  lockedServices: Record<SubscriptionServiceKey, boolean>;
  customLockMessage?: string;
}

export interface SubscriptionControlConfig {
  masterEnabled: boolean;
  requireKycWithSubscription: boolean;
  gracePeriodDays: number;
  lockScreenTheme: SubscriptionLockTheme;
  lockHeadline: string;
  supportWhatsAppNote: string;
  roles: Record<NetworkIdentity, RoleSubscriptionPolicy>;
}

export interface PlatformCommerceConfig {
  adminUpiId: string;
  adminUpiPayeeName: string;
  referralCommissionPercent: number;
  referralL2Percent: number;
  referralL3Percent: number;
  referredUserBonusPercent: number;
  enableJobFees?: boolean;
  jobAcceptanceFeePercent: number;
  controllerCoupon: ControllerCouponConfig;
  subscriptionPlans: SubscriptionPlan[];
  subscriptionControl?: SubscriptionControlConfig;
  updatedAt?: string;
  updatedBy?: string;
}

export interface StorageBucketStats {
  label: string;
  recordsCount: number;
  mediaCount: number;
  textBytes: number;
  mediaBytes: number;
  totalBytes: number;
  details: Record<string, number>;
}

export interface StorageBreakdownReport {
  generatedAt: string;
  firebase: StorageBucketStats;
  sheets: StorageBucketStats;
  drive: StorageBucketStats;
  combinedBytes: number;
  inactiveOneYearUsersCount: number;
  inactiveOneYearUserUids: string[];
  adminProtectedCount: number;
}

export interface InactiveCleanupResult {
  success: boolean;
  cutoffIso: string;
  deletedUsersCount: number;
  deletedUserUids: string[];
  deletedDriveFilesCount: number;
  freedEstimatedBytes: number;
  skippedAdminsCount: number;
  sources: {
    firebase: boolean;
    sheets: boolean;
    drive: boolean;
  };
  errors: string[];
}

export interface HyperResetResult {
  success: boolean;
  executedAt: string;
  deletedCounts: {
    firebaseDocs: number;
    rtdbCleared: boolean;
    sheetRows: number;
    driveFiles: number;
  };
  preserved: {
    adminEmails: string[];
    adminUids: string[];
    keptAppSettings: boolean;
    keptApiConfig: boolean;
  };
  errors: string[];
}

export type PaymentRequestPurpose = 'wallet_topup' | 'subscription' | 'withdrawal_request';
export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentVerificationRequest {
  id: string;
  uid: string;
  userName: string;
  userEmail: string;
  purpose: PaymentRequestPurpose;
  planId?: string;
  planName?: string;
  durationDays?: number;
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
  couponCodeUsed?: string;
  referralCodeUsed?: string;
  adminUpiId: string;
  userUpiId?: string;
  utrNumber: string;
  receiptImageUrl: string;
  status: PaymentRequestStatus;
  adminNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  extra?: Record<string, unknown>;
}

export interface ReferralCommissionRecord {
  id: string;
  referrerUid: string;
  referrerName: string;
  referrerUpiId?: string;
  referredUid: string;
  referredName: string;
  paymentRequestId: string;
  subscriptionPlanName: string;
  subscriptionAmount: number;
  referralLevel?: 0 | 1 | 2 | 3;
  recipientRole?: 'referrer' | 'referred_buyer';
  referralCodeUsed?: string;
  commissionPercent: number;
  commissionAmount: number;
  counterpartPercent?: number;
  counterpartAmount?: number;
  payoutStatus: 'credited_to_wallet' | 'upi_transferred';
  payoutReference?: string;
  createdAt: string;
  updatedAt?: string;
}

export type SettingsSection =
  | 'menu'
  | 'profile'
  | 'verification'
  | 'permissions'
  | 'google_storage'
  | 'saved_jobs'
  | 'work_prefs'
  | 'reviews'
  | 'social'
  | 'appearance'
  | 'language'
  | 'notifications'
  | 'install'
  | 'offline'
  | 'privacy'
  | 'controller'
  | 'about_developer';

export type WorkMode = 'all' | 'worker' | 'employer';

export interface LocalWorkPrefs {
  defaultRadiusKm: number;
  defaultCategory: 'all' | JobCategory;
  workMode: WorkMode;
  defaultStartTab?: DefaultStartTab;
  defaultMapView?: DefaultMapView;
  showDistanceInMeters?: boolean;
  compactJobCards?: boolean;
}

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  isAdmin: boolean;
  isPrimeAdmin?: boolean;
}

export type DriveFileCategory =
  | 'profile_photo'
  | 'shop_photo'
  | 'kyc_document'
  | 'work_proof'
  | 'user_record'
  | 'app_icon';

export const DRIVE_CATEGORY_FOLDERS: Record<DriveFileCategory, string> = {
  profile_photo: 'Profile_Photos',
  shop_photo: 'Shop_Photos',
  work_proof: 'Work_Proofs',
  kyc_document: 'KYC_Private',
  user_record: 'Account_Backups',
  app_icon: 'Developer_App_Icons',
};

export interface DriveStoredFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  webViewLink?: string;
  webContentLink?: string;
  thumbnailLink?: string;
  createdTime?: string;
  description?: string;
  category: DriveFileCategory;
  ownerUid?: string;
  folderName?: string;
  folderId?: string;
}

export interface DriveFolderInfo {
  id: string;
  name: string;
  url: string;
  fileCount: number;
}

export interface StorageCategoryBreakdown {
  category: DriveFileCategory;
  label: string;
  fileCount: number;
  totalBytes: number;
}

export interface JobPhotoExpiryItem {
  jobId: string;
  jobTitle: string;
  shopName: string;
  completedAt: string;
  expiresAt: string;
  photoCount: number;
  driveFileIds: string[];
  isExpired: boolean;
  msRemaining: number;
  countdownLabel: string;
}

export interface DriveCleanupResult {
  deletedFilesCount: number;
  cleanedJobsCount: number;
  freedBytes: number;
  cleanedAt: string;
}

export interface DriveStorageStats {
  totalFiles: number;
  totalBytes: number;
  categories: StorageCategoryBreakdown[];
  cleanupTriggerActive: boolean;
  lastCleanupAt?: string;
  lastCleanupDeletedCount?: number;
}

export type CollectionAccessPolicy =
  | 'owner_only'
  | 'public_read_auth_write'
  | 'public_read_admin_write'
  | 'auth_read_owner_write'
  | 'admin_only';

export const COLLECTION_POLICY_META: Record<
  CollectionAccessPolicy,
  { label: string; shortLabel: string; description: string }
> = {
  owner_only: {
    label: 'Owner Only (Private)',
    shortLabel: 'Owner Only',
    description: 'Users only read and edit their own rows; Admin can manage all rows.',
  },
  public_read_auth_write: {
    label: 'Public Read · Signed-In Write',
    shortLabel: 'Public Read',
    description: 'Anyone can view rows; signed-in users create and edit their own rows.',
  },
  public_read_admin_write: {
    label: 'Public Read · Admin Write',
    shortLabel: 'Public · Admin Write',
    description: 'Anyone can read (banners, catalogs, FAQs); only Admin can add or edit.',
  },
  auth_read_owner_write: {
    label: 'Signed-In Read · Owner Write',
    shortLabel: 'Members Read',
    description: 'Signed-in members can read all rows; only creator or Admin can modify.',
  },
  admin_only: {
    label: 'Admin Only (Restricted)',
    shortLabel: 'Admin Only',
    description: 'Strictly hidden from regular users; only verified Admins can read or write.',
  },
};

export interface DynamicCollectionMeta {
  name: string;
  headers: string[];
  rowCount: number;
  isCore: boolean;
  isReserved?: boolean;
  policy?: CollectionAccessPolicy;
  description?: string;
  updatedAt?: string;
}

export type DynamicRecord = Record<string, string | number | boolean> & {
  id: string;
  ownerUid?: string;
  createdAt?: string;
  updatedAt?: string;
};

export interface UniversalWhereClause {
  field: string;
  op?: 'eq' | 'neq' | 'in' | 'contains' | 'gte' | 'lte';
  value: string | number | boolean | Array<string | number>;
}

export interface UniversalAggregateQuery {
  countBy?: string;
  sumFields?: string[];
}

export interface UniversalAggregateResult {
  totalMatched: number;
  countBy?: Record<string, number>;
  sums?: Record<string, number>;
}

export type CorePatchEntity =
  | 'Users'
  | 'Jobs'
  | 'Applications'
  | 'Reviews'
  | 'Payment_Requests'
  | 'Developer_Apps';

export interface UniversalBatchOperation {
  op:
    | 'ensure_collection'
    | 'collection_create'
    | 'collection_upsert'
    | 'collection_update'
    | 'collection_delete'
    | 'core_record_patch'
    | 'kv_set'
    | 'kv_delete'
    | 'notify_create';
  payload: Record<string, unknown>;
}

export interface UniversalBatchResult {
  ok: boolean;
  totalOps: number;
  results: Array<{
    index: number;
    op: string;
    ok: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
}

export interface UniversalEngineCapabilities {
  connected: boolean;
  status: 'ready' | 'upgrade_required' | 'local_preview' | 'error';
  engineVersion: number;
  expectedVersion: number;
  engineName: string;
  zeroRedeployReady: boolean;
  capabilities: string[];
  validPolicies: CollectionAccessPolicy[];
  dataVersion?: string;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  folderId?: string;
  folderUrl?: string;
  collections: DynamicCollectionMeta[];
  serverTime?: string;
  error?: string;
}

export interface SheetSyncSummary {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  tabs: Array<{ name: string; rowCount: number }>;
  syncedAt: string;
}

export type AppConfigScope = 'public_client' | 'server_private';
export type AppConfigCategory = 'maps' | 'payments' | 'messaging' | 'analytics' | 'branding' | 'custom';

export interface AppConfigEntry {
  key: string;
  label: string;
  value: string;
  maskedValue: string;
  hasValue: boolean;
  category: AppConfigCategory;
  scope: AppConfigScope;
  description: string;
  isActive: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export type AdminStatus = 'active' | 'suspended' | 'revoked';

export interface RegisteredAdmin {
  id: string;
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  designation: string;
  city: string;
  address: string;
  notes: string;
  status: AdminStatus;
  isBootstrap?: boolean;
  addedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type DeveloperAppPlatform =
  | 'Web App'
  | 'Android APK'
  | 'PWA'
  | 'Play Store'
  | 'iOS'
  | 'Multi-Platform';

export interface DeveloperApp {
  id: string;
  name: string;
  appUrl: string;
  iconUrl: string;
  description: string;
  platform: DeveloperAppPlatform | string;
  category: string;
  version: string;
  ctaLabel: string;
  whatsappInquiry: boolean;
  featured: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export type NetworkIdentity =
  | 'worker'
  | 'employee'
  | 'shop_owner'
  | 'contractor'
  | 'freelancer';

export const NETWORK_IDENTITY_OPTIONS: Array<{
  id: NetworkIdentity;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'worker',
    label: 'Worker',
    shortLabel: 'Worker',
    description: 'Skilled daily/shift worker or technician',
  },
  {
    id: 'employee',
    label: 'Employee',
    shortLabel: 'Employee',
    description: 'Salaried staff, helper, or full-time team member',
  },
  {
    id: 'shop_owner',
    label: 'Shop Owner',
    shortLabel: 'Shop Owner',
    description: 'Local shop, showroom, or business owner',
  },
  {
    id: 'contractor',
    label: 'Contractor',
    shortLabel: 'Contractor',
    description: 'Site supervisor, labour contractor, or project lead',
  },
  {
    id: 'freelancer',
    label: 'Freelancer',
    shortLabel: 'Freelancer',
    description: 'Independent service specialist working on demand',
  },
];

export interface PublicProfile {
  uid: string;
  displayName: string;
  publicDisplayName?: string;
  email?: string;
  businessName?: string;
  role: UserRole;
  networkIdentity?: NetworkIdentity;
  city?: string;
  skills?: string[];
  bio?: string;
  avatarUrl?: string;
  coverTheme?: CoverTheme;
  websiteUrl?: string;
  instagramHandle?: string;
  instagramUrl?: string;
  socialWhatsApp?: string;
  socialLinkedIn?: string;
  socialInstagram?: string;
  profilePhotos?: ProfileGalleryPhoto[];
  qualifications?: QualificationRecord[];
  referralCode?: string;
  referredByUid?: string;
  subscriptionPlanId?: string;
  subscriptionPlanName?: string;
  subscriptionStatus?: 'none' | 'active' | 'expired';
  subscriptionStartsAt?: string;
  subscriptionExpiresAt?: string;
  availableForWork?: boolean;
  isAdmin?: boolean;
  isPrimeAdmin?: boolean;
  verificationStatus: VerificationStatus;
  accountStatus: AccountStatus;
  isPublic: boolean;
  ratingAvg: number;
  ratingCount: number;
  completedJobs: number;
  lat?: number;
  lng?: number;
  lastLoginAt?: string;
  lastWorkAt?: string;
  extra?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export interface PrivateUser {
  uid: string;
  email: string;
  role: UserRole;
  networkIdentity?: NetworkIdentity;
  isAdmin?: boolean;
  isPrimeAdmin?: boolean;
  phone?: string;
  fullAddress?: string;
  upiId?: string;
  referredByCode?: string;
  referredByUid?: string;
  idType?: IdDocType;
  idLastFour?: string;
  aadhaarMasked?: string;
  aadhaarFrontFileId?: string;
  aadhaarFrontUrl?: string;
  aadhaarBackFileId?: string;
  aadhaarBackUrl?: string;
  aadhaarLocked?: boolean;
  kycDocuments?: KycDocumentItem[];
  businessRegNote?: string;
  verificationNote?: string;
  verificationStatus: VerificationStatus;
  accountStatus: AccountStatus;
  themeMode?: ThemeMode;
  accentTheme?: AccentTheme;
  layoutDensity?: LayoutDensity;
  dpiScale?: AppDpiScale;
  textStyle?: TextStylePreset;
  cardStyle?: CardStylePreset;
  bottomNavStyle?: BottomNavStyle;
  headerStyle?: HeaderStyle;
  sidebarStyle?: SidebarStyle;
  reducedMotion?: boolean;
  tactileFeedback?: boolean;
  defaultStartTab?: DefaultStartTab;
  defaultMapView?: DefaultMapView;
  language?: LanguageCode;
  pushEnabled?: boolean;
  pinHash?: string;
  pinSalt?: string;
  hasPin?: boolean;
  pinSetAt?: string;
  walletBalance?: number;
  qualifications?: QualificationRecord[];
  lastLoginAt?: string;
  lastWorkAt?: string;
  extra?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export interface Job {
  id: string;
  employerId: string;
  employerName: string;
  shopName: string;
  employerVerified: boolean;
  title: string;
  category: JobCategory;
  customCategory?: string;
  description: string;
  payAmount: number;
  payUnit: PayUnit;
  wage_range?: WageRange;
  workersNeeded: number;
  shiftTime: string;
  address: string;
  landmark: string;
  city: string;
  lat: number;
  lng: number;
  skills?: string[];
  requiredQualifications?: string[];
  qualificationNote?: string;
  contactVisibility?: ContactVisibility;
  employerContactPhone?: string;
  workPhotos?: JobWorkPhoto[];
  status: JobStatus;
  escrowStatus: EscrowStatus;
  assignedWorkerId?: string;
  assignedWorkerName?: string;
  checkInPin?: string;
  checkInToken?: string;
  checkedInAt?: string;
  payoutPin?: string;
  payoutToken?: string;
  payoutVerifiedAt?: string;
  completedAt?: string;
  finalAdjustmentAmount?: number;
  finalAdjustmentNote?: string;
  finalTotalPaid?: number;
  completedReceiptId?: string;
  disputeReason?: string;
  isPublic: boolean;
  extra?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export interface Application {
  id: string;
  jobId: string;
  jobTitle: string;
  employerId: string;
  workerId: string;
  workerName: string;
  workerVerified: boolean;
  workerPhone?: string;
  note: string;
  eta: string;
  status: ApplicationStatus;
  otpVerified?: boolean;
  extra?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export interface Transaction {
  id: string;
  fromUid: string;
  toUid: string;
  participantIds: string[];
  jobId?: string;
  type: TransactionType;
  method: PaymentMethod;
  amount: number;
  status: TransactionStatus;
  reference: string;
  label: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WalletPaymentRecord {
  id: string;
  payerUid: string;
  payerName?: string;
  recipientUid: string;
  recipientName?: string;
  purpose: 'subscription' | 'job_escrow' | 'direct_payment' | 'wallet_topup';
  amount: number;
  status: 'pending' | 'completed' | 'refunded' | 'failed';
  reference?: string;
  planId?: string;
  planName?: string;
  jobId?: string;
  note?: string;
  createdAt?: string;
}

export interface Review {
  id: string;
  jobId: string;
  jobTitle: string;
  reviewerId: string;
  reviewerName: string;
  targetUid: string;
  targetName: string;
  rating: number;
  tags: string[];
  comment: string;
  isPublic: boolean;
  extra?: Record<string, unknown>;
  createdAt?: string;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  senderUid: string;
  senderName?: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  pinned?: boolean;
  saved?: boolean;
  targetView?: string;
  jobId?: string;
  jobTitle?: string;
  createdAt?: string;
}

export interface Connection {
  id: string;
  followerUid: string;
  targetUid: string;
  targetName: string;
  targetRole: UserRole;
  isPinned?: boolean;
  createdAt?: string;
}

export interface JobDraft {
  title: string;
  shopName: string;
  category: JobCategory;
  customCategory?: string;
  description: string;
  payAmount: number;
  payUnit: PayUnit;
  wage_range?: WageRange;
  workersNeeded: number;
  shiftTime: string;
  address: string;
  landmark: string;
  city: string;
  lat: number;
  lng: number;
  skills: string[];
  requiredQualifications?: string[];
  qualificationNote?: string;
  contactVisibility?: ContactVisibility;
  employerContactPhone?: string;
  workPhotos?: JobWorkPhoto[];
  fundEscrowNow: boolean;
  savedAt: string;
}

export type QueuedTaskKind =
  | 'profile_update'
  | 'profile_avatar'
  | 'profile_gallery'
  | 'qualifications_save'
  | 'kyc_submit'
  | 'kyc_docs_save'
  | 'job_post'
  | 'job_update'
  | 'job_apply'
  | 'payment_request'
  | 'review_submit'
  | 'wallet_transaction'
  | 'invite_worker';

export type QueuedTaskStatus = 'queued' | 'uploading' | 'paused_offline' | 'failed';

export interface QueuedBinaryAttachment {
  key: string;
  name: string;
  mimeType: string;
  category: DriveFileCategory;
  folderName?: string;
  blob: Blob;
}

export interface QueuedSyncTask {
  id: string;
  uid: string;
  kind: QueuedTaskKind;
  label: string;
  payload: Record<string, unknown>;
  attachments: QueuedBinaryAttachment[];
  status: QueuedTaskStatus;
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export type InstantReferralTriggerType = 'signup' | 'pro_plan';

export type InstantReferralStatus = 'credited' | 'retrying' | 'blocked';

export type InstantReferralSettlementChannel = 'instant_ledger' | 'server_commission';

export interface InstantReferralRules {
  enabled: boolean;
  signupBonusEnabled: boolean;
  signupL1Inr: number;
  signupL2Inr: number;
  signupL3Inr: number;
  signupWelcomeInr: number;
  proBonusEnabled: boolean;
  proL1Pct: number;
  proL2Pct: number;
  proL3Pct: number;
  proBuyerBonusPct: number;
  blockSelfReferral: boolean;
  blockAdminAccounts: boolean;
  blockSuspendedAccounts: boolean;
  dailySignupCapPerReferrer: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface InstantReferralTransferRecord {
  id: string;
  eventKey: string;
  triggerType: InstantReferralTriggerType;
  sourceRefId: string;
  referralCodeUsed: string;
  referredUid: string;
  referredName: string;
  recipientUid: string;
  recipientName: string;
  recipientRole: 'referrer' | 'referred_buyer';
  referralLevel: 0 | 1 | 2 | 3;
  amount: number;
  percentApplied: number;
  planName?: string;
  planAmount?: number;
  status: InstantReferralStatus;
  guardReason?: string;
  settlementChannel: InstantReferralSettlementChannel;
  coreWalletRef: string;
  syncedToCoreWallet: boolean;
  notifiedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface InstantReferralQueueItem {
  id: string;
  triggerType: InstantReferralTriggerType;
  sourceRefId: string;
  referralCodeUsed: string;
  referredUid: string;
  referredName: string;
  records: InstantReferralTransferRecord[];
  notifications: Array<{
    recipientUid: string;
    title: string;
    message: string;
    targetView: string;
  }>;
  attempts: number;
  nextAttemptAt: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export const ASSETS = {
  heroBanner: '/src/assets/images/anime_clay_hero_scene_1797517993149.jpg',
  workerAvatar: '/src/assets/images/anime_clay_worker_avatar_1797517993007.jpg',
  employerAvatar: '/src/assets/images/anime_clay_employer_avatar_1797517995671.jpg',
  mascotAvatar: '/src/assets/images/anime_clay_wallet_mascot_1797517996993.jpg',
} as const;

export const DEFAULT_PRIME_ADMIN_EMAIL = 'partebhupendra8989@gmail.com';

export const BOOTSTRAP_ADMIN_EMAIL = (
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_PRIME_ADMIN_EMAIL ||
  DEFAULT_PRIME_ADMIN_EMAIL
).trim().toLowerCase();

let runtimePrimeAdminEmailOverride = '';

export function setRuntimePrimeAdminEmail(email?: string | null): void {
  runtimePrimeAdminEmailOverride = String(email || '').trim().toLowerCase();
}

export function getBootstrapAdminEmail(): string {
  return (runtimePrimeAdminEmailOverride || BOOTSTRAP_ADMIN_EMAIL || DEFAULT_PRIME_ADMIN_EMAIL)
    .trim()
    .toLowerCase();
}

export const FIELD_LIMITS = {
  displayName: 80,
  businessName: 100,
  city: 80,
  bio: 400,
  phone: 24,
  fullAddress: 240,
  idLastFour: 16,
  businessRegNote: 240,
  jobTitle: 120,
  jobDescription: 1500,
  shiftTime: 80,
  address: 240,
  landmark: 140,
  note: 400,
  eta: 60,
  comment: 500,
  notifTitle: 100,
  notifMessage: 300,
  disputeReason: 400,
  wageRangeLabel: 80,
} as const;
