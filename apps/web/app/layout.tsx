import { product } from '@muse/contracts';
import { palettes } from '@muse/design';
import type { ReactNode } from 'react';
import '@fontsource-variable/inter';
import '@fontsource-variable/noto-sans-thai';
import './gallery.css';

export const metadata = { title: product, robots: { index: false } };
function variables(scheme: keyof typeof palettes) {
  return `color-scheme:${scheme};${Object.entries(palettes[scheme])
    .map(([key, value]) => `--${key}:${value}`)
    .join(';')}`;
}
const tokens =
  ':root,[data-preview="light"]{' +
  variables('light') +
  '}' +
  ':root[data-theme="dark"],[data-preview="dark"]{' +
  variables('dark') +
  '}' +
  '@media(prefers-color-scheme:dark){:root[data-theme="system"]{' +
  variables('dark') +
  '}}';

// Run in the document head before the first paint. Only allow known values.
const bootstrap = `try {
 const root = document.documentElement;
 const theme = localStorage.getItem('muse.theme');
 if (theme === 'dark' || theme === 'light') root.dataset.theme = theme;
 if (localStorage.getItem('muse.locale') === 'th') root.lang = 'th';
} catch {}`;

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="system" suppressHydrationWarning>
      <head>
        <style>{tokens}</style>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: constant prepaint script with no interpolated input */}
        <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
