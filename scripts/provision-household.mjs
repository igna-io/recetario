import { createClient } from '@supabase/supabase-js';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, chmod } from 'node:fs/promises';
import { resolve } from 'node:path';
import { provisionOptions, readMembers, selectHousehold } from './lib/provisioning.mjs';

async function main() {
  const options = provisionOptions(process.argv.slice(2), process.env);
  const members = readMembers(JSON.parse(await readFile(options.membersFile, 'utf8')));
  const client = createClient(options.url, options.key, { auth: { persistSession: false, autoRefreshToken: false } });
  function checked(result, action) {
    if (result.error) throw new Error(`${action} failed (${result.error.code || result.error.status || 'unknown'}).`);
    return result.data;
  }
  const audience = `${options.origin}/api/mcp`;
  const settings = checked(await client.from('cookbook_settings').select('mcp_audience').eq('singleton', true).maybeSingle(), 'Read canonical MCP resource');
  if (settings && settings.mcp_audience !== audience) throw new Error('APP_ORIGIN differs from the existing MCP resource. Resolve the installation configuration before provisioning.');
  const users = [];
  for (let page = 1; ; page++) {
    const data = checked(await client.auth.admin.listUsers({ page, perPage: 100 }), 'List members');
    users.push(...data.users);
    if (data.users.length < 100) break;
  }
  const memberships = [];
  for (let offset = 0; ; offset += 100) {
    const rows = checked(await client.from('household_members').select('household_id,user_id,active').order('user_id').range(offset, offset + 99), 'Read household');
    memberships.push(...rows);
    if (rows.length < 100) break;
  }
  const householdId = selectHousehold(members, users, memberships, options.householdId, randomUUID());
  const resolvedMembers = [];
  for (const member of members) {
    let user = users.find(user => user.email?.toLowerCase() === member.email);
    if (!user) {
      const created = checked(await client.auth.admin.createUser({ email: member.email, email_confirm: true, password: randomBytes(48).toString('base64url'), user_metadata: { display_name: member.name } }), 'Create household member');
      user = created.user;
    }
    resolvedMembers.push({ ...member, userId: user.id });
  }
  if (!settings) checked(await client.from('cookbook_settings').insert({ singleton: true, mcp_audience: audience }), 'Configure canonical MCP resource');
  checked(await client.from('household_members').upsert(resolvedMembers.map(member => ({
    household_id: householdId, user_id: member.userId, display_name: member.name,
    active: memberships.find(row => row.user_id === member.userId)?.active ?? true,
  })), { onConflict: 'household_id,user_id' }), 'Save household membership');
  const setup = [];
  for (const member of resolvedMembers) {
    const data = checked(await client.auth.admin.generateLink({ type: 'recovery', email: member.email, options: { redirectTo: `${options.origin}/auth/callback` } }), 'Generate password setup link');
    const link = new URL('/auth/callback', options.origin);
    link.searchParams.set('token_hash', data.properties.hashed_token);
    link.searchParams.set('type', 'recovery');
    setup.push({ ...member, setupUrl: link.href });
  }
  const directory = resolve('.private');
  await mkdir(directory, { recursive: true, mode: 0o700 }); await chmod(directory, 0o700);
  const output = resolve(directory, 'household-setup.json');
  await writeFile(output, JSON.stringify({ appOrigin: options.origin, householdId, generatedAt: new Date().toISOString(), members: setup }, null, 2) + '\n', { mode: 0o600 });
  await chmod(output, 0o600);
  console.log(`Provisioned ${setup.length} household members. Private, single-use setup links saved to .private/household-setup.json. No email was sent.`);
}

main().catch(error => { console.error(error instanceof SyntaxError ? 'The members file must contain valid JSON.' : error.message); process.exitCode = 1; });
