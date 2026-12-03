import type { Metadata } from 'next';
import { bookName } from '@/lib/branding';
import './globals.css';

export const metadata: Metadata = {
  title: { default: bookName, template: `%s · ${bookName}` },
  description: 'Our recipes, with room to make them our own.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><a href="#main" className="skip-link">Skip to content</a>{children}</body></html>;
}
