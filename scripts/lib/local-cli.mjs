import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { chmod, lstat, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LOCAL, ensurePrivateDirectory } from './local-setup.mjs';

// Official v2.78.1 release manifest, verified when this installer was added.
// https://github.com/supabase/cli/releases/download/v2.78.1/supabase_2.78.1_checksums.txt
export const RELEASE_CHECKSUMS = Object.freeze({
  supabase_darwin_amd64: 'a699f114cdffc7827964e1fca171655c037db39ff923e4b27706fcbef2ed15f5',
  supabase_darwin_arm64: '0fc3414e10e012be5f8e379a077fc4b29a0c41b3ff533f3ea85638c9113616e3',
  supabase_linux_amd64: 'fda98768f8c1d55f2fc7a5951435de8de7fd90568c84c8026612968dbe0e5117',
  supabase_linux_arm64: 'b3d941c1aefbe469db17af1a12373c8a9176e24b9f9499bd509477e5be598501',
  supabase_windows_amd64: '37019238428370db923341b0ae108a227e4c1b5f6dbea30e2687059a64cd7630',
  supabase_windows_arm64: '7fdd9848628722b6f24803b0a3f34c0e10d63b5e6cd50a5827fdc9d403878e36',
});

export function cliPath(root) { return join(root, '.private', 'bin', process.platform === 'win32' ? 'supabase.exe' : 'supabase'); }

export function runLocalCommand(executable, args, { root, env = process.env, label = 'Local command', allowFailure = false, inherit = false } = {}) {
  return new Promise((resolveCommand, reject) => {
    const child = spawn(executable, args, { cwd: root, env, stdio: inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'] });
    let output = ''; let size = 0;
    child.stdout?.on('data', value => { size += value.length; if (size < 4_000_000) output += value; });
    // Supabase start/status may print keys. Their output stays in memory.
    child.stderr?.on('data', () => {});
    child.once('error', () => reject(new Error(`${label} could not start. Check that its executable and Docker are available.`)));
    child.once('close', code => code === 0 || allowFailure ? resolveCommand({ code, output }) : reject(new Error(`${label} failed (exit ${code}).`)));
  });
}

export function verifyReleaseChecksum(contents, filename, archive) {
  const record = contents.split(/\r?\n/).find(line => line.trim().split(/\s+/).at(-1) === filename);
  const expected = record?.trim().split(/\s+/)[0];
  if (!/^[a-f0-9]{64}$/.test(expected || '') || createHash('sha256').update(archive).digest('hex') !== expected) {
    throw new Error('The pinned Supabase CLI archive checksum did not match. Nothing was extracted.');
  }
}

async function download(url, maximum) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok || Number(response.headers.get('content-length') || 0) > maximum) throw new Error('Could not download the pinned official Supabase CLI release.');
  const reader = response.body.getReader(); const chunks = []; let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.length;
      if (size > maximum) throw new Error('The Supabase CLI release exceeded its expected size.');
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  return Buffer.concat(chunks);
}

export async function ensureLocalCli(root, env = process.env) {
  const directory = join(await ensurePrivateDirectory(root), 'bin');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if ((await lstat(directory)).isSymbolicLink()) throw new Error('.private/bin must be a real directory.');
  const binary = cliPath(root);
  try {
    const info = await lstat(binary);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error('The local Supabase CLI must be a regular file.');
    const result = await runLocalCommand(binary, ['--version'], { root, env, label: 'Pinned Supabase CLI' });
    if (result.output.trim() !== LOCAL.cli) throw new Error('The private local Supabase CLI has a different version; it was not overwritten.');
    return binary;
  } catch (error) { if (error.code !== 'ENOENT') throw error; }

  const platform = { darwin: 'darwin', linux: 'linux', win32: 'windows' }[process.platform];
  const arch = { x64: 'amd64', arm64: 'arm64' }[process.arch];
  if (!platform || !arch) throw new Error('Local setup supports macOS, Linux, and Windows on x64/arm64.');
  const filename = `supabase_${platform}_${arch}.tar.gz`;
  const base = `https://github.com/supabase/cli/releases/download/v${LOCAL.cli}`;
  console.log(`Installing official Supabase CLI ${LOCAL.cli} for local development.`);
  const archive = await download(`${base}/${filename}`, 150_000_000);
  verifyReleaseChecksum(`${RELEASE_CHECKSUMS[`supabase_${platform}_${arch}`]}  ${filename}`, filename, archive);
  const temporary = join(directory, `.install-${randomUUID()}`);
  await mkdir(temporary, { mode: 0o700 });
  try {
    const archivePath = join(temporary, 'cli.tar.gz');
    await writeFile(archivePath, archive, { mode: 0o600 });
    const executable = process.platform === 'win32' ? 'supabase.exe' : 'supabase';
    // Extract only the verified executable, using the operating system's tar.
    await runLocalCommand('tar', ['-xzf', archivePath, '-C', temporary, executable], { root, env, label: 'Verified Supabase CLI extraction' });
    const extracted = join(temporary, executable);
    const info = await lstat(extracted);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error('The verified archive did not contain a regular CLI executable.');
    await chmod(extracted, 0o755);
    const version = await runLocalCommand(extracted, ['--version'], { root, env, label: 'Downloaded Supabase CLI' });
    if (version.output.trim() !== LOCAL.cli) throw new Error('The downloaded CLI did not report the pinned version.');
    await rename(extracted, binary);
  } finally { await rm(temporary, { recursive: true, force: true }); }
  return binary;
}
