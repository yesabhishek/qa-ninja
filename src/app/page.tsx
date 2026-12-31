import { Start } from '@/components/start';
import { hasKey } from '@/lib/llm';

/** Without a key there's nothing to import into, so setup comes first. `?skip` is for people who signed in another way. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <Start ready={hasKey() || (await searchParams).skip !== undefined} />;
}
