import { chmod, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCAL, assertLocalConfig, assertLocalEnvironment, assertLocalDockerEndpoint, assertUnlinkedWorkspace, ensureSigningKey, ensureVersionPins, environmentFromStatus, inspectEnvironmentFiles, mergeLocalEnvironment, readOptional } from './lib/local-setup.mjs';
import { ensureLocalCli, runLocalCommand } from './lib/local-cli.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const childEnv = { ...process.env };
// Local commands never inherit cloud management credentials or configuration overrides.
for (const key of Object.keys(childEnv)) if (/^(SUPABASE_|NEXT_PUBLIC_SUPABASE_|DATABASE_URL$|PGPASSWORD$|APP_ORIGIN$)/.test(key)) delete childEnv[key];

function command(executable, args, label, allowFailure = false) {
  return runLocalCommand(executable, args, { root, env: childEnv, label, allowFailure });
}

try {
  if (Number(process.versions.node.split('.')[0]) !== 24) throw new Error('Use Node 24, then run npm ci before local setup.');
  assertLocalEnvironment(process.env);
  await assertUnlinkedWorkspace(root);
  await inspectEnvironmentFiles(root);
  assertLocalConfig(await readFile(join(root, 'supabase', 'config.toml'), 'utf8'));
  const cli = await ensureLocalCli(root, childEnv);
  const endpoint = !childEnv.DOCKER_CONTEXT && childEnv.DOCKER_HOST
    ? childEnv.DOCKER_HOST
    : (await command('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], 'Docker context inspection')).output.trim();
  assertLocalDockerEndpoint(endpoint);
  await command('docker', ['info', '--format', '{{.ServerVersion}}'], 'Docker');
  const volume = await command('docker', ['volume', 'inspect', `supabase_db_${LOCAL.project}`, '--format', '{{.Name}}'], 'Local database inspection', true);
  await ensureSigningKey(root, volume.code === 0);
  await ensureVersionPins(root);
  console.log('Starting the isolated Recetario database and OAuth server. The first image download can take a few minutes.');
  await command(cli, ['start', '-x', LOCAL.excluded], 'Local Supabase startup');
  console.log('Applying pending local migrations; existing recipes and accounts are preserved.');
  await command(cli, ['migration', 'up', '--local'], 'Local migrations');
  const status = await command(cli, ['status', '-o', 'json'], 'Local Supabase status');
  let generated;
  try { generated = environmentFromStatus(JSON.parse(status.output)); }
  catch (error) { if (error instanceof SyntaxError) throw new Error('Supabase returned invalid status JSON.'); throw error; }
  const envPath = join(root, '.env.local');
  const existing = await readOptional(envPath);
  const environment = mergeLocalEnvironment(existing, generated);
  if (existing !== environment) await writeFile(envPath, environment, { mode: 0o600 });
  await chmod(envPath, 0o600);
  const response = await fetch(`${LOCAL.api}/auth/v1/.well-known/jwks.json`, { signal: AbortSignal.timeout(15_000) });
  const jwks = await response.json();
  const [signingKey] = JSON.parse(await readFile(join(root, '.private/local-signing-keys.json'), 'utf8'));
  if (!response.ok || !jwks.keys?.some(key => key.alg === 'ES256' && key.kid === signingKey.kid)) throw new Error('The running local auth server does not advertise the configured ES256 key. Stop only Recetario and rerun setup; no data reset is needed.');
  console.log(`Local setup ready. Private local credentials are in .env.local. Start the app with npm run dev at ${LOCAL.origin}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Local setup failed.');
  process.exitCode = 1;
}
