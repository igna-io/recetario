import { bookTimeZone } from '@/lib/branding';
import { hasMessage, type Locale, type MessageKey, type Translator } from '@/lib/i18n';
export class RequestError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}
export async function readResponse<T>(response: Response): Promise<T> {
  const value = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(typeof value.error === 'string' ? value.error : 'Something went wrong. Please try again.', response.status, typeof value.code === 'string' ? value.code : undefined);
  return value as T;
}
export function formatDate(value: string, locale: Locale = 'en') {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric', timeZone: dateOnly ? 'UTC' : bookTimeZone }).format(new Date(dateOnly ? `${value}T12:00:00Z` : value));
}
const errorMessages: Record<string, MessageKey> = {
  version_conflict: 'This recipe changed. Reload the latest version before saving.',
  translation_conflict: 'This translation changed. Reload it before saving.',
  translation_version_conflict: 'This translation changed. Reload it before saving.',
  scope_required: 'Choose which variations this change applies to before saving.',
  scope_mismatch: 'Choose which variations this change applies to before saving.',
  variation_conflict: 'This recipe changed. Reload the latest version before saving.',
  idempotency_conflict: 'This request key was already used for a different change.',
  forbidden: 'Your account does not have access to this book.',
  unauthorized: 'Sign in again to continue.',
  not_found: 'This recipe or version could not be found.',
  invalid_request: 'Check the form and try again.',
};
export function errorMessage(cause: unknown, t: Translator, fallback: MessageKey = 'Something went wrong. Please try again.') {
  if (cause instanceof RequestError && cause.code && errorMessages[cause.code]) return t(errorMessages[cause.code]);
  return cause instanceof Error && hasMessage(cause.message) ? t(cause.message) : t(fallback);
}
