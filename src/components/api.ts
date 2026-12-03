import { bookTimeZone } from '@/lib/branding';
export class RequestError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
export async function readResponse<T>(response: Response): Promise<T> {
  const value = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(typeof value.error === 'string' ? value.error : 'Something went wrong. Please try again.', response.status);
  return value as T;
}
export function formatDate(value: string) {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: dateOnly ? 'UTC' : bookTimeZone }).format(new Date(dateOnly ? `${value}T12:00:00Z` : value));
}
