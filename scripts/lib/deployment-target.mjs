import { parseArgs } from 'node:util';
import { instanceOrigin } from './provisioning.mjs';

export function assertDeploymentTarget(args, env) {
  if (env.CI) throw new Error('Deployment smoke tests are manual only and cannot run in CI.');
  const { values } = parseArgs({ args, options: { 'expect-project-ref': { type: 'string' }, 'expect-origin': { type: 'string' } }, allowPositionals: false });
  const ref = values['expect-project-ref'];
  const expectedOrigin = values['expect-origin'];
  if (!ref || !/^[a-z0-9]{20}$/.test(ref) || !expectedOrigin) throw new Error('Provide --expect-project-ref and --expect-origin explicitly.');
  const canonicalOrigin = instanceOrigin(expectedOrigin);
  if (!canonicalOrigin.startsWith('https://') || canonicalOrigin !== expectedOrigin) throw new Error('The expected origin must be a canonical HTTPS origin.');
  if (env.NEXT_PUBLIC_SUPABASE_URL !== `https://${ref}.supabase.co` || env.APP_ORIGIN !== expectedOrigin) throw new Error('The configured deployment does not match the independently supplied expected target.');
  if (!(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY) || !(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY)) throw new Error('Private deployment credentials are required.');
}
