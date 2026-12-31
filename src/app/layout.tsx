import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { Guide } from '@/components/guide';
import { isLocal } from '@/lib/api';
import { modelStatus } from '@/lib/llm';
import '@fontsource-variable/gabarito/index.css';
import '@fontsource-variable/hanken-grotesk/index.css';
import '@fontsource/jetbrains-mono/400.css';
import '../../design/tokens.css';
import '../../design/components.css';
import './app.css';

export const metadata: Metadata = {
  title: { default: 'QA Ninja', template: '%s, QA Ninja' },
  description: 'Reads a repository, writes the test plan and stamps a release verdict.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

/** Applies a chosen theme before the page is drawn. Without one, the system decides. */
const theme = `try{var t=localStorage.getItem('qa-ninja-theme');if(t)document.documentElement.dataset.theme=t}catch(e){}`;

/**
 * Setup comes before every page: until a key is there, all of them show the guide.
 * Put on a website, QA Ninja can't review anything, so there it explains how to run it on your own computer.
 */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const local = isLocal((await headers()).get('host'));
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: theme }} /></head>
      <body>{local && modelStatus().ready ? children : <Guide hosted={!local} />}</body>
    </html>
  );
}
