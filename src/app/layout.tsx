import type { Metadata } from 'next';
import { bookName } from '@/lib/branding';
import { getLocale } from '@/lib/server/locale';
import { createTranslator } from '@/lib/i18n';
import { LocaleProvider } from '@/components/locale-provider';
import './globals.css';

export const metadata: Metadata = {
  title: { default: bookName, template: `%s · ${bookName}` },
  description: 'Our recipes, with room to make them our own.',
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return <html lang={locale}><body><LocaleProvider initialLocale={locale}><a href="#main" className="skip-link">{t('Skip to content')}</a>{children}</LocaleProvider></body></html>;
}
