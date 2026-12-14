import { product } from '@muse/contracts';
import type { ReactNode } from 'react';

export const metadata = { title: product, robots: { index: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
