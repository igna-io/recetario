'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createTranslator, localeCookie, localeNames, locales, parseLocale, type Locale, type Translator } from '@/lib/i18n';

const LocaleContext = createContext<{ locale: Locale; t: Translator; setLocale: (locale: Locale) => void }>({ locale: 'en', t: createTranslator('en'), setLocale: () => {} });
export function LocaleProvider({ initialLocale, children }: { initialLocale: Locale; children: React.ReactNode }) {
  const [locale, updateLocale] = useState(initialLocale);
  const router = useRouter();
  useEffect(() => { updateLocale(initialLocale); }, [initialLocale]);
  const setLocale = useCallback((value: Locale) => {
    const next = parseLocale(value);
    document.cookie = `${localeCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
    document.documentElement.lang = next;
    updateLocale(next);
    const url = new URL(window.location.href);
    // A new global preference also resets a recipe-only reading override.
    if (url.searchParams.has('locale') || url.searchParams.has('translationRevision')) {
      url.searchParams.delete('locale'); url.searchParams.delete('translationRevision');
      router.replace(`${url.pathname}${url.search}${url.hash}`, { scroll: false });
    } else router.refresh();
  }, [router]);
  const value = useMemo(() => ({ locale, t: createTranslator(locale), setLocale }), [locale, setLocale]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}
export const useLocale = () => useContext(LocaleContext);
export function LanguageSwitcher() {
  const { locale, t, setLocale } = useLocale();
  return <div className="flex flex-wrap items-center gap-1 text-xs" role="group" aria-label={t('Language')}>
    {locales.map(language => <button type="button" key={language} lang={language} aria-pressed={locale === language} onClick={() => setLocale(language)} className={`min-h-9 rounded-md px-2 transition-colors hover:bg-black/5 ${locale === language ? 'bg-black/5 font-semibold underline underline-offset-4' : 'muted'}`}>{localeNames[language]}</button>)}
  </div>;
}
