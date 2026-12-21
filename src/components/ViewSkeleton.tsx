import React from 'react';
import type { AppView } from '../types';

export interface SkeletonBoneProps {
  className?: string;
  delayMs?: number;
  rounded?: 'md' | 'lg' | 'xl' | '2xl' | '3xl' | 'full';
}

const ROUNDED_MAP: Record<NonNullable<SkeletonBoneProps['rounded']>, string> = {
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
  '3xl': 'rounded-3xl',
  full: 'rounded-full',
};

/**
 * GPU-composited Claymorphism shimmer bone matching light, dark, flat,
 * and reduced-motion themes across every Work Workers view.
 */
export const SkeletonBone: React.FC<SkeletonBoneProps> = ({
  className = '',
  delayMs = 0,
  rounded = 'xl',
}) => (
  <span
    aria-hidden="true"
    style={delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined}
    className={`block skeleton-shimmer ${ROUNDED_MAP[rounded]} ${className}`}
  />
);

export const SkeletonCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}> = ({ children, className = '', delayMs = 0 }) => (
  <div
    style={delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined}
    className={`skeleton-card rounded-3xl p-4 sm:p-5 ${className}`}
  >
    {children}
  </div>
);

export const ExploreCardsSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div
    role="status"
    aria-busy="true"
    aria-label="Loading jobs"
    data-testid="skeleton-explore-cards"
    className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-4"
  >
    {Array.from({ length: count }).map((_, idx) => {
      const delay = idx * 65;
      return (
        <SkeletonCard key={idx} delayMs={delay} className="flex flex-col justify-between gap-4 min-h-[176px]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <SkeletonBone className="w-11 h-11 shrink-0" rounded="2xl" delayMs={delay} />
              <div className="space-y-2 flex-1 min-w-0">
                <SkeletonBone className="h-4 w-3/4" rounded="lg" delayMs={delay + 40} />
                <SkeletonBone className="h-3 w-1/2" rounded="lg" delayMs={delay + 70} />
              </div>
            </div>
            <SkeletonBone className="h-7 w-16 shrink-0" rounded="xl" delayMs={delay + 50} />
          </div>
          <div className="space-y-2">
            <SkeletonBone className="h-3 w-full" rounded="lg" delayMs={delay + 80} />
            <SkeletonBone className="h-3 w-2/3" rounded="lg" delayMs={delay + 100} />
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <SkeletonBone className="h-6 w-24" rounded="lg" delayMs={delay + 110} />
            <SkeletonBone className="h-9 w-24" rounded="2xl" delayMs={delay + 130} />
          </div>
        </SkeletonCard>
      );
    })}
    <span className="sr-only">Loading jobs…</span>
  </div>
);

export const ExploreListSkeleton: React.FC<{ count?: number }> = ({ count = 5 }) => (
  <div
    role="status"
    aria-busy="true"
    aria-label="Loading job list"
    data-testid="skeleton-explore-list"
    className="space-y-2.5"
  >
    {Array.from({ length: count }).map((_, idx) => {
      const delay = idx * 55;
      return (
        <SkeletonCard
          key={idx}
          delayMs={delay}
          className="rounded-2xl p-3.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <SkeletonBone className="w-10 h-10 shrink-0" rounded="xl" delayMs={delay} />
            <div className="space-y-2 flex-1 min-w-0">
              <SkeletonBone className="h-3.5 w-2/3 max-w-[260px]" rounded="lg" delayMs={delay + 30} />
              <SkeletonBone className="h-3 w-1/2 max-w-[180px]" rounded="lg" delayMs={delay + 60} />
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <SkeletonBone className="h-6 w-16 hidden sm:block" rounded="lg" delayMs={delay + 70} />
            <SkeletonBone className="h-8 w-20" rounded="xl" delayMs={delay + 90} />
          </div>
        </SkeletonCard>
      );
    })}
    <span className="sr-only">Loading job list…</span>
  </div>
);

export const ExploreSplitSkeleton: React.FC = () => (
  <div
    role="status"
    aria-busy="true"
    aria-label="Loading split map view"
    data-testid="skeleton-explore-split"
    className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
  >
    <div className="lg:col-span-6 lg:order-2 h-[360px] lg:h-[calc(100vh-160px)] min-h-[360px]">
      <SkeletonCard className="h-full flex flex-col justify-between p-4">
        <div className="flex items-center justify-between gap-2">
          <SkeletonBone className="h-7 w-32" rounded="xl" />
          <SkeletonBone className="h-8 w-28" rounded="xl" delayMs={60} />
        </div>
        <div className="flex-1 my-3 rounded-2xl skeleton-shimmer relative overflow-hidden" />
        <div className="flex items-center justify-between gap-2">
          <SkeletonBone className="h-4 w-40" rounded="lg" delayMs={90} />
          <SkeletonBone className="h-8 w-20" rounded="xl" delayMs={120} />
        </div>
      </SkeletonCard>
    </div>
    <div className="lg:col-span-6 lg:order-1 space-y-3">
      <ExploreListSkeleton count={4} />
    </div>
    <span className="sr-only">Loading split map view…</span>
  </div>
);

const KpiRowSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
    {Array.from({ length: count }).map((_, idx) => (
      <SkeletonCard key={idx} delayMs={idx * 55} className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <SkeletonBone className="h-3 w-20" rounded="lg" delayMs={idx * 55} />
          <SkeletonBone className="w-8 h-8" rounded="xl" delayMs={idx * 55 + 30} />
        </div>
        <SkeletonBone className="h-7 w-24" rounded="lg" delayMs={idx * 55 + 60} />
        <SkeletonBone className="h-2.5 w-16" rounded="lg" delayMs={idx * 55 + 90} />
      </SkeletonCard>
    ))}
  </div>
);

const HeaderBarSkeleton: React.FC = () => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div className="space-y-2 min-w-0">
      <SkeletonBone className="h-6 w-48 max-w-[65vw]" rounded="xl" />
      <SkeletonBone className="h-3.5 w-64 max-w-[80vw]" rounded="lg" delayMs={45} />
    </div>
    <div className="flex items-center gap-2 shrink-0">
      <SkeletonBone className="h-10 w-24" rounded="2xl" delayMs={60} />
      <SkeletonBone className="h-10 w-28" rounded="2xl" delayMs={90} />
    </div>
  </div>
);

export const ViewSkeleton: React.FC<{ view: AppView }> = ({ view }) => {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={`Loading ${view.replace(/_/g, ' ')}`}
      data-testid={`view-skeleton-${view}`}
      data-skeleton-active="true"
      className="space-y-5 min-w-0 skeleton-enter"
    >
      {view === 'explore' && (
        <>
          <SkeletonCard className="p-3.5 sm:p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <SkeletonBone className="h-11 md:col-span-6" rounded="2xl" />
              <SkeletonBone className="h-11 md:col-span-4" rounded="2xl" delayMs={45} />
              <SkeletonBone className="h-11 md:col-span-2" rounded="2xl" delayMs={80} />
            </div>
            <div className="flex items-center gap-2 overflow-hidden">
              {['w-16', 'w-20', 'w-24', 'w-16', 'w-20'].map((widthCls, i) => (
                <SkeletonBone
                  key={i}
                  className={`h-8 shrink-0 ${widthCls}`}
                  rounded="xl"
                  delayMs={i * 40}
                />
              ))}
            </div>
          </SkeletonCard>
          <ExploreCardsSkeleton count={6} />
        </>
      )}

      {view === 'wallet' && (
        <>
          <HeaderBarSkeleton />
          <SkeletonCard className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2.5">
                <SkeletonBone className="h-3.5 w-28" rounded="lg" />
                <SkeletonBone className="h-10 w-48" rounded="xl" delayMs={40} />
                <SkeletonBone className="h-3 w-40" rounded="lg" delayMs={70} />
              </div>
              <div className="flex items-center gap-2.5">
                <SkeletonBone className="h-11 w-28" rounded="2xl" delayMs={60} />
                <SkeletonBone className="h-11 w-28" rounded="2xl" delayMs={100} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-2">
              <SkeletonBone className="h-16" rounded="2xl" delayMs={80} />
              <SkeletonBone className="h-16" rounded="2xl" delayMs={120} />
              <SkeletonBone className="h-16" rounded="2xl" delayMs={160} />
            </div>
          </SkeletonCard>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <SkeletonCard className="lg:col-span-7 space-y-3 min-h-[240px]">
              <SkeletonBone className="h-4 w-36" rounded="lg" />
              <SkeletonBone className="h-44 w-full" rounded="2xl" delayMs={60} />
            </SkeletonCard>
            <SkeletonCard className="lg:col-span-5 space-y-3">
              <SkeletonBone className="h-4 w-32" rounded="lg" />
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-center justify-between gap-3 py-1">
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <SkeletonBone className="w-9 h-9 shrink-0" rounded="xl" delayMs={i * 45} />
                    <div className="space-y-1.5 flex-1">
                      <SkeletonBone className="h-3.5 w-2/3" rounded="lg" delayMs={i * 45 + 30} />
                      <SkeletonBone className="h-2.5 w-1/2" rounded="lg" delayMs={i * 45 + 60} />
                    </div>
                  </div>
                  <SkeletonBone className="h-5 w-16 shrink-0" rounded="lg" delayMs={i * 45 + 40} />
                </div>
              ))}
            </SkeletonCard>
          </div>
        </>
      )}

      {view === 'admin' && (
        <>
          <HeaderBarSkeleton />
          <KpiRowSkeleton count={4} />
          <SkeletonCard className="p-2.5 flex items-center gap-2 overflow-hidden">
            {[0, 1, 2, 3, 4].map((i) => (
              <SkeletonBone key={i} className="h-9 w-24 shrink-0" rounded="xl" delayMs={i * 40} />
            ))}
          </SkeletonCard>
          <SkeletonCard className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SkeletonBone className="h-10 w-64 max-w-full" rounded="2xl" />
              <SkeletonBone className="h-10 w-32" rounded="2xl" delayMs={60} />
            </div>
            <div className="space-y-2.5 pt-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center justify-between gap-3 py-2 border-b border-slate-200/50 dark:border-slate-800/60 last:border-b-0">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <SkeletonBone className="w-10 h-10 shrink-0" rounded="full" delayMs={i * 50} />
                    <div className="space-y-1.5 flex-1">
                      <SkeletonBone className="h-3.5 w-1/2 max-w-[240px]" rounded="lg" delayMs={i * 50 + 25} />
                      <SkeletonBone className="h-2.5 w-1/3 max-w-[160px]" rounded="lg" delayMs={i * 50 + 50} />
                    </div>
                  </div>
                  <SkeletonBone className="h-8 w-20 shrink-0" rounded="xl" delayMs={i * 50 + 60} />
                </div>
              ))}
            </div>
          </SkeletonCard>
        </>
      )}

      {(view === 'my_work' || view === 'network' || view === 'referrals' || view === 'subscriptions') && (
        <>
          <HeaderBarSkeleton />
          <div className="flex items-center gap-2 overflow-hidden">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBone key={i} className="h-10 w-28 shrink-0" rounded="2xl" delayMs={i * 45} />
            ))}
          </div>
          {view === 'my_work' && <KpiRowSkeleton count={4} />}
          <ExploreCardsSkeleton count={view === 'network' ? 6 : 3} />
        </>
      )}

      {view === 'profile' && (
        <>
          <SkeletonCard className="p-0 overflow-hidden">
            <SkeletonBone className="h-36 sm:h-44 w-full" rounded="lg" />
            <div className="p-5 flex flex-wrap items-end justify-between gap-4 -mt-10 relative">
              <div className="flex items-end gap-4">
                <SkeletonBone className="w-20 h-20 sm:w-24 sm:h-24 ring-4 ring-white dark:ring-slate-900 shrink-0" rounded="3xl" />
                <div className="space-y-2 pb-1">
                  <SkeletonBone className="h-5 w-40" rounded="lg" delayMs={40} />
                  <SkeletonBone className="h-3.5 w-28" rounded="lg" delayMs={70} />
                </div>
              </div>
              <SkeletonBone className="h-10 w-32" rounded="2xl" delayMs={100} />
            </div>
          </SkeletonCard>
          <SkeletonCard className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <SkeletonBone key={i} className="h-9 w-9 shrink-0" rounded="xl" delayMs={i * 40} />
              ))}
            </div>
            <SkeletonBone className="h-9 w-24 shrink-0" rounded="xl" delayMs={120} />
          </SkeletonCard>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <SkeletonCard className="lg:col-span-5 space-y-3 min-h-[200px]">
              <SkeletonBone className="h-4 w-32" rounded="lg" />
              <SkeletonBone className="h-3.5 w-full" rounded="lg" delayMs={50} />
              <SkeletonBone className="h-3.5 w-5/6" rounded="lg" delayMs={80} />
              <SkeletonBone className="h-3.5 w-2/3" rounded="lg" delayMs={110} />
            </SkeletonCard>
            <SkeletonCard className="lg:col-span-7 space-y-3 min-h-[200px]">
              <SkeletonBone className="h-4 w-40" rounded="lg" />
              <div className="grid grid-cols-2 gap-3 pt-1">
                <SkeletonBone className="h-16" rounded="2xl" delayMs={60} />
                <SkeletonBone className="h-16" rounded="2xl" delayMs={90} />
                <SkeletonBone className="h-16" rounded="2xl" delayMs={120} />
                <SkeletonBone className="h-16" rounded="2xl" delayMs={150} />
              </div>
            </SkeletonCard>
          </div>
        </>
      )}

      {view === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 xl:col-span-4 space-y-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <SkeletonCard key={i} delayMs={i * 45} className="p-3.5 flex items-center gap-3 rounded-2xl">
                <SkeletonBone className="w-10 h-10 shrink-0" rounded="xl" delayMs={i * 45} />
                <div className="space-y-1.5 flex-1">
                  <SkeletonBone className="h-3.5 w-2/3" rounded="lg" delayMs={i * 45 + 30} />
                  <SkeletonBone className="h-2.5 w-1/2" rounded="lg" delayMs={i * 45 + 60} />
                </div>
              </SkeletonCard>
            ))}
          </div>
          <div className="lg:col-span-7 xl:col-span-8 space-y-4">
            <SkeletonCard className="space-y-4 min-h-[340px]">
              <HeaderBarSkeleton />
              <div className="space-y-3 pt-2">
                <SkeletonBone className="h-12 w-full" rounded="2xl" delayMs={60} />
                <SkeletonBone className="h-12 w-full" rounded="2xl" delayMs={100} />
                <SkeletonBone className="h-24 w-full" rounded="2xl" delayMs={140} />
              </div>
            </SkeletonCard>
          </div>
        </div>
      )}

      {(view === 'resume' || view === 'apply_job') && (
        <div className="max-w-3xl mx-auto space-y-4">
          <SkeletonCard className="p-6 space-y-4">
            <HeaderBarSkeleton />
            <div className="space-y-3 pt-2">
              <SkeletonBone className="h-4 w-full" rounded="lg" />
              <SkeletonBone className="h-4 w-5/6" rounded="lg" delayMs={50} />
              <SkeletonBone className="h-4 w-2/3" rounded="lg" delayMs={90} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              <SkeletonBone className="h-20" rounded="2xl" delayMs={110} />
              <SkeletonBone className="h-20" rounded="2xl" delayMs={140} />
            </div>
          </SkeletonCard>
        </div>
      )}

      <span className="sr-only">Loading view…</span>
    </div>
  );
};
