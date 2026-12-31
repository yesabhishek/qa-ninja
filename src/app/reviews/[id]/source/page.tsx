import type { Metadata } from 'next';
import { SourceFile } from '@/components/source';

export const metadata: Metadata = { title: 'Source' };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ path?: string | string[]; lines?: string | string[] }> }) {
  const { path, lines } = await searchParams;
  const [start = 0, end = start] = String(lines ?? '').split('-').map((n) => Number.parseInt(n, 10) || 0);
  return <SourceFile id={(await params).id} path={String(path ?? '')} start={start} end={Math.max(start, end)} />;
}
