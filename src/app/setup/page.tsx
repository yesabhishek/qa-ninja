import type { Metadata } from 'next';
import { Setup } from '@/components/setup';

export const metadata: Metadata = { title: 'Setup' };

export default function Page() {
  return <Setup />;
}
