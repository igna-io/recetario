import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureLocalCli, runLocalCommand } from './lib/local-cli.mjs';
import { ensureSigningKey, readOptional } from './lib/local-setup.mjs';

// Explicit operator CLI, including hosted setup commands. Local/CI scripts use
// their separate restricted wrapper and never pass through arbitrary arguments.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
try {
  const cli = await ensureLocalCli(root);
  // link/db commands validate local config even for hosted targets. This key
  // satisfies that local config only; it is never uploaded or used by hosted Auth.
  // Existing local env without its key is treated as recovery, never rotation.
  await ensureSigningKey(root, await readOptional(join(root, '.env.local')) !== undefined);
  await runLocalCommand(cli, process.argv.slice(2), { root, inherit: true, label: 'Supabase CLI' });
} catch (error) { console.error(error instanceof Error ? error.message : 'Supabase CLI failed.'); process.exitCode = 1; }
