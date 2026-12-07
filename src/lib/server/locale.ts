import 'server-only';
import { cookies } from 'next/headers';
import { createTranslator, localeCookie, parseLocale } from '../i18n';

export async function getLocale() { return parseLocale((await cookies()).get(localeCookie)?.value); }
export async function getTranslator() { return createTranslator(await getLocale()); }
