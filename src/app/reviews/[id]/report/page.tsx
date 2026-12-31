import type { Metadata } from 'next';
import { ReviewScreen } from '@/components/review';

export const metadata: Metadata = { title: 'Report' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ReviewScreen id={(await params).id} view="report" />;
}
