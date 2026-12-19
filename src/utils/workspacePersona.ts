import type { Job, NetworkIdentity, PublicProfile } from '../types';
import { resolveEffectiveNetworkIdentity } from './commerceAndProfile';

export type WorkspacePersona = 'worker' | 'employer' | 'admin';

export interface ResolvePersonaInput {
  isAdmin: boolean;
  networkIdentity?: NetworkIdentity | null;
  workIntent?: 'hire' | 'work' | null;
  profile?: Pick<PublicProfile, 'isAdmin' | 'isPrimeAdmin' | 'role' | 'networkIdentity'> | null;
}

/**
 * Resolves the active user's workspace persona:
 * - Admins always get the Executive Command Tower (`admin`)
 * - If explicit `workIntent` is provided (`'hire'` or `'work'`), respects it
 *   (so Employees & Freelancers can operate either as Job Seekers or Project Hirers)
 * - Otherwise `worker` gets Worker Field View (`worker`) and hiring identities get `employer`
 */
export function resolveWorkspacePersona(input: ResolvePersonaInput): WorkspacePersona {
  if (input.isAdmin || input.profile?.isAdmin || input.profile?.isPrimeAdmin) {
    return 'admin';
  }
  if (input.workIntent === 'work') return 'worker';
  if (input.workIntent === 'hire') return 'employer';
  const identity: NetworkIdentity =
    input.networkIdentity ??
    (input.profile ? resolveEffectiveNetworkIdentity(input.profile as PublicProfile) : 'worker');
  return identity === 'worker' ? 'worker' : 'employer';
}

/**
 * Strict visibility & privacy guard for maps and job listings.
 * - `employer` ("kaam dene wala") MUST NEVER see other shops' details, shop names,
 *   addresses, or map pins — strictly only `job.employerId === uid`.
 * - `worker` sees all open public jobs (plus any job they own/assigned).
 * - `admin` sees all jobs across the platform for operations oversight.
 */
export function isJobVisibleForPersona(params: {
  job: Pick<Job, 'employerId'>;
  persona: WorkspacePersona;
  uid?: string | null;
}): boolean {
  if (params.persona === 'employer') {
    const cleanUid = String(params.uid || '').trim();
    if (!cleanUid) return false;
    return String(params.job.employerId || '').trim() === cleanUid;
  }
  return true;
}

export function filterJobsForPersonaMap<T extends Pick<Job, 'employerId'>>(params: {
  jobs: T[];
  persona: WorkspacePersona;
  uid?: string | null;
}): T[] {
  if (params.persona === 'employer') {
    const cleanUid = String(params.uid || '').trim();
    if (!cleanUid) return [];
    return params.jobs.filter((job) => String(job.employerId || '').trim() === cleanUid);
  }
  return params.jobs;
}

export interface PersonaUiConfig {
  persona: WorkspacePersona;
  brandSubtitle: string;
  accentHex: string;
  mapTitle: string;
  mapSubtitle: string;
  mapCtaLabel: string;
  mapEmptyTitle: string;
  mapEmptySubtitle: string;
  networkTitle: string;
  networkSubtitle: string;
  defaultNetworkFilter: 'all' | 'worker';
  myWorkTitle: string;
  myWorkDefaultTab: 'shifts' | 'hiring';
  showPostJobFab: boolean;
}

export function getPersonaUiConfig(
  persona: WorkspacePersona,
  identityLabel = 'Shop Owner'
): PersonaUiConfig {
  if (persona === 'admin') {
    return {
      persona: 'admin',
      brandSubtitle: 'Admin Control Tower',
      accentHex: '#d97706',
      mapTitle: 'Operations Map',
      mapSubtitle: 'Live platform oversight across all shops & shifts',
      mapCtaLabel: 'Inspect Job',
      mapEmptyTitle: 'No platform pins match filters',
      mapEmptySubtitle: 'Clear active category or search filters to inspect all platform jobs.',
      networkTitle: 'Platform Members & Directory',
      networkSubtitle: 'Verify members, review KYC & reputation, and inspect activity.',
      defaultNetworkFilter: 'all',
      myWorkTitle: 'My Operations & Shifts',
      myWorkDefaultTab: 'hiring',
      showPostJobFab: true,
    };
  }
  if (persona === 'employer') {
    return {
      persona: 'employer',
      brandSubtitle: `${identityLabel} Studio`,
      accentHex: '#059669',
      mapTitle: 'My Shop & Job Map',
      mapSubtitle: 'Private view — only your own shop pins appear here',
      mapCtaLabel: 'Manage Job',
      mapEmptyTitle: 'No own shop pins yet',
      mapEmptySubtitle:
        'Other shops are kept hidden for privacy. Post your first job to pin your own shop here.',
      networkTitle: 'Find Verified Local Workers',
      networkSubtitle:
        'Browse verified available workers, inspect resumes & trust scores, pin top talent, and invite them directly to your shop shifts.',
      defaultNetworkFilter: 'worker',
      myWorkTitle: 'My Hires & Shop Shifts',
      myWorkDefaultTab: 'hiring',
      showPostJobFab: true,
    };
  }
  return {
    persona: 'worker',
    brandSubtitle: 'Worker Field View',
    accentHex: '#2563eb',
    mapTitle: 'Job Map',
    mapSubtitle: 'Live local shifts & verified shops near you',
    mapCtaLabel: 'View & Apply',
    mapEmptyTitle: 'No jobs shown on map',
    mapEmptySubtitle:
      'Try widening your distance radius or clearing filters to explore nearby shifts.',
    networkTitle: 'Shops & Local Peers',
    networkSubtitle:
      'Connect with verified local shops, contractors, and skilled teammates nearby.',
    defaultNetworkFilter: 'all',
    myWorkTitle: 'My Shifts & Applications',
    myWorkDefaultTab: 'shifts',
    showPostJobFab: false,
  };
}

export interface PersonaSidebarLabels {
  explore: string;
  myWork: string;
  wallet: string;
  referrals: string;
  subscriptions: string;
  network: string;
  settings: string;
  postJobCta: string | null;
}

export function getPersonaSidebarSpec(persona: WorkspacePersona): PersonaSidebarLabels {
  if (persona === 'employer') {
    return {
      explore: 'Hiring Hub',
      myWork: 'My Hires & Jobs',
      wallet: 'Escrow Wallet',
      referrals: 'Referral Tree',
      subscriptions: 'Pro Plans',
      network: 'Find Workers',
      settings: 'Settings',
      postJobCta: 'Post New Job / Shift',
    };
  }
  if (persona === 'admin') {
    return {
      explore: 'Operations Map',
      myWork: 'All Shifts Audit',
      wallet: 'Admin Treasury',
      referrals: 'All Referrals',
      subscriptions: 'Plans & Offers',
      network: 'Member Directory',
      settings: 'System Settings',
      postJobCta: 'Post Platform Job',
    };
  }
  return {
    explore: 'Find Shifts',
    myWork: 'My Shifts',
    wallet: 'My Wallet',
    referrals: 'Referral Tree',
    subscriptions: 'Pro Plans',
    network: 'Shops & Peers',
    settings: 'Settings',
    postJobCta: null,
  };
}
