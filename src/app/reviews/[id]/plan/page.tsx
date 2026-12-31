import type { Metadata } from 'next';
import { ReviewScreen } from '@/components/review';

export const metadata: Metadata = { title: 'Test plan' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ReviewScreen id={(await params).id} view="plan" />;
}
