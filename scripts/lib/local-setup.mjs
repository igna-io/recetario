import { generateKeyPairSync, createPrivateKey, randomUUID } from 'node:crypto';
import { chmod, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

export const LOCAL = Object.freeze({
  project: 'recetario', origin: 'http://127.0.0.1:3050', api: 'http://127.0.0.1:56521',
  cli: '2.78.1', signingPath: '../.private/local-signing-keys.json',
  versions: { 'gotrue-version': 'v2.199.0', 'rest-version': 'v16.3', 'postgres-version': '17.12.0.002' },
  excluded: 'studio,imgproxy,realtime,edge-runtime,logflare,vector,supavisor,storage-api,postgres-meta',
});

export async function readOptional(path) {
  try {
    const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error(`Expected a regular file: ${path}`);
    return await readFile(path, 'utf8');
  } catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
}

export function assertLocalEnvironment(values, label = 'environment') {
  for (const [key, expected] of Object.entries({ APP_ORIGIN: LOCAL.origin, NEXT_PUBLIC_SUPABASE_URL: LOCAL.api, SUPABASE_URL: LOCAL.api })) {
    if (values[key] && values[key] !== expected) throw new Error(`${label}: ${key} must use the isolated Recetario loopback address.`);
  }
  if (values.DATABASE_URL) {
    let url;
    try { url = new URL(values.DATABASE_URL); } catch { throw new Error(`${label}: invalid DATABASE_URL.`); }
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== '127.0.0.1' || url.port !== '56522') {
      throw new Error(`${label}: DATABASE_URL must use the isolated local database on 56522.`);
    }
  }
}

export function assertLocalDockerEndpoint(endpoint) {
  if (endpoint.startsWith('unix://') || /^npipe:\/\/\/+\.\/pipe\//.test(endpoint)) return;
  try {
    const url = new URL(endpoint);
    if (['tcp:', 'http:', 'https:'].includes(url.protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return;
  } catch { /* Reject unsupported endpoints without printing them. */ }
  throw new Error('Local setup requires a local Docker socket or loopback Docker endpoint.');
}

// Only the fixed bootstrap fields are read; this is not a general TOML parser.
export function assertLocalConfig(text) {
  let section = '';
  const fields = new Map();
  for (const line of text.split(/\r?\n/)) {
    const heading = line.match(/^\s*\[([^\]]+)\]\s*(?:#.*)?$/);
    if (heading) { section = heading[1]; continue; }
    const entry = line.match(/^\s*([a-z_]+)\s*=\s*(.*?)\s*$/);
    if (entry) fields.set(`${section}.${entry[1]}`, entry[2].replace(/\s+#.*$/, ''));
  }
  const expected = {
    '.project_id': LOCAL.project, 'api.port': 56521, 'api.tls.enabled': false,
    'db.port': 56522, 'db.shadow_port': 56520, 'db.major_version': 17,
    'db.seed.enabled': false, 'auth.site_url': LOCAL.origin,
    'auth.additional_redirect_urls': [`${LOCAL.origin}/auth/callback`],
    'auth.signing_keys_path': LOCAL.signingPath,
    'auth.enable_signup': false, 'auth.enable_anonymous_sign_ins': false,
    'auth.email.enable_signup': true,
    'auth.oauth_server.enabled': true, 'auth.oauth_server.allow_dynamic_registration': true,
    'auth.oauth_server.authorization_url_path': '/oauth/consent',
    'auth.hook.custom_access_token.enabled': true,
    'auth.hook.custom_access_token.uri': 'pg-functions://postgres/public/custom_access_token_hook',
  };
  for (const [key, value] of Object.entries(expected)) {
    let actual;
    try { actual = JSON.parse(fields.get(key)); } catch { /* Report the field, never its value. */ }
    if (JSON.stringify(actual) !== JSON.stringify(value)) throw new Error(`Local bootstrap requires the checked-in ${key.replace(/^\./, '')} setting.`);
  }
}

export async function assertUnlinkedWorkspace(root) {
  for (const filename of ['project-ref', 'pooler-url']) {
    if (await readOptional(join(root, 'supabase', '.temp', filename)) !== undefined) {
      throw new Error('This checkout is linked to a hosted project. Use an unlinked checkout for local setup; nothing was changed.');
    }
  }
}

export async function ensurePrivateDirectory(root) {
  const directory = join(root, '.private');
  try {
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('.private must be a real directory inside this checkout.');
  } catch (error) { if (error.code !== 'ENOENT') throw error; await mkdir(directory, { mode: 0o700 }); }
  await chmod(directory, 0o700);
  return directory;
}

export async function ensureSigningKey(root, existingDatabase = false) {
  const directory = await ensurePrivateDirectory(root);
  const path = join(directory, 'local-signing-keys.json');
  let serialized = await readOptional(path);
  if (serialized === undefined) {
    if (existingDatabase) throw new Error('Local data already exists but its signing key is missing. Restore the private key file; setup will not rotate keys or reset data.');
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    serialized = JSON.stringify([{ ...privateKey.export({ format: 'jwk' }), kid: randomUUID(), use: 'sig', alg: 'ES256', key_ops: ['sign', 'verify'] }], null, 2) + '\n';
    await writeFile(path, serialized, { flag: 'wx', mode: 0o600 });
  }
  try {
    const keys = JSON.parse(serialized);
    if (!Array.isArray(keys) || keys.length !== 1 || keys[0].alg !== 'ES256' || keys[0].crv !== 'P-256' || !keys[0].kid || !keys[0].d) throw new Error();
    createPrivateKey({ key: keys[0], format: 'jwk' });
  } catch { throw new Error('The existing local signing key is invalid. Restore it; setup will not replace it.'); }
  await chmod(path, 0o600);
}

export async function ensureVersionPins(root) {
  const directory = join(root, 'supabase', '.temp');
  await mkdir(directory, { recursive: true });
  const info = await lstat(directory);
  if (info.isSymbolicLink()) throw new Error('Supabase .temp must be inside this checkout.');
  // These are public version constants, never copied from another project's .temp.
  for (const [name, value] of Object.entries(LOCAL.versions)) {
    const path = join(directory, name);
    const existing = await readOptional(path);
    if (existing !== undefined && existing.trim() !== value) throw new Error(`The local ${name} differs from the tested version. Review it before setup; no version was overwritten.`);
  }
  for (const [name, value] of Object.entries(LOCAL.versions)) {
    const path = join(directory, name);
    if (await readOptional(path) === undefined) await writeFile(path, value, { flag: 'wx' });
  }
}

export function environmentFromStatus(status) {
  if (status.API_URL !== LOCAL.api) throw new Error('Supabase reported a different API address. No environment file was written.');
  const publicKey = status.PUBLISHABLE_KEY || status.ANON_KEY;
  const adminKey = status.SECRET_KEY || status.SERVICE_ROLE_KEY;
  if (!publicKey || !adminKey) throw new Error('Supabase did not return local API keys.');
  return { NEXT_PUBLIC_SUPABASE_URL: LOCAL.api, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey, SUPABASE_SECRET_KEY: adminKey, APP_ORIGIN: LOCAL.origin };
}

export function mergeLocalEnvironment(existing = '', generated) {
  const values = parseEnv(existing);
  assertLocalEnvironment(values, '.env.local');
  for (const [key, value] of Object.entries(generated)) {
    if (values[key] && values[key] !== value) throw new Error(`Existing .env.local ${key} differs from this local stack. It was not overwritten.`);
  }
  let output = existing;
  for (const [key, value] of Object.entries({ ...generated, ENABLE_EMAIL_RECOVERY: values.ENABLE_EMAIL_RECOVERY || 'false' })) {
    const line = `${key}=${JSON.stringify(value)}`;
    const pattern = new RegExp(`^(?:export\\s+)?${key}\\s*=.*$`, 'm');
    if (pattern.test(output)) output = output.replace(pattern, () => line);
    else output += `${output && !output.endsWith('\n') ? '\n' : ''}${line}\n`;
  }
  return output;
}

export async function inspectEnvironmentFiles(root) {
  for (const filename of ['.env', '.env.local', '.env.development', '.env.development.local', '.env.production', '.env.production.local', '.env.test', '.env.test.local', 'supabase/.env']) {
    const raw = await readOptional(join(root, filename));
    if (raw === undefined) continue;
    const values = parseEnv(raw);
    assertLocalEnvironment(values, filename);
    if (filename !== '.env.local' && Object.keys(values).some(key => /^(SUPABASE_|NEXT_PUBLIC_SUPABASE_|APP_ORIGIN$|DATABASE_URL$)/.test(key))) {
      throw new Error(`Keep local Supabase settings in .env.local, not ${filename}; keep hosted credentials in .private/.`);
    }
  }
}
