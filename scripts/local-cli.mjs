import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cliPath, runLocalCommand } from './lib/local-cli.mjs';
import { assertLocalEnvironment, assertUnlinkedWorkspace, inspectEnvironmentFiles } from './lib/local-setup.mjs';

// Small command surface for package scripts. Never forwards arbitrary CLI flags.
const commands = { test: ['test', 'db'], stop: ['stop', '--project-id', 'recetario'] };
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
try {
  const args = commands[process.argv[2]];
  if (!args || process.argv.length !== 3) throw new Error('Use local-cli.mjs test or local-cli.mjs stop.');
  assertLocalEnvironment(process.env); await assertUnlinkedWorkspace(root); await inspectEnvironmentFiles(root);
  await runLocalCommand(cliPath(root), args, { root, label: 'Local Supabase command', inherit: true });
} catch (error) { console.error(error instanceof Error ? error.message : 'Local CLI command failed.'); process.exitCode = 1; }
