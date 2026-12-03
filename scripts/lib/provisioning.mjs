import { parseArgs } from 'node:util';
import { z } from 'zod';

const membersSchema = z.array(z.strictObject({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  name: z.string().trim().min(1).max(120),
})).min(1).max(100);

export function readMembers(value) {
  const parsed = membersSchema.safeParse(value);
  if (!parsed.success) throw new Error('Members must be a nonempty array of up to 100 {email, name} objects with valid addresses and names.');
  if (new Set(parsed.data.map(member => member.email)).size !== parsed.data.length) throw new Error('Each member must have a different email address.');
  return parsed.data;
}

export function instanceOrigin(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error('Set APP_ORIGIN to the exact website origin.'); }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash || (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) throw new Error('APP_ORIGIN must be an HTTPS origin (HTTP is allowed only on loopback).');
  return url.origin;
}

export function provisionOptions(args, env) {
  const { values } = parseArgs({ args, options: { 'members-file': { type: 'string' } }, allowPositionals: false });
  if (!values['members-file']) throw new Error('Provide --members-file=.private/members.json. No accounts are configured by default.');
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Set the Supabase URL and administrative key in a private environment file.');
  let database;
  try { database = new URL(url); } catch { throw new Error('Invalid Supabase URL.'); }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(database.hostname);
  if (database.username || database.password || database.pathname !== '/' || database.search || database.hash || (database.protocol !== 'https:' && !(local && database.protocol === 'http:'))) throw new Error('Use a Supabase HTTPS URL (HTTP is allowed only on loopback).');
  const householdId = env.COOKBOOK_HOUSEHOLD_ID;
  if (householdId && !z.uuid().safeParse(householdId).success) throw new Error('COOKBOOK_HOUSEHOLD_ID must be a UUID.');
  return { membersFile: values['members-file'], url: database.origin, key, origin: instanceOrigin(env.APP_ORIGIN), householdId };
}

// Decide the destination before creating accounts or updating any settings.
export function selectHousehold(members, users, memberships, requestedId, newId) {
  const selectedUsers = new Set(members.map(member => users.find(user => user.email?.toLowerCase() === member.email)?.id).filter(Boolean));
  const memberHouseholds = new Set(memberships.filter(row => selectedUsers.has(row.user_id)).map(row => row.household_id));
  if (memberHouseholds.size > 1) throw new Error('These members belong to different households. Resolve membership explicitly first.');
  const knownHouseholds = new Set(memberships.map(row => row.household_id));
  if (knownHouseholds.size > 1) throw new Error('This provisioning command supports one household per installation.');
  const existingId = [...knownHouseholds][0];
  if (requestedId && existingId && requestedId !== existingId) throw new Error('Configured household does not match existing membership.');
  return requestedId || existingId || newId;
}
