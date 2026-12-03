import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('book date display', () => {
  it('uses the configured timezone for recorded timestamps without moving cooking dates', async () => {
    vi.stubEnv('NEXT_PUBLIC_BOOK_TIMEZONE', 'America/Los_Angeles');
    vi.resetModules();
    const { formatDate } = await import('@/components/api');
    expect(formatDate('2026-12-03T01:00:00Z')).toBe('Dec 2, 2026');
    expect(formatDate('2026-12-03')).toBe('Dec 3, 2026');
  });

  it('falls back to UTC for an invalid timezone', async () => {
    vi.stubEnv('NEXT_PUBLIC_BOOK_TIMEZONE', 'Not/A_Timezone');
    vi.resetModules();
    const { formatDate } = await import('@/components/api');
    expect(formatDate('2026-12-03T01:00:00Z')).toBe('Dec 3, 2026');
  });
});
