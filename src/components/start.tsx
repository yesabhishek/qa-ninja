'use client';
import { useState } from 'react';
import { Guide } from './guide';
import { NewReview } from './new-review';

export function Start({ ready: first }: { ready: boolean }) {
  const [ready, setReady] = useState(first);
  return ready ? <NewReview /> : <Guide onReady={() => setReady(true)} />;
}
