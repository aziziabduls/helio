import { Skeleton } from '@/components/ui/skeleton';

export function EventCardSkeletonList({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-white/[0.08] bg-[#11141c] p-4 flex items-center justify-between gap-4"
        >
          <div className="flex items-start gap-4 flex-1 min-w-0">
            <Skeleton className="w-20 h-24 sm:w-24 sm:h-28 rounded-xl bg-white/[0.07] flex-shrink-0" />
            <div className="flex-1 min-w-0 space-y-2.5 py-1">
              <Skeleton className="h-3.5 w-24 bg-white/[0.07]" />
              <Skeleton className="h-5 w-3/4 bg-white/[0.08]" />
              <Skeleton className="h-3.5 w-1/2 bg-white/[0.06]" />
              <div className="flex items-center gap-2 pt-1">
                <Skeleton className="w-5 h-5 rounded-full bg-white/[0.07]" />
                <Skeleton className="h-3 w-28 bg-white/[0.06]" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function TimelineSkeleton({ sections = 2 }: { sections?: number }) {
  return (
    <div className="space-y-8">
      {Array.from({ length: sections }).map((_, idx) => (
        <div key={idx} className="space-y-3">
          <div className="flex items-center gap-3">
            <Skeleton className="h-4 w-28 bg-white/[0.08]" />
            <Skeleton className="h-3.5 w-16 bg-white/[0.05]" />
          </div>
          <EventCardSkeletonList count={2} />
        </div>
      ))}
    </div>
  );
}

export function EventSearchSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="p-2 space-y-1.5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 p-2.5 rounded-xl">
          <Skeleton className="w-10 h-10 rounded-lg bg-white/[0.07] flex-shrink-0" />
          <div className="flex-1 min-w-0 space-y-1.5">
            <Skeleton className="h-3.5 w-2/3 bg-white/[0.08]" />
            <Skeleton className="h-3 w-1/3 bg-white/[0.05]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProfilePageSkeleton() {
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-10 pb-24 space-y-8">
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 sm:gap-7">
        <Skeleton className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white/[0.07] flex-shrink-0" />
        <div className="space-y-2.5 flex-1 w-full">
          <div className="flex items-center justify-between gap-4">
            <Skeleton className="h-7 w-44 bg-white/[0.08]" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-16 rounded-full bg-white/[0.07]" />
              <Skeleton className="h-7 w-7 rounded-full bg-white/[0.07]" />
            </div>
          </div>
          <Skeleton className="h-4 w-28 bg-white/[0.06]" />
          <Skeleton className="h-3.5 w-36 bg-white/[0.05]" />
          <div className="flex items-center gap-4 pt-1">
            <Skeleton className="h-4 w-16 bg-white/[0.07]" />
            <Skeleton className="h-4 w-20 bg-white/[0.07]" />
            <Skeleton className="h-4 w-20 bg-white/[0.07]" />
          </div>
        </div>
      </div>

      <div className="border-b border-white/[0.08] pb-3 flex items-center gap-8">
        <Skeleton className="h-4 w-24 bg-white/[0.08]" />
        <Skeleton className="h-4 w-24 bg-white/[0.06]" />
        <Skeleton className="h-4 w-24 bg-white/[0.06]" />
      </div>

      <EventCardSkeletonList count={3} />
    </div>
  );
}

export function CalendarPageSkeleton() {
  return (
    <div className="pb-24">
      <div className="relative h-56 sm:h-64 w-full bg-[#11141c] border-b border-white/[0.08]" />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 -mt-12 relative z-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-end gap-4">
            <Skeleton className="w-24 h-24 rounded-2xl bg-white/[0.08] border border-white/[0.1]" />
            <div className="space-y-2 pb-1">
              <Skeleton className="h-7 w-52 bg-white/[0.08]" />
              <Skeleton className="h-3.5 w-32 bg-white/[0.06]" />
            </div>
          </div>
          <Skeleton className="h-10 w-40 rounded-xl bg-white/[0.08]" />
        </div>
        <Skeleton className="h-4 w-2/3 bg-white/[0.06]" />
        <TimelineSkeleton sections={2} />
      </div>
    </div>
  );
}

export function ManageEventSkeleton() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-20 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-5 w-28 bg-white/[0.07]" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-lg bg-white/[0.07]" />
          <Skeleton className="h-9 w-28 rounded-lg bg-white/[0.07]" />
        </div>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#11141c] p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4 flex-1">
            <Skeleton className="w-16 h-20 rounded-xl bg-white/[0.07] flex-shrink-0" />
            <div className="space-y-2.5 flex-1">
              <Skeleton className="h-3.5 w-40 bg-white/[0.06]" />
              <Skeleton className="h-8 w-3/4 max-w-md bg-white/[0.08]" />
              <Skeleton className="h-3.5 w-56 bg-white/[0.06]" />
            </div>
          </div>
          <Skeleton className="h-24 w-full lg:w-80 rounded-xl bg-[#0b0d14] border border-white/[0.06]" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl border border-white/[0.08] bg-[#11141c] p-5 space-y-3"
          >
            <Skeleton className="h-3.5 w-24 bg-white/[0.06]" />
            <Skeleton className="h-7 w-12 bg-white/[0.08]" />
            <Skeleton className="h-3 w-28 bg-white/[0.05]" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#11141c] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-44 bg-white/[0.08]" />
          <Skeleton className="h-9 w-32 rounded-lg bg-white/[0.08]" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="lg:col-span-5 aspect-[4/3] rounded-xl bg-[#0b0d14]" />
          <Skeleton className="lg:col-span-7 h-64 rounded-xl bg-[#0b0d14]" />
        </div>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#11141c] p-5 space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 py-2">
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-40 bg-white/[0.08]" />
              <Skeleton className="h-3 w-48 bg-white/[0.05]" />
            </div>
            <Skeleton className="h-6 w-24 rounded-md bg-white/[0.07]" />
            <Skeleton className="h-8 w-8 rounded-lg bg-white/[0.07]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EventDetailSkeleton() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-24">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12">
        <div className="md:col-span-5 space-y-5">
          <Skeleton className="aspect-[3/4] w-full rounded-2xl bg-white/[0.08]" />
          <div className="rounded-2xl border border-white/[0.08] bg-[#11141c] p-4 space-y-3">
            <Skeleton className="h-3 w-20 bg-white/[0.06]" />
            <div className="flex items-center gap-3">
              <Skeleton className="w-9 h-9 rounded-full bg-white/[0.08]" />
              <Skeleton className="h-4 w-32 bg-white/[0.08]" />
            </div>
          </div>
        </div>
        <div className="md:col-span-7 space-y-6">
          <div className="space-y-3">
            <Skeleton className="h-6 w-24 rounded-full bg-white/[0.07]" />
            <Skeleton className="h-10 w-4/5 bg-white/[0.09]" />
            <Skeleton className="h-5 w-1/2 bg-white/[0.06]" />
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#11141c] p-5 space-y-4">
            <Skeleton className="h-5 w-36 bg-white/[0.08]" />
            <Skeleton className="h-11 w-full rounded-xl bg-white/[0.08]" />
          </div>
          <div className="space-y-2.5 pt-2">
            <Skeleton className="h-4 w-28 bg-white/[0.07]" />
            <Skeleton className="h-4 w-full bg-white/[0.05]" />
            <Skeleton className="h-4 w-11/12 bg-white/[0.05]" />
            <Skeleton className="h-4 w-3/4 bg-white/[0.05]" />
          </div>
        </div>
      </div>
    </div>
  );
}
