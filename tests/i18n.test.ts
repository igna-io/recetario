import { describe, expect, it } from 'vitest';
import { createTranslator, locales, parseLocale } from '../src/lib/i18n';
import { sharedMessages } from '../src/lib/messages';
import { recipeMessages } from '../src/lib/recipe-messages';
import { errorMessage, formatDate, RequestError } from '../src/components/api';

const placeholders = (value: string) => [...value.matchAll(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g)].map(match => match[1]).sort();
describe('language preferences and dictionaries', () => {
  it('defaults to English, accepting only supported cookie values', () => {
    for (const value of [undefined, '', 'fr', 'pt', '<script>', '__proto__']) expect(parseLocale(value)).toBe('en');
    for (const locale of locales) expect(parseLocale(locale)).toBe(locale);
  });
  it('has nonempty translations with the same interpolation fields', () => {
    for (const [key, translations] of Object.entries(sharedMessages)) {
      for (const translation of translations) {
        expect(translation.trim(), key).not.toBe('');
        expect(placeholders(translation), key).toEqual(placeholders(key));
      }
    }
    const keys = Object.keys(recipeMessages.en).sort();
    for (const locale of locales) {
      expect(Object.keys(recipeMessages[locale]).sort()).toEqual(keys);
      for (const key of keys as Array<keyof typeof recipeMessages.en>) {
        expect(recipeMessages[locale][key].trim(), key).not.toBe('');
        expect(placeholders(recipeMessages[locale][key]), key).toEqual(placeholders(recipeMessages.en[key]));
      }
    }
  });
  it('interpolates display values without treating them as templates', () => {
    expect(createTranslator('es')('Signed in as {name}.', { name: '{name}' })).toBe('Sesión iniciada como {name}.');
    expect(createTranslator('pt-BR')('Recipes')).toBe('Receitas');
  });
  it('localizes stable API errors without exposing raw database messages', () => {
    const t = createTranslator('es');
    expect(errorMessage(new RequestError('SQL detail', 409, 'version_conflict'), t)).toBe(t('This recipe changed. Reload the latest version before saving.'));
    expect(errorMessage(new Error('private database details'), t)).toBe(t('Something went wrong. Please try again.'));
  });
  it('keeps a cooking date on the same day in every language', () => {
    for (const locale of locales) {
      expect(formatDate('2026-12-07', locale)).toBe(new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date('2026-12-07T12:00:00Z')));
    }
  });
});
