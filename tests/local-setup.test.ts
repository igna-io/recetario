import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, stat, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { parseEnv } from 'node:util';
import { LOCAL, assertLocalConfig, assertLocalEnvironment, assertLocalDockerEndpoint, assertUnlinkedWorkspace, ensureSigningKey, ensureVersionPins, environmentFromStatus, inspectEnvironmentFiles, mergeLocalEnvironment } from '../scripts/lib/local-setup.mjs';
import { verifyReleaseChecksum } from '../scripts/lib/local-cli.mjs';

const folders: string[] = [];
async function temporary() { const path = await mkdtemp(join(tmpdir(), 'recetario-setup-')); folders.push(path); return path; }
afterEach(async () => { await Promise.all(folders.splice(0).map(path => rm(path, { recursive: true, force: true }))); });

describe('local setup safety', () => {
  it('requires an exact archive checksum before extraction', () => {
    const bytes = Buffer.from('synthetic archive');
    const manifest = `${createHash('sha256').update(bytes).digest('hex')}  supabase_linux_amd64.tar.gz\n`;
    expect(() => verifyReleaseChecksum(manifest, 'supabase_linux_amd64.tar.gz', bytes)).not.toThrow();
    expect(() => verifyReleaseChecksum(manifest, 'supabase_darwin_arm64.tar.gz', bytes)).toThrow('Nothing was extracted');
    expect(() => verifyReleaseChecksum(manifest, 'supabase_linux_amd64.tar.gz', Buffer.from('changed'))).toThrow('Nothing was extracted');
  });
  it('accepts only this isolated local target and rejects cloud or sibling projects', () => {
    expect(() => assertLocalEnvironment({ APP_ORIGIN: LOCAL.origin, NEXT_PUBLIC_SUPABASE_URL: LOCAL.api })).not.toThrow();
    for (const url of ['https://example.supabase.co', 'http://127.0.0.1:56421', 'http://127.0.0.1.evil.example:56521']) {
      expect(() => assertLocalEnvironment({ NEXT_PUBLIC_SUPABASE_URL: url })).toThrow('loopback');
    }
    expect(() => assertLocalEnvironment({ DATABASE_URL: 'postgres://user:secret@db.example:5432/postgres' })).toThrow('isolated local');
  });
  it('refuses remote Docker contexts as well as remote application URLs', () => {
    for (const endpoint of ['unix:///var/run/docker.sock', 'tcp://127.0.0.1:2375', 'npipe:////./pipe/docker_engine']) expect(() => assertLocalDockerEndpoint(endpoint)).not.toThrow();
    for (const endpoint of ['ssh://owner@remote.example', 'tcp://docker.example:2375']) expect(() => assertLocalDockerEndpoint(endpoint)).toThrow('local Docker');
  });
  it('checks project identity, ports, OAuth and the private signing path before startup', async () => {
    const config = await readFile(new URL('../supabase/config.toml', import.meta.url), 'utf8');
    expect(() => assertLocalConfig(config)).not.toThrow();
    for (const changed of [config.replace('"recetario"', '"other-project"'), config.replace('port = 56521', 'port = 56421'), config.replace(LOCAL.signingPath, '/tmp/unrelated.json'), config.replace('allow_dynamic_registration = true', 'allow_dynamic_registration = false')]) {
      expect(() => assertLocalConfig(changed)).toThrow('checked-in');
    }
  });
  it('refuses linked projects and cloud settings in Next auto-loaded files', async () => {
    const root = await temporary(); await mkdir(join(root, 'supabase/.temp'), { recursive: true });
    await writeFile(join(root, 'supabase/.temp/project-ref'), 'example-project');
    await expect(assertUnlinkedWorkspace(root)).rejects.toThrow('linked');
    await writeFile(join(root, '.env.production.local'), 'NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co\n');
    await expect(inspectEnvironmentFiles(root)).rejects.toThrow('loopback');
  });
  it('generates a unique key once, keeps it on reruns and refuses replacing a lost or invalid key', async () => {
    const root = await temporary(); await ensureSigningKey(root);
    const path = join(root, '.private/local-signing-keys.json');
    const first = await readFile(path, 'utf8');
    const hash = createHash('sha256').update(first).digest('hex');
    expect(JSON.parse(first)[0].alg).toBe('ES256');
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    await ensureSigningKey(root, true);
    expect(createHash('sha256').update(await readFile(path)).digest('hex')).toBe(hash);
    const other = await temporary(); await ensureSigningKey(other);
    expect(createHash('sha256').update(await readFile(join(other, '.private/local-signing-keys.json'))).digest('hex')).not.toBe(hash);
    await writeFile(path, 'invalid');
    await expect(ensureSigningKey(root)).rejects.toThrow('will not replace');
    await expect(ensureSigningKey(await temporary(), true)).rejects.toThrow('will not rotate');
  });
  it('creates only known public version pins and preserves a conflicting pin', async () => {
    const root = await temporary(); await ensureVersionPins(root); await ensureVersionPins(root);
    const path = join(root, 'supabase/.temp/gotrue-version');
    expect(await readFile(path, 'utf8')).toBe('v2.199.0');
    await writeFile(path, 'different');
    await expect(ensureVersionPins(root)).rejects.toThrow('no version was overwritten');
    expect(await readFile(path, 'utf8')).toBe('different');
  });
  it('writes only needed status fields, preserving unrelated local config and rejecting mismatched credentials', () => {
    const generated = environmentFromStatus({ API_URL: LOCAL.api, ANON_KEY: 'local-public', SERVICE_ROLE_KEY: 'local-admin', DB_URL: 'unused', JWT_SECRET: 'unused' });
    const merged = mergeLocalEnvironment('# My local settings\nCUSTOM=value\nAPP_ORIGIN=\n', generated);
    expect(parseEnv(merged)).toMatchObject({ CUSTOM: 'value', APP_ORIGIN: LOCAL.origin, SUPABASE_SECRET_KEY: 'local-admin' });
    expect(merged).not.toContain('unused');
    expect(mergeLocalEnvironment(merged, generated)).toBe(merged);
    expect(() => mergeLocalEnvironment('SUPABASE_SECRET_KEY=unrelated\n', generated)).toThrow('not overwritten');
    expect(() => environmentFromStatus({ API_URL: 'https://example.supabase.co', ANON_KEY: 'x', SERVICE_ROLE_KEY: 'y' })).toThrow('different API');
  });
});
