'use client';
import { Empty, Frame } from '@/components/frame';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <Frame><Empty title="This page couldn’t be shown"><p className="qn-soft">Your reviews are safe on disk.</p><button type="button" className="qn-btn primary" onClick={reset}>Try again</button></Empty></Frame>;
}
