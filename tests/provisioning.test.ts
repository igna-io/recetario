import { describe, expect, it } from 'vitest';
import { readMembers, provisionOptions, selectHousehold } from '../scripts/lib/provisioning.mjs';
import { assertDeploymentTarget } from '../scripts/lib/deployment-target.mjs';

const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', SUPABASE_SECRET_KEY: 'test-only', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-only-public', APP_ORIGIN: 'https://recipes.example' };
describe('explicit household provisioning', () => {
  it('requires explicit input and rejects invalid/duplicate member records', () => {
    expect(() => provisionOptions([], env)).toThrow('members-file');
    expect(() => readMembers([])).toThrow('nonempty');
    expect(() => readMembers([{ email: 'missing-at', name: 'Alex' }])).toThrow('valid');
    expect(() => readMembers([{ email: 'alex@example.test', name: 'Alex', password: 'unwanted' }])).toThrow('objects');
    expect(() => readMembers([{ email: 'Alex@example.test', name: 'Alex' }, { email: 'alex@example.test', name: 'Duplicate' }])).toThrow('different');
    expect(readMembers([{ email: ' Alex@example.test ', name: ' Alex ' }])).toEqual([{ email: 'alex@example.test', name: 'Alex' }]);
  });
  it('uses the existing household when adding a previously unknown member', () => {
    const existing = [{ user_id: 'existing-user', household_id: 'existing-book', active: true }];
    expect(selectHousehold([{ email: 'new@example.test' }], [], existing, undefined, 'new-book')).toBe('existing-book');
    expect(() => selectHousehold([], [], existing, 'wrong-book', 'new-book')).toThrow('does not match');
    expect(() => selectHousehold([], [], [...existing, { user_id: 'second', household_id: 'other-book' }], undefined, 'new-book')).toThrow('one household');
  });
  it('rejects invalid or unsafe configuration before creating accounts', () => {
    const args = ['--members-file=.private/members.json'];
    expect(() => provisionOptions(args, { ...env, APP_ORIGIN: 'https://recipes.example/path' })).toThrow('origin');
    expect(() => provisionOptions(args, { ...env, NEXT_PUBLIC_SUPABASE_URL: 'http://remote.example' })).toThrow('HTTPS');
    expect(() => provisionOptions(args, { ...env, COOKBOOK_HOUSEHOLD_ID: 'invalid' })).toThrow('UUID');
  });
});

describe('manual deployment test boundaries', () => {
  const args = ['--expect-project-ref=abcdefghijklmnopqrst', '--expect-origin=https://recipes.example'];
  it('requires independent exact targets and refuses all CI runs', () => {
    expect(() => assertDeploymentTarget(args, env)).not.toThrow();
    expect(() => assertDeploymentTarget([], env)).toThrow('explicitly');
    expect(() => assertDeploymentTarget(args, { ...env, CI: 'true' })).toThrow('manual');
    expect(() => assertDeploymentTarget(args, { ...env, APP_ORIGIN: 'https://different.example' })).toThrow('does not match');
    expect(() => assertDeploymentTarget(args, { ...env, NEXT_PUBLIC_SUPABASE_URL: 'https://different.supabase.co' })).toThrow('does not match');
    expect(() => assertDeploymentTarget(['--expect-project-ref=abcdefghijklmnopqrst', '--expect-origin=http://127.0.0.1:3050'], env)).toThrow('HTTPS');
  });
});
