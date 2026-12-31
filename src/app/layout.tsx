import type { Metadata, Viewport } from 'next';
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

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: theme }} /></head>
      <body>{children}</body>
    </html>
  );
}
