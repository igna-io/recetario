// Public settings are fixed when Next.js builds the app. Keep these accesses direct
// so Next can inline the same values in server-rendered and browser components.
export const bookName = process.env.NEXT_PUBLIC_BOOK_NAME?.trim() || 'Recetario';
export const bookMark = (process.env.NEXT_PUBLIC_BOOK_MARK ?? 'R').trim();
export const bookLabel = bookMark && bookName.startsWith(`${bookMark} `)
  ? bookName.slice(bookMark.length).trim()
  : bookName;

function validTimeZone(value: string | undefined) {
  const timeZone = value?.trim() || 'UTC';
  try { return new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone; }
  catch { return 'UTC'; }
}

export const bookTimeZone = validTimeZone(process.env.NEXT_PUBLIC_BOOK_TIMEZONE);
