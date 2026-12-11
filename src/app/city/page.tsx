'use client';

import CityEventsView from '@/components/CityEventsView';
import { TimelineSkeleton } from '@/components/PageSkeletons';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

function CityPageContent() {
  const searchParams = useSearchParams();
  const cityParam = searchParams.get('city') || 'San Francisco';

  return <CityEventsView initialCity={cityParam} />;
}

export default function CityPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-10 pb-24">
          <TimelineSkeleton sections={2} />
        </div>
      }
    >
      <CityPageContent />
    </Suspense>
  );
}
