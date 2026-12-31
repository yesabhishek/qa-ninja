'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error('QA Ninja isn’t answering. Check that it’s still running in your terminal.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? 'Something in QA Ninja failed. The terminal has the details.');
  return body as T;
}

export const send = <T,>(url: string, method: string, body?: unknown) =>
  call<T>(url, { method, ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });

/** Loads a URL (or nothing, for null) and, while `every` returns a number, keeps it fresh at that interval. */
export function useLive<T>(url: string | null, every: (data: T | null) => number | null = () => null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const pace = useRef(every);
  pace.current = every;
  const reload = useCallback(() => setTurn((n) => n + 1), []);
  useEffect(() => {
    if (url === null) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      let wait: number | null;
      try {
        const next = await call<T>(url);
        if (stop) return;
        setData(next);
        setError(null);
        wait = pace.current(next);
      } catch (e) {
        if (stop) return;
        setError((e as Error).message);
        wait = pace.current(null);
      }
      if (wait !== null) timer = setTimeout(tick, wait);
    };
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [url, turn]);
  return { data, error, reload, setData };
}
