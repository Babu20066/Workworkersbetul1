import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Check,
  Clock,
  Eye,
  GraduationCap,
  ImagePlus,
  IndianRupee,
  Loader2,
  Lock,
  MapPin,
  Minus,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Truck,
  Users,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ContactVisibility,
  DriveStoredFile,
  Job,
  JobCategory,
  JobDraft,
  JobWorkPhoto,
  PayUnit,
  PublicProfile,
  WageRange,
} from '../types';
import { getDriveImageSrc } from '../services/appsScriptBackend';
import {
  buildWageRange,
  DEFAULT_CENTER,
  formatINR,
  generateSafeId,
  type Coordinates,
} from '../utils/geo';
import { compressImageToMaxKb, MAX_COMPRESSED_IMAGE_BYTES } from '../utils/mediaAndAudio';
import {
  startEagerDrivePhotoUpload,
  type EagerUploadStatus,
} from '../utils/eagerPhotoUpload';
import { JOB_QUALIFICATION_PRESETS } from '../utils/commerceAndProfile';
import {
  clearFormDraft,
  loadFormDraft,
  saveFormDraft,
  useFormShieldLock,
} from '../utils/formShield';
import {
  applyAiDescriptionDraft,
  applyAiSuggestedTitle,
  createInitialJobFormTextAssistState,
  markUserEditedDescription,
  markUserEditedTitle,
  shouldAutoFillDescription,
  type JobFormTextAssistState,
} from '../utils/jobFormAssist';
import { LocationPicker } from './LocationPicker';
import { OverlayPortal, OVERLAY_Z } from './OverlayPortal';

type PostJobStep = 1 | 2 | 3 | 4;

interface CategoryOptionMeta {
  id: JobCategory;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
  activeCard: string;
  iconSolid: string;
  iconSubtle: string;
  text: string;
}

const JOB_CATEGORY_OPTIONS: CategoryOptionMeta[] = [
  {
    id: 'shops',
    label: 'Shops & Retail',
    shortDesc: 'Sales, counter, billing',
    icon: Store,
    activeCard:
      'border-emerald-400 dark:border-emerald-600 bg-emerald-50/90 dark:bg-emerald-950/45 ring-1 ring-emerald-500/25',
    iconSolid: 'bg-emerald-600 text-white',
    iconSubtle: 'bg-emerald-100/90 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
    text: 'text-emerald-800 dark:text-emerald-300',
  },
  {
    id: 'trades',
    label: 'Skilled Trades',
    shortDesc: 'Electrician, plumber, AC',
    icon: Wrench,
    activeCard:
      'border-amber-400 dark:border-amber-600 bg-amber-50/90 dark:bg-amber-950/45 ring-1 ring-amber-500/25',
    iconSolid: 'bg-amber-600 text-white',
    iconSubtle: 'bg-amber-100/90 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
    text: 'text-amber-800 dark:text-amber-300',
  },
  {
    id: 'delivery',
    label: 'Delivery',
    shortDesc: 'Rider, pickup, logistics',
    icon: Truck,
    activeCard:
      'border-blue-400 dark:border-blue-600 bg-blue-50/90 dark:bg-blue-950/45 ring-1 ring-blue-500/25',
    iconSolid: 'bg-blue-600 text-white',
    iconSubtle: 'bg-blue-100/90 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300',
    text: 'text-blue-800 dark:text-blue-300',
  },
  {
    id: 'cleaning',
    label: 'Cleaning & Care',
    shortDesc: 'Housekeeping, helper',
    icon: Sparkles,
    activeCard:
      'border-teal-400 dark:border-teal-600 bg-teal-50/90 dark:bg-teal-950/45 ring-1 ring-teal-500/25',
    iconSolid: 'bg-teal-600 text-white',
    iconSubtle: 'bg-teal-100/90 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300',
    text: 'text-teal-800 dark:text-teal-300',
  },
  {
    id: 'office',
    label: 'Office & Staff',
    shortDesc: 'Admin, computer, ops',
    icon: Building2,
    activeCard:
      'border-indigo-400 dark:border-indigo-600 bg-indigo-50/90 dark:bg-indigo-950/45 ring-1 ring-indigo-500/25',
    iconSolid: 'bg-indigo-600 text-white',
    iconSubtle: 'bg-indigo-100/90 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300',
    text: 'text-indigo-800 dark:text-indigo-300',
  },
  {
    id: 'other',
    label: 'Other / Custom',
    shortDesc: 'Type your own work type',
    icon: Tag,
    activeCard:
      'border-rose-400 dark:border-rose-600 bg-rose-50/90 dark:bg-rose-950/45 ring-1 ring-rose-500/25',
    iconSolid: 'bg-rose-600 text-white',
    iconSubtle: 'bg-rose-100/90 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300',
    text: 'text-rose-800 dark:text-rose-300',
  },
];

const CUSTOM_CATEGORY_SUGGESTIONS = [
  'Event & Catering',
  'Security Guard',
  'Farming & Dairy',
  'Driving & Transport',
  'Construction Site',
  'Tuition & Coaching',
];

const PAY_CYCLE_OPTIONS: Array<{ id: PayUnit; label: string; suffix: string }> = [
  { id: 'hourly', label: 'Hourly', suffix: '/hr' },
  { id: 'daily', label: 'Daily', suffix: '/day' },
  { id: 'monthly', label: 'Monthly', suffix: '/mo' },
  { id: 'fixed', label: 'Fixed', suffix: 'fixed' },
];

const SHIFT_PRESETS = [
  '9:00 AM - 6:00 PM',
  '10:00 AM - 7:00 PM',
  '8:00 AM - 2:00 PM',
  '2:00 PM - 9:00 PM',
  'Flexible / Full Day',
];

const STEP_META: Array<{
  step: PostJobStep;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { step: 1, label: 'Role & Details', shortLabel: 'Basics', icon: Briefcase },
  { step: 2, label: 'Wage & Shift', shortLabel: 'Pay', icon: IndianRupee },
  { step: 3, label: 'Location & Pin', shortLabel: 'Location', icon: MapPin },
  { step: 4, label: 'Media & Publish', shortLabel: 'Publish', icon: ShieldCheck },
];

interface PostJobSavedDraft {
  title: string;
  shopName: string;
  category: JobCategory;
  customCategory: string;
  description: string;
  minWage: number;
  maxWage: number;
  payUnit: PayUnit;
  workersNeeded: number;
  shiftTime: string;
  skillsText: string;
  requiredQualifications: string[];
  qualificationNote: string;
  location: {
    lat: number;
    lng: number;
    address: string;
    city: string;
    landmark: string;
  };
  contactVisibility: ContactVisibility;
  employerContactPhone: string;
  fundEscrowNow: boolean;
}

interface PostJobModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: PublicProfile | null;
  employerDefaultPhone?: string;
  availableBalance: number;
  enableJobFees?: boolean;
  isOnline: boolean;
  isDark: boolean;
  languageCode: string;
  initialCoords: Coordinates | null;
  initialDraft?: JobDraft | null;
  editingJob?: Job | null;
  editingRestrictedAfterRequest?: boolean;
  editingAcceptedCount?: number;
  onSubmitJob: (data: {
    title: string;
    shopName: string;
    category: JobCategory;
    customCategory?: string;
    description: string;
    payAmount: number;
    payUnit: PayUnit;
    wage_range: WageRange;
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
    contactVisibility: ContactVisibility;
    employerContactPhone: string;
    workPhotos: JobWorkPhoto[];
    fundEscrowNow: boolean;
    stagedFiles?: Record<string, File>;
  }) => Promise<void>;
  onUpdateJob?: (
    jobId: string,
    data: {
      title: string;
      shopName: string;
      category: JobCategory;
      customCategory?: string;
      description: string;
      payAmount: number;
      payUnit: PayUnit;
      wage_range: WageRange;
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
      contactVisibility: ContactVisibility;
      employerContactPhone: string;
      workPhotos: JobWorkPhoto[];
      stagedFiles?: Record<string, File>;
    }
  ) => Promise<void>;
  onOpenTopUp: () => void;
  onDraftSaved?: () => void;
  appsScriptConnected?: boolean;
  shopDrivePhotos?: DriveStoredFile[];
  onOpenAppsScriptSetup?: () => void;
  onUploadWorkPhotoToDrive?: (file: File) => Promise<DriveStoredFile | null>;
  mapId?: string;
  mapsApiKey?: string;
  hasMapsKey?: boolean;
}

export const PostJobModal: React.FC<PostJobModalProps> = ({
  isOpen,
  onClose,
  profile,
  employerDefaultPhone = '',
  availableBalance,
  enableJobFees = true,
  isOnline,
  isDark,
  languageCode,
  initialCoords,
  initialDraft,
  editingJob,
  editingRestrictedAfterRequest = false,
  editingAcceptedCount = 0,
  onSubmitJob,
  onUpdateJob,
  onOpenTopUp,
  shopDrivePhotos = [],
  mapId,
  mapsApiKey = '',
  hasMapsKey = false,
}) => {
  const workPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const scrollBodyRef = useRef<HTMLFormElement | null>(null);
  const isEditing = Boolean(editingJob);
  const isRestrictedEdit = Boolean(editingJob && editingRestrictedAfterRequest);
  const isHi = languageCode === 'hi';
  const minEditableWorkers = Math.max(
    1,
    editingAcceptedCount || (editingJob?.assignedWorkerId ? 1 : 0)
  );
  const startCoord = editingJob
    ? { lat: editingJob.lat, lng: editingJob.lng }
    : initialDraft
    ? { lat: initialDraft.lat, lng: initialDraft.lng }
    : initialCoords || DEFAULT_CENTER;

  const [step, setStep] = useState<PostJobStep>(1);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [title, setTitle] = useState(editingJob?.title || initialDraft?.title || '');
  const [shopName, setShopName] = useState(
    editingJob?.shopName ||
      initialDraft?.shopName ||
      profile?.businessName ||
      profile?.displayName ||
      ''
  );
  const [category, setCategory] = useState<JobCategory>(
    editingJob?.category || initialDraft?.category || 'shops'
  );
  const [customCategory, setCustomCategory] = useState(
    editingJob?.customCategory ||
      (typeof editingJob?.extra?.customCategory === 'string'
        ? editingJob.extra.customCategory
        : '') ||
      initialDraft?.customCategory ||
      ''
  );
  const [description, setDescription] = useState(
    editingJob?.description || initialDraft?.description || ''
  );
  const [minWage, setMinWage] = useState<number>(
    editingJob?.wage_range?.min ??
      editingJob?.payAmount ??
      initialDraft?.wage_range?.min ??
      initialDraft?.payAmount ??
      700
  );
  const [maxWage, setMaxWage] = useState<number>(
    editingJob?.wage_range?.max ??
      editingJob?.payAmount ??
      initialDraft?.wage_range?.max ??
      initialDraft?.payAmount ??
      950
  );
  const [payUnit, setPayUnit] = useState<PayUnit>(
    editingJob?.wage_range?.period ??
      editingJob?.payUnit ??
      initialDraft?.wage_range?.period ??
      initialDraft?.payUnit ??
      'daily'
  );
  const [workersNeeded, setWorkersNeeded] = useState<number>(
    editingJob?.workersNeeded || initialDraft?.workersNeeded || 1
  );
  const [shiftTime, setShiftTime] = useState(
    editingJob?.shiftTime || initialDraft?.shiftTime || '9:30 AM - 6:30 PM'
  );
  const [skillsText, setSkillsText] = useState(
    editingJob?.skills?.join(', ') || initialDraft?.skills?.join(', ') || ''
  );
  const [requiredQualifications, setRequiredQualifications] = useState<string[]>(
    editingJob?.requiredQualifications || initialDraft?.requiredQualifications || []
  );
  const [qualificationNote, setQualificationNote] = useState<string>(
    editingJob?.qualificationNote || initialDraft?.qualificationNote || ''
  );
  const [location, setLocation] = useState({
    lat: startCoord.lat,
    lng: startCoord.lng,
    address: editingJob?.address || initialDraft?.address || '',
    city: editingJob?.city || initialDraft?.city || profile?.city || 'Betul, Madhya Pradesh',
    landmark: editingJob?.landmark || initialDraft?.landmark || '',
  });
  const [contactVisibility, setContactVisibility] = useState<ContactVisibility>(
    editingJob?.contactVisibility || initialDraft?.contactVisibility || 'after_approval'
  );
  const [employerContactPhone, setEmployerContactPhone] = useState(
    editingJob?.employerContactPhone ||
      initialDraft?.employerContactPhone ||
      employerDefaultPhone ||
      profile?.socialWhatsApp ||
      ''
  );
  const [workPhotos, setWorkPhotos] = useState<JobWorkPhoto[]>(
    editingJob?.workPhotos || initialDraft?.workPhotos || []
  );
  const [stagedPhotoFiles, setStagedPhotoFiles] = useState<Record<string, File>>({});
  const [photoUploadStatuses, setPhotoUploadStatuses] = useState<
    Record<string, EagerUploadStatus>
  >({});
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [fundEscrowNow, setFundEscrowNow] = useState(initialDraft?.fundEscrowNow ?? false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const initializedSessionRef = useRef<string | null>(null);
  const baselineJsonRef = useRef<string>('');

  // AI Job Assist state (Role Title references + auto-filled description without overwriting custom text)
  const [textAssistState, setTextAssistState] = useState<JobFormTextAssistState>(() =>
    createInitialJobFormTextAssistState({
      isEditing: Boolean(editingJob),
      initialTitle: editingJob?.title || initialDraft?.title,
      initialDescription: editingJob?.description || initialDraft?.description,
    })
  );
  const textAssistStateRef = useRef<JobFormTextAssistState>(textAssistState);
  textAssistStateRef.current = textAssistState;
  const [aiRoleTitles, setAiRoleTitles] = useState<string[]>([]);
  const [aiTitlesLoading, setAiTitlesLoading] = useState(false);
  const [aiTitlesError, setAiTitlesError] = useState<string | null>(null);
  const [aiTitlesTick, setAiTitlesTick] = useState(0);
  const [aiDescLoading, setAiDescLoading] = useState(false);
  const [aiDescError, setAiDescError] = useState<string | null>(null);
  const aiTitlesAbortRef = useRef<AbortController | null>(null);
  const aiDescAbortRef = useRef<AbortController | null>(null);
  const lastTitleFetchKeyRef = useRef<string>('');
  const lastDescFetchKeyRef = useRef<string>('');
  const skillsTextRef = useRef(skillsText);
  skillsTextRef.current = skillsText;

  const draftFormId = editingJob ? `edit_job_${editingJob.id}` : 'post_job_new';

  // Hold global Form Shield lock whenever Post/Edit Job modal is open so background fetches pause
  useFormShieldLock('post_job_modal', isOpen);

  const buildBaselineFields = (): PostJobSavedDraft => {
    const coord = editingJob
      ? { lat: editingJob.lat, lng: editingJob.lng }
      : initialDraft
      ? { lat: initialDraft.lat, lng: initialDraft.lng }
      : initialCoords || DEFAULT_CENTER;
    return {
      title: editingJob?.title || initialDraft?.title || '',
      shopName:
        editingJob?.shopName ||
        initialDraft?.shopName ||
        profile?.businessName ||
        profile?.displayName ||
        '',
      category: editingJob?.category || initialDraft?.category || 'shops',
      customCategory:
        editingJob?.customCategory ||
        (typeof editingJob?.extra?.customCategory === 'string'
          ? editingJob.extra.customCategory
          : '') ||
        initialDraft?.customCategory ||
        '',
      description: editingJob?.description || initialDraft?.description || '',
      minWage:
        editingJob?.wage_range?.min ??
        editingJob?.payAmount ??
        initialDraft?.wage_range?.min ??
        initialDraft?.payAmount ??
        700,
      maxWage:
        editingJob?.wage_range?.max ??
        editingJob?.payAmount ??
        initialDraft?.wage_range?.max ??
        initialDraft?.payAmount ??
        950,
      payUnit:
        editingJob?.wage_range?.period ??
        editingJob?.payUnit ??
        initialDraft?.wage_range?.period ??
        initialDraft?.payUnit ??
        'daily',
      workersNeeded: editingJob?.workersNeeded || initialDraft?.workersNeeded || 1,
      shiftTime: editingJob?.shiftTime || initialDraft?.shiftTime || '9:30 AM - 6:30 PM',
      skillsText: editingJob?.skills?.join(', ') || initialDraft?.skills?.join(', ') || '',
      requiredQualifications:
        editingJob?.requiredQualifications || initialDraft?.requiredQualifications || [],
      qualificationNote:
        editingJob?.qualificationNote || initialDraft?.qualificationNote || '',
      location: {
        lat: coord.lat,
        lng: coord.lng,
        address: editingJob?.address || initialDraft?.address || '',
        city:
          editingJob?.city || initialDraft?.city || profile?.city || 'Betul, Madhya Pradesh',
        landmark: editingJob?.landmark || initialDraft?.landmark || '',
      },
      contactVisibility:
        editingJob?.contactVisibility || initialDraft?.contactVisibility || 'after_approval',
      employerContactPhone:
        editingJob?.employerContactPhone ||
        initialDraft?.employerContactPhone ||
        employerDefaultPhone ||
        profile?.socialWhatsApp ||
        '',
      fundEscrowNow: initialDraft?.fundEscrowNow ?? false,
    };
  };

  const applyDraftFields = (fields: PostJobSavedDraft) => {
    setTitle(fields.title);
    setShopName(fields.shopName);
    setCategory(fields.category);
    setCustomCategory(fields.customCategory || '');
    setDescription(fields.description);
    setMinWage(fields.minWage);
    setMaxWage(fields.maxWage);
    setPayUnit(fields.payUnit);
    setWorkersNeeded(fields.workersNeeded);
    setShiftTime(fields.shiftTime);
    setSkillsText(fields.skillsText);
    setRequiredQualifications(fields.requiredQualifications);
    setQualificationNote(fields.qualificationNote);
    setLocation(fields.location);
    setContactVisibility(fields.contactVisibility);
    setEmployerContactPhone(fields.employerContactPhone);
    setFundEscrowNow(fields.fundEscrowNow);
  };

  // Initialize ONLY when modal transitions closed -> open or switches to a different job ID.
  useEffect(() => {
    if (!isOpen) {
      initializedSessionRef.current = null;
      setDraftHydrated(false);
      return;
    }
    const sessionKey = `${editingJob?.id || initialDraft?.savedAt || 'new'}::${profile?.uid || 'guest'}`;
    if (initializedSessionRef.current === sessionKey) return;
    initializedSessionRef.current = sessionKey;

    const baseline = buildBaselineFields();
    baselineJsonRef.current = JSON.stringify(baseline);

    const saved = loadFormDraft<PostJobSavedDraft>(profile?.uid, draftFormId);
    if (
      saved?.data &&
      (saved.data.title ||
        saved.data.description ||
        saved.data.location?.address ||
        saved.data.skillsText)
    ) {
      applyDraftFields({
        ...baseline,
        ...saved.data,
        location: { ...baseline.location, ...(saved.data.location || {}) },
      });
      setRestoredDraftAt(saved.savedAt);
      const nextAssist = createInitialJobFormTextAssistState({
        isEditing: Boolean(editingJob),
        initialTitle: saved.data.title || baseline.title,
        initialDescription: saved.data.description || baseline.description,
      });
      setTextAssistState(nextAssist);
      textAssistStateRef.current = nextAssist;
    } else {
      applyDraftFields(baseline);
      setRestoredDraftAt(null);
      const nextAssist = createInitialJobFormTextAssistState({
        isEditing: Boolean(editingJob),
        initialTitle: baseline.title,
        initialDescription: baseline.description,
      });
      setTextAssistState(nextAssist);
      textAssistStateRef.current = nextAssist;
    }
    lastTitleFetchKeyRef.current = '';
    lastDescFetchKeyRef.current = '';
    setAiTitlesError(null);
    setAiDescError(null);
    setStep(1);
    setWorkPhotos(editingJob?.workPhotos || initialDraft?.workPhotos || []);
    setStagedPhotoFiles({});
    setFormError(null);
    setDraftHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingJob?.id, initialDraft?.savedAt, profile?.uid]);

  // Auto-save unsaved edits locally (debounced) so returning from gallery/camera never loses text
  useEffect(() => {
    if (!isOpen || !draftHydrated || submitting) return;
    const timer = window.setTimeout(() => {
      const current: PostJobSavedDraft = {
        title,
        shopName,
        category,
        customCategory,
        description,
        minWage,
        maxWage,
        payUnit,
        workersNeeded,
        shiftTime,
        skillsText,
        requiredQualifications,
        qualificationNote,
        location,
        contactVisibility,
        employerContactPhone,
        fundEscrowNow,
      };
      if (JSON.stringify(current) === baselineJsonRef.current) return;
      saveFormDraft(profile?.uid, draftFormId, current);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    draftHydrated,
    submitting,
    profile?.uid,
    draftFormId,
    title,
    shopName,
    category,
    customCategory,
    description,
    minWage,
    maxWage,
    payUnit,
    workersNeeded,
    shiftTime,
    skillsText,
    requiredQualifications,
    qualificationNote,
    location,
    contactVisibility,
    employerContactPhone,
    fundEscrowNow,
  ]);

  const handleDiscardRestoredDraft = () => {
    clearFormDraft(profile?.uid, draftFormId);
    const baseline = buildBaselineFields();
    baselineJsonRef.current = JSON.stringify(baseline);
    applyDraftFields(baseline);
    const nextAssist = createInitialJobFormTextAssistState({
      isEditing: Boolean(editingJob),
      initialTitle: baseline.title,
      initialDescription: baseline.description,
    });
    setTextAssistState(nextAssist);
    textAssistStateRef.current = nextAssist;
    lastDescFetchKeyRef.current = '';
    setRestoredDraftAt(null);
  };

  // Fetch AI Role Title reference chips when Work Category / Custom Category changes in Step 1
  useEffect(() => {
    if (!isOpen || !draftHydrated || isRestrictedEdit || step !== 1) return;
    if (category === 'other' && customCategory.trim().length > 0 && customCategory.trim().length < 2) {
      return;
    }
    const reqKey = `${category}::${customCategory.trim().toLowerCase()}::${languageCode}::${aiTitlesTick}`;
    if (lastTitleFetchKeyRef.current === reqKey && aiRoleTitles.length > 0) return;

    const timer = window.setTimeout(() => {
      aiTitlesAbortRef.current?.abort();
      const controller = new AbortController();
      aiTitlesAbortRef.current = controller;
      setAiTitlesLoading(true);
      setAiTitlesError(null);

      void (async () => {
        try {
          const resp = await fetch('/api/ai/job-assist', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'fetch',
            },
            body: JSON.stringify({
              mode: 'suggest_titles',
              category,
              customCategory: category === 'other' ? customCategory.trim() : '',
              city: location.city,
              languageCode,
            }),
            signal: controller.signal,
          });
          const data = (await resp.json()) as {
            ok?: boolean;
            roleTitles?: string[];
            error?: string;
          };
          if (controller.signal.aborted) return;
          if (!resp.ok || !data?.ok || !Array.isArray(data.roleTitles)) {
            setAiTitlesError(data?.error || 'AI role suggestions unavailable right now.');
            return;
          }
          lastTitleFetchKeyRef.current = reqKey;
          setAiRoleTitles(data.roleTitles.slice(0, 6));
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') return;
          setAiTitlesError('Unable to load AI role suggestions.');
        } finally {
          if (!controller.signal.aborted) {
            setAiTitlesLoading(false);
          }
        }
      })();
    }, category === 'other' ? 360 : 80);

    return () => {
      window.clearTimeout(timer);
      aiTitlesAbortRef.current?.abort();
    };
  }, [
    isOpen,
    draftHydrated,
    isRestrictedEdit,
    step,
    category,
    customCategory,
    languageCode,
    location.city,
    aiTitlesTick,
    aiRoleTitles.length,
  ]);

  const requestAiDescription = async (params: {
    force?: boolean;
    overrideTitle?: string;
    overrideCategory?: JobCategory;
  }) => {
    const activeCat = params.overrideCategory ?? category;
    const activeTitle = (params.overrideTitle ?? title).trim();
    if (!params.force && !shouldAutoFillDescription(textAssistStateRef.current)) {
      return;
    }
    if (activeCat === 'other' && !customCategory.trim() && !activeTitle) {
      return;
    }

    aiDescAbortRef.current?.abort();
    const controller = new AbortController();
    aiDescAbortRef.current = controller;
    setAiDescLoading(true);
    setAiDescError(null);

    try {
      const resp = await fetch('/api/ai/job-assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'fetch',
        },
        body: JSON.stringify({
          mode: 'suggest_description',
          category: activeCat,
          customCategory: activeCat === 'other' ? customCategory.trim() : '',
          title: activeTitle,
          shopName: shopName.trim(),
          city: location.city,
          skills: skillsTextRef.current,
          languageCode,
        }),
        signal: controller.signal,
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        description?: string;
        skills?: string[];
        error?: string;
      };
      if (controller.signal.aborted) return;
      if (!resp.ok || !data?.ok || !data.description) {
        setAiDescError(data?.error || 'AI work description draft unavailable.');
        return;
      }

      // Guard: Never overwrite if the user typed custom description while waiting
      setDescription((prevDesc) => {
        const applied = applyAiDescriptionDraft(
          textAssistStateRef.current,
          data.description || '',
          prevDesc,
          { force: params.force }
        );
        if (applied.applied) {
          setTextAssistState(applied.nextState);
          textAssistStateRef.current = applied.nextState;
        }
        return applied.nextDescription;
      });

      if (Array.isArray(data.skills) && data.skills.length > 0 && !skillsTextRef.current.trim()) {
        setSkillsText(data.skills.slice(0, 6).join(', '));
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setAiDescError('Unable to reach AI assistant right now.');
    } finally {
      if (!controller.signal.aborted) {
        setAiDescLoading(false);
      }
    }
  };

  // Auto-fill Work Description based on Category + Title ONLY while user hasn't customized Description
  useEffect(() => {
    if (!isOpen || !draftHydrated || isRestrictedEdit || step !== 1) return;
    if (!shouldAutoFillDescription(textAssistStateRef.current)) return;

    const cleanTitle = title.trim();
    const cleanCustomCat = category === 'other' ? customCategory.trim() : '';
    if (category === 'other' && !cleanCustomCat && !cleanTitle) return;

    const descKey = `${category}::${cleanCustomCat.toLowerCase()}::${cleanTitle.toLowerCase()}::${languageCode}`;
    if (lastDescFetchKeyRef.current === descKey) return;

    const delayMs = cleanTitle.length >= 3 ? 520 : 280;
    const timer = window.setTimeout(() => {
      if (!shouldAutoFillDescription(textAssistStateRef.current)) return;
      lastDescFetchKeyRef.current = descKey;
      void requestAiDescription({ force: false });
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, draftHydrated, isRestrictedEdit, step, category, customCategory, title, languageCode]);

  if (!isOpen) return null;

  const handleAddWorkPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remainingSlots = Math.max(0, 4 - workPhotos.length);
    if (remainingSlots === 0) {
      setFormError('Maximum 4 work photos can be attached per job.');
      return;
    }
    setFormError(null);
    setUploadingPhotos(true);
    try {
      const selected = Array.from(files).slice(0, remainingSlots);
      const nextPhotos: JobWorkPhoto[] = [];
      const nextFiles: Record<string, File> = {};
      const nextStatuses: Record<string, EagerUploadStatus> = {};
      for (const file of selected) {
        const compressed = await compressImageToMaxKb(file, {
          maxBytes: MAX_COMPRESSED_IMAGE_BYTES,
          initialMaxDim: 960,
        });
        const localId = generateSafeId('wph');
        nextFiles[localId] = compressed.file;
        nextStatuses[localId] = 'uploading';
        nextPhotos.push({
          id: localId,
          sizeBytes: compressed.compressedBytes,
          url: compressed.dataUrl,
          caption: file.name.replace(/\.[^.]+$/, '').slice(0, 80),
        });

        startEagerDrivePhotoUpload({
          file: compressed.file,
          category: 'shop_photo',
          uploadId: localId,
          skipCompression: true,
          onStatusChange: (status) => {
            setPhotoUploadStatuses((prev) => ({ ...prev, [localId]: status }));
          },
          onUploaded: (res) => {
            setWorkPhotos((prev) =>
              prev.map((item) =>
                item.id === localId
                  ? {
                      ...item,
                      driveFileId: res.driveFileId,
                      url: res.url,
                      sizeBytes: res.sizeBytes || item.sizeBytes,
                    }
                  : item
              )
            );
            setStagedPhotoFiles((prev) => {
              if (!prev[localId]) return prev;
              const copy = { ...prev };
              delete copy[localId];
              return copy;
            });
            setPhotoUploadStatuses((prev) => ({ ...prev, [localId]: 'uploaded' }));
          },
        });
      }
      setStagedPhotoFiles((prev) => ({ ...prev, ...nextFiles }));
      setPhotoUploadStatuses((prev) => ({ ...prev, ...nextStatuses }));
      setWorkPhotos((prev) => [...prev, ...nextPhotos].slice(0, 4));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to attach selected photo.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const chargesActive = enableJobFees !== false;
  const safeMin = Number.isFinite(minWage) ? Math.max(50, Math.round(minWage)) : 50;
  const effectiveMax = Number.isFinite(maxWage) && maxWage > 0 ? Math.round(maxWage) : safeMin;
  const previewWageRange = buildWageRange(safeMin, Math.max(safeMin, effectiveMax), payUnit);
  const needsTopUp = chargesActive && !isEditing && fundEscrowNow && availableBalance < safeMin;
  const parsedSkills = skillsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);
  const activeCategoryMeta =
    JOB_CATEGORY_OPTIONS.find((c) => c.id === category) || JOB_CATEGORY_OPTIONS[0];
  const ActiveCategoryIcon = activeCategoryMeta.icon;
  const resolvedCategoryLabel =
    category === 'other' && customCategory.trim()
      ? customCategory.trim()
      : activeCategoryMeta.label;
  const isCustomCategoryValid = category !== 'other' || customCategory.trim().length >= 2;

  const stepCompletion: Record<PostJobStep, boolean> = {
    1: isCustomCategoryValid && title.trim().length >= 3 && description.trim().length >= 10,
    2:
      Number.isFinite(minWage) &&
      minWage >= 50 &&
      effectiveMax >= minWage &&
      shiftTime.trim().length >= 2,
    3: location.address.trim().length >= 3,
    4:
      !needsTopUp &&
      (contactVisibility !== 'public' ||
        employerContactPhone.trim().replace(/\D+/g, '').length >= 7),
  };

  const scrollToTop = () => {
    scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goToStep = (next: PostJobStep) => {
    setFormError(null);
    setStep(next);
    scrollToTop();
  };

  const validateStepBeforeNext = (currentStep: PostJobStep): boolean => {
    setFormError(null);
    if (currentStep === 1) {
      if (category === 'other' && customCategory.trim().length < 2) {
        setFormError('Please enter your custom work category name (at least 2 characters).');
        return false;
      }
      if (title.trim().length < 3) {
        setFormError('Please enter a clear job title (at least 3 characters).');
        return false;
      }
      if (description.trim().length < 10) {
        setFormError('Please describe the work & responsibilities (at least 10 characters).');
        return false;
      }
    }
    if (currentStep === 2) {
      if (!Number.isFinite(minWage) || minWage < 50 || minWage > 500000) {
        setFormError('Minimum wage must be between ₹50 and ₹5,00,000.');
        return false;
      }
      if (effectiveMax < minWage || effectiveMax > 500000) {
        setFormError(
          'Maximum wage must be greater than or equal to minimum wage (up to ₹5,00,000).'
        );
        return false;
      }
      if (shiftTime.trim().length < 2) {
        setFormError('Please enter or select the shift timing.');
        return false;
      }
    }
    if (currentStep === 3) {
      if (location.address.trim().length < 3) {
        setFormError('Please enter or pin the exact shop / worksite address.');
        return false;
      }
    }
    return true;
  };

  const handleNextStep = () => {
    if (!validateStepBeforeNext(step)) return;
    if (step < 4) {
      setStep((step + 1) as PostJobStep);
      scrollToTop();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (isRestrictedEdit) {
      if (description.trim().length < 5) {
        setFormError('Please keep clear work details (at least 5 characters).');
        scrollToTop();
        return;
      }
      if (location.address.trim().length < 3 && location.city.trim().length < 2) {
        setFormError('Please enter or pin the exact job location.');
        scrollToTop();
        return;
      }
      if (
        contactVisibility === 'public' &&
        employerContactPhone.trim().replace(/\D+/g, '').length < 7
      ) {
        setFormError(
          'Enter a valid mobile number to show publicly, or choose "Keep Private (Optional)" to hide your number.'
        );
        scrollToTop();
        return;
      }
      setConfirmPublishOpen(true);
      return;
    }

    if (category === 'other' && customCategory.trim().length < 2) {
      setStep(1);
      setFormError('Please enter your custom work category name (at least 2 characters).');
      scrollToTop();
      return;
    }
    if (title.trim().length < 3) {
      setStep(1);
      setFormError('Please enter a job title (at least 3 characters).');
      scrollToTop();
      return;
    }
    if (description.trim().length < 10) {
      setStep(1);
      setFormError('Please describe the work details (at least 10 characters).');
      scrollToTop();
      return;
    }
    if (!Number.isFinite(minWage) || minWage < 50 || minWage > 500000) {
      setStep(2);
      setFormError('Minimum wage must be between ₹50 and ₹5,00,000.');
      scrollToTop();
      return;
    }
    if (effectiveMax < minWage || effectiveMax > 500000) {
      setStep(2);
      setFormError(
        'Maximum wage must be greater than or equal to minimum wage (up to ₹5,00,000).'
      );
      scrollToTop();
      return;
    }
    if (location.address.trim().length < 3) {
      setStep(3);
      setFormError('Please enter or select the exact shop / worksite address.');
      scrollToTop();
      return;
    }
    if (needsTopUp) {
      setStep(4);
      setFormError(
        'Insufficient wallet balance to pre-fund escrow. Add money or uncheck pre-fund.'
      );
      scrollToTop();
      return;
    }
    if (
      contactVisibility === 'public' &&
      employerContactPhone.trim().replace(/\D+/g, '').length < 7
    ) {
      setStep(4);
      setFormError(
        'Enter a valid contact mobile number when revealing contact details publicly.'
      );
      scrollToTop();
      return;
    }

    setConfirmPublishOpen(true);
  };

  const executeConfirmedPublish = async () => {
    const wageRange = buildWageRange(minWage, effectiveMax, payUnit);
    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        shopName: shopName.trim() || profile?.displayName || 'Local Employer',
        category,
        customCategory: category === 'other' ? customCategory.trim() : undefined,
        description: description.trim(),
        payAmount: wageRange.min,
        payUnit: wageRange.period,
        wage_range: wageRange,
        workersNeeded,
        shiftTime: shiftTime.trim() || 'Day Shift',
        address: location.address.trim(),
        landmark: location.landmark.trim(),
        city: location.city.trim() || 'Betul, Madhya Pradesh',
        lat: location.lat,
        lng: location.lng,
        skills: parsedSkills,
        requiredQualifications,
        qualificationNote: qualificationNote.trim() || undefined,
        contactVisibility,
        employerContactPhone: employerContactPhone.trim(),
        workPhotos: workPhotos.slice(0, 4),
        stagedFiles: Object.keys(stagedPhotoFiles).length > 0 ? stagedPhotoFiles : undefined,
      };
      if (isEditing && editingJob && onUpdateJob) {
        await onUpdateJob(editingJob.id, payload);
      } else {
        await onSubmitJob({ ...payload, fundEscrowNow: chargesActive ? fundEscrowNow : false });
      }
      setConfirmPublishOpen(false);
      clearFormDraft(profile?.uid, draftFormId);
      setRestoredDraftAt(null);
      onClose();
    } catch (err) {
      setConfirmPublishOpen(false);
      setFormError(err instanceof Error ? err.message : 'Unable to save job.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <OverlayPortal>
      <div
        onClick={() => {
          if (!submitting) onClose();
        }}
        className={`fixed inset-0 ${OVERLAY_Z.modal} flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-5 overflow-hidden`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-job-modal-title"
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-3xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl max-h-[94vh] sm:max-h-[92vh] flex flex-col overflow-hidden"
        >
          {/* Executive Dark-Anchored Header with Live Job Summary */}
          <div className="relative bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white px-5 sm:px-6 pt-4 pb-4 shrink-0 overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-14 -right-12 w-56 h-56 rounded-full bg-indigo-500/20 blur-3xl"
            />
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="post-job-modal-title"
                  className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white"
                >
                  {isRestrictedEdit
                    ? isHi
                      ? 'काम की जानकारी, वर्कर संख्या, लोकेशन और संपर्क अपडेट करें'
                      : 'Update Work Details, Workers Needed, Location & Contact'
                    : isEditing
                    ? isHi
                      ? 'काम पोस्ट एडिट करें'
                      : 'Edit Job Listing'
                    : isHi
                    ? 'नया काम / दुकान नौकरी पोस्ट करें'
                    : 'Post New Work / Shop Job'}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  {isRestrictedEdit
                    ? isHi
                      ? 'आवेदन मिल चुका है — वेतन, पद और समय लॉक हैं। आप काम विवरण, कितने वर्कर चाहिए, लोकेशन और मोबाइल नंबर अपडेट कर सकते हैं।'
                      : 'Applicant request received — pay, role & timing are locked. You can update work details, workers needed, location, and optional mobile number.'
                    : isEditing
                    ? isHi
                      ? 'पद का विवरण, वेतन, वर्कर संख्या, मैप पिन या फोटो अपडेट करें।'
                      : 'Update role details, wage range, workers needed, map pin, or photos — synced live.'
                    : isHi
                    ? 'स्पष्ट काम पोस्ट बनाएँ ताकि आसपास के सत्यापित वर्कर जल्दी आवेदन कर सकें।'
                    : 'Create a clear, structured listing so verified local workers apply faster.'}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                aria-label="Close Post Job dialog"
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center shrink-0 transition disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Compact Preview Line */}
            <div className="relative z-10 mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-200">
              <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                <ActiveCategoryIcon className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate max-w-[160px] sm:max-w-[220px]">
                  {title.trim() || 'Untitled Job Role'}
                </span>
              </span>
              <span aria-hidden="true" className="text-white/35">
                ·
              </span>
              <span className="text-indigo-200 truncate max-w-[130px] font-medium">
                {resolvedCategoryLabel}
              </span>
              <span aria-hidden="true" className="text-white/35">
                ·
              </span>
              <span className="font-mono font-bold tabular-nums text-emerald-300">
                {previewWageRange.label}
              </span>
              <span aria-hidden="true" className="text-white/35">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-300">
                {workersNeeded} {workersNeeded === 1 ? 'worker' : 'workers'}
              </span>
              {location.city && (
                <>
                  <span aria-hidden="true" className="text-white/35">
                    ·
                  </span>
                  <span className="text-slate-300 truncate max-w-[160px]">{location.city}</span>
                </>
              )}
            </div>
          </div>

          {/* Interactive 4-Step Guided Navigation Bar (Hidden in Restricted Post-Request Edit Mode) */}
          {!isRestrictedEdit && (
            <div className="px-3 sm:px-6 py-2.5 bg-slate-50/90 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {STEP_META.map((item) => {
                  const Icon = item.icon;
                  const active = step === item.step;
                  const completed = stepCompletion[item.step];
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => goToStep(item.step)}
                      className={`min-h-[42px] px-2 sm:px-3 py-1.5 rounded-xl border text-left transition-all flex items-center gap-2 ${
                        active
                          ? 'border-indigo-500 dark:border-indigo-400 bg-white dark:bg-slate-900 shadow-xs ring-1 ring-indigo-500/20'
                          : completed
                          ? 'border-emerald-200/90 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-white/70 dark:hover:bg-slate-900/60'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg text-[11px] font-mono font-bold flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : completed
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {completed && !active ? (
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        ) : (
                          <Icon className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div
                          className={`text-[11px] sm:text-xs font-bold truncate ${
                            active
                              ? 'text-indigo-700 dark:text-indigo-300'
                              : completed
                              ? 'text-emerald-800 dark:text-emerald-300'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <span className="hidden sm:inline">{item.label}</span>
                          <span className="sm:hidden">{item.shortLabel}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Scrollable Form Content */}
          <form
            ref={scrollBodyRef}
            id="post-job-structured-form"
            onSubmit={handleSubmit}
            data-dock-label={isEditing ? 'Edit Job' : 'Post Job'}
            className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5 space-y-5 bg-slate-50/40 dark:bg-slate-950/30"
          >
            {/* Status Banners */}
            {!isOnline && (
              <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
                <WifiOff className="w-4 h-4 shrink-0" />
                <span>
                  You are offline. Submitting saves this listing and photos to the Sync Queue and
                  auto-uploads when back online.
                </span>
              </div>
            )}

            {restoredDraftAt && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/90 dark:bg-blue-950/40 px-4 py-2.5 text-xs text-blue-800 dark:text-blue-200">
                <span>Unsaved job draft restored automatically.</span>
                <button
                  type="button"
                  onClick={handleDiscardRestoredDraft}
                  className="shrink-0 font-semibold underline underline-offset-2 hover:text-blue-950 dark:hover:text-white"
                >
                  Discard Draft
                </button>
              </div>
            )}

            {formError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {/* ==================== RESTRICTED POST-REQUEST EDIT VIEW ==================== */}
            {isRestrictedEdit ? (
              <div data-testid="restricted-edit-panel" className="space-y-4">
                <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                    <Lock className="w-4 h-4 shrink-0" />
                    {isHi
                      ? 'मुख्य शर्तें लॉक हैं (आवेदन मिल चुका है)'
                      : 'Core Job Terms Locked (Applicant Request Already Received)'}
                  </div>
                  <p className="text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                    {isHi ? (
                      <>
                        पद का नाम, दुकान और वेतन आवेदन आने के बाद लॉक हैं। आप <strong>कितने वर्कर चाहिए</strong>,{' '}
                        <strong>काम की जानकारी</strong>, <strong>लोकेशन</strong> और <strong>मोबाइल नंबर</strong> अपडेट कर सकते हैं।
                      </>
                    ) : (
                      <>
                        Role title, shop name, wage range, shift timing, and qualifications cannot be changed after someone has applied. You can still update{' '}
                        <strong>Workers Needed</strong>, <strong>Work Details</strong>, <strong>Job Location</strong>, and your <strong>Optional Mobile Number Visibility</strong>.
                      </>
                    )}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/80 border border-amber-200/70 dark:border-amber-900/50 px-2.5 py-1.5">
                      <span className="text-slate-500 block">{isHi ? 'पद (लॉक)' : 'Role (Locked)'}</span>
                      <strong className="text-slate-900 dark:text-white truncate block">{title}</strong>
                    </div>
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/80 border border-amber-200/70 dark:border-amber-900/50 px-2.5 py-1.5">
                      <span className="text-slate-500 block">{isHi ? 'वेतन (लॉक)' : 'Wage (Locked)'}</span>
                      <strong className="font-mono text-emerald-700 dark:text-emerald-400 truncate block">{previewWageRange.label}</strong>
                    </div>
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/80 border border-amber-200/70 dark:border-amber-900/50 px-2.5 py-1.5">
                      <span className="text-slate-500 block">{isHi ? 'शिफ्ट (लॉक)' : 'Shift (Locked)'}</span>
                      <strong className="text-slate-900 dark:text-white truncate block">{shiftTime}</strong>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 px-2.5 py-1.5">
                      <span className="text-indigo-700 dark:text-sky-300 font-semibold block">
                        {isHi ? 'कितने वर्कर चाहिए' : 'Workers Needed'}
                      </span>
                      <div className="flex items-center justify-between gap-1 mt-1">
                        <button
                          type="button"
                          data-testid="restricted-edit-workers-minus"
                          disabled={workersNeeded <= minEditableWorkers}
                          onClick={() =>
                            setWorkersNeeded((prev) => Math.max(minEditableWorkers, prev - 1))
                          }
                          aria-label="Decrease workers needed"
                          className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <strong
                          data-testid="restricted-edit-workers-count"
                          className="font-mono text-sm text-slate-900 dark:text-white tabular-nums"
                        >
                          {workersNeeded}
                        </strong>
                        <button
                          type="button"
                          data-testid="restricted-edit-workers-plus"
                          disabled={workersNeeded >= 50}
                          onClick={() => setWorkersNeeded((prev) => Math.min(50, prev + 1))}
                          aria-label="Increase workers needed"
                          className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 1. Work Details */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      01. Work Details &amp; Instructions *
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Clarify tasks, dress code, tools, or reporting notes for applicants.
                    </p>
                  </div>
                  <div className="p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Work Description
                      </label>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {description.length}/1500
                      </span>
                    </div>
                    <textarea
                      required
                      rows={4}
                      maxLength={1500}
                      data-testid="restricted-edit-description"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Explain exact tasks, reporting point, or tools provided..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 leading-relaxed"
                    />
                  </div>
                </section>

                {/* 2. Job Location */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      02. Exact Worksite Location *
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Update shop/worksite address, landmark, or map pin.
                    </p>
                  </div>
                  <div className="p-4 sm:p-5">
                    <LocationPicker
                      coords={{ lat: location.lat, lng: location.lng }}
                      address={location.address}
                      city={location.city}
                      landmark={location.landmark}
                      onChange={setLocation}
                      isDark={isDark}
                      languageCode={languageCode}
                      mapId={mapId}
                      mapsApiKey={mapsApiKey}
                      hasMapsKey={hasMapsKey}
                    />
                  </div>
                </section>

                {/* 3. Optional Mobile Number Visibility & Phone */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex items-center gap-2.5">
                    <Phone className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                        03. Mobile Number Display (Optional)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Choose whether you want applicants to see your mobile number now or only after approval.
                      </p>
                    </div>
                  </div>
                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setContactVisibility('after_approval')}
                        className={`text-left p-3.5 rounded-xl border transition-all ${
                          contactVisibility === 'after_approval'
                            ? 'border-orange-500 bg-orange-50/75 dark:bg-orange-950/30 ring-1 ring-orange-500/20'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/50 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                          Keep Private (Show After Approval)
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                          Mobile number stays optional and hidden until you hire a worker.
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setContactVisibility('public')}
                        className={`text-left p-3.5 rounded-xl border transition-all ${
                          contactVisibility === 'public'
                            ? 'border-emerald-500 bg-emerald-50/75 dark:bg-emerald-950/30 ring-1 ring-emerald-500/20'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/50 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Eye className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          Show Mobile Number to Applicants
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                          Workers viewing this job can call or WhatsApp your mobile number directly.
                        </div>
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Contact Mobile / WhatsApp Number (Optional)
                      </label>
                      <input
                        type="tel"
                        maxLength={24}
                        data-testid="restricted-edit-phone"
                        value={employerContactPhone}
                        onChange={(e) => setEmployerContactPhone(e.target.value)}
                        placeholder="+91 98765 43210 (leave blank if private)"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </section>
              </div>
            ) : step === 1 && (
              <div className="space-y-4">
                {/* Category Selector Card */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      01. Select Work Category *
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Pick the closest category so matching local workers discover your job first.
                    </p>
                  </div>
                  <div className="p-4 space-y-3.5">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {JOB_CATEGORY_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const selected = category === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setCategory(opt.id)}
                            aria-pressed={selected}
                            className={`min-h-[84px] text-left p-3 rounded-xl border transition-all flex flex-col justify-between gap-2 active:scale-[0.98] ${
                              selected
                                ? `${opt.activeCard} shadow-xs`
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between w-full">
                              <span
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                  selected ? opt.iconSolid : opt.iconSubtle
                                }`}
                              >
                                <Icon className="w-4 h-4" />
                              </span>
                              {selected && <Check className={`w-3.5 h-3.5 ${opt.text}`} />}
                            </div>
                            <div className="min-w-0">
                              <div
                                className={`text-xs font-bold leading-tight ${
                                  selected ? opt.text : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {opt.label}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                {opt.shortDesc}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {category === 'other' && (
                      <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/55 dark:bg-rose-950/25 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="post-job-custom-category"
                            className="block text-xs font-bold text-rose-900 dark:text-rose-200"
                          >
                            Custom Work Category Name *
                          </label>
                          <span className="text-[11px] font-mono tabular-nums text-rose-600/80 dark:text-rose-300/80">
                            {customCategory.length}/60
                          </span>
                        </div>
                        <input
                          id="post-job-custom-category"
                          type="text"
                          required
                          maxLength={60}
                          value={customCategory}
                          onChange={(e) => setCustomCategory(e.target.value)}
                          placeholder="e.g., Event Setup, Security Guard, Farming, Catering, Photography"
                          className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5">
                            Quick pick:
                          </span>
                          {CUSTOM_CATEGORY_SUGGESTIONS.map((suggestion) => {
                            const active =
                              customCategory.trim().toLowerCase() === suggestion.toLowerCase();
                            return (
                              <button
                                key={suggestion}
                                type="button"
                                onClick={() => setCustomCategory(suggestion)}
                                className={`min-h-[30px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                                  active
                                    ? 'border-rose-500 bg-rose-600 text-white'
                                    : 'border-rose-200/90 dark:border-rose-900/60 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-rose-400 dark:hover:border-rose-700'
                                }`}
                              >
                                {suggestion}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                {/* Role Title, Shop & Description Card */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      02. Role Title &amp; Work Responsibilities
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Clearly mention the work title, your shop/site name, and daily tasks.
                    </p>
                  </div>
                  <div className="p-4 sm:p-5 space-y-4">
                    {/* AI Role Title Reference Chips (tap to fill, custom typing always unrestricted) */}
                    <div
                      data-testid="post-job-ai-role-chips"
                      className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/55 dark:bg-indigo-950/25 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                          <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <span>
                            AI Role Title Ideas for {resolvedCategoryLabel} (tap or type custom below)
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={aiTitlesLoading}
                          onClick={() => setAiTitlesTick((n) => n + 1)}
                          aria-label="Refresh AI role title suggestions"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50 disabled:opacity-50 shrink-0"
                        >
                          {aiTitlesLoading ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          <span>{aiTitlesLoading ? 'Thinking...' : 'Refresh'}</span>
                        </button>
                      </div>

                      {aiTitlesError ? (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">
                          {aiTitlesError}
                        </p>
                      ) : aiRoleTitles.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {aiRoleTitles.map((suggestion) => {
                            const active =
                              title.trim().toLowerCase() === suggestion.toLowerCase();
                            return (
                              <button
                                key={suggestion}
                                type="button"
                                onClick={() => {
                                  const res = applyAiSuggestedTitle(
                                    textAssistStateRef.current,
                                    suggestion,
                                    title
                                  );
                                  if (res.applied) {
                                    setTextAssistState(res.nextState);
                                    textAssistStateRef.current = res.nextState;
                                    setTitle(res.nextTitle);
                                    lastDescFetchKeyRef.current = `${category}::${
                                      category === 'other' ? customCategory.trim().toLowerCase() : ''
                                    }::${res.nextTitle.toLowerCase()}::${languageCode}`;
                                    if (shouldAutoFillDescription(res.nextState)) {
                                      void requestAiDescription({
                                        force: false,
                                        overrideTitle: res.nextTitle,
                                      });
                                    }
                                  }
                                }}
                                className={`min-h-[30px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                                  active
                                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                                    : 'border-indigo-200 dark:border-indigo-800/70 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400 dark:hover:border-indigo-600'
                                }`}
                              >
                                {suggestion}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {aiTitlesLoading
                            ? 'Loading AI role title suggestions...'
                            : 'Select a category or type your own job title below.'}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Job Title / Role *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          data-testid="post-job-title-input"
                          value={title}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            const nextState = markUserEditedTitle(textAssistStateRef.current, nextVal);
                            setTextAssistState(nextState);
                            textAssistStateRef.current = nextState;
                            setTitle(nextVal);
                          }}
                          placeholder="e.g., Shop Sales Helper, Electrician, Delivery Rider"
                          className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Shop / Company / Contractor Name *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={100}
                          value={shopName}
                          onChange={(e) => setShopName(e.target.value)}
                          placeholder="e.g., Sharma Hardware & Electricals"
                          className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Work Description &amp; Responsibilities *
                        </label>
                        <div className="flex items-center gap-2 ml-auto">
                          <button
                            type="button"
                            data-testid="post-job-ai-draft-btn"
                            disabled={aiDescLoading}
                            onClick={() => void requestAiDescription({ force: true })}
                            title="Generate or refresh work description draft using AI"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/80 dark:bg-indigo-950/50 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 disabled:opacity-55"
                          >
                            {aiDescLoading ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Sparkles className="w-3 h-3" />
                            )}
                            <span>{aiDescLoading ? 'Drafting...' : 'AI Draft'}</span>
                          </button>
                          <span className="text-[11px] font-mono tabular-nums text-slate-400">
                            {description.length}/1500
                          </span>
                        </div>
                      </div>
                      {aiDescError && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 mb-1.5">
                          {aiDescError}
                        </p>
                      )}
                      <textarea
                        required
                        rows={4}
                        maxLength={1500}
                        data-testid="post-job-description-input"
                        value={description}
                        onChange={(e) => {
                          aiDescAbortRef.current?.abort();
                          const nextDesc = e.target.value;
                          const nextState = markUserEditedDescription(
                            textAssistStateRef.current,
                            nextDesc
                          );
                          setTextAssistState(nextState);
                          textAssistStateRef.current = nextState;
                          setDescription(nextDesc);
                        }}
                        placeholder="Explain exact tasks, tools provided, dress code, lunch break, or experience required..."
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 leading-relaxed"
                      />
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* ==================== STEP 2: WAGE, WORKERS, SHIFT & SKILLS ==================== */}
            {!isRestrictedEdit && step === 2 && (
              <div className="space-y-4">
                {/* Structured Compensation Card */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                        01. Compensation &amp; Headcount *
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Transparent wage ranges receive 3x faster applications from verified workers.
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        Displayed Wage
                      </div>
                      <div className="text-sm font-mono font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {previewWageRange.label}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 sm:p-5 space-y-4">
                    {/* Pay Cycle Segmented Control */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Pay Cycle
                      </label>
                      <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        {PAY_CYCLE_OPTIONS.map((opt) => {
                          const active = payUnit === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setPayUnit(opt.id)}
                              className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                active
                                  ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Min Wage, Max Wage, Workers Needed */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Minimum Wage (₹) *
                        </label>
                        <div className="flex items-stretch">
                          <span className="px-3 rounded-l-xl border border-r-0 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono font-bold text-slate-600 dark:text-slate-300 inline-flex items-center">
                            ₹
                          </span>
                          <input
                            type="number"
                            required
                            min={50}
                            max={500000}
                            value={minWage}
                            onChange={(e) => {
                              const nextMin = Number(e.target.value);
                              setMinWage(nextMin);
                              if (maxWage < nextMin) setMaxWage(nextMin);
                            }}
                            className="w-full min-h-[44px] px-3 py-2 text-sm font-mono font-semibold tabular-nums rounded-r-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Maximum Wage (₹)
                        </label>
                        <div className="flex items-stretch">
                          <span className="px-3 rounded-l-xl border border-r-0 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono font-bold text-slate-600 dark:text-slate-300 inline-flex items-center">
                            ₹
                          </span>
                          <input
                            type="number"
                            min={Math.max(50, minWage)}
                            max={500000}
                            value={maxWage}
                            onChange={(e) => setMaxWage(Number(e.target.value))}
                            placeholder={String(minWage)}
                            className="w-full min-h-[44px] px-3 py-2 text-sm font-mono font-semibold tabular-nums rounded-r-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Workers Needed
                        </label>
                        <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 overflow-hidden min-h-[44px]">
                          <button
                            type="button"
                            onClick={() => setWorkersNeeded((prev) => Math.max(1, prev - 1))}
                            aria-label="Decrease workers needed"
                            className="w-11 h-11 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <div className="flex-1 text-center font-mono font-bold text-sm tabular-nums text-slate-900 dark:text-slate-100 inline-flex items-center justify-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-slate-400" />
                            {workersNeeded}
                          </div>
                          <button
                            type="button"
                            onClick={() => setWorkersNeeded((prev) => Math.min(50, prev + 1))}
                            aria-label="Increase workers needed"
                            className="w-11 h-11 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Shift Timing & Skills Card */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      02. Shift Schedule &amp; Required Skills
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Choose a quick shift timing or type your custom hours, plus key skills needed.
                    </p>
                  </div>

                  <div className="p-4 sm:p-5 space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Shift Timing *
                      </label>
                      <div className="relative">
                        <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={shiftTime}
                          onChange={(e) => setShiftTime(e.target.value)}
                          placeholder="e.g., 10:00 AM - 7:00 PM"
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                        />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {SHIFT_PRESETS.map((preset) => {
                          const active = shiftTime.trim() === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setShiftTime(preset)}
                              className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                                active
                                  ? 'border-indigo-400 dark:border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                              }`}
                            >
                              {preset}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Required Skills (comma separated, optional)
                      </label>
                      <input
                        type="text"
                        value={skillsText}
                        onChange={(e) => setSkillsText(e.target.value)}
                        placeholder="e.g., Billing, Hindi, Two-wheeler, Wiring, Tally"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                      />
                      {parsedSkills.length > 0 && (
                        <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            Skills ({parsedSkills.length}/8):
                          </span>
                          <span>{parsedSkills.join(' · ')}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* ==================== STEP 3: EXACT WORKSITE LOCATION & MAP PIN ==================== */}
            {!isRestrictedEdit && step === 3 && (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Exact Worksite Location &amp; Map Pin *
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pin your exact shop, house, or project site so workers get accurate distance &amp; directions.
                  </p>
                </div>
                <div className="p-4 sm:p-5">
                  <LocationPicker
                    coords={{ lat: location.lat, lng: location.lng }}
                    address={location.address}
                    city={location.city}
                    landmark={location.landmark}
                    onChange={setLocation}
                    isDark={isDark}
                    languageCode={languageCode}
                    mapId={mapId}
                    mapsApiKey={mapsApiKey}
                    hasMapsKey={hasMapsKey}
                  />
                </div>
              </section>
            )}

            {/* ==================== STEP 4: PRIVACY, QUALIFICATIONS, PHOTOS & PUBLISH ==================== */}
            {!isRestrictedEdit && step === 4 && (
              <div className="space-y-4">
                {/* Contact Privacy Card */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex items-center gap-2.5">
                    <Phone className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                        01. Contact Privacy &amp; Employer Phone
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Control when workers can see your mobile / WhatsApp number.
                      </p>
                    </div>
                  </div>
                  <div className="p-4 sm:p-5 space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setContactVisibility('after_approval')}
                        className={`text-left p-3.5 rounded-xl border transition-all ${
                          contactVisibility === 'after_approval'
                            ? 'border-orange-500 bg-orange-50/75 dark:bg-orange-950/30 ring-1 ring-orange-500/20'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/50 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                          Only After Approval (Recommended)
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                          Hidden from public. Unlocks only for the worker you approve &amp; hire.
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setContactVisibility('public')}
                        className={`text-left p-3.5 rounded-xl border transition-all ${
                          contactVisibility === 'public'
                            ? 'border-emerald-500 bg-emerald-50/75 dark:bg-emerald-950/30 ring-1 ring-emerald-500/20'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/50 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Eye className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          Reveal to Everyone
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                          Any viewing worker can call or WhatsApp directly from this job card.
                        </div>
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Employer Contact Mobile / WhatsApp Number
                      </label>
                      <input
                        type="tel"
                        maxLength={24}
                        value={employerContactPhone}
                        onChange={(e) => setEmployerContactPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </section>

                {/* Qualifications Card */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex items-center gap-2.5">
                    <GraduationCap className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                        02. Required Qualification / Marksheet (Optional)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Leave unselected if open to everyone. Matches verified applicant marksheets automatically.
                      </p>
                    </div>
                  </div>
                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {JOB_QUALIFICATION_PRESETS.map((preset) => {
                        const selected = requiredQualifications.includes(preset.value);
                        return (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() =>
                              setRequiredQualifications((prev) =>
                                prev.includes(preset.value)
                                  ? prev.filter((item) => item !== preset.value)
                                  : [...prev, preset.value]
                              )
                            }
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                              selected
                                ? 'border-indigo-400 dark:border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {selected ? '✓ ' : '+ '}
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      maxLength={160}
                      value={qualificationNote}
                      onChange={(e) => setQualificationNote(e.target.value)}
                      placeholder="Optional note (e.g., ITI Electrician or Computer Tally preferred)"
                      className="w-full min-h-[42px] px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </section>

                {/* Worksite Photos Card */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <ImagePlus className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                          03. Work &amp; Shop Photos ({workPhotos.length}/4)
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Auto-compressed ≤ 50 KB &amp; uploaded in background so posting stays instant.
                        </p>
                      </div>
                    </div>

                    <input
                      ref={workPhotoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        void handleAddWorkPhotos(e.target.files);
                        e.target.value = '';
                      }}
                    />

                    <button
                      type="button"
                      disabled={uploadingPhotos || workPhotos.length >= 4}
                      onClick={() => workPhotoInputRef.current?.click()}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      {uploadingPhotos
                        ? 'Processing...'
                        : workPhotos.length >= 4
                        ? '4/4 Added'
                        : 'Add Work Photos'}
                    </button>
                  </div>

                  <div className="p-4 sm:p-5 space-y-3">
                    {workPhotos.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => workPhotoInputRef.current?.click()}
                        className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-600 bg-slate-50/70 dark:bg-slate-950/40 py-6 px-4 text-center transition-colors"
                      >
                        <ImagePlus className="w-6 h-6 mx-auto text-slate-400 mb-1.5" />
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Tap to attach up to 4 shop or worksite photos (optional)
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Clear visuals help workers understand the job quickly
                        </div>
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {workPhotos.map((photo, idx) => {
                          const st = photoUploadStatuses[photo.id];
                          return (
                            <div
                              key={photo.id}
                              className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            >
                              <img loading="lazy" decoding="async"
                                src={photo.url}
                                alt={photo.caption || `Work photo ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-24 object-cover bg-slate-100 dark:bg-slate-800"
                               
                              />
                              {st === 'uploading' && (
                                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-indigo-600/90 text-white text-[10px] font-semibold">
                                  Uploading…
                                </span>
                              )}
                              {(st === 'uploaded' || photo.driveFileId) && st !== 'uploading' && (
                                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-emerald-600/90 text-white text-[10px] font-semibold">
                                  Drive ✓
                                </span>
                              )}
                              {photo.sizeBytes ? (
                                <span className="absolute bottom-8 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[10px] font-mono tabular-nums">
                                  {Math.max(1, Math.round(photo.sizeBytes / 1024))} KB
                                </span>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => {
                                  setWorkPhotos((prev) =>
                                    prev.filter((item) => item.id !== photo.id)
                                  );
                                  setStagedPhotoFiles((prev) => {
                                    if (!prev[photo.id]) return prev;
                                    const copy = { ...prev };
                                    delete copy[photo.id];
                                    return copy;
                                  });
                                }}
                                aria-label={`Remove photo ${idx + 1}`}
                                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-950/75 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                              <input
                                type="text"
                                maxLength={80}
                                value={photo.caption || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setWorkPhotos((prev) =>
                                    prev.map((item) =>
                                      item.id === photo.id ? { ...item, caption: val } : item
                                    )
                                  );
                                }}
                                placeholder={`Photo ${idx + 1} label`}
                                className="w-full px-2 py-1 text-[11px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-t border-slate-200 dark:border-slate-800 focus:outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {shopDrivePhotos.length > 0 && workPhotos.length < 4 && (
                      <div className="pt-1 space-y-1.5">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Or attach from your saved Shop Drive Photos:
                        </div>
                        <div className="flex items-center gap-2 overflow-x-auto pb-1">
                          {shopDrivePhotos.slice(0, 6).map((photo) => {
                            const thumb = photo.thumbnailLink || getDriveImageSrc(photo.id);
                            const alreadyAdded = workPhotos.some((p) => p.id === photo.id);
                            return (
                              <button
                                key={photo.id}
                                type="button"
                                disabled={alreadyAdded || workPhotos.length >= 4}
                                onClick={() => {
                                  if (alreadyAdded || workPhotos.length >= 4) return;
                                  setWorkPhotos((prev) =>
                                    [
                                      ...prev,
                                      {
                                        id: photo.id,
                                        driveFileId: photo.id,
                                        url: thumb,
                                        caption: photo.name.replace(/\.[^.]+$/, '').slice(0, 80),
                                        sizeBytes: photo.size
                                          ? Number(photo.size) || undefined
                                          : undefined,
                                      },
                                    ].slice(0, 4)
                                  );
                                }}
                                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-500 disabled:opacity-50 shrink-0"
                              >
                                <img loading="lazy" decoding="async"
                                  src={thumb}
                                  alt={photo.name}
                                  referrerPolicy="no-referrer"
                                  className="w-6 h-6 rounded object-cover bg-slate-100"
                                 
                                />
                                <span className="max-w-[100px] truncate">{photo.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                {/* Escrow Pre-Funding Card */}
                {!isEditing && (
                  chargesActive ? (
                    <section className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/55 dark:bg-emerald-950/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fundEscrowNow}
                          onChange={(e) => setFundEscrowNow(e.target.checked)}
                          className="mt-1 w-4 h-4 rounded border-emerald-400"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            Pre-fund Escrow ({formatINR(safeMin)}) for priority verified responses
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                            Available wallet balance: {formatINR(availableBalance)}
                          </div>
                        </div>
                      </label>

                      {needsTopUp && (
                        <button
                          type="button"
                          onClick={onOpenTopUp}
                          className="min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-xl border border-orange-500 bg-white dark:bg-slate-900 text-orange-700 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/40 whitespace-nowrap shrink-0"
                        >
                          Add Funds Now
                        </button>
                      )}
                    </section>
                  ) : (
                    <section className="rounded-2xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/60 dark:bg-sky-950/20 p-4 flex items-center gap-3">
                      <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      <div className="text-xs text-slate-700 dark:text-slate-200">
                        <strong className="text-slate-900 dark:text-white">Free Job Posting Mode Active:</strong>{' '}
                        Admin has waived job charges &amp; escrow locks — you can post and hire workers even with ₹0 Wallet balance.
                      </div>
                    </section>
                  )
                )}

                {/* Ready-to-Publish Summary Card */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Listing Summary Check
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-2.5">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Category</div>
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                        {resolvedCategoryLabel}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-2.5">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Wage Range</div>
                      <div className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 truncate mt-0.5">
                        {previewWageRange.label}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-2.5">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Shift</div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                        {shiftTime || 'Day Shift'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-2.5">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Location</div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                        {location.address ? location.city : 'Pin address in Step 3'}
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            )}
          </form>

          {/* Sticky Bottom Action Footer */}
          <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2">
              {!isRestrictedEdit && step > 1 ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => goToStep((step - 1) as PostJobStep)}
                  className="min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
                >
                  Cancel
                </button>
              )}
              {!isRestrictedEdit && (
                <span className="hidden sm:inline text-xs font-mono tabular-nums text-slate-400">
                  Step {step} of 4
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!isRestrictedEdit && isEditing && step < 4 && (
                <button
                  type="submit"
                  form="post-job-structured-form"
                  disabled={submitting}
                  className="min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 whitespace-nowrap disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Now'}
                </button>
              )}

              {!isRestrictedEdit && step < 4 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="brand-btn min-h-[42px] px-5 py-2 text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs active:scale-[0.98] transition-transform"
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  form="post-job-structured-form"
                  disabled={submitting || (!isRestrictedEdit && needsTopUp)}
                  className="brand-btn min-h-[42px] px-5 py-2 text-xs sm:text-sm font-semibold rounded-xl disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs active:scale-[0.98] transition-transform"
                >
                  <Check className="w-4 h-4" />
                  {submitting
                    ? isEditing
                      ? 'Saving Changes...'
                      : 'Publishing...'
                    : !isOnline
                    ? isEditing
                      ? 'Queue Changes (Offline)'
                      : 'Queue Job (Offline)'
                    : isRestrictedEdit
                    ? 'Save Allowed Updates'
                    : isEditing
                    ? 'Save Job Changes'
                    : 'Publish Job Listing'}
                </button>
              )}
            </div>
          </div>
        </div>

        {confirmPublishOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-post-job-title"
            onClick={() => !submitting && setConfirmPublishOpen(false)}
            className={`fixed inset-0 ${OVERLAY_Z.workspaceConfirm} bg-slate-950/70 p-4 flex items-center justify-center`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl border-2 border-white/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4"
            >
              <div className="space-y-1">
                <h3
                  id="confirm-post-job-title"
                  className="font-display text-lg font-extrabold text-slate-900 dark:text-white"
                >
                  {isRestrictedEdit
                    ? 'Save Allowed Job Updates?'
                    : isEditing
                    ? 'Save Job Changes?'
                    : 'Publish Job Listing?'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isRestrictedEdit
                    ? `Update work details, location, and optional contact settings for "${title.trim()}". Pay and role terms remain locked.`
                    : isEditing
                    ? `Update "${title.trim()}" so nearby workers see your revised pay and shift details.`
                    : `Make "${title.trim()}" live on the Betul job map for verified nearby workers.`}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs space-y-1">
                {isRestrictedEdit ? (
                  <>
                    <div>
                      <span className="text-slate-500">Location:</span>{' '}
                      <strong className="text-slate-900 dark:text-white">{location.address || location.city}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Mobile Number Visibility:</span>{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {contactVisibility === 'public'
                          ? `Public (${employerContactPhone.trim() || 'Not set'})`
                          : 'Private (Only After Approval)'}
                      </strong>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <span className="text-slate-500">Pay Range:</span>{' '}
                      <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                        {previewWageRange.label}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Location:</span>{' '}
                      <strong className="text-slate-900 dark:text-white">{location.address || location.city}</strong>
                    </div>
                  </>
                )}
                {!isEditing && (
                  <div>
                    <span className="text-slate-500">Escrow Lock:</span>{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {fundEscrowNow ? 'Pre-funded from Wallet' : 'Direct Pay / Fund Later'}
                    </strong>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmPublishOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Edit Details
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void executeConfirmedPublish()}
                  className="brand-btn min-h-[40px] px-5 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
                >
                  {submitting
                    ? isEditing
                      ? 'Saving...'
                      : 'Publishing...'
                    : isEditing
                    ? 'Confirm & Save'
                    : 'Confirm & Publish'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </OverlayPortal>
  );
};
