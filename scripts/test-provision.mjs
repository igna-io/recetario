import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, 'http://127.0.0.1:56521', 'Provisioning tests only run against the isolated local stack.');
assert.equal(process.env.APP_ORIGIN, 'http://127.0.0.1:3050');
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
assert.ok(key && publicKey);
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
const runId = randomUUID();
const directory = resolve('.private', `provision-check-${runId}`);
const script = resolve('scripts/provision-household.mjs');
const file = resolve(directory, 'members.json');
const output = resolve(directory, '.private/household-setup.json');
const members = ['Alex', 'Sam', 'Taylor'].map(name => ({ name, email: `recetario-provision-${name.toLowerCase()}-${runId}@example.test` }));
const created = new Set();
const exec = promisify(execFile);
function checked(result) { if (result.error) throw new Error(`Local provisioning assertion failed (${result.error.code || result.error.status || 'unknown'}).`); return result.data; }
async function provision(input, overrides = {}) {
  await writeFile(file, JSON.stringify(input), { mode: 0o600 });
  await exec(process.execPath, [script, `--members-file=${file}`], { cwd: directory, env: { ...process.env, ...overrides }, maxBuffer: 8192 });
  const result = JSON.parse(await readFile(output, 'utf8'));
  result.members.forEach(member => created.add(member.userId));
  return result;
}
await mkdir(directory, { recursive: true, mode: 0o700 });
const before = checked(await admin.from('household_members').select('*').order('user_id'));
const beforeSettings = checked(await admin.from('cookbook_settings').select('*'));
let completed = false;
try {
  const first = await provision(members.slice(0, 2));
  assert.equal(first.members.length, 2);
  const password = randomBytes(32).toString('base64url');
  const firstUser = first.members[0].userId;
  checked(await admin.auth.admin.updateUserById(firstUser, { password }));
  const third = await provision([members[2]]);
  assert.equal(third.householdId, first.householdId, 'Adding a member without listing earlier members uses the existing book.');
  assert.equal(checked(await admin.from('household_members').select('user_id').in('user_id', [...created])).length, 3);
  const rerun = await provision(members.slice(0, 1));
  assert.equal(rerun.members[0].userId, firstUser);
  const login = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  checked(await login.auth.signInWithPassword({ email: members[0].email, password }));
  assert.equal(checked(await admin.from('household_members').select('user_id').in('user_id', [...created])).length, 3, 'Omitted members remain.');
  checked(await admin.from('household_members').update({ active: false }).eq('user_id', third.members[0].userId));
  await provision([members[2]]);
  assert.equal(checked(await admin.from('household_members').select('active').eq('user_id', third.members[0].userId).single()).active, false, 'Reruns never silently reactivate a disabled member.');
  await assert.rejects(provision(members.slice(0, 1), { COOKBOOK_HOUSEHOLD_ID: randomUUID() }), /does not match/);
  await assert.rejects(provision(members.slice(0, 1), { APP_ORIGIN: 'https://wrong.example' }), /differs/);
  const untouched = checked(await admin.from('household_members').select('*').order('user_id')).filter(row => !created.has(row.user_id));
  assert.deepEqual(untouched, before);
  assert.deepEqual(checked(await admin.from('cookbook_settings').select('*')), beforeSettings.length ? beforeSettings : [{ singleton: true, mcp_audience: `${process.env.APP_ORIGIN}/api/mcp` }]);
  completed = true;
} finally {
  // Also find users created before a partial provisioning failure; never touch other users.
  for (let page = 1; ; page++) {
    const data = checked(await admin.auth.admin.listUsers({ page, perPage: 100 }));
    for (const user of data.users) if (members.some(member => member.email === user.email)) created.add(user.id);
    if (data.users.length < 100) break;
  }
  for (const id of created) checked(await admin.auth.admin.deleteUser(id));
  assert.deepEqual(checked(await admin.from('household_members').select('*').order('user_id')), before);
  if (completed) await rm(directory, { recursive: true });
}
console.log('PASS: Explicit multi-member provisioning, stable IDs/passwords, additive membership, configuration guards, and isolated cleanup.');
