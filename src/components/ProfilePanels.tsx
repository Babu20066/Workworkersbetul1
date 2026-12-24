import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BadgeCheck,
  Briefcase,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  GitFork,
  Globe,
  GraduationCap,
  HardHat,
  Image as ImageIcon,
  ImagePlus,
  Instagram,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Save,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  Unlock,
  Upload,
  User,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  ASSETS,
  NETWORK_IDENTITY_OPTIONS,
  type CoverTheme,
  type DriveStoredFile,
  type IdDocType,
  type InstantReferralRules,
  type KycDocumentItem,
  type NetworkIdentity,
  type PlatformCommerceConfig,
  type PrivateUser,
  type ProfileGalleryPhoto,
  type PublicProfile,
  type QualificationLevel,
  type QualificationRecord,
  type ReferralCommissionRecord,
  type Review,
  type UserRole,
} from '../types';
import { computeAadhaarIdentityHash, getDriveImageSrc, isSafeHttpUrl } from '../services/appsScriptBackend';
import {
  generatePinSalt,
  getCurrentFirebaseUser,
  hashUserPin,
  isFirebaseConfigured,
  isValidSixDigitPin,
  syncUserToFirestore,
} from '../services/firebaseService';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';
import { KycDocStatusStrip } from './KycDocStatusStrip';
import {
  DEFAULT_KYC_DOC_OPTIONS,
  formatKycDocLabel,
  normalizePrivateKycDocuments,
  type KycDocVisualStatus,
} from '../utils/deliveryPopupsAndKycStatus';
import { ProfileReferralTreeSection, ProfileReferredByBanner } from './ProfileReferralTreeSection';
import {
  buildReferralTree,
  DEFAULT_COMMERCE_CONFIG,
  generatePermanentReferralCode,
  getNetworkIdentityLabel,
  getPublicDisplayName,
  normalizeInstagramInput,
  normalizeWebsiteUrl,
  QUALIFICATION_LEVEL_OPTIONS,
  resolveEffectiveNetworkIdentity,
  resolveProfileCoreLockState,
  validateUpiId,
} from '../utils/commerceAndProfile';
import { generateSafeId } from '../utils/geo';
import { compressImageToMaxKb, MAX_COMPRESSED_IMAGE_BYTES } from '../utils/mediaAndAudio';
import { startEagerDrivePhotoUpload } from '../utils/eagerPhotoUpload';
import {
  formatAadhaarInput,
  formatKycDocumentInput,
  getKycDocumentInputMeta,
  maskAadhaarNumber,
  normalizeIndianPhoneDigits,
  validateAadhaarNumber,
  validateIndianPhone,
  validateKycDocumentNumber,
} from '../utils/validation';
import { computeProfileCompletion, evaluateMemberActivity } from '../utils/memberActivity';
import {
  clearFormDraft,
  loadFormDraft,
  saveFormDraft,
  useFormShieldLock,
} from '../utils/formShield';
import {
  PROFILE_COVER_THEME_LIST,
  resolveProfileCoverTheme,
} from '../utils/profileCoverTheme';
import { ProfileCoverBanner } from './ProfileCoverBanner';
import { formatAccountRoleLabel, normalizeAccountRole } from '../utils/accountRole';

interface ProfileIdentityDraft {
  displayName: string;
  publicDisplayName: string;
  businessName: string;
  role: UserRole;
  networkIdentity: NetworkIdentity;
  city: string;
  skillsText: string;
  bio: string;
  coverTheme: CoverTheme;
  availableForWork: boolean;
  websiteUrl: string;
  instagramInput: string;
  upiId: string;
  phoneDigits: string;
  fullAddress: string;
}

interface SafeKycDraft {
  idType: Exclude<IdDocType, 'none'>;
  businessRegNote: string;
  optDocType: Exclude<IdDocType, 'none'>;
  optNote: string;
}

interface SocialLinksDraft {
  wa: string;
  li: string;
  ig: string;
}

export const COVER_STYLES: Record<CoverTheme, string> = {
  saffron: 'from-orange-600 to-indigo-700',
  indigo: 'from-indigo-700 to-slate-900',
  emerald: 'from-emerald-600 to-teal-800',
  teal: 'from-teal-600 to-amber-600',
  rose: 'from-rose-600 to-indigo-700',
  slate: 'from-slate-700 to-slate-950',
};

interface NetworkIdentityVisualTheme {
  icon: React.ComponentType<{ className?: string }>;
  iconSolid: string;
  iconSubtle: string;
  cardActive: string;
  bannerBg: string;
  bannerBorder: string;
  text: string;
  headerText: string;
  buttonBg: string;
}

const NETWORK_IDENTITY_THEME: Record<NetworkIdentity, NetworkIdentityVisualTheme> = {
  worker: {
    icon: HardHat,
    iconSolid: 'bg-amber-600 text-white shadow-xs',
    iconSubtle: 'bg-amber-100/80 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
    cardActive:
      'border-amber-400 dark:border-amber-600 bg-amber-50/90 dark:bg-amber-950/40 ring-1 ring-amber-500/25',
    bannerBg: 'bg-amber-50/85 dark:bg-amber-950/35',
    bannerBorder: 'border-amber-200 dark:border-amber-800/80',
    text: 'text-amber-800 dark:text-amber-300',
    headerText: 'text-amber-700 dark:text-amber-400',
    buttonBg: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  employee: {
    icon: Briefcase,
    iconSolid: 'bg-blue-600 text-white shadow-xs',
    iconSubtle: 'bg-blue-100/80 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300',
    cardActive:
      'border-blue-400 dark:border-blue-600 bg-blue-50/90 dark:bg-blue-950/40 ring-1 ring-blue-500/25',
    bannerBg: 'bg-blue-50/85 dark:bg-blue-950/35',
    bannerBorder: 'border-blue-200 dark:border-blue-800/80',
    text: 'text-blue-800 dark:text-blue-300',
    headerText: 'text-blue-700 dark:text-blue-400',
    buttonBg: 'bg-blue-600 hover:bg-blue-700 text-white',
  },
  shop_owner: {
    icon: Store,
    iconSolid: 'bg-emerald-600 text-white shadow-xs',
    iconSubtle: 'bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
    cardActive:
      'border-emerald-400 dark:border-emerald-600 bg-emerald-50/90 dark:bg-emerald-950/40 ring-1 ring-emerald-500/25',
    bannerBg: 'bg-emerald-50/85 dark:bg-emerald-950/35',
    bannerBorder: 'border-emerald-200 dark:border-emerald-800/80',
    text: 'text-emerald-800 dark:text-emerald-300',
    headerText: 'text-emerald-700 dark:text-emerald-400',
    buttonBg: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  },
  contractor: {
    icon: Building2,
    iconSolid: 'bg-indigo-600 text-white shadow-xs',
    iconSubtle: 'bg-indigo-100/80 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300',
    cardActive:
      'border-indigo-400 dark:border-indigo-600 bg-indigo-50/90 dark:bg-indigo-950/40 ring-1 ring-indigo-500/25',
    bannerBg: 'bg-indigo-50/85 dark:bg-indigo-950/35',
    bannerBorder: 'border-indigo-200 dark:border-indigo-800/80',
    text: 'text-indigo-800 dark:text-indigo-300',
    headerText: 'text-indigo-700 dark:text-indigo-400',
    buttonBg: 'bg-indigo-600 hover:bg-indigo-700 text-white',
  },
  freelancer: {
    icon: Laptop,
    iconSolid: 'bg-rose-600 text-white shadow-xs',
    iconSubtle: 'bg-rose-100/80 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300',
    cardActive:
      'border-rose-400 dark:border-rose-600 bg-rose-50/90 dark:bg-rose-950/40 ring-1 ring-rose-500/25',
    bannerBg: 'bg-rose-50/85 dark:bg-rose-950/35',
    bannerBorder: 'border-rose-200 dark:border-rose-800/80',
    text: 'text-rose-800 dark:text-rose-300',
    headerText: 'text-rose-700 dark:text-rose-400',
    buttonBg: 'bg-rose-600 hover:bg-rose-700 text-white',
  },
};

interface AuthGateCardProps {
  title: string;
  description: string;
  onRequireAuth: () => void;
}

const AuthGateCard: React.FC<AuthGateCardProps> = ({ title, description, onRequireAuth }) => (
  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3.5">
    <UserCheck className="w-8 h-8 mx-auto text-slate-400" />
    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">{title}</h2>
    <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">{description}</p>
    <div className="flex justify-center pt-1">
      <button
        type="button"
        onClick={onRequireAuth}
        className="brand-btn min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold active:scale-[0.98] transition-transform"
      >
        Continue with Google
      </button>
    </div>
  </div>
);

interface ProfileEditorPanelProps {
  uid: string | null;
  isAdmin?: boolean;
  isPrimeAdmin?: boolean;
  userEmail?: string;
  publicProfile: PublicProfile | null;
  privateUser: PrivateUser | null;
  reviews: Review[];
  allPublicProfiles?: PublicProfile[];
  referralCommissions?: ReferralCommissionRecord[];
  commerceConfig?: PlatformCommerceConfig;
  instantReferralRules?: InstantReferralRules;
  appShareUrl?: string;
  appsScriptConnected: boolean;
  onRequireAuth: () => void;
  onOpenAppsScriptSetup: () => void;
  onOpenKycSection?: (docType?: Exclude<IdDocType, 'none'>, status?: KycDocVisualStatus) => void;
  onOpenResume?: () => void;
  onInspectMember?: (uid: string) => void;
  onOpenReferralsHub?: () => void;
  onNotify?: (msg: string) => void;
  onRequestUploadAvatar?: (file: File) => void;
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
      instagramHandle: string;
      instagramUrl: string;
      socialInstagram: string;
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
}

export const ProfileEditorPanel: React.FC<ProfileEditorPanelProps> = ({
  uid,
  isAdmin = false,
  isPrimeAdmin = false,
  userEmail,
  publicProfile,
  privateUser,
  reviews,
  allPublicProfiles = [],
  referralCommissions = [],
  commerceConfig = DEFAULT_COMMERCE_CONFIG,
  instantReferralRules,
  appShareUrl,
  appsScriptConnected,
  onRequireAuth,
  onOpenAppsScriptSetup,
  onOpenKycSection,
  onOpenResume,
  onInspectMember,
  onOpenReferralsHub,
  onNotify,
  onRequestUploadAvatar,
  onSaveProfile,
}) => {
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const galleryFileInputRef = useRef<HTMLInputElement | null>(null);
  const marksheetFileInputRef = useRef<HTMLInputElement | null>(null);
  const stagedAvatarDataUrlRef = useRef<string>('');

  const [activeTab, setActiveTab] = useState<'identity' | 'gallery' | 'qualifications' | 'referrals'>('identity');
  const [displayName, setDisplayName] = useState(publicProfile?.displayName || '');
  const [publicDisplayName, setPublicDisplayName] = useState(
    publicProfile?.publicDisplayName || publicProfile?.displayName || ''
  );
  const [businessName, setBusinessName] = useState(publicProfile?.businessName || '');
  const [role, setRole] = useState<UserRole>(
    normalizeAccountRole(publicProfile?.role, {
      isAdmin: publicProfile?.isAdmin,
      isPrimeAdmin: publicProfile?.isPrimeAdmin,
    })
  );
  const [networkIdentity, setNetworkIdentity] = useState<NetworkIdentity>(
    resolveEffectiveNetworkIdentity(publicProfile)
  );
  const [city, setCity] = useState(publicProfile?.city || 'Betul, Madhya Pradesh');
  const [skillsText, setSkillsText] = useState((publicProfile?.skills || []).join(', '));
  const [bio, setBio] = useState(publicProfile?.bio || '');
  const [coverTheme, setCoverTheme] = useState<CoverTheme>(publicProfile?.coverTheme || 'saffron');
  const [availableForWork, setAvailableForWork] = useState(publicProfile?.availableForWork ?? true);
  const [websiteUrl, setWebsiteUrl] = useState(publicProfile?.websiteUrl || '');
  const [instagramInput, setInstagramInput] = useState(
    publicProfile?.instagramUrl || publicProfile?.instagramHandle || publicProfile?.socialInstagram || ''
  );
  const [upiId, setUpiId] = useState(privateUser?.upiId || '');
  const [upiError, setUpiError] = useState<string | null>(null);
  const [phoneDigits, setPhoneDigits] = useState(
    normalizeIndianPhoneDigits(privateUser?.phone || '')
  );
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [fullAddress, setFullAddress] = useState(privateUser?.fullAddress || '');

  // Optional 4+ Profile Gallery Photos + Staged Avatar DP (submit-only)
  const [stagedAvatarFile, setStagedAvatarFile] = useState<File | null>(null);
  const [stagedAvatarPreview, setStagedAvatarPreview] = useState<string>('');
  const [preparingAvatar, setPreparingAvatar] = useState(false);
  const [galleryPhotos, setGalleryPhotos] = useState<ProfileGalleryPhoto[]>(
    publicProfile?.profilePhotos || []
  );
  const [galleryDirty, setGalleryDirty] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);

  // Optional Qualifications & Marksheets
  const [qualifications, setQualifications] = useState<QualificationRecord[]>(
    publicProfile?.qualifications || []
  );
  const [confirmDeleteQualId, setConfirmDeleteQualId] = useState<string | null>(null);
  const [editingQualId, setEditingQualId] = useState<string | null>(null);
  const [qLevel, setQLevel] = useState<QualificationLevel>('10th');
  const [qTitle, setQTitle] = useState('');
  const [qInstitute, setQInstitute] = useState('');
  const [qRollNumber, setQRollNumber] = useState('');
  const [qPassingYear, setQPassingYear] = useState('');
  const [qGrade, setQGrade] = useState('');
  const [qMarksheetUrl, setQMarksheetUrl] = useState('');
  const [uploadingMarksheet, setUploadingMarksheet] = useState(false);
  const [qualError, setQualError] = useState<string | null>(null);
  const [previewMarksheet, setPreviewMarksheet] = useState<QualificationRecord | null>(null);

  const [saving, setSaving] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [savingPin, setSavingPin] = useState(false);
  const [pendingIdentitySwitch, setPendingIdentitySwitch] = useState<NetworkIdentity | null>(null);
  const [switchingIdentity, setSwitchingIdentity] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);
  const lastHydratedUidRef = useRef<string | null>(null);
  const baselineIdentityJsonRef = useRef<string>('');

  const buildIdentityBaseline = (
    pub: PublicProfile,
    priv: PrivateUser
  ): ProfileIdentityDraft => ({
    displayName: pub.displayName || '',
    publicDisplayName: pub.publicDisplayName || pub.displayName || '',
    businessName: pub.businessName || '',
    role: normalizeAccountRole(pub.role, {
      isAdmin: pub.isAdmin,
      isPrimeAdmin: pub.isPrimeAdmin,
    }),
    networkIdentity: resolveEffectiveNetworkIdentity(pub),
    city: pub.city || 'Betul, Madhya Pradesh',
    skillsText: (pub.skills || []).join(', '),
    bio: pub.bio || '',
    coverTheme: pub.coverTheme || 'saffron',
    availableForWork: pub.availableForWork ?? true,
    websiteUrl: pub.websiteUrl || '',
    instagramInput: pub.instagramUrl || pub.instagramHandle || pub.socialInstagram || '',
    upiId: priv.upiId || '',
    phoneDigits: normalizeIndianPhoneDigits(priv.phone || ''),
    fullAddress: priv.fullAddress || '',
  });

  const applyIdentityFields = (draft: ProfileIdentityDraft) => {
    setDisplayName(draft.displayName);
    setPublicDisplayName(draft.publicDisplayName);
    setBusinessName(draft.businessName);
    setRole(draft.role);
    setNetworkIdentity(draft.networkIdentity);
    setCity(draft.city);
    setSkillsText(draft.skillsText);
    setBio(draft.bio);
    setCoverTheme(draft.coverTheme);
    setAvailableForWork(draft.availableForWork);
    setWebsiteUrl(draft.websiteUrl);
    setInstagramInput(draft.instagramInput);
    setUpiId(draft.upiId);
    setUpiError(null);
    setPhoneDigits(draft.phoneDigits);
    setPhoneError(null);
    setFullAddress(draft.fullAddress);
  };

  const currentIdentitySnapshot: ProfileIdentityDraft = {
    displayName,
    publicDisplayName,
    businessName,
    role,
    networkIdentity,
    city,
    skillsText,
    bio,
    coverTheme,
    availableForWork,
    websiteUrl,
    instagramInput,
    upiId,
    phoneDigits,
    fullAddress,
  };
  const currentIdentityJson = JSON.stringify(currentIdentitySnapshot);
  const identityDirty = Boolean(
    lastHydratedUidRef.current &&
      baselineIdentityJsonRef.current &&
      currentIdentityJson !== baselineIdentityJsonRef.current
  );
  const qualDraftActive = Boolean(
    editingQualId || qTitle.trim() || qInstitute.trim() || qRollNumber.trim() || qMarksheetUrl
  );

  // Lock background sync while user has unsaved profile edits, staged avatar/gallery, or qualification edits
  useFormShieldLock(
    'profile_identity',
    Boolean(
      uid &&
        (identityDirty ||
          stagedAvatarFile ||
          preparingAvatar ||
          galleryDirty ||
          uploadingGallery ||
          qualDraftActive ||
          uploadingMarksheet ||
          saving ||
          switchingIdentity)
    )
  );

  // Hydrate from server props ONLY on initial mount/UID change OR when form has NO unsaved edits
  useEffect(() => {
    if (!uid || !publicProfile || !privateUser) return;
    const baseline = buildIdentityBaseline(publicProfile, privateUser);
    const baselineJson = JSON.stringify(baseline);
    const isNewSession = lastHydratedUidRef.current !== uid;

    if (isNewSession) {
      lastHydratedUidRef.current = uid;
      baselineIdentityJsonRef.current = baselineJson;
      const savedDraft = loadFormDraft<ProfileIdentityDraft>(uid, 'profile_identity');
      const lockInfo = resolveProfileCoreLockState(publicProfile, privateUser);
      if (savedDraft?.data) {
        const sanitizedDraft: ProfileIdentityDraft = {
          ...baseline,
          ...savedDraft.data,
          ...(lockInfo.isLegalNameLocked ? { displayName: baseline.displayName } : {}),
          ...(lockInfo.isContactLocked ? { phoneDigits: baseline.phoneDigits } : {}),
          ...(lockInfo.isLocationLocked
            ? { city: baseline.city, fullAddress: baseline.fullAddress }
            : {}),
        };
        if (JSON.stringify(sanitizedDraft) !== baselineJson) {
          applyIdentityFields(sanitizedDraft);
          setRestoredDraftAt(savedDraft.savedAt);
        } else {
          applyIdentityFields(baseline);
          setRestoredDraftAt(null);
        }
      } else {
        applyIdentityFields(baseline);
        setRestoredDraftAt(null);
      }
      setGalleryPhotos(Array.isArray(publicProfile.profilePhotos) ? publicProfile.profilePhotos : []);
      setGalleryDirty(false);
      setQualifications(Array.isArray(publicProfile.qualifications) ? publicProfile.qualifications : []);
      return;
    }

    if (!identityDirty && !stagedAvatarFile) {
      baselineIdentityJsonRef.current = baselineJson;
      applyIdentityFields(baseline);
    }
    if (!galleryDirty) {
      setGalleryPhotos(Array.isArray(publicProfile.profilePhotos) ? publicProfile.profilePhotos : []);
    }
    if (!qualDraftActive) {
      setQualifications(Array.isArray(publicProfile.qualifications) ? publicProfile.qualifications : []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, publicProfile, privateUser]);

  // Auto-save unsaved profile edits locally (debounced) so photo pickers/app switches never wipe inputs
  useEffect(() => {
    if (!uid || !identityDirty || saving) return;
    const timer = window.setTimeout(() => {
      saveFormDraft<ProfileIdentityDraft>(uid, 'profile_identity', currentIdentitySnapshot);
    }, 450);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, identityDirty, saving, currentIdentityJson]);

  const handleDiscardIdentityDraft = () => {
    if (!uid || !publicProfile || !privateUser) return;
    clearFormDraft(uid, 'profile_identity');
    const baseline = buildIdentityBaseline(publicProfile, privateUser);
    baselineIdentityJsonRef.current = JSON.stringify(baseline);
    applyIdentityFields(baseline);
    setRestoredDraftAt(null);
  };

  if (!uid || !publicProfile || !privateUser) {
    return (
      <AuthGateCard
        title="My Profile & Resume Studio"
        description="Continue with Google to set up your Public Display Name, Website, Instagram link, Personal UPI ID, 4-Photo Gallery, and Qualifications/Marksheets."
        onRequireAuth={onRequireAuth}
      />
    );
  }

  const effectiveIsAdmin = Boolean(
    isAdmin ||
      publicProfile.isAdmin ||
      publicProfile.isPrimeAdmin ||
      privateUser.isAdmin ||
      privateUser.isPrimeAdmin
  );
  const effectiveIsPrimeAdmin = Boolean(
    isPrimeAdmin || publicProfile.isPrimeAdmin || privateUser.isPrimeAdmin
  );
  const coreLock = resolveProfileCoreLockState(
    { ...publicProfile, isAdmin: effectiveIsAdmin, isPrimeAdmin: effectiveIsPrimeAdmin },
    { ...privateUser, isAdmin: effectiveIsAdmin, isPrimeAdmin: effectiveIsPrimeAdmin }
  );

  const myReviews = reviews.filter((r) => r.targetUid === uid);
  const avgRating =
    myReviews.length > 0
      ? (myReviews.reduce((s, r) => s + r.rating, 0) / myReviews.length).toFixed(1)
      : '—';

  const normalizedIgPreview = normalizeInstagramInput(instagramInput);
  const normalizedWebPreview = websiteUrl.trim() ? normalizeWebsiteUrl(websiteUrl) : '';
  const permanentRefCode = effectiveIsAdmin
    ? ''
    : publicProfile.referralCode || generatePermanentReferralCode(publicProfile.displayName, uid);
  const completionSummary = computeProfileCompletion(publicProfile, privateUser);
  const activitySummary = evaluateMemberActivity(publicProfile);

  const flashSaved = (msg: string) => {
    setSavedMsg(msg);
    window.setTimeout(() => setSavedMsg(null), 3200);
  };

  const myReferralTree =
    !effectiveIsAdmin && uid
      ? buildReferralTree(uid, allPublicProfiles, referralCommissions, 3)
      : null;

  const activeIdentityTheme = NETWORK_IDENTITY_THEME[networkIdentity];
  const ActiveIdentityIcon = activeIdentityTheme.icon;
  const activeIdentityOption =
    NETWORK_IDENTITY_OPTIONS.find((opt) => opt.id === networkIdentity) ||
    NETWORK_IDENTITY_OPTIONS[0];
  const activeCoverTheme = resolveProfileCoverTheme(coverTheme);

  const handleConfirmIdentitySwitch = async () => {
    if (!pendingIdentitySwitch || switchingIdentity) return;
    const nextIdentity = pendingIdentitySwitch;
    const prevIdentity = networkIdentity;
    setSwitchingIdentity(true);
    setIdentityError(null);
    try {
      setNetworkIdentity(nextIdentity);
      await onSaveProfile(
        { networkIdentity: nextIdentity },
        { networkIdentity: nextIdentity },
        { taskLabel: 'Update Network Identity' }
      );
      if (baselineIdentityJsonRef.current) {
        try {
          const parsed = JSON.parse(baselineIdentityJsonRef.current) as ProfileIdentityDraft;
          parsed.networkIdentity = nextIdentity;
          baselineIdentityJsonRef.current = JSON.stringify(parsed);
        } catch {
          // ignore parse failure
        }
      }
      setPendingIdentitySwitch(null);
      flashSaved(
        `Network Directory status updated to ${getNetworkIdentityLabel(nextIdentity)}.`
      );
    } catch (err) {
      setNetworkIdentity(prevIdentity);
      setPendingIdentitySwitch(null);
      setIdentityError(
        err instanceof Error ? err.message : 'Unable to switch Network Directory status.'
      );
    } finally {
      setSwitchingIdentity(false);
    }
  };

  const handleStageAvatarFile = async (file: File) => {
    setPreparingAvatar(true);
    setIdentityError(null);
    try {
      const compressed = await compressImageToMaxKb(file, {
        maxBytes: MAX_COMPRESSED_IMAGE_BYTES,
        initialMaxDim: 512,
      });
      stagedAvatarDataUrlRef.current = compressed.dataUrl;
      setStagedAvatarFile(compressed.file);
      setStagedAvatarPreview(compressed.dataUrl);
      setActiveTab('identity');
      flashSaved('Profile photo resized (< 50 KB) for Firebase DP — click Save to apply.');
      startEagerDrivePhotoUpload({
        file: compressed.file,
        category: 'profile_photo',
        skipCompression: true,
        onUploaded: (res) => {
          setStagedAvatarPreview((prev) => (prev.startsWith('data:') ? prev : res.url));
          flashSaved('Profile photo resized (< 50 KB) & backed up to Drive ✓ — click Save.');
        },
      });
    } catch (err) {
      setIdentityError(err instanceof Error ? err.message : 'Unable to process selected profile photo.');
    } finally {
      setPreparingAvatar(false);
    }
  };

  const handleSubmitIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError(null);
    setUpiError(null);
    setIdentityError(null);

    let formattedPhone = privateUser.phone || '';
    if (!coreLock.isContactLocked) {
      formattedPhone = '';
      if (phoneDigits.trim().length > 0) {
        const pCheck = validateIndianPhone(phoneDigits);
        if (!pCheck.valid) {
          setPhoneError(pCheck.error || 'Enter a valid 10-digit Indian mobile number.');
          return;
        }
        formattedPhone = pCheck.formatted;
      }
    }

    const trimmedUpi = upiId.trim();
    if (trimmedUpi && !validateUpiId(trimmedUpi)) {
      setUpiError('Enter a valid UPI ID (e.g., rahul@ybl, 9876543210@paytm).');
      return;
    }

    const cleanWeb = websiteUrl.trim() ? normalizeWebsiteUrl(websiteUrl) : '';
    const igParsed = normalizeInstagramInput(instagramInput);

    const finalLegalName = coreLock.isLegalNameLocked
      ? publicProfile.displayName
      : displayName.trim() || publicProfile.displayName;
    const finalCity = coreLock.isLocationLocked
      ? publicProfile.city || ''
      : city.trim();
    const finalFullAddress = coreLock.isLocationLocked
      ? privateUser.fullAddress || ''
      : fullAddress.trim();

    const hasAllThreeCoreFields = Boolean(
      finalLegalName.trim() &&
        normalizeIndianPhoneDigits(formattedPhone).length === 10 &&
        (finalFullAddress.trim() || finalCity.trim())
    );
    const shouldLockCoreNow =
      !effectiveIsAdmin &&
      !coreLock.isFullyLocked &&
      (coreLock.unlockedByAdmin || hasAllThreeCoreFields);

    const nextExtra = shouldLockCoreNow
      ? {
          ...(publicProfile.extra || {}),
          ...(privateUser.extra || {}),
          profileCoreLocked: true,
          profileCoreLockedAt: new Date().toISOString(),
        }
      : undefined;

    setSaving(true);
    try {
      const firebaseDpUrl =
        stagedAvatarDataUrlRef.current ||
        (stagedAvatarPreview && stagedAvatarPreview.length <= 75000 ? stagedAvatarPreview : '') ||
        publicProfile.avatarUrl ||
        '';

      const pubPayload = effectiveIsAdmin
        ? {
            displayName: displayName.trim() || publicProfile.displayName,
            publicDisplayName:
              publicDisplayName.trim() || displayName.trim() || publicProfile.displayName,
            businessName: businessName.trim(),
            city: city.trim(),
            bio: bio.trim(),
            coverTheme,
            websiteUrl: cleanWeb,
            instagramHandle: igParsed.handle,
            instagramUrl: igParsed.url,
            socialInstagram: igParsed.handle,
            ...(stagedAvatarDataUrlRef.current
              ? { avatarUrl: stagedAvatarDataUrlRef.current }
              : stagedAvatarPreview && (!appsScriptConnected || !stagedAvatarFile)
              ? { avatarUrl: stagedAvatarPreview }
              : {}),
          }
        : {
            displayName: finalLegalName,
            publicDisplayName:
              publicDisplayName.trim() || finalLegalName || publicProfile.displayName,
            businessName: businessName.trim(),
            role,
            networkIdentity,
            city: finalCity,
            skills: skillsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 12),
            bio: bio.trim(),
            coverTheme,
            websiteUrl: cleanWeb,
            instagramHandle: igParsed.handle,
            instagramUrl: igParsed.url,
            socialInstagram: igParsed.handle,
            ...(stagedAvatarDataUrlRef.current
              ? { avatarUrl: stagedAvatarDataUrlRef.current }
              : stagedAvatarPreview && (!appsScriptConnected || !stagedAvatarFile)
              ? { avatarUrl: stagedAvatarPreview }
              : {}),
            availableForWork,
            ...(nextExtra ? { extra: nextExtra } : {}),
          };

      const privPayload = effectiveIsAdmin
        ? {
            phone: formattedPhone,
            fullAddress: fullAddress.trim(),
            upiId: trimmedUpi,
          }
        : {
            role,
            networkIdentity,
            phone: formattedPhone,
            fullAddress: finalFullAddress,
            upiId: trimmedUpi,
            ...(nextExtra ? { extra: nextExtra } : {}),
          };

      await onSaveProfile(pubPayload, privPayload, {
        stagedAvatarFile,
        taskLabel: stagedAvatarFile
          ? effectiveIsAdmin
            ? 'Save Admin Profile & Upload Photo'
            : 'Save Profile & Upload DP'
          : effectiveIsAdmin
          ? 'Save Admin Details to Sheet'
          : 'Save Profile Identity & Links',
      });

      const activeFbUser = getCurrentFirebaseUser();
      if (isFirebaseConfigured() && activeFbUser && activeFbUser.uid === uid) {
        void syncUserToFirestore({
          uid,
          email: privateUser.email || activeFbUser.email || '',
          displayName: pubPayload.displayName,
          photoURL: firebaseDpUrl || activeFbUser.photoURL || undefined,
          publicProfile: {
            ...publicProfile,
            ...pubPayload,
            avatarUrl: firebaseDpUrl,
          },
          privateUser: {
            ...privateUser,
            ...privPayload,
          },
        });
      }

      stagedAvatarDataUrlRef.current = '';
      setStagedAvatarFile(null);
      setStagedAvatarPreview('');
      clearFormDraft(uid, 'profile_identity');
      baselineIdentityJsonRef.current = currentIdentityJson;
      setRestoredDraftAt(null);
      flashSaved(
        effectiveIsAdmin
          ? 'Admin details & profile photo saved to Google Sheet successfully.'
          : shouldLockCoreNow
          ? 'Profile saved! Legal Full Name, Contact & Location are now locked (only Admin can unlock).'
          : 'Profile identity, photo, links & UPI ID saved successfully.'
      );
    } catch (err) {
      setIdentityError(err instanceof Error ? err.message : 'Unable to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  const resolvedGoogleEmail =
    privateUser.email ||
    publicProfile.email ||
    userEmail ||
    getCurrentFirebaseUser()?.email ||
    '';

  const handleSaveSecurityPin = async () => {
    setPinError(null);
    if (!isValidSixDigitPin(pinInput)) {
      setPinError('Enter an exact 6-digit numeric Security PIN (0-9).');
      return;
    }
    if (pinInput !== pinConfirmInput) {
      setPinError('Both 6-digit PIN entries must match.');
      return;
    }
    setSavingPin(true);
    try {
      const salt = generatePinSalt();
      const pinHash = await hashUserPin(pinInput, salt);
      const pinSetAt = new Date().toISOString();
      const pinPrivPatch = {
        ...(resolvedGoogleEmail ? { email: resolvedGoogleEmail } : {}),
        pinHash,
        pinSalt: salt,
        hasPin: true,
        pinSetAt,
      };
      await onSaveProfile({}, pinPrivPatch, {
        taskLabel: 'Save 6-Digit Security PIN',
      });
      const activeFbUser = getCurrentFirebaseUser();
      if (isFirebaseConfigured() && activeFbUser && activeFbUser.uid === uid) {
        void syncUserToFirestore({
          uid,
          email: resolvedGoogleEmail || activeFbUser.email || '',
          displayName: publicProfile.displayName,
          publicProfile,
          privateUser: {
            ...privateUser,
            ...pinPrivPatch,
          },
        });
      }
      setPinInput('');
      setPinConfirmInput('');
      flashSaved('6-digit Security PIN saved securely to Firebase & Sheet.');
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Unable to save 6-digit PIN.');
    } finally {
      setSavingPin(false);
    }
  };

  const handleUploadGalleryPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = Math.max(0, 6 - galleryPhotos.length);
    if (remaining === 0) return;
    setUploadingGallery(true);
    setGalleryError(null);
    try {
      const added: ProfileGalleryPhoto[] = [];
      for (const file of Array.from(files).slice(0, remaining)) {
        const compressed = await compressImageToMaxKb(file, {
          maxBytes: MAX_COMPRESSED_IMAGE_BYTES,
          initialMaxDim: 920,
        });
        const photoId = generateSafeId('pimg');
        added.push({
          id: photoId,
          url: compressed.dataUrl,
          caption: file.name.replace(/\.[^.]+$/, '').slice(0, 60),
          sizeBytes: compressed.compressedBytes,
          uploadedAt: new Date().toISOString(),
        });
        startEagerDrivePhotoUpload({
          file: compressed.file,
          category: 'shop_photo',
          uploadId: photoId,
          skipCompression: true,
          onUploaded: (res) => {
            setGalleryPhotos((prev) =>
              prev.map((item) =>
                item.id === photoId
                  ? {
                      ...item,
                      driveFileId: res.driveFileId,
                      url: res.url,
                      sizeBytes: res.sizeBytes || item.sizeBytes,
                    }
                  : item
              )
            );
          },
        });
      }
      const next = [...galleryPhotos, ...added].slice(0, 6);
      setGalleryPhotos(next);
      setGalleryDirty(true);
      flashSaved(`${added.length} photo${added.length === 1 ? '' : 's'} uploading to Drive in background — save anytime.`);
    } catch (err) {
      setGalleryError(err instanceof Error ? err.message : 'Unable to process selected gallery photos.');
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleRemoveGalleryPhoto = (photoId: string) => {
    const next = galleryPhotos.filter((p) => p.id !== photoId);
    setGalleryPhotos(next);
    setGalleryDirty(true);
    flashSaved('Photo marked for removal. Click "Save Gallery Changes" to save.');
  };

  const handleSaveGalleryChanges = async () => {
    setSaving(true);
    setGalleryError(null);
    try {
      await onSaveProfile(
        { profilePhotos: galleryPhotos },
        {},
        { taskLabel: `Save Profile Gallery (${galleryPhotos.length} photos)` }
      );
      setGalleryDirty(false);
      flashSaved('Gallery changes saved successfully.');
    } catch (err) {
      setGalleryError(err instanceof Error ? err.message : 'Unable to save gallery changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadMarksheetImage = async (file: File) => {
    setUploadingMarksheet(true);
    setQualError(null);
    try {
      const compressed = await compressImageToMaxKb(file, {
        maxBytes: MAX_COMPRESSED_IMAGE_BYTES,
        initialMaxDim: 1100,
      });
      setQMarksheetUrl(compressed.dataUrl);
      flashSaved('Marksheet uploading to Drive in background — you can submit anytime.');
      startEagerDrivePhotoUpload({
        file: compressed.file,
        category: 'work_proof',
        skipCompression: true,
        onUploaded: (res) => {
          setQMarksheetUrl(res.url);
          flashSaved('Marksheet Drive link ready ✓');
        },
      });
    } catch (err) {
      setQualError(err instanceof Error ? err.message : 'Unable to process marksheet image.');
    } finally {
      setUploadingMarksheet(false);
    }
  };

  const resetQualForm = () => {
    setEditingQualId(null);
    setQLevel('10th');
    setQTitle('');
    setQInstitute('');
    setQRollNumber('');
    setQPassingYear('');
    setQGrade('');
    setQMarksheetUrl('');
    setQualError(null);
  };

  const handleSaveQualification = async (e: React.FormEvent) => {
    e.preventDefault();
    setQualError(null);
    const levelMeta = QUALIFICATION_LEVEL_OPTIONS.find((o) => o.value === qLevel);
    const titleVal = qTitle.trim() || levelMeta?.label || 'Qualification';
    if (!qInstitute.trim()) {
      setQualError('Please enter Board, School, College, or Institute name.');
      return;
    }
    if (!qRollNumber.trim()) {
      setQualError('Please enter your Roll Number / Registration Number so it shows properly on your Resume.');
      return;
    }
    if (!/^\d{4}$/.test(qPassingYear.trim())) {
      setQualError('Enter a valid 4-digit Passing Year (e.g., 2022).');
      return;
    }

    const now = new Date().toISOString();
    const record: QualificationRecord = {
      id: editingQualId || generateSafeId('qual'),
      level: qLevel,
      title: titleVal,
      institute: qInstitute.trim(),
      rollNumber: qRollNumber.trim().toUpperCase(),
      passingYear: qPassingYear.trim(),
      gradeOrPercent: qGrade.trim() || undefined,
      marksheetUrl: qMarksheetUrl || undefined,
      addedAt: now,
      status: 'pending',
      submittedAt: now,
      reviewedAt: undefined,
      reviewedBy: undefined,
      rejectionReason: undefined,
    };

    const next = editingQualId
      ? qualifications.map((q) => (q.id === editingQualId ? record : q))
      : [record, ...qualifications];

    setSaving(true);
    const prevQualifications = qualifications;
    try {
      setQualifications(next);
      await onSaveProfile(
        { qualifications: next },
        {},
        { taskLabel: editingQualId ? 'Update Qualification' : 'Submit Qualification for Review' }
      );
      resetQualForm();
      flashSaved(
        editingQualId
          ? 'Qualification updated and sent for Admin approval.'
          : 'Qualification submitted for Admin review. Employers can see it once approved.'
      );
    } catch (err) {
      setQualifications(prevQualifications);
      setQualError(err instanceof Error ? err.message : 'Unable to save qualification.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteQualification = async (qualId: string) => {
    setConfirmDeleteQualId(null);
    setQualError(null);
    const prevQualifications = qualifications;
    const next = qualifications.filter((q) => q.id !== qualId);
    setQualifications(next);
    setSaving(true);
    try {
      await onSaveProfile({ qualifications: next }, {}, { taskLabel: 'Remove Qualification' });
      if (editingQualId === qualId) resetQualForm();
      flashSaved('Qualification removed.');
    } catch (err) {
      setQualifications(prevQualifications);
      setQualError(err instanceof Error ? err.message : 'Unable to remove qualification.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Executive Live Profile Hero Card */}
      <div
        className={`rounded-2xl border ${activeCoverTheme.cardBorder} bg-white dark:bg-slate-900 overflow-hidden shadow-xs transition-colors`}
      >
        <ProfileCoverBanner
          theme={coverTheme}
          eyebrowText={
            businessName.trim() ||
            (effectiveIsAdmin
              ? effectiveIsPrimeAdmin
                ? 'Prime Super Admin'
                : 'Platform Admin'
              : activeIdentityOption.label)
          }
          metaText={city || 'India'}
          size="profile"
          editable
          onChangeTheme={(next) => setCoverTheme(next)}
        />

        {/* Row 1: Overlapping Executive Avatar, Core Identity & Quick Actions */}
        <div className="px-4 sm:px-6 pb-5 -mt-12 sm:-mt-14 relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-end gap-3.5 sm:gap-4 min-w-0">
            <div className="relative shrink-0">
              <img loading="lazy" decoding="async"
                src={stagedAvatarPreview || publicProfile.avatarUrl || ASSETS.workerAvatar}
                alt={getPublicDisplayName(publicProfile)}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.src !== ASSETS.workerAvatar) {
                    e.currentTarget.src = ASSETS.workerAvatar;
                  }
                }}
                className={`w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border-4 border-white dark:border-slate-900 bg-slate-100 shadow-md ring-2 ${activeCoverTheme.ringAccent}`}
              />
              <button
                type="button"
                disabled={preparingAvatar}
                onClick={() => avatarFileInputRef.current?.click()}
                className={`absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-xl border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-sm transition active:scale-95 disabled:opacity-50 ${activeCoverTheme.iconSolid}`}
                aria-label="Change profile photo"
                title="Change profile photo"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="min-w-0 pb-1 space-y-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight truncate">
                  {publicDisplayName || displayName || publicProfile.displayName}
                </h2>
                {publicProfile.verificationStatus === 'verified' && (
                  <BadgeCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                )}
              </div>

              {businessName.trim() && (
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                  {businessName.trim()}
                </div>
              )}

              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap">
                {effectiveIsAdmin ? (
                  <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                    {effectiveIsPrimeAdmin ? 'Prime Super Admin' : 'Platform Admin'}
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${activeIdentityTheme.headerText}`}
                  >
                    <ActiveIdentityIcon className="w-3.5 h-3.5 shrink-0" />
                    {getNetworkIdentityLabel(networkIdentity)}
                  </span>
                )}
                <span aria-hidden="true">·</span>
                <span>{city || 'India'}</span>
                {effectiveIsAdmin ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Saved in Google Sheet · Full Management Access
                    </span>
                  </>
                ) : (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-amber-600 dark:text-amber-400 inline-flex items-center gap-0.5 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {avgRating} ({myReviews.length})
                    </span>
                    {permanentRefCode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          Ref: <strong className={activeCoverTheme.accentText}>{permanentRefCode}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(permanentRefCode);
                            setCopiedRef(true);
                            window.setTimeout(() => setCopiedRef(false), 1800);
                          }}
                          className="text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          {copiedRef ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedRef ? 'Copied' : 'Copy'}
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!effectiveIsAdmin && onOpenResume && (
              <button
                type="button"
                onClick={onOpenResume}
                className="brand-btn min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
              >
                <FileText className="w-3.5 h-3.5" />
                View My Resume
              </button>
            )}
            <input
              ref={avatarFileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleStageAvatarFile(file);
              }}
            />
            <button
              type="button"
              disabled={preparingAvatar}
              onClick={() => avatarFileInputRef.current?.click()}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Camera className={`w-3.5 h-3.5 ${activeCoverTheme.accentText}`} />
              {preparingAvatar
                ? 'Preparing Photo...'
                : stagedAvatarFile
                ? 'Change Staged Photo'
                : effectiveIsAdmin
                ? 'Change Admin Photo'
                : 'Select DP Photo'}
            </button>
            {stagedAvatarFile && (
              <button
                type="button"
                onClick={() => {
                  setStagedAvatarFile(null);
                  setStagedAvatarPreview('');
                }}
                className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-red-200 dark:border-red-900/70 text-xs font-semibold text-red-600 dark:text-red-400 whitespace-nowrap shrink-0"
              >
                Discard Photo
              </button>
            )}
          </div>
        </div>

        {stagedAvatarFile && (
          <div className="mx-4 sm:mx-6 mb-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
            <span>
              New photo staged ({stagedAvatarFile.name}). Click{' '}
              <strong>{effectiveIsAdmin ? 'Save Admin Details' : 'Save Profile & Links'}</strong> below to upload &amp; apply.
            </span>
          </div>
        )}

        {/* Row 2: Themed Profile Completion + Referral Lineage Strip (Non-Admins) */}
        {!effectiveIsAdmin && publicProfile && (
          <div
            className={`border-t border-slate-100 dark:border-slate-800 ${activeCoverTheme.cardHeaderBg} px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center`}
          >
            <div className="lg:col-span-5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Profile Completion · {completionSummary.tierLabel}
                </span>
                <span className={`font-mono font-bold tabular-nums ${activeCoverTheme.accentText}`}>
                  {completionSummary.percent}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${activeCoverTheme.progressFill}`}
                  style={{ width: `${completionSummary.percent}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2 flex-wrap">
                <span>{activitySummary.statusLabel}</span>
                {completionSummary.missingHints[0] && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Next: {completionSummary.missingHints[0]}</span>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              <ProfileReferredByBanner
                targetProfile={publicProfile}
                profiles={allPublicProfiles}
                fallbackReferredByCode={privateUser?.referredByCode}
                directReferralCount={myReferralTree?.level1.length ?? 0}
                totalNetworkCount={myReferralTree?.totalMembers ?? 0}
                onSelectMember={onInspectMember}
                onOpenReferralTree={() => setActiveTab('referrals')}
              />
            </div>
          </div>
        )}

        {/* Row 3: Themed Icon-Guided Section Tabs (Hidden for Admins) */}
        {!effectiveIsAdmin && (
          <div className="px-4 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              {
                id: 'identity' as const,
                icon: User,
                title: '1. Status & Profile',
                desc: 'Network identity, name, contact, links & UPI',
              },
              {
                id: 'gallery' as const,
                icon: ImageIcon,
                title: `2. Photo Gallery (${galleryPhotos.length}/4+)`,
                desc: 'Optional showcase photos for profile & resume',
              },
              {
                id: 'qualifications' as const,
                icon: GraduationCap,
                title: `3. Marksheets (${qualifications.length})`,
                desc: 'Education records with roll no & scan',
              },
              {
                id: 'referrals' as const,
                icon: GitFork,
                title: `4. Referral Tree (${myReferralTree?.totalMembers ?? 0})`,
                desc: 'Sponsor info & 3-level referral network tree',
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[58px] text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 active:scale-[0.99] ${
                    active
                      ? `${activeCoverTheme.tabActive} shadow-xs`
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/50 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      active ? activeCoverTheme.iconSolid : activeCoverTheme.iconSubtle
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-bold leading-snug ${
                        active ? activeCoverTheme.accentText : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {tab.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                      {tab.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {savedMsg}
        </div>
      )}

      {/* ==================== TAB 1: SYSTEMATIC PROFILE & STATUS ==================== */}
      {(activeTab === 'identity' || effectiveIsAdmin) && (
        <form
          onSubmit={handleSubmitIdentity}
          data-dock-label="Save Profile"
          className="space-y-4"
        >
          {restoredDraftAt && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/80 dark:bg-blue-950/40 px-4 py-2.5 text-xs text-blue-800 dark:text-blue-200">
              <span>Unsaved profile edits restored automatically.</span>
              <button
                type="button"
                onClick={handleDiscardIdentityDraft}
                className="shrink-0 font-semibold underline underline-offset-2 hover:text-blue-950 dark:hover:text-white"
              >
                Discard
              </button>
            </div>
          )}

          {identityError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-4 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {identityError}
            </div>
          )}

          {!effectiveIsAdmin && (
            coreLock.isFullyLocked ? (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Legal Full Name, Contact &amp; Location are Locked.</span>{' '}
                  To protect your KYC &amp; account records, these 3 fields cannot be edited after saving. Contact Admin to unlock them.
                </div>
              </div>
            ) : coreLock.unlockedByAdmin ? (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
                <Unlock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Unlocked by Admin.</span> You can now edit your Legal Full Name, Contact, and Location. Saving your profile will automatically lock all 3 fields again.
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 px-4 py-3 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">One-Time Lock Protection:</span>{' '}
                  Once entered and saved, your <strong>Legal Full Name</strong>, <strong>Contact</strong>, and <strong>Location</strong> lock automatically. Only Admin can unlock them later.
                </div>
              </div>
            )
          )}

          {/* SECTION 1: Current Status / Identity (Network Directory — Colored & Confirmed) */}
          {!effectiveIsAdmin && (
            <section
              className={`rounded-2xl border ${activeCoverTheme.cardBorder} bg-white dark:bg-slate-900 overflow-hidden`}
            >
              <div
                className={`px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 ${activeCoverTheme.cardHeaderBg} flex flex-wrap items-center justify-between gap-2`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeCoverTheme.iconSubtle}`}
                  >
                    <ActiveIdentityIcon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      Current Status / Identity (Shown in Network Directory) *
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Choose what you are right now so people browsing the Network directory find you under the right category.
                    </p>
                  </div>
                </div>
                <span className={`text-[11px] font-semibold whitespace-nowrap ${activeCoverTheme.accentText}`}>
                  Click any category to switch
                </span>
              </div>

              <div className="p-4 sm:p-5 space-y-4">

              {/* Professional Colored "Visible in Network as" Active Status Bar */}
              <div
                className={`rounded-xl border p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 transition-colors ${activeIdentityTheme.bannerBg} ${activeIdentityTheme.bannerBorder}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${activeIdentityTheme.iconSolid}`}
                  >
                    <ActiveIdentityIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Visible in Network Directory as
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`font-display text-base font-bold leading-tight ${activeIdentityTheme.text}`}>
                        {activeIdentityOption.label}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        {activeIdentityOption.description}
                      </span>
                    </div>
                  </div>
                </div>
                <div
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${activeIdentityTheme.text}`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Active in Directory
                </div>
              </div>

              {/* 5 Color-Coded Role Selector Cards */}
              <div
                role="radiogroup"
                aria-label="Current Profile Identity shown in Network"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
              >
                {NETWORK_IDENTITY_OPTIONS.map((opt) => {
                  const selected = networkIdentity === opt.id;
                  const theme = NETWORK_IDENTITY_THEME[opt.id];
                  const Icon = theme.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={switchingIdentity}
                      onClick={() => {
                        if (!selected) {
                          setPendingIdentitySwitch(opt.id);
                        }
                      }}
                      className={`min-h-[82px] text-left p-3 rounded-xl border transition-all flex flex-col justify-between gap-2 disabled:opacity-60 ${
                        selected
                          ? `${theme.cardActive} shadow-xs`
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            selected ? theme.iconSolid : theme.iconSubtle
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        {selected ? (
                          <span
                            className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${theme.text}`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            Selected
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                            Switch
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-bold leading-tight ${
                            selected ? theme.text : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {opt.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                          {opt.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              </div>
            </section>
          )}

          {/* SECTION 2: Name, Account Role & Business Title */}
          <section
            className={`rounded-2xl border ${activeCoverTheme.cardBorder} bg-white dark:bg-slate-900 overflow-hidden`}
          >
            <div
              className={`px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 ${activeCoverTheme.cardHeaderBg} flex items-center gap-3`}
            >
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeCoverTheme.iconSubtle}`}
              >
                <User className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  {effectiveIsAdmin ? 'Admin Identity & Title' : '01. Public Name, Legal Name & Role'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Set the Public Display Name shown on cards and your Resume, alongside your official legal account name.
                </p>
              </div>
            </div>

            <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {effectiveIsAdmin
                    ? 'Public Admin Display Name *'
                    : 'Public Display Name (Shown to Everyone) *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={publicDisplayName}
                  onChange={(e) => setPublicDisplayName(e.target.value)}
                  placeholder={effectiveIsAdmin ? 'e.g., Bhupendra Parte (Admin)' : 'e.g., Rahul Sharma Electrician'}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  {effectiveIsAdmin
                    ? 'Saved directly in Google Sheets and displayed across Admin Console & notifications.'
                    : 'Visible on your public profile, Resume, and job applications.'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {effectiveIsAdmin
                      ? 'Official Admin Full Name (Saved in Google Sheet) *'
                      : 'Account / Legal Full Name (For KYC & Records) *'}
                  </label>
                  {coreLock.isLegalNameLocked && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={displayName}
                  disabled={coreLock.isLegalNameLocked}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className={`w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border ${
                    coreLock.isLegalNameLocked
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950'
                  }`}
                />
                {coreLock.isLegalNameLocked && (
                  <p className="text-[11px] text-slate-400 mt-1">
                    Locked after entry. Request Admin to unlock if correction is needed.
                  </p>
                )}
              </div>

              {!effectiveIsAdmin && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                    Account Role
                  </label>
                  <div className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 flex items-center justify-between gap-2">
                    <span className="font-semibold">{formatAccountRoleLabel(role, effectiveIsAdmin)}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      App Member (Admin / User system)
                    </span>
                  </div>
                </div>
              )}

              <div className={effectiveIsAdmin ? 'sm:col-span-2' : ''}>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {effectiveIsAdmin ? 'Designation / Organization Title' : 'Shop / Company / Trade Title'}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder={effectiveIsAdmin ? 'e.g., Founder & Prime Super Admin · Work Workers' : 'e.g., Shree Sai Electronics'}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
          </section>

          {/* SECTION 3: Contact, Location & Work Profile */}
          <section
            className={`rounded-2xl border ${activeCoverTheme.cardBorder} bg-white dark:bg-slate-900 overflow-hidden`}
          >
            <div
              className={`px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 ${activeCoverTheme.cardHeaderBg} flex items-center gap-3`}
            >
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeCoverTheme.iconSubtle}`}
              >
                <MapPin className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  {effectiveIsAdmin ? 'Contact, Location & About' : '02. Contact, Location & Work Profile'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Helps match you with nearby jobs and powers your public Resume summary.
                </p>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Google Account Email (Auto-filled &amp; Locked)
                  </label>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    Verified via Google
                  </span>
                </div>
                <input
                  type="email"
                  value={resolvedGoogleEmail || 'Signed in with Google'}
                  readOnly
                  disabled
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 cursor-not-allowed"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    Indian Mobile Number (10 Digits)
                  </label>
                  {coreLock.isContactLocked ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  ) : (
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      {phoneDigits.length}/10
                    </span>
                  )}
                </div>
                <div className="flex items-stretch">
                  <span className="px-2.5 rounded-l-xl border border-r-0 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono font-bold text-slate-700 dark:text-slate-200 inline-flex items-center shrink-0">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phoneDigits}
                    disabled={coreLock.isContactLocked}
                    onChange={(e) => {
                      setPhoneDigits(normalizeIndianPhoneDigits(e.target.value));
                      setPhoneError(null);
                    }}
                    placeholder="9876543210"
                    className={`w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-r-xl border ${
                      coreLock.isContactLocked
                        ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                        : phoneError
                        ? 'border-red-400 dark:border-red-700 bg-white dark:bg-slate-950'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950'
                    }`}
                  />
                </div>
                {phoneError && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    {phoneError}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    City / Base Area
                  </label>
                  {coreLock.isLocationLocked && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  maxLength={80}
                  value={city}
                  disabled={coreLock.isLocationLocked}
                  onChange={(e) => setCity(e.target.value)}
                  className={`w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border ${
                    coreLock.isLocationLocked
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950'
                  }`}
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {effectiveIsAdmin
                      ? 'Office / Contact Address (Saved in Google Sheet)'
                      : 'Full Residential / Shop Address (Private — for KYC)'}
                  </label>
                  {coreLock.isLocationLocked && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  maxLength={240}
                  value={fullAddress}
                  disabled={coreLock.isLocationLocked}
                  onChange={(e) => setFullAddress(e.target.value)}
                  placeholder="Office / address, street, locality, PIN code"
                  className={`w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border ${
                    coreLock.isLocationLocked
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950'
                  }`}
                />
              </div>

              {!effectiveIsAdmin && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Skills / Services (comma separated)
                  </label>
                  <input
                    type="text"
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                    placeholder="Electrical, Plumbing, Delivery, Billing, Tally, AC Repair"
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {effectiveIsAdmin ? 'Admin Bio / About' : 'Bio & Work Experience'}
                </label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={
                    effectiveIsAdmin
                      ? 'Platform administrator notes or support bio...'
                      : 'Describe your experience, tools you carry, or details about your shop/company...'
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Profile Cover Banner &amp; Card Theme
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Select an executive theme for your profile cover banner, cards, and public Resume.
                  </div>
                </div>
                <span className={`text-xs font-semibold ${activeCoverTheme.accentText}`}>
                  Active: {activeCoverTheme.name}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {PROFILE_COVER_THEME_LIST.map((themeItem) => {
                  const selected = coverTheme === themeItem.id;
                  return (
                    <button
                      key={themeItem.id}
                      type="button"
                      onClick={() => setCoverTheme(themeItem.id)}
                      className={`text-left rounded-xl border p-2 transition-all active:scale-[0.98] ${
                        selected
                          ? `${themeItem.tabActive} shadow-xs`
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                      aria-label={`Select ${themeItem.name} cover banner theme`}
                      aria-pressed={selected}
                    >
                      <div
                        className={`h-10 w-full rounded-lg bg-gradient-to-br ${themeItem.swatchGradient} relative overflow-hidden flex items-end justify-end p-1.5`}
                      >
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
                        {selected && (
                          <span className="relative z-10 w-4 h-4 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-xs">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div
                        className={`mt-1.5 text-[11px] font-bold leading-tight truncate ${
                          selected ? themeItem.accentText : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {themeItem.name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {themeItem.tagline}
                      </div>
                    </button>
                  );
                })}
              </div>

              {!effectiveIsAdmin && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer min-h-[40px]">
                    <input
                      type="checkbox"
                      checked={availableForWork}
                      onChange={(e) => setAvailableForWork(e.target.checked)}
                      className="w-4 h-4 rounded"
                    />
                    Available for immediate local shifts
                  </label>
                </div>
              )}
            </div>
            </div>
          </section>

          {/* SECTION 4: Website, Instagram & Commission UPI ID */}
          <section
            className={`rounded-2xl border ${activeCoverTheme.cardBorder} bg-white dark:bg-slate-900 overflow-hidden`}
          >
            <div
              className={`px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 ${activeCoverTheme.cardHeaderBg} flex items-center gap-3`}
            >
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeCoverTheme.iconSubtle}`}
              >
                <Globe className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  {effectiveIsAdmin
                    ? 'Website, Instagram & Payout UPI'
                    : '03. Website, Instagram & Commission UPI ID'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Add clickable social/portfolio links for visitors and your personal UPI ID for referral commission payouts.
                </p>
              </div>
            </div>

            <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  Website / Portfolio Link (Optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://myshop.in or myportfolio.com"
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                {normalizedWebPreview && isSafeHttpUrl(normalizedWebPreview) && (
                  <a
                    href={normalizedWebPreview}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline mt-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Preview: {normalizedWebPreview}
                  </a>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                  <Instagram className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  Instagram ID or Full Profile Link (Optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={instagramInput}
                  onChange={(e) => setInstagramInput(e.target.value)}
                  placeholder="@your_id or https://instagram.com/your_id"
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                {normalizedIgPreview.url && (
                  <a
                    href={normalizedIgPreview.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 hover:underline mt-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    {normalizedIgPreview.handle} · {normalizedIgPreview.url}
                  </a>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Your Personal UPI ID (Private — For Referral Commission Transfers)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={upiId}
                  onChange={(e) => {
                    setUpiId(e.target.value);
                    setUpiError(null);
                  }}
                  placeholder="e.g., rahulsharma@ybl or 9876543210@paytm"
                  className={`w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-xl border bg-white dark:bg-slate-950 ${
                    upiError
                      ? 'border-red-400 dark:border-red-700'
                      : upiId.trim() && validateUpiId(upiId)
                      ? 'border-emerald-400 dark:border-emerald-700'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                />
                {upiError ? (
                  <p className="text-[11px] text-red-600 dark:text-red-400 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    {upiError}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Only visible to you and Admin so your referral commission &amp; payouts can be transferred directly to your bank via UPI.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* SECTION 5: 6-Digit Account Security PIN (Replaces Password) */}
          <section
            className={`rounded-2xl border ${activeCoverTheme.cardBorder} bg-white dark:bg-slate-900 overflow-hidden`}
          >
            <div
              className={`px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 ${activeCoverTheme.cardHeaderBg} flex flex-wrap items-center justify-between gap-2`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeCoverTheme.iconSubtle}`}
                >
                  <KeyRound className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    6-Digit Security PIN (Passwordless Protection)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Replace passwords with a 6-digit numeric PIN stored as an encrypted hash in Firebase &amp; Google Sheet.
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg ${
                  privateUser.hasPin
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                }`}
              >
                {privateUser.hasPin ? '6-Digit PIN Active ✓' : 'PIN Not Set'}
              </span>
            </div>

            <div className="p-4 sm:p-5 space-y-3">
              {pinError && (
                <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {pinError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {privateUser.hasPin ? 'New 6-Digit PIN' : 'Set 6-Digit PIN'}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                      setPinError(null);
                    }}
                    placeholder="••••••"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tracking-[0.3em] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Confirm 6-Digit PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinConfirmInput}
                    onChange={(e) => {
                      setPinConfirmInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                      setPinError(null);
                    }}
                    placeholder="••••••"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tracking-[0.3em] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingPin || pinInput.length !== 6 || pinConfirmInput.length !== 6}
                  onClick={() => void handleSaveSecurityPin()}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {savingPin ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                  {savingPin ? 'Saving PIN...' : privateUser.hasPin ? 'Update 6-Digit PIN' : 'Save 6-Digit PIN'}
                </button>
              </div>
            </div>
          </section>

          {/* Clean Themed Save Profile Action Footer */}
          <div
            className={`rounded-2xl border ${activeCoverTheme.cardBorder} ${activeCoverTheme.cardHeaderBg} px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
          >
            <div className="text-xs text-slate-600 dark:text-slate-300">
              {identityDirty || stagedAvatarFile ? (
                <span className="font-semibold text-amber-700 dark:text-amber-400">
                  You have unsaved profile changes ready to save.
                </span>
              ) : (
                <span>All profile details, cover theme &amp; links are synced with your account.</span>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="brand-btn w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-semibold active:scale-[0.98] transition-transform disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-xs"
            >
              <Save className="w-4 h-4" />
              {saving
                ? 'Saving...'
                : effectiveIsAdmin
                ? 'Save Admin Details to Sheet'
                : 'Save Profile & Links'}
            </button>
          </div>
        </form>
      )}

      {/* ==================== TAB 2: OPTIONAL 4+ PHOTO GALLERY ==================== */}
      {!effectiveIsAdmin && activeTab === 'gallery' && (
        <form
          data-dock-label="Save Gallery"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveGalleryChanges();
          }}
          className={`rounded-2xl border ${activeCoverTheme.cardBorder} bg-white dark:bg-slate-900 overflow-hidden`}
        >
          <div
            className={`px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 ${activeCoverTheme.cardHeaderBg} flex flex-wrap items-center justify-between gap-3`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeCoverTheme.iconSubtle}`}
              >
                <ImageIcon className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Optional Profile Photo Gallery ({galleryPhotos.length} added · up to 6)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Add at least 4 optional showcase photos (your shop, past completed work, tools, or portfolio). Completely optional — shown publicly on your profile and Resume only if you upload them.
                </p>
              </div>
            </div>

            <div>
              <input
                ref={galleryFileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleUploadGalleryPhotos(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={uploadingGallery || galleryPhotos.length >= 6}
                onClick={() => galleryFileInputRef.current?.click()}
                className="brand-btn min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <ImagePlus className="w-4 h-4" />
                {uploadingGallery ? 'Compressing ≤ 50 KB...' : 'Add Showcase Photos'}
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">

          {galleryError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {galleryError}
            </div>
          )}

          {galleryDirty && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>Unsaved gallery changes staged locally. Nothing is uploaded until you click Save Gallery Changes.</span>
              <button
                type="submit"
                disabled={saving}
                className="brand-btn min-h-[34px] px-3.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Gallery Changes'}
              </button>
            </div>
          )}

          {galleryPhotos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-2">
              <ImageIcon className="w-8 h-8 mx-auto text-slate-400" />
              <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No gallery photos in draft
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Upload up to 4–6 clear photos of your work, shopfront, or completed projects. Auto-compressed to ≤ 50 KB and saved only when you click Save.
              </p>
              {galleryDirty && (
                <button
                  type="submit"
                  disabled={saving}
                  className="brand-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 mt-2"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : 'Save Gallery Changes'}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {galleryPhotos.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950/50 flex flex-col"
                  >
                    <div className="relative">
                      <img loading="lazy" decoding="async"
                        src={photo.url}
                        alt={photo.caption || `Profile photo ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-40 object-cover bg-slate-100 dark:bg-slate-800"
                       
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-950/75 text-white text-[10px] font-mono tabular-nums">
                        Photo #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveGalleryPhoto(photo.id)}
                        className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-red-600/90 text-white flex items-center justify-center hover:bg-red-700"
                        aria-label={`Remove gallery photo ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-2.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                      <input
                        type="text"
                        maxLength={80}
                        value={photo.caption || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setGalleryDirty(true);
                          setGalleryPhotos((prev) =>
                            prev.map((item) => (item.id === photo.id ? { ...item, caption: val } : item))
                          );
                        }}
                        placeholder={`Caption for photo #${idx + 1} (optional)`}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="brand-btn min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving Gallery...' : 'Save Gallery Changes'}
              </button>
            </div>
          )}
          </div>
        </form>
      )}

      {/* ==================== TAB 3: OPTIONAL QUALIFICATIONS & MARKSHEETS ==================== */}
      {!effectiveIsAdmin && activeTab === 'qualifications' && (
        <div className="space-y-4">
          <div
            className={`rounded-2xl border ${activeCoverTheme.cardBorder} bg-white dark:bg-slate-900 overflow-hidden`}
          >
            <div
              className={`px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 ${activeCoverTheme.cardHeaderBg} flex items-center gap-3`}
            >
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeCoverTheme.iconSubtle}`}
              >
                <GraduationCap className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Qualifications, Diplomas &amp; Marksheets (Admin Verified)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Every newly added or edited marksheet / diploma is submitted to Admin for verification first. Until Admin approves it, it remains hidden from employers and public Resume visitors.
                </p>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4">

            {qualError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {qualError}
              </div>
            )}

            <form onSubmit={handleSaveQualification} data-dock-label="Qualification" className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Qualification Type *
                  </label>
                  <select
                    value={qLevel}
                    onChange={(e) => setQLevel(e.target.value as QualificationLevel)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {QUALIFICATION_LEVEL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Course / Degree / Trade Title
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={qTitle}
                    onChange={(e) => setQTitle(e.target.value)}
                    placeholder="e.g., High School (MP Board), ITI Electrician, B.Com"
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Board / University / Institute *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={qInstitute}
                    onChange={(e) => setQInstitute(e.target.value)}
                    placeholder="e.g., MPBSE Bhopal / RGPV / NCVT ITI"
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Roll Number *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={32}
                      value={qRollNumber}
                      onChange={(e) => setQRollNumber(e.target.value)}
                      placeholder="e.g., 19284756"
                      className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Passing Year *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={4}
                      value={qPassingYear}
                      onChange={(e) => setQPassingYear(e.target.value.replace(/\D+/g, '').slice(0, 4))}
                      placeholder="2022"
                      className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Percentage / Grade / Division (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={qGrade}
                    onChange={(e) => setQGrade(e.target.value)}
                    placeholder="e.g., 78.5% / First Division / A+"
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Marksheet / Certificate Photo (Auto ≤ 50 KB)
                  </label>
                  <input
                    ref={marksheetFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleUploadMarksheetImage(f);
                    }}
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingMarksheet}
                      onClick={() => marksheetFileInputRef.current?.click()}
                      className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
                    >
                      <ImagePlus className="w-4 h-4 brand-text" />
                      {uploadingMarksheet
                        ? 'Compressing...'
                        : qMarksheetUrl
                        ? 'Replace Marksheet Photo ✓'
                        : 'Upload Marksheet Image'}
                    </button>
                    {qMarksheetUrl && (
                      <button
                        type="button"
                        onClick={() => setQMarksheetUrl('')}
                        className="min-h-[42px] px-3 rounded-xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-semibold"
                        aria-label="Clear marksheet image"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {qMarksheetUrl && (
                <div className="flex items-center gap-3 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20">
                  <img loading="lazy" decoding="async"
                    src={qMarksheetUrl}
                    alt="Marksheet preview"
                    className="w-16 h-12 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                   
                  />
                  <div className="text-xs text-emerald-800 dark:text-emerald-300">
                    Marksheet image attached and ready for Resume viewer icon.
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="brand-btn min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  {saving ? 'Saving...' : editingQualId ? 'Update Qualification' : 'Add Qualification & Marksheet'}
                </button>
                {editingQualId && (
                  <button
                    type="button"
                    onClick={resetQualForm}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>
            </div>
          </div>

          {/* Saved Qualifications List */}
          <div
            className={`rounded-2xl border ${activeCoverTheme.cardBorder} bg-white dark:bg-slate-900 overflow-hidden`}
          >
            <div
              className={`px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 ${activeCoverTheme.cardHeaderBg} flex items-center justify-between gap-2`}
            >
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Saved Qualifications ({qualifications.length})
              </div>
              {onOpenResume && qualifications.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenResume}
                  className={`text-xs font-semibold hover:underline inline-flex items-center gap-1 ${activeCoverTheme.accentText}`}
                >
                  Preview on Resume <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="p-4 sm:p-5 space-y-3">

            {qualifications.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                No qualifications added yet. Add your 10th, 12th, ITI, Diploma, or Degree marksheets above whenever you wish.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {qualifications.map((q) => (
                  <div
                    key={q.id}
                    className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Award className="w-4 h-4 brand-text shrink-0" />
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {q.title}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase">
                          [{q.level}]
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            q.status === 'approved'
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                              : q.status === 'rejected'
                                ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900'
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
                          }`}
                        >
                          {q.status === 'approved'
                            ? 'Admin Approved ✓'
                            : q.status === 'rejected'
                              ? 'Rejected by Admin'
                              : 'Pending Admin Approval'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {q.institute}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap">
                        <span>Roll No: <strong className="text-slate-700 dark:text-slate-200">{q.rollNumber}</strong></span>
                        <span aria-hidden="true">·</span>
                        <span>Year: <strong className="text-slate-700 dark:text-slate-200">{q.passingYear}</strong></span>
                        {q.gradeOrPercent && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Score: <strong className="text-emerald-700 dark:text-emerald-400">{q.gradeOrPercent}</strong></span>
                          </>
                        )}
                      </div>
                      {q.status === 'rejected' && q.rejectionReason && (
                        <div className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                          Admin Note: {q.rejectionReason}
                        </div>
                      )}
                      {q.status !== 'approved' && (
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Hidden from employers until Admin approves this document.
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {q.marksheetUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewMarksheet(q)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5"
                          title="View Marksheet Image"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Marksheet
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingQualId(q.id);
                          setQLevel(q.level);
                          setQTitle(q.title);
                          setQInstitute(q.institute);
                          setQRollNumber(q.rollNumber);
                          setQPassingYear(q.passingYear);
                          setQGrade(q.gradeOrPercent || '');
                          setQMarksheetUrl(q.marksheetUrl || '');
                        }}
                        className="min-h-[36px] w-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label="Edit qualification"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteQualId === q.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteQualification(q.id)}
                            className="min-h-[36px] px-2.5 py-1 rounded-xl bg-red-600 text-white text-xs font-semibold"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteQualId(null)}
                            className="min-h-[36px] px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-500"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteQualId(q.id)}
                          className="min-h-[36px] w-9 rounded-xl border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/30"
                          aria-label="Delete qualification"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      {/* Network Directory Status Switch Confirmation Dialog */}
      {pendingIdentitySwitch && (() => {
        const targetTheme = NETWORK_IDENTITY_THEME[pendingIdentitySwitch];
        const TargetIcon = targetTheme.icon;
        const targetOption =
          NETWORK_IDENTITY_OPTIONS.find((opt) => opt.id === pendingIdentitySwitch) ||
          NETWORK_IDENTITY_OPTIONS[0];

        return (
          <OverlayPortal>
            <div
              onClick={() => {
                if (!switchingIdentity) setPendingIdentitySwitch(null);
              }}
              className={`fixed inset-0 ${OVERLAY_Z.modal} bg-slate-950/65 backdrop-blur-xs p-4 flex items-center justify-center`}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="network-identity-confirm-title"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <h3
                      id="network-identity-confirm-title"
                      className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
                    >
                      Switch Network Directory Status?
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Confirm how people see and find you in the Network Directory.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={switchingIdentity}
                    onClick={() => setPendingIdentitySwitch(null)}
                    className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0 disabled:opacity-50"
                    aria-label="Close confirmation dialog"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
                    <div
                      className={`rounded-xl border p-3 space-y-1.5 ${activeIdentityTheme.bannerBg} ${activeIdentityTheme.bannerBorder}`}
                    >
                      <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        Current Status
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${activeIdentityTheme.iconSolid}`}
                        >
                          <ActiveIdentityIcon className="w-3.5 h-3.5" />
                        </span>
                        <span className={`text-xs font-bold leading-tight ${activeIdentityTheme.text}`}>
                          {activeIdentityOption.label}
                        </span>
                      </div>
                    </div>

                    <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>

                    <div
                      className={`rounded-xl border p-3 space-y-1.5 ${targetTheme.bannerBg} ${targetTheme.bannerBorder}`}
                    >
                      <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        New Status
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${targetTheme.iconSolid}`}
                        >
                          <TargetIcon className="w-3.5 h-3.5" />
                        </span>
                        <span className={`text-xs font-bold leading-tight ${targetTheme.text}`}>
                          {targetOption.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Your profile will immediately be listed under{' '}
                    <strong className={targetTheme.text}>{targetOption.label}</strong> ({targetOption.description}) in the Network Directory and synced to your account.
                  </p>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={switchingIdentity}
                    onClick={() => setPendingIdentitySwitch(null)}
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={switchingIdentity}
                    onClick={() => void handleConfirmIdentitySwitch()}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors disabled:opacity-60 whitespace-nowrap ${targetTheme.buttonBg}`}
                  >
                    {switchingIdentity ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Switching...
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Yes, Switch to {targetOption.label}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </OverlayPortal>
        );
      })()}

      {/* Marksheet Preview Modal */}
      {previewMarksheet && previewMarksheet.marksheetUrl && (
        <OverlayPortal>
          <div
            onClick={() => setPreviewMarksheet(null)}
            className={`fixed inset-0 ${OVERLAY_Z.lightbox} bg-slate-950/80 backdrop-blur-xs p-4 flex items-center justify-center`}
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 text-white">
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">{previewMarksheet.title}</div>
                <div className="text-[11px] font-mono text-slate-300">
                  Roll No: {previewMarksheet.rollNumber} · Year: {previewMarksheet.passingYear}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMarksheet(null)}
                className="w-9 h-9 rounded-lg bg-slate-800 text-slate-200 flex items-center justify-center"
                aria-label="Close marksheet preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img loading="lazy" decoding="async"
                src={previewMarksheet.marksheetUrl}
                alt={`${previewMarksheet.title} marksheet`}
                className="max-w-full max-h-[68vh] object-contain rounded-lg"
               
              />
            </div>
          </div>
          </div>
        </OverlayPortal>
      )}

      {/* ==================== TAB 4: REFERRAL LINEAGE & TREE ==================== */}
      {!effectiveIsAdmin && activeTab === 'referrals' && uid && (
        <ProfileReferralTreeSection
          targetUid={uid}
          targetProfile={publicProfile}
          targetPrivateUser={privateUser}
          profiles={allPublicProfiles}
          referralCommissions={referralCommissions}
          commerceConfig={commerceConfig}
          instantReferralRules={instantReferralRules}
          isOwnProfile={true}
          appShareUrl={appShareUrl}
          onSelectMember={onInspectMember}
          onOpenFullReferralsPage={onOpenReferralsHub}
          onNotify={onNotify}
        />
      )}

      {/* Aadhaar KYC Profile Shortcut Card + Single-Line 5-Document Status Strip */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              {privateUser.verificationStatus === 'verified' ? (
                <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              )}
              <span>KYC Identity Verification</span>
            </div>
            {privateUser.verificationStatus === 'verified' ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 leading-relaxed">
                Verified &amp; Permanently Locked by Admin · ID{' '}
                <span className="font-mono font-semibold">
                  {privateUser.aadhaarMasked || maskAadhaarNumber(privateUser.idLastFour || '')}
                </span>
              </p>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Submit any 1 primary ID (temporary lock until Admin approves) plus optional extra documents.
              </p>
            )}
          </div>
          {onOpenKycSection && (
            <button
              type="button"
              onClick={() => onOpenKycSection()}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              {privateUser.verificationStatus === 'verified' ? 'View Locked KYC' : 'Manage KYC'}
            </button>
          )}
        </div>

        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800">
          <KycDocStatusStrip
            privateUser={privateUser}
            onSelectDoc={(docType, status) => onOpenKycSection?.(docType, status)}
          />
        </div>
      </div>
    </div>
  );
};

const KYC_DOC_OPTIONS = DEFAULT_KYC_DOC_OPTIONS;
const MAX_TOTAL_KYC_DOCS = 10;

function getKycDocLabel(docType: IdDocType, customLabel?: string): string {
  return formatKycDocLabel(docType, customLabel);
}

function maskGenericDocNumber(raw: string): string {
  const clean = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (clean.length <= 4) return clean;
  return `${'•'.repeat(Math.min(8, clean.length - 4))}${clean.slice(-4)}`;
}

function deriveNormalizedKycDocs(privateUser: PrivateUser): KycDocumentItem[] {
  return normalizePrivateKycDocuments(privateUser);
}

interface KycVerificationPanelProps {
  uid: string | null;
  isAdmin?: boolean;
  privateUser: PrivateUser | null;
  appsScriptConnected: boolean;
  kycFiles: DriveStoredFile[];
  onRequireAuth: () => void;
  onOpenAppsScriptSetup: () => void;
  onRequestUploadKycDoc: (file: File) => void;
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
  requestedDocFocus?: {
    docType: Exclude<IdDocType, 'none'>;
    status: KycDocVisualStatus;
    nonce: number;
  } | null;
}

function isRenderablePreview(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('data:image/') || isSafeHttpUrl(url);
}

export const KycVerificationPanel: React.FC<KycVerificationPanelProps> = ({
  uid,
  isAdmin = false,
  privateUser,
  appsScriptConnected,
  kycFiles,
  onRequireAuth,
  onOpenAppsScriptSetup,
  onRequestUploadKycDoc,
  onDeleteAadhaarData,
  onSubmitVerification,
  onSaveKycDocuments,
  onRequestConfirm,
  requestedDocFocus = null,
}) => {
  const kycFileInputRef = useRef<HTMLInputElement | null>(null);
  const frontInputRef = useRef<HTMLInputElement | null>(null);
  const backInputRef = useRef<HTMLInputElement | null>(null);
  const optFrontInputRef = useRef<HTMLInputElement | null>(null);
  const optBackInputRef = useRef<HTMLInputElement | null>(null);
  const primaryFormRef = useRef<HTMLFormElement | null>(null);
  const optionalFormRef = useRef<HTMLFormElement | null>(null);
  const [inspectedDoc, setInspectedDoc] = useState<{
    doc: KycDocumentItem;
    status: KycDocVisualStatus;
  } | null>(null);

  // Primary doc draft inputs (when no primary doc is temporarily/permanently locked yet)
  const [idType, setIdType] = useState<Exclude<IdDocType, 'none'>>('aadhaar');
  const [primaryCustomLabel, setPrimaryCustomLabel] = useState('');
  const [aadhaarInput, setAadhaarInput] = useState('');
  const [otherIdNumber, setOtherIdNumber] = useState('');
  const [businessRegNote, setBusinessRegNote] = useState(privateUser?.businessRegNote || '');
  const [draftFrontUrl, setDraftFrontUrl] = useState('');
  const [draftFrontFileId, setDraftFrontFileId] = useState('');
  const [draftFrontFile, setDraftFrontFile] = useState<File | null>(null);
  const [draftBackUrl, setDraftBackUrl] = useState('');
  const [draftBackFileId, setDraftBackFileId] = useState('');
  const [draftBackFile, setDraftBackFile] = useState<File | null>(null);

  // Additional / supporting document form (available both before AND after Aadhaar verification)
  const [showAddOptional, setShowAddOptional] = useState(false);
  const [optDocType, setOptDocType] = useState<Exclude<IdDocType, 'none'>>('pan');
  const [optCustomLabel, setOptCustomLabel] = useState('');
  const [optNumber, setOptNumber] = useState('');
  const [optNote, setOptNote] = useState('');
  const [optFrontUrl, setOptFrontUrl] = useState('');
  const [optFrontFileId, setOptFrontFileId] = useState('');
  const [optFrontFile, setOptFrontFile] = useState<File | null>(null);
  const [optBackUrl, setOptBackUrl] = useState('');
  const [optBackFileId, setOptBackFileId] = useState('');
  const [optBackFile, setOptBackFile] = useState<File | null>(null);
  const [stagedVaultFile, setStagedVaultFile] = useState<File | null>(null);

  const [uploadingSlot, setUploadingSlot] = useState<
    'primary_front' | 'primary_back' | 'opt_front' | 'opt_back' | null
  >(null);
  const [lastCompressInfo, setLastCompressInfo] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const lastKycUidRef = useRef<string | null>(null);

  const kycLockedPermanently = Boolean(
    privateUser && (privateUser.verificationStatus === 'verified' || privateUser.aadhaarLocked)
  );
  const kycHasUnsavedWork = Boolean(
    !kycLockedPermanently &&
      (aadhaarInput.trim() ||
        otherIdNumber.trim() ||
        draftFrontFile ||
        draftBackFile ||
        showAddOptional ||
        optNumber.trim() ||
        optNote.trim() ||
        optFrontFile ||
        optBackFile ||
        stagedVaultFile ||
        busyAction ||
        uploadingSlot ||
        (privateUser && businessRegNote !== (privateUser.businessRegNote || '')))
  );

  // Hold Form Shield lock while filling KYC or staging Aadhaar/ID photos
  useFormShieldLock('kyc_verification', Boolean(uid && kycHasUnsavedWork));

  useEffect(() => {
    if (!uid || !privateUser) return;
    const isNewUid = lastKycUidRef.current !== uid;
    if (isNewUid) {
      lastKycUidRef.current = uid;
      const savedKyc = loadFormDraft<SafeKycDraft>(uid, 'kyc_verification');
      if (savedKyc?.data && !kycLockedPermanently) {
        if (savedKyc.data.idType) setIdType(savedKyc.data.idType);
        setBusinessRegNote(savedKyc.data.businessRegNote || privateUser.businessRegNote || '');
        if (savedKyc.data.optDocType) setOptDocType(savedKyc.data.optDocType);
        if (savedKyc.data.optNote) setOptNote(savedKyc.data.optNote);
      } else {
        setBusinessRegNote(privateUser.businessRegNote || '');
      }
      setDraftFrontUrl(
        privateUser.aadhaarFrontUrl ||
          (privateUser.aadhaarFrontFileId ? getDriveImageSrc(privateUser.aadhaarFrontFileId) : '')
      );
      setDraftFrontFileId(privateUser.aadhaarFrontFileId || '');
      setDraftBackUrl(
        privateUser.aadhaarBackUrl ||
          (privateUser.aadhaarBackFileId ? getDriveImageSrc(privateUser.aadhaarBackFileId) : '')
      );
      setDraftBackFileId(privateUser.aadhaarBackFileId || '');
      return;
    }

    // Never overwrite user's staged photos or unsaved notes on background refreshes
    if (!kycHasUnsavedWork) {
      setBusinessRegNote(privateUser.businessRegNote || '');
      if (!draftFrontFile) {
        setDraftFrontUrl(
          privateUser.aadhaarFrontUrl ||
            (privateUser.aadhaarFrontFileId ? getDriveImageSrc(privateUser.aadhaarFrontFileId) : '')
        );
        setDraftFrontFileId(privateUser.aadhaarFrontFileId || '');
      }
      if (!draftBackFile) {
        setDraftBackUrl(
          privateUser.aadhaarBackUrl ||
            (privateUser.aadhaarBackFileId ? getDriveImageSrc(privateUser.aadhaarBackFileId) : '')
        );
        setDraftBackFileId(privateUser.aadhaarBackFileId || '');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, privateUser]);

  // Auto-save ONLY non-sensitive KYC metadata (doc type + notes — NEVER Aadhaar or ID numbers!)
  useEffect(() => {
    if (!uid || kycLockedPermanently || busyAction) return;
    if (!businessRegNote.trim() && !optNote.trim()) return;
    const timer = window.setTimeout(() => {
      saveFormDraft<SafeKycDraft>(uid, 'kyc_verification', {
        idType,
        businessRegNote,
        optDocType,
        optNote,
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [uid, kycLockedPermanently, busyAction, idType, businessRegNote, optDocType, optNote]);

  if (!uid || !privateUser) {
    return (
      <AuthGateCard
        title="Identity & Shop KYC Verification"
        description="Continue with Google to submit 1 primary KYC document (temporarily locked until Admin approves) and optional supporting proofs."
        onRequireAuth={onRequireAuth}
      />
    );
  }

  const isPermanentLocked =
    privateUser.verificationStatus === 'verified' || Boolean(privateUser.aadhaarLocked);
  const kycDocs = deriveNormalizedKycDocs(privateUser);
  const primaryDoc = kycDocs.find((d) => d.isPrimary) || kycDocs[0] || null;
  const optionalDocs = primaryDoc ? kycDocs.filter((d) => d.id !== primaryDoc.id) : [];
  const usedDocTypes = new Set<Exclude<IdDocType, 'none'>>(
    kycDocs.filter((d) => d.docType !== 'other').map((d) => d.docType)
  );
  const availableOptionalTypes = KYC_DOC_OPTIONS.filter(
    (opt) => opt.key === 'other' || !usedDocTypes.has(opt.key)
  );
  const canAddMoreDocs = Boolean(
    primaryDoc && kycDocs.length < MAX_TOTAL_KYC_DOCS && availableOptionalTypes.length > 0
  );

  // Ensure optional selector always points to an available unused document type (or 'other')
  const effectiveOptDocType: Exclude<IdDocType, 'none'> = availableOptionalTypes.some(
    (o) => o.key === optDocType
  )
    ? optDocType
    : availableOptionalTypes[0]?.key || 'other';

  const handleSelectStripDoc = (
    docType: Exclude<IdDocType, 'none'>,
    status: KycDocVisualStatus,
    doc: KycDocumentItem | null
  ) => {
    setErrorMsg(null);
    if (status !== 'missing' && doc && docType !== 'other') {
      setInspectedDoc({ doc, status });
      return;
    }
    if (status !== 'missing' && doc && docType === 'other' && !canAddMoreDocs) {
      setInspectedDoc({ doc, status });
      return;
    }
    if (!primaryDoc) {
      setIdType(docType);
      window.setTimeout(() => {
        primaryFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
      return;
    }
    if (canAddMoreDocs && (docType === 'other' || !usedDocTypes.has(docType))) {
      setShowAddOptional(true);
      setOptDocType(docType);
      setOptCustomLabel('');
      setOptNumber('');
      window.setTimeout(() => {
        optionalFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
      return;
    }
    if (doc) {
      setInspectedDoc({ doc, status });
    }
  };

  useEffect(() => {
    if (!requestedDocFocus) return;
    const matched = kycDocs.find((d) => d.docType === requestedDocFocus.docType) || null;
    if (matched) {
      const liveStatus: KycDocVisualStatus =
        isPermanentLocked || matched.lockState === 'permanent'
          ? 'verified'
          : privateUser.verificationStatus === 'rejected'
          ? 'rejected'
          : 'pending';
      setInspectedDoc({ doc: matched, status: liveStatus });
      return;
    }
    handleSelectStripDoc(requestedDocFocus.docType, 'missing', null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedDocFocus?.nonce]);

  // Memoized strict checks avoid redundant recomputation on unrelated renders and run synchronously on submit
  const aadhaarCheck = useMemo(() => validateAadhaarNumber(aadhaarInput), [aadhaarInput]);
  const optAadhaarCheck = useMemo(() => validateAadhaarNumber(optNumber), [optNumber]);
  const primaryOtherMeta = useMemo(() => getKycDocumentInputMeta(idType), [idType]);
  const primaryOtherCheck = useMemo(
    () => validateKycDocumentNumber(idType, otherIdNumber),
    [idType, otherIdNumber]
  );
  const optDocMeta = useMemo(
    () => getKycDocumentInputMeta(effectiveOptDocType),
    [effectiveOptDocType]
  );
  const optDocCheck = useMemo(
    () => validateKycDocumentNumber(effectiveOptDocType, optNumber),
    [effectiveOptDocType, optNumber]
  );

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const askConfirm = (opts: {
    title: string;
    description: string;
    details?: string[];
    confirmLabel?: string;
    tone?: 'confirm' | 'destructive' | 'info';
    onConfirm: () => Promise<void> | void;
  }) => {
    if (onRequestConfirm) {
      onRequestConfirm(opts);
    } else {
      void opts.onConfirm();
    }
  };

  const handlePhotoUpload = async (
    slot: 'primary_front' | 'primary_back' | 'opt_front' | 'opt_back',
    rawFile: File
  ) => {
    if (isPermanentLocked && slot.startsWith('primary')) {
      setErrorMsg('Verified primary KYC document is permanently locked. You can still upload additional supporting documents below.');
      return;
    }
    setErrorMsg(null);
    setUploadingSlot(slot);
    try {
      const compressed = await compressImageToMaxKb(rawFile, {
        maxBytes: MAX_COMPRESSED_IMAGE_BYTES,
        initialMaxDim: 1120,
      });
      const origKb = Math.max(1, Math.round(compressed.originalBytes / 1024));
      const newKb = Math.max(1, Math.round(compressed.compressedBytes / 1024));
      setLastCompressInfo(
        `Document image compressed (${origKb} KB → ${newKb} KB) & pre-uploading to Drive in background — you can submit immediately.`
      );

      const side = slot.endsWith('front') ? 'front' : 'back';
      if (slot.startsWith('primary')) {
        if (side === 'front') {
          setDraftFrontFile(compressed.file);
          setDraftFrontUrl(compressed.dataUrl);
          setDraftFrontFileId('');
        } else {
          setDraftBackFile(compressed.file);
          setDraftBackUrl(compressed.dataUrl);
          setDraftBackFileId('');
        }
      } else {
        if (side === 'front') {
          setOptFrontFile(compressed.file);
          setOptFrontUrl(compressed.dataUrl);
          setOptFrontFileId('');
        } else {
          setOptBackFile(compressed.file);
          setOptBackUrl(compressed.dataUrl);
          setOptBackFileId('');
        }
      }
      showSuccess(`${side === 'front' ? 'Front' : 'Back'} photo attached (${newKb} KB) — uploading to Drive…`);

      startEagerDrivePhotoUpload({
        file: compressed.file,
        category: 'kyc_document',
        skipCompression: true,
        onUploaded: (res) => {
          if (slot.startsWith('primary')) {
            if (side === 'front') {
              setDraftFrontUrl(res.url);
              setDraftFrontFileId(res.driveFileId);
              setDraftFrontFile(null);
            } else {
              setDraftBackUrl(res.url);
              setDraftBackFileId(res.driveFileId);
              setDraftBackFile(null);
            }
          } else {
            if (side === 'front') {
              setOptFrontUrl(res.url);
              setOptFrontFileId(res.driveFileId);
              setOptFrontFile(null);
            } else {
              setOptBackUrl(res.url);
              setOptBackFileId(res.driveFileId);
              setOptBackFile(null);
            }
          }
          setLastCompressInfo(
            `${side === 'front' ? 'Front' : 'Back'} document uploaded to Drive ✓ (${newKb} KB) — ready for instant submit.`
          );
        },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process document photo.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSubmitPrimaryDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPermanentLocked || primaryDoc) return;
    setErrorMsg(null);

    let maskedNum = '';
    let lastFour = '';

    if (idType === 'aadhaar') {
      if (!aadhaarCheck.valid) {
        setErrorMsg(aadhaarCheck.error || 'Enter a valid 12-digit Aadhaar number.');
        return;
      }
      if (!isRenderablePreview(draftFrontUrl)) {
        setErrorMsg(
          'Please attach your Aadhaar Front photo (≤ 50 KB) before submitting. Back photo is optional.'
        );
        return;
      }
      maskedNum = aadhaarCheck.masked;
      lastFour = aadhaarCheck.lastFour;
    } else {
      if (!primaryOtherCheck.valid) {
        setErrorMsg(
          primaryOtherCheck.error || `Enter a valid ${getKycDocLabel(idType)} number.`
        );
        return;
      }
      maskedNum = primaryOtherCheck.masked;
      lastFour = primaryOtherCheck.lastFour;
    }

    if (idType === 'other' && primaryCustomLabel.trim().length < 2) {
      setErrorMsg('Please enter the document name (e.g., Ration Card, Electricity Bill, ITI Certificate).');
      return;
    }

    const cleanPrimaryCustom = idType === 'other' ? primaryCustomLabel.trim().slice(0, 80) : undefined;
    const primaryLabel = getKycDocLabel(idType, cleanPrimaryCustom);

    const newPrimary: KycDocumentItem = {
      id: `kyc_${idType}_${Date.now()}`,
      docType: idType,
      customLabel: cleanPrimaryCustom,
      docNumberMasked: maskedNum,
      idLastFour: lastFour,
      frontFileId: draftFrontFileId || undefined,
      frontUrl: draftFrontUrl || undefined,
      backFileId: draftBackFileId || undefined,
      backUrl: draftBackUrl || undefined,
      note: businessRegNote.trim() || undefined,
      isPrimary: true,
      lockState: 'temporary',
      addedAt: new Date().toISOString(),
    };

    const rawAadhaarDigits = idType === 'aadhaar' ? aadhaarCheck.digits12 : '';

    askConfirm({
      tone: 'confirm',
      title: `Lock & Submit ${primaryLabel} for KYC?`,
      description:
        'Your primary document will enter Temporary Lock for Admin review. You can still delete and replace it anytime before Admin approves. Once approved, it locks permanently.',
      details: [
        `Document: ${primaryLabel}`,
        `Number (Masked): ${maskedNum}`,
        'Lock Level: Temporary Lock (Deletable until Admin approval)',
      ],
      confirmLabel: 'Confirm & Lock Primary Doc',
      onConfirm: async () => {
        setBusyAction(true);
        try {
          const aadhaarHash =
            rawAadhaarDigits.length === 12
              ? await computeAadhaarIdentityHash(uid, rawAadhaarDigits)
              : undefined;
          await onSubmitVerification({
            idType,
            idLastFour: lastFour,
            aadhaarMasked: idType === 'aadhaar' ? maskedNum : undefined,
            aadhaarHash,
            aadhaarFrontFileId: newPrimary.frontFileId,
            aadhaarFrontUrl: newPrimary.frontUrl,
            aadhaarBackFileId: newPrimary.backFileId,
            aadhaarBackUrl: newPrimary.backUrl,
            draftFrontFile,
            draftBackFile,
            businessRegNote: businessRegNote.trim(),
            kycDocuments: [newPrimary],
          });
          setAadhaarInput('');
          setOtherIdNumber('');
          setDraftFrontFile(null);
          setDraftBackFile(null);
          clearFormDraft(uid, 'kyc_verification');
          showSuccess(
            `${getKycDocLabel(idType)} is now Temporarily Locked & sent to Admin Queue. You can now add optional extra documents below.`
          );
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to submit KYC document.');
        } finally {
          setBusyAction(false);
        }
      },
    });
  };

  const handleDeletePrimaryDoc = () => {
    if (!primaryDoc || isPermanentLocked) return;
    askConfirm({
      tone: 'destructive',
      title: `Delete Temporarily Locked ${getKycDocLabel(primaryDoc.docType)}?`,
      description:
        'Because Admin has not approved your KYC yet, you can delete this primary document and upload a different one. Any optional documents attached below will remain or can also be deleted.',
      details: [
        `Removing: ${getKycDocLabel(primaryDoc.docType)} (${primaryDoc.docNumberMasked})`,
        'Status will reset so you can submit a fresh primary document.',
      ],
      confirmLabel: 'Yes, Delete Document',
      onConfirm: async () => {
        setBusyAction(true);
        try {
          const remaining = kycDocs.filter((d) => d.id !== primaryDoc.id);
          if (remaining.length > 0 && onSaveKycDocuments) {
            const promoted = remaining.map((d, idx) => ({ ...d, isPrimary: idx === 0 }));
            if (primaryDoc.docType === 'aadhaar') {
              await onDeleteAadhaarData('all');
            }
            await onSaveKycDocuments(promoted, { markPending: true });
          } else {
            if (onSaveKycDocuments) {
              await onSaveKycDocuments([], { markPending: false });
            }
            await onDeleteAadhaarData('all');
          }
          setDraftFrontUrl('');
          setDraftFrontFileId('');
          setDraftFrontFile(null);
          setDraftBackUrl('');
          setDraftBackFileId('');
          setDraftBackFile(null);
          setAadhaarInput('');
          setOtherIdNumber('');
          setShowAddOptional(false);
          showSuccess(
            remaining.length > 0
              ? 'Primary KYC document removed and next supporting document promoted to primary.'
              : 'Temporarily locked KYC document deleted. You can submit a new primary document.'
          );
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to delete KYC document.');
        } finally {
          setBusyAction(false);
        }
      },
    });
  };

  const handleAddOptionalDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!primaryDoc) return;
    setErrorMsg(null);

    if (kycDocs.length >= MAX_TOTAL_KYC_DOCS) {
      setErrorMsg(`You can store up to ${MAX_TOTAL_KYC_DOCS} KYC documents in your vault.`);
      return;
    }

    if (effectiveOptDocType !== 'other' && usedDocTypes.has(effectiveOptDocType)) {
      setErrorMsg(
        `${getKycDocLabel(effectiveOptDocType)} is already submitted. Duplicate document types are not allowed.`
      );
      return;
    }

    const cleanCustomLabel =
      effectiveOptDocType === 'other' ? optCustomLabel.trim().slice(0, 80) : undefined;
    if (effectiveOptDocType === 'other' && (!cleanCustomLabel || cleanCustomLabel.length < 2)) {
      setErrorMsg(
        'Please enter the document name (e.g., Ration Card, Electricity Bill, ITI Certificate).'
      );
      return;
    }
    if (
      effectiveOptDocType === 'other' &&
      cleanCustomLabel &&
      kycDocs.some(
        (d) =>
          d.docType === 'other' &&
          String(d.customLabel || '').trim().toLowerCase() === cleanCustomLabel.toLowerCase()
      )
    ) {
      setErrorMsg(`"${cleanCustomLabel}" is already added. Enter a different document name.`);
      return;
    }

    const docLabel = getKycDocLabel(effectiveOptDocType, cleanCustomLabel);
    if (!optDocCheck.valid) {
      setErrorMsg(optDocCheck.error || `Enter a valid ${docLabel} number.`);
      return;
    }
    const maskedNum = optDocCheck.masked;
    const lastFour = optDocCheck.lastFour;

    const nowIso = new Date().toISOString();
    const newOptional: KycDocumentItem = {
      id: `kyc_opt_${effectiveOptDocType}_${Date.now()}`,
      docType: effectiveOptDocType,
      customLabel: cleanCustomLabel,
      docNumberMasked: maskedNum,
      idLastFour: lastFour,
      frontFileId: optFrontFileId || undefined,
      frontUrl: optFrontUrl || undefined,
      backFileId: optBackFileId || undefined,
      backUrl: optBackUrl || undefined,
      note: optNote.trim() || undefined,
      isPrimary: false,
      lockState: 'temporary',
      reviewPending: true,
      addedAt: nowIso,
      submittedAt: nowIso,
    };

    const rawOptAadhaarDigits =
      effectiveOptDocType === 'aadhaar' ? optAadhaarCheck.digits12 : '';

    askConfirm({
      tone: 'confirm',
      title: `Add Additional Document: ${docLabel}?`,
      description: isPermanentLocked
        ? 'Your verified primary document stays locked & verified. This new supporting document will be sent to Admin as Pending for review.'
        : 'This additional proof strengthens your verification trust score. It will be temporarily locked (deletable until Admin approves).',
      details: [
        `Document: ${docLabel}`,
        `Number (Masked): ${maskedNum}`,
        ...(optFrontUrl ? ['Front Photo: Attached'] : []),
        ...(optBackUrl ? ['Back Photo: Attached'] : []),
      ],
      confirmLabel: 'Confirm & Add Document',
      onConfirm: async () => {
        setBusyAction(true);
        try {
          const aadhaarHash =
            rawOptAadhaarDigits.length === 12
              ? await computeAadhaarIdentityHash(uid, rawOptAadhaarDigits)
              : undefined;
          const nextDocs = [...kycDocs, newOptional];
          if (onSaveKycDocuments) {
            await onSaveKycDocuments(nextDocs, {
              businessRegNote: businessRegNote.trim(),
              markPending: !isPermanentLocked,
              aadhaarHash,
              optFrontFile,
              optBackFile,
              targetDocId: newOptional.id,
            });
          } else {
            await onSubmitVerification({
              idType: primaryDoc.docType,
              idLastFour: primaryDoc.idLastFour,
              aadhaarMasked:
                primaryDoc.docType === 'aadhaar' ? primaryDoc.docNumberMasked : undefined,
              aadhaarHash,
              aadhaarFrontFileId: primaryDoc.frontFileId,
              aadhaarFrontUrl: primaryDoc.frontUrl,
              aadhaarBackFileId: primaryDoc.backFileId,
              aadhaarBackUrl: primaryDoc.backUrl,
              businessRegNote: businessRegNote.trim(),
              kycDocuments: nextDocs,
            });
          }
          setOptNumber('');
          setOptCustomLabel('');
          setOptNote('');
          setOptFrontUrl('');
          setOptFrontFileId('');
          setOptFrontFile(null);
          setOptBackUrl('');
          setOptBackFileId('');
          setOptBackFile(null);
          setShowAddOptional(false);
          showSuccess(`${docLabel} added and sent for Admin review.`);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to save additional document.');
        } finally {
          setBusyAction(false);
        }
      },
    });
  };

  const handleDeleteOptionalDoc = (doc: KycDocumentItem) => {
    if (doc.lockState === 'permanent') return;
    const docLabel = getKycDocLabel(doc.docType, doc.customLabel);
    askConfirm({
      tone: 'destructive',
      title: `Delete ${docLabel}?`,
      description:
        'This removes the unapproved additional document from your KYC vault. Your primary document stays safe.',
      details: [`Document: ${docLabel} (${doc.docNumberMasked})`],
      confirmLabel: 'Delete Document',
      onConfirm: async () => {
        setBusyAction(true);
        try {
          const nextDocs = kycDocs.filter((d) => d.id !== doc.id);
          if (onSaveKycDocuments) {
            await onSaveKycDocuments(nextDocs, {
              businessRegNote: businessRegNote.trim(),
              markPending: !isPermanentLocked && nextDocs.length > 0,
            });
          }
          showSuccess(`Removed ${docLabel}.`);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to remove additional document.');
        } finally {
          setBusyAction(false);
        }
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="glass-3d-card rounded-2xl density-pad space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-slate-100">
            <FileCheck2 className="w-5 h-5 brand-text" />
            Identity &amp; Shop KYC Verification
          </div>
          <span
            className={`text-xs font-semibold inline-flex items-center gap-1 capitalize ${
              isPermanentLocked
                ? 'text-emerald-700 dark:text-emerald-400'
                : primaryDoc
                ? 'text-amber-700 dark:text-amber-400'
                : privateUser.verificationStatus === 'rejected'
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-500'
            }`}
          >
            {(isPermanentLocked || primaryDoc) && <Lock className="w-3.5 h-3.5" />}
            {isPermanentLocked
              ? 'Permanently Locked · Verified'
              : primaryDoc
              ? 'Temporarily Locked · Pending Admin'
              : privateUser.verificationStatus}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>
            <strong className="text-slate-800 dark:text-slate-100">PAN &amp; Identity Vault Only:</strong> PAN, Aadhaar, and trade documents are stored strictly here for KYC approval — completely separate from your Wallet &amp; Escrow balance.
          </span>
        </div>

        <KycDocStatusStrip
          compact
          privateUser={privateUser}
          activeDocType={
            inspectedDoc?.doc.docType ||
            (!primaryDoc ? idType : showAddOptional ? effectiveOptDocType : null)
          }
          onSelectDoc={(dt, st, d) => handleSelectStripDoc(dt, st, d)}
        />

        {toast && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {lastCompressInfo && !isPermanentLocked && (
          <div className="text-[11px] font-mono text-blue-700 dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50 rounded-xl px-3 py-2">
            {lastCompressInfo}
          </div>
        )}

        {privateUser.verificationStatus === 'rejected' && privateUser.verificationNote && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Admin feedback: {privateUser.verificationNote}</span>
          </div>
        )}

        {/* ==================== CASE A: PRIMARY DOCUMENT EXISTS (TEMPORARY OR PERMANENT LOCK) ==================== */}
        {primaryDoc ? (
          <div className="space-y-4">
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                isPermanentLocked
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/25'
                  : 'border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/25'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div
                    className={`font-display text-sm font-bold flex items-center gap-1.5 ${
                      isPermanentLocked
                        ? 'text-emerald-900 dark:text-emerald-200'
                        : 'text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    {isPermanentLocked ? (
                      <BadgeCheck className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Lock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    )}
                    Primary KYC Document · {getKycDocLabel(primaryDoc.docType)}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isPermanentLocked
                      ? 'Verified by Platform Admin and permanently locked. Editing and deletion are disabled for identity security.'
                      : 'Temporarily locked while awaiting Admin approval. Direct edits are locked, but you may delete and resubmit this document until Admin approves.'}
                  </p>
                </div>

                {!isPermanentLocked && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleDeletePrimaryDoc}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete &amp; Replace
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono text-slate-800 dark:text-slate-200 pt-1 border-t border-black/5 dark:border-white/10">
                <span className="font-bold">ID: {primaryDoc.docNumberMasked}</span>
                <span>Type: {getKycDocLabel(primaryDoc.docType)}</span>
                <span>
                  Lock: {isPermanentLocked ? 'Permanent (Admin Verified)' : 'Temporary (Pending Approval)'}
                </span>
              </div>

              {isAdmin &&
              (isRenderablePreview(primaryDoc.frontUrl) ||
                isRenderablePreview(primaryDoc.backUrl)) ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {[
                    { label: 'Front Side', url: primaryDoc.frontUrl },
                    { label: 'Back Side', url: primaryDoc.backUrl },
                  ]
                    .filter((s) => isRenderablePreview(s.url))
                    .map((item) => (
                      <div
                        key={item.label}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                      >
                        <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          <span>{item.label}</span>
                          <Lock className="w-3 h-3 opacity-75" />
                        </div>
                        <img loading="lazy" decoding="async"
                          src={item.url}
                          alt={item.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-32 object-cover bg-slate-100 dark:bg-slate-800"
                         
                        />
                      </div>
                    ))}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 px-3.5 py-3 flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      KYC Document Images Protected · Admin-Only Access
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      Your uploaded ID photos are sealed in the private Admin verification vault. For privacy, only Platform Admin can view submitted KYC images — you can track approval status here.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* ==================== ADDITIONAL / EXTRA DOCUMENTS (ALWAYS AVAILABLE UP TO 10) ==================== */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 brand-text" />
                    Additional Documents ({optionalDocs.length}/{MAX_TOTAL_KYC_DOCS - 1})
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Add PAN, Voter ID, Driving License, GST, Trade License, Udyam, Passport, Bank Doc, or any other custom document alongside your primary ID.
                  </p>
                </div>

                {canAddMoreDocs && (
                  <button
                    type="button"
                    data-testid="kyc-add-extra-doc-btn"
                    onClick={() => setShowAddOptional((v) => !v)}
                    className="btn-3d-surface min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 brand-text" />
                    {showAddOptional ? 'Cancel' : 'Add Document'}
                  </button>
                )}
              </div>

              {/* Submitted Additional Docs List */}
              {optionalDocs.length > 0 && (
                <div className="space-y-2">
                  {optionalDocs.map((doc) => {
                    const docLabel = getKycDocLabel(doc.docType, doc.customLabel);
                    const isDocApproved = doc.lockState === 'permanent';
                    return (
                      <div
                        key={doc.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                            {isDocApproved ? (
                              <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            )}
                            <span>{docLabel}</span>
                            <span className="font-mono font-normal text-slate-500">
                              · {doc.docNumberMasked}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {isDocApproved
                              ? 'Permanently Locked · Verified'
                              : 'Pending Admin Review · Editable/Deletable'}
                            {doc.note ? ` · ${doc.note}` : ''}
                          </div>
                        </div>
                        {!isDocApproved && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleDeleteOptionalDoc(doc)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900/70 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1 shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Already-used types indicator */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                <span className="font-semibold">Added ({kycDocs.length}/{MAX_TOTAL_KYC_DOCS}):</span>
                {kycDocs.map((d) => (
                  <span key={d.id} className="font-mono text-slate-700 dark:text-slate-300">
                    ✓ {getKycDocLabel(d.docType, d.customLabel)}
                  </span>
                ))}
              </div>

              {/* Add Additional Document Form */}
              {showAddOptional && canAddMoreDocs && (
                <form
                  ref={optionalFormRef}
                  onSubmit={handleAddOptionalDoc}
                  data-dock-label="Additional KYC"
                  className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Select Document Type *
                      </label>
                      <select
                        value={effectiveOptDocType}
                        onChange={(e) => {
                          setOptDocType(e.target.value as Exclude<IdDocType, 'none'>);
                          setOptCustomLabel('');
                          setOptNumber('');
                          setErrorMsg(null);
                        }}
                        className="w-full min-h-[42px] px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {KYC_DOC_OPTIONS.map((opt) => {
                          const alreadyUsed = opt.key !== 'other' && usedDocTypes.has(opt.key);
                          return (
                            <option key={opt.key} value={opt.key} disabled={alreadyUsed}>
                              {opt.label.split(' (')[0]}
                              {opt.key === 'other'
                                ? ' — Custom Name'
                                : alreadyUsed
                                ? ' (Already Added)'
                                : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {effectiveOptDocType === 'other' ? (
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Document Name *
                        </label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={80}
                          value={optCustomLabel}
                          onChange={(e) => setOptCustomLabel(e.target.value)}
                          placeholder="e.g., Ration Card, Electricity Bill, ITI Certificate"
                          className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                            {effectiveOptDocType === 'aadhaar'
                              ? '12-Digit Aadhaar Number *'
                              : `${getKycDocLabel(effectiveOptDocType)} Number *`}
                          </label>
                          <span
                            className={`text-[11px] font-mono tabular-nums font-semibold shrink-0 ${
                              optDocCheck.valid
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400'
                            }`}
                          >
                            {optDocCheck.targetLength
                              ? `${optDocCheck.enteredLength}/${optDocCheck.targetLength}`
                              : optDocMeta.targetLengthLabel}
                          </span>
                        </div>
                        <input
                          type="text"
                          required
                          inputMode={optDocMeta.inputMode}
                          autoCapitalize="characters"
                          maxLength={optDocMeta.maxLength}
                          value={optNumber}
                          onChange={(e) => {
                            setOptNumber(
                              formatKycDocumentInput(effectiveOptDocType, e.target.value)
                            );
                            setErrorMsg(null);
                          }}
                          placeholder={optDocMeta.placeholder}
                          className={`w-full min-h-[42px] px-3 py-2 text-xs font-mono tracking-wider tabular-nums rounded-xl border bg-white dark:bg-slate-950 ${
                            optNumber.length > 0 && !optDocCheck.valid
                              ? 'border-red-400 dark:border-red-700'
                              : optDocCheck.valid
                              ? 'border-emerald-400 dark:border-emerald-700'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        />
                        {optNumber.length > 0 && !optDocCheck.valid ? (
                          <p className="text-[11px] text-red-600 dark:text-red-400 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            <span>{optDocCheck.error}</span>
                          </p>
                        ) : optDocCheck.valid ? (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>
                              Valid {getKycDocLabel(effectiveOptDocType)} · Masked as{' '}
                              <span className="font-mono font-bold">{optDocCheck.masked}</span>
                            </span>
                          </p>
                        ) : (
                          <p className="text-[10px] text-slate-400 mt-1">{optDocMeta.helperHint}</p>
                        )}
                      </div>
                    )}
                  </div>

                  {effectiveOptDocType === 'other' && (
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                          Document / Certificate Number *
                        </label>
                        <span
                          className={`text-[11px] font-mono tabular-nums font-semibold ${
                            optDocCheck.valid
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {optDocCheck.enteredLength > 0
                            ? `${optDocCheck.enteredLength} chars`
                            : optDocMeta.targetLengthLabel}
                        </span>
                      </div>
                      <input
                        type="text"
                        required
                        autoCapitalize="characters"
                        maxLength={optDocMeta.maxLength}
                        value={optNumber}
                        onChange={(e) => {
                          setOptNumber(formatKycDocumentInput('other', e.target.value));
                          setErrorMsg(null);
                        }}
                        placeholder={optDocMeta.placeholder}
                        className={`w-full min-h-[42px] px-3 py-2 text-xs font-mono tracking-wider rounded-xl border bg-white dark:bg-slate-950 ${
                          optNumber.length > 0 && !optDocCheck.valid
                            ? 'border-red-400 dark:border-red-700'
                            : optDocCheck.valid
                            ? 'border-emerald-400 dark:border-emerald-700'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      />
                      {optNumber.length > 0 && !optDocCheck.valid ? (
                        <p className="text-[11px] text-red-600 dark:text-red-400 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>{optDocCheck.error}</span>
                        </p>
                      ) : optDocCheck.valid ? (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span>
                            Valid number · Masked as{' '}
                            <span className="font-mono font-bold">{optDocCheck.masked}</span>
                          </span>
                        </p>
                      ) : (
                        <p className="text-[10px] text-slate-400 mt-1">{optDocMeta.helperHint}</p>
                      )}
                    </div>
                  )}

                  {/* Optional Front/Back upload */}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={optFrontInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) void handlePhotoUpload('opt_front', f);
                      }}
                    />
                    <input
                      ref={optBackInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) void handlePhotoUpload('opt_back', f);
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingSlot === 'opt_front'}
                      onClick={() => optFrontInputRef.current?.click()}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ImagePlus className="w-3.5 h-3.5 brand-text" />
                      {optFrontUrl ? 'Front Ready ✓' : 'Attach Front Photo (Optional)'}
                    </button>
                    <button
                      type="button"
                      disabled={uploadingSlot === 'opt_back'}
                      onClick={() => optBackInputRef.current?.click()}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ImagePlus className="w-3.5 h-3.5 brand-text" />
                      {optBackUrl ? 'Back Ready ✓' : 'Attach Back Photo (Optional)'}
                    </button>
                  </div>

                  <input
                    type="text"
                    maxLength={120}
                    value={optNote}
                    onChange={(e) => setOptNote(e.target.value)}
                    placeholder="Optional note (e.g., Shop GST / Issuing authority / expiry year)"
                    className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />

                  <button
                    type="submit"
                    disabled={busyAction || Boolean(uploadingSlot)}
                    className="brand-btn min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {busyAction
                      ? 'Saving...'
                      : `Add ${getKycDocLabel(effectiveOptDocType, optCustomLabel)}`}
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : (
          /* ==================== CASE B: NO PRIMARY DOCUMENT YET (SUBMIT 1 PRIMARY DOC) ==================== */
          <form
            ref={primaryFormRef}
            onSubmit={handleSubmitPrimaryDoc}
            data-dock-label="Primary KYC"
            className="space-y-4"
          >
            <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 p-3.5 text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
              <strong>Step 1 — Submit 1 Primary Document:</strong> Choose Aadhaar or any other valid ID below. Once saved, it enters{' '}
              <strong>Temporary Lock</strong> (deletable until Admin approves) and you can add up to {MAX_TOTAL_KYC_DOCS - 1} extra documents anytime.
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Primary Document Type (Choose 1) *
              </label>
              <select
                value={idType}
                onChange={(e) => {
                  setIdType(e.target.value as Exclude<IdDocType, 'none'>);
                  setPrimaryCustomLabel('');
                  setOtherIdNumber('');
                  setErrorMsg(null);
                }}
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {KYC_DOC_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {idType === 'other' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Document Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={primaryCustomLabel}
                  onChange={(e) => setPrimaryCustomLabel(e.target.value)}
                  placeholder="e.g., Ration Card, Electricity Bill, ITI Certificate"
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            )}

            {idType === 'aadhaar' ? (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    12-Digit Aadhaar Number *
                  </label>
                  <span
                    className={`text-[11px] font-mono tabular-nums font-semibold ${
                      aadhaarCheck.valid
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {aadhaarCheck.digits12.length}/12
                  </span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={14}
                  value={aadhaarInput}
                  onChange={(e) => {
                    setAadhaarInput(formatAadhaarInput(e.target.value));
                    setErrorMsg(null);
                  }}
                  placeholder="1234 5678 9012"
                  className={`w-full min-h-[44px] px-3 py-2 text-sm font-mono tracking-wider tabular-nums rounded-xl border bg-white dark:bg-slate-950 ${
                    aadhaarInput.length > 0 && !aadhaarCheck.valid
                      ? 'border-red-400 dark:border-red-700'
                      : aadhaarCheck.valid
                      ? 'border-emerald-400 dark:border-emerald-700'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                />
                {aadhaarInput.length > 0 && !aadhaarCheck.valid ? (
                  <p className="text-[11px] text-red-600 dark:text-red-400 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    {aadhaarCheck.error}
                  </p>
                ) : aadhaarCheck.valid ? (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    Valid Aadhaar · Masked as <span className="font-mono font-bold">{aadhaarCheck.masked}</span>
                  </p>
                ) : null}
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {getKycDocLabel(idType, primaryCustomLabel)} Number *
                  </label>
                  <span
                    className={`text-[11px] font-mono tabular-nums font-semibold ${
                      primaryOtherCheck.valid
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {primaryOtherCheck.targetLength
                      ? `${primaryOtherCheck.enteredLength}/${primaryOtherCheck.targetLength}`
                      : `${primaryOtherCheck.enteredLength} · ${primaryOtherMeta.targetLengthLabel}`}
                  </span>
                </div>
                <input
                  type="text"
                  required
                  inputMode={primaryOtherMeta.inputMode}
                  autoCapitalize="characters"
                  maxLength={primaryOtherMeta.maxLength}
                  value={otherIdNumber}
                  onChange={(e) => {
                    setOtherIdNumber(formatKycDocumentInput(idType, e.target.value));
                    setErrorMsg(null);
                  }}
                  placeholder={primaryOtherMeta.placeholder}
                  className={`w-full min-h-[44px] px-3 py-2 text-sm font-mono tracking-wider tabular-nums rounded-xl border bg-white dark:bg-slate-950 ${
                    otherIdNumber.length > 0 && !primaryOtherCheck.valid
                      ? 'border-red-400 dark:border-red-700'
                      : primaryOtherCheck.valid
                      ? 'border-emerald-400 dark:border-emerald-700'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                />
                {otherIdNumber.length > 0 && !primaryOtherCheck.valid ? (
                  <p className="text-[11px] text-red-600 dark:text-red-400 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{primaryOtherCheck.error}</span>
                  </p>
                ) : primaryOtherCheck.valid ? (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>
                      Valid {getKycDocLabel(idType, primaryCustomLabel)} · Masked as{' '}
                      <span className="font-mono font-bold">{primaryOtherCheck.masked}</span>
                    </span>
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400 mt-1">{primaryOtherMeta.helperHint}</p>
                )}
              </div>
            )}

            {/* Front & Back Document Photos */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {getKycDocLabel(idType)} Photos{' '}
                {idType === 'aadhaar'
                  ? '(Front Required · Back Optional · Auto ≤ 50 KB) *'
                  : '(Front & Back · Auto ≤ 50 KB) (Optional)'}
              </span>

              <input
                ref={frontInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handlePhotoUpload('primary_front', f);
                }}
              />
              <input
                ref={backInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handlePhotoUpload('primary_back', f);
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    slot: 'primary_front' as const,
                    title: idType === 'aadhaar' ? 'Front Side (Required *)' : 'Front Side',
                    url: draftFrontUrl,
                    ref: frontInputRef,
                    clear: () => {
                      setDraftFrontUrl('');
                      setDraftFrontFileId('');
                    },
                  },
                  {
                    slot: 'primary_back' as const,
                    title: 'Back Side (Optional)',
                    url: draftBackUrl,
                    ref: backInputRef,
                    clear: () => {
                      setDraftBackUrl('');
                      setDraftBackFileId('');
                    },
                  },
                ].map((item) => {
                  const hasImg = isRenderablePreview(item.url);
                  const isBusy = uploadingSlot === item.slot;
                  return (
                    <div
                      key={item.slot}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/50 overflow-hidden flex flex-col"
                    >
                      <div className="px-3 py-2 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        <span>{item.title}</span>
                        {hasImg && <span className="text-emerald-600 dark:text-emerald-400">Ready</span>}
                      </div>

                      {hasImg ? (
                        <img loading="lazy" decoding="async"
                          src={item.url}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-32 object-cover bg-slate-100 dark:bg-slate-800"
                         
                        />
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => item.ref.current?.click()}
                          className="h-32 flex flex-col items-center justify-center gap-1.5 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors px-3 text-center"
                        >
                          <ImagePlus className="w-6 h-6" />
                          <span className="text-xs font-semibold">
                            {isBusy ? 'Compressing ≤ 50 KB...' : `Upload ${item.title}`}
                          </span>
                        </button>
                      )}

                      {hasImg && (
                        <div className="p-2 flex items-center gap-2 border-t border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => item.ref.current?.click()}
                            className="flex-1 min-h-[32px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <Upload className="w-3 h-3" />
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={item.clear}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900/70 text-[11px] font-semibold text-red-600 dark:text-red-400 inline-flex items-center justify-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" />
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Shop / Trade Reference Note (Optional)
              </label>
              <textarea
                rows={2}
                maxLength={240}
                value={businessRegNote}
                onChange={(e) => setBusinessRegNote(e.target.value)}
                placeholder="Shop registration name, market landmark, or trade certification..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <button
              type="submit"
              disabled={busyAction || Boolean(uploadingSlot)}
              className="brand-btn w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold active:scale-[0.98] transition-transform disabled:opacity-50"
            >
              {busyAction
                ? 'Submitting...'
                : `Submit & Temporarily Lock ${getKycDocLabel(idType)}`}
            </button>
          </form>
        )}
      </div>

      {/* Private Server KYC File Backup Vault */}
      <div className="glass-3d-card rounded-2xl density-pad space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              Private Server KYC Vault (&ldquo;KYC_Private&rdquo;)
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Optional cloud backup files stored privately on your connected server.
            </p>
          </div>

          <input
            ref={kycFileInputRef}
            type="file"
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) setStagedVaultFile(file);
            }}
          />

          {!isPermanentLocked &&
            (appsScriptConnected ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => kycFileInputRef.current?.click()}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  <ImagePlus className="w-3.5 h-3.5 brand-text" />
                  {stagedVaultFile ? 'Change File' : 'Select Backup File'}
                </button>
                {stagedVaultFile && (
                  <button
                    type="button"
                    onClick={() => {
                      const fileToUpload = stagedVaultFile;
                      setStagedVaultFile(null);
                      onRequestUploadKycDoc(fileToUpload);
                    }}
                    className="brand-btn min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload to Vault
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAppsScriptSetup}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Connect Server
              </button>
            ))}
        </div>

        {stagedVaultFile && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <span className="truncate">
              Staged: <strong>{stagedVaultFile.name}</strong> ({Math.max(1, Math.round(stagedVaultFile.size / 1024))} KB) — click &ldquo;Upload to Vault&rdquo; to save.
            </span>
            <button
              type="button"
              onClick={() => setStagedVaultFile(null)}
              className="text-red-600 dark:text-red-400 font-semibold shrink-0"
            >
              Discard
            </button>
          </div>
        )}

        {isAdmin && kycFiles.length > 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            {kycFiles.map((file) => (
              <div
                key={file.id}
                className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs bg-slate-50/50 dark:bg-slate-950/40"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {file.name}
                  </span>
                  {file.size && (
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {Math.max(1, Math.round(Number(file.size) / 1024))} KB
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  Saved on Server
                </span>
              </div>
            ))}
          </div>
        ) : !isAdmin ? (
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              Uploaded KYC vault files are sealed immediately after upload and can only be opened by Platform Admin.
            </span>
          </div>
        ) : null}
      </div>

      {/* Submitted KYC Document Details Viewer Modal (opened by tapping Verified / Pending / Rejected icon) */}
      {inspectedDoc && (
        <OverlayPortal>
          <div
            onClick={() => setInspectedDoc(null)}
            className={`fixed inset-0 ${OVERLAY_Z.modal} bg-slate-950/70 backdrop-blur-xs p-4 flex items-center justify-center`}
            role="dialog"
            aria-modal="true"
            aria-label="Submitted KYC Document Details"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            >
              <div
                className={`px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 ${
                  inspectedDoc.status === 'verified'
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                    : inspectedDoc.status === 'rejected'
                    ? 'bg-rose-50/70 dark:bg-rose-950/30'
                    : 'bg-amber-50/70 dark:bg-amber-950/30'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {inspectedDoc.status === 'verified' ? (
                    <BadgeCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : inspectedDoc.status === 'rejected' ? (
                    <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                  ) : (
                    <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {getKycDocLabel(inspectedDoc.doc.docType, inspectedDoc.doc.customLabel)}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {inspectedDoc.status === 'verified'
                        ? 'Approved & Verified by Admin'
                        : inspectedDoc.status === 'rejected'
                        ? 'Rejected — Needs Resubmission'
                        : 'Submitted · Pending Admin Review'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedDoc(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 shrink-0"
                  aria-label="Close document details"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Document Number</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {inspectedDoc.doc.docNumberMasked}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Submission Role</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {inspectedDoc.doc.isPrimary ? 'Primary Identity Proof' : 'Supporting Optional Proof'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Submitted On</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {inspectedDoc.doc.addedAt
                        ? new Date(inspectedDoc.doc.addedAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : 'Saved'}
                    </span>
                  </div>
                  {inspectedDoc.doc.note && (
                    <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                      Note: <span className="font-medium">{inspectedDoc.doc.note}</span>
                    </div>
                  )}
                </div>

                {privateUser.verificationStatus === 'rejected' && privateUser.verificationNote && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-700 dark:text-rose-300">
                    Admin Feedback: {privateUser.verificationNote}
                  </div>
                )}

                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    {inspectedDoc.doc.frontFileId || inspectedDoc.doc.frontUrl
                      ? 'Document scan is safely encrypted & attached in the Admin Verification Vault.'
                      : 'Document number recorded for verification (no image attachment uploaded).'}
                  </span>
                </div>
              </div>

              <div className="px-5 pb-5 flex items-center gap-2.5">
                {inspectedDoc.doc.lockState !== 'permanent' && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => {
                      const docToRemove = inspectedDoc.doc;
                      setInspectedDoc(null);
                      if (docToRemove.isPrimary || primaryDoc?.id === docToRemove.id) {
                        handleDeletePrimaryDoc();
                      } else {
                        handleDeleteOptionalDoc(docToRemove);
                      }
                    }}
                    className="flex-1 min-h-[40px] px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/70 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete &amp; Replace
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setInspectedDoc(null)}
                  className="flex-1 min-h-[40px] px-4 py-2 rounded-xl brand-btn text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}
    </div>
  );
};

interface SocialLinksPanelProps {
  uid: string | null;
  publicProfile: PublicProfile | null;
  onRequireAuth: () => void;
  onSaveSocials: (pub: {
    socialWhatsApp: string;
    socialLinkedIn: string;
    socialInstagram: string;
  }) => Promise<void>;
}

export const SocialLinksPanel: React.FC<SocialLinksPanelProps> = ({
  uid,
  publicProfile,
  onRequireAuth,
  onSaveSocials,
}) => {
  const [wa, setWa] = useState(publicProfile?.socialWhatsApp || '');
  const [li, setLi] = useState(publicProfile?.socialLinkedIn || '');
  const [ig, setIg] = useState(publicProfile?.socialInstagram || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [socialError, setSocialError] = useState<string | null>(null);
  const lastSocialUidRef = useRef<string | null>(null);
  const baselineSocialJsonRef = useRef<string>('');

  const currentSocialJson = JSON.stringify({ wa, li, ig });
  const socialDirty = Boolean(
    lastSocialUidRef.current &&
      baselineSocialJsonRef.current &&
      currentSocialJson !== baselineSocialJsonRef.current
  );

  useFormShieldLock('social_links', Boolean(uid && (socialDirty || saving)));

  useEffect(() => {
    if (!uid || !publicProfile) return;
    const baseline: SocialLinksDraft = {
      wa: publicProfile.socialWhatsApp || '',
      li: publicProfile.socialLinkedIn || '',
      ig: publicProfile.socialInstagram || '',
    };
    const baselineJson = JSON.stringify(baseline);
    if (lastSocialUidRef.current !== uid) {
      lastSocialUidRef.current = uid;
      baselineSocialJsonRef.current = baselineJson;
      const savedDraft = loadFormDraft<SocialLinksDraft>(uid, 'social_links');
      if (savedDraft?.data) {
        setWa(savedDraft.data.wa ?? baseline.wa);
        setLi(savedDraft.data.li ?? baseline.li);
        setIg(savedDraft.data.ig ?? baseline.ig);
      } else {
        setWa(baseline.wa);
        setLi(baseline.li);
        setIg(baseline.ig);
      }
      return;
    }
    if (!socialDirty) {
      baselineSocialJsonRef.current = baselineJson;
      setWa(baseline.wa);
      setLi(baseline.li);
      setIg(baseline.ig);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, publicProfile]);

  useEffect(() => {
    if (!uid || !socialDirty || saving) return;
    const timer = window.setTimeout(() => {
      saveFormDraft<SocialLinksDraft>(uid, 'social_links', { wa, li, ig });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [uid, socialDirty, saving, wa, li, ig]);

  const inviteText = `Join me on Work Workers (Betul, MP) to find trusted local work or hire verified workers nearby! ${
    typeof window !== 'undefined' ? window.location.origin : ''
  }`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteText);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Work Workers — Betul Local Jobs & Skilled Workers',
          text: inviteText,
          url: window.location.origin,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    void handleCopyInvite();
  };

  if (!uid || !publicProfile) {
    return (
      <AuthGateCard
        title="Social Links & Referrals"
        description="Continue with Google to link your WhatsApp, LinkedIn, or Instagram handles so local shops and workers can connect easily."
        onRequireAuth={onRequireAuth}
      />
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSocialError(null);
    try {
      const nextPayload = {
        socialWhatsApp: wa.trim(),
        socialLinkedIn: li.trim(),
        socialInstagram: ig.trim(),
      };
      await onSaveSocials(nextPayload);
      clearFormDraft(uid, 'social_links');
      baselineSocialJsonRef.current = JSON.stringify({
        wa: nextPayload.socialWhatsApp,
        li: nextPayload.socialLinkedIn,
        ig: nextPayload.socialInstagram,
      });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2400);
    } catch (err) {
      setSocialError(err instanceof Error ? err.message : 'Unable to save social handles.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        data-dock-label="Social Links"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-4"
      >
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
          Public Networking Handles
        </h3>

        {socialError && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {socialError}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              WhatsApp Business / Contact
            </label>
            <input
              type="text"
              maxLength={80}
              value={wa}
              onChange={(e) => setWa(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              LinkedIn Profile URL or Handle
            </label>
            <input
              type="text"
              maxLength={160}
              value={li}
              onChange={(e) => setLi(e.target.value)}
              placeholder="linkedin.com/in/yourname"
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Instagram Handle
            </label>
            <input
              type="text"
              maxLength={80}
              value={ig}
              onChange={(e) => setIg(e.target.value)}
              placeholder="@yourshop"
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="brand-btn min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-semibold disabled:opacity-50"
        >
          {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Social Handles'}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad space-y-3">
        <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
          Invite Workers & Local Shops
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Share your Work Workers app link directly on WhatsApp or copy it to invite nearby workers and employers in Betul.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="brand-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share App
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(inviteText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            WhatsApp <ExternalLink className="w-3.5 h-3.5 opacity-60" />
          </a>
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedInvite ? 'Link Copied' : 'Copy Link'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface MyReviewsPanelProps {
  uid: string | null;
  reviews: Review[];
  onRequireAuth: () => void;
}

export const MyReviewsPanel: React.FC<MyReviewsPanelProps> = ({ uid, reviews, onRequireAuth }) => {
  if (!uid) {
    return (
      <AuthGateCard
        title="My Ratings & Reviews"
        description="Continue with Google to view verified ratings and feedback received from employers and workers."
        onRequireAuth={onRequireAuth}
      />
    );
  }

  const myReviews = reviews.filter((r) => r.targetUid === uid);
  const avg =
    myReviews.length > 0
      ? (myReviews.reduce((acc, r) => acc + r.rating, 0) / myReviews.length).toFixed(1)
      : '0.0';

  const counts = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: myReviews.filter((r) => r.rating === star).length,
  }));

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad grid grid-cols-1 sm:grid-cols-3 gap-5 items-center">
        <div className="text-center sm:text-left">
          <div className="font-mono text-4xl font-bold text-slate-900 dark:text-white tabular-nums">
            {avg}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Based on {myReviews.length} verified review{myReviews.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="sm:col-span-2 space-y-1.5">
          {counts.map(({ star, count }) => {
            const pct = myReviews.length > 0 ? Math.round((count / myReviews.length) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-2.5 text-xs">
                <span className="w-8 font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                  {star} ★
                </span>
                <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 text-right font-mono text-slate-500 tabular-nums">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 density-pad">
        {myReviews.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">
            No ratings yet. Complete shifts or hire workers on Work Workers to build your verified rating score.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {myReviews.map((rev) => (
              <div key={rev.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {rev.reviewerName}
                    </div>
                    <div className="text-xs text-slate-500">{rev.jobTitle}</div>
                  </div>
                  <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400">
                    {rev.rating}.0 ★
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {rev.comment}
                </p>
                {rev.tags.length > 0 && (
                  <div className="text-[11px] text-slate-400">{rev.tags.join(' · ')}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
