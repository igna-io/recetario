import type { CookingNote } from './contracts';

/** Mirrors the cooking timeline: dated entries first, then undated observations. */
export function sortCookingNotes(notes: CookingNote[]): CookingNote[] {
  return [...notes].sort((a, b) => {
    if (a.cookedOn !== b.cookedOn) {
      if (!a.cookedOn) return 1;
      if (!b.cookedOn) return -1;
      return b.cookedOn.localeCompare(a.cookedOn);
    }
    return b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
  });
}

export function mergeCookingNotes(previous: CookingNote[], incoming: CookingNote[]): CookingNote[] {
  return sortCookingNotes([...new Map([...previous, ...incoming].map(note => [note.id, note])).values()]);
}
