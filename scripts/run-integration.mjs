import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCAL, assertLocalEnvironment, inspectEnvironmentFiles } from './lib/local-setup.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let server;
async function stop() {
  if (!server || server.exitCode !== null) return;
  server.kill('SIGTERM');
  await Promise.race([new Promise(resolveStop => server.once('exit', resolveStop)), new Promise(resolveStop => setTimeout(resolveStop, 5000))]);
  if (server.exitCode === null) server.kill('SIGKILL');
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await stop(); process.exit(1); });
try {
  assertLocalEnvironment(process.env);
  await inspectEnvironmentFiles(root);
  // Never reuse or stop an unrelated application already using this port.
  await new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.once('error', () => reject(new Error('Port 3050 is occupied. Stop the existing server or run npm run test:integration against it yourself.')));
    probe.listen(3050, '127.0.0.1', () => probe.close(resolvePort));
  });
  server = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '3050'], { cwd: root, stdio: 'ignore', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' } });
  let serverError = false;
  server.once('error', () => { serverError = true; });
  let ready = false;
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    if (serverError || server.exitCode !== null) throw new Error('The local production server could not start. Run npm run build first.');
    try { ready = (await fetch(`${LOCAL.origin}/demo`, { signal: AbortSignal.timeout(1000) })).ok; } catch { /* Wait for the owned server. */ }
    if (ready) break;
    await new Promise(resolveWait => setTimeout(resolveWait, 250));
  }
  if (!ready) throw new Error('The local production server did not become ready.');
  const code = await new Promise((resolveSmoke, reject) => {
    const smoke = spawn(process.execPath, ['--env-file=.env.local', 'scripts/smoke-local.mjs'], { cwd: root, stdio: 'inherit' });
    smoke.once('error', reject); smoke.once('exit', resolveSmoke);
  });
  if (code !== 0) throw new Error('Local MCP integration failed.');
} catch (error) { console.error(error instanceof Error ? error.message : 'Local integration failed.'); process.exitCode = 1; }
finally { await stop(); }
