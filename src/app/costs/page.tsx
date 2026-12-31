import type { Metadata } from 'next';
import { Costs } from '@/components/costs';

export const metadata: Metadata = { title: 'Costs and budget' };
export default function Page() {
  return <Costs />;
}
