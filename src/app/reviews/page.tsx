import type { Metadata } from 'next';
import { AllReviews } from '@/components/reviews';

export const metadata: Metadata = { title: 'Your reviews' };

export default function Page() {
  return <AllReviews />;
}
