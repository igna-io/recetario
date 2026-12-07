import { sharedMessages } from './messages';
import { recipeMessages } from './recipe-messages';

export const locales = ['en', 'es', 'pt-BR'] as const;
export type Locale = typeof locales[number];
export const localeNames: Record<Locale, string> = { en: 'English', es: 'Español', 'pt-BR': 'Português' };
export const localeCookie = 'recetario_locale';
export function parseLocale(value: unknown): Locale {
  return locales.includes(value as Locale) ? value as Locale : 'en';
}
export type MessageKey = keyof typeof sharedMessages | keyof typeof recipeMessages.en;
export type Translator = (key: MessageKey, values?: Record<string, string | number>) => string;
export function hasMessage(key: string): key is MessageKey { return Object.hasOwn(sharedMessages, key) || Object.hasOwn(recipeMessages.en, key); }
export function createTranslator(locale: Locale): Translator {
  return (key, values = {}) => {
    let text: string = key;
    if (Object.hasOwn(sharedMessages, key)) {
      const translations = sharedMessages[key as keyof typeof sharedMessages];
      if (locale !== 'en') text = translations[locale === 'es' ? 0 : 1];
    } else text = recipeMessages[locale][key as keyof typeof recipeMessages.en] ?? key;
    return text.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (match, name: string) => String(values[name] ?? match));
  };
}
