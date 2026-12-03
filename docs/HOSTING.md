# Host a private household book

Each household uses its own Supabase and Vercel projects. The public repository has no production integration or shared database. Keep production administration in a **separate deployment checkout**, so linking the Supabase CLI to the cloud cannot contaminate your local development setup.

## 1. Prepare the projects

1. Fork Recetario and create a separate deployment checkout. Use Node 24 and run `npm ci`.
2. Create a Supabase project and retain its database password in your password manager. Use a dedicated project, not one containing unrelated application data.
3. Import your fork into a Vercel project. Choose the stable production domain that will be your `APP_ORIGIN`; do not use a changing preview URL as the canonical address.
4. Set Vercel's Node version to 24. Configure only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `APP_ORIGIN`, plus any optional branding settings from the README. **Do not add an administrative/service-role key to Vercel.** Keep production values out of preview environments. Leave Git fork protection enabled, or disable automatic preview deployments entirely.

## 2. Apply the schema to your new project

Use the repository's pinned CLI wrapper. Authenticate to Supabase through its normal CLI login; never commit the resulting tokens.

```sh
npm run supabase -- login
npm run supabase -- link --project-ref YOUR_NEW_PROJECT_REF
npm run supabase -- db push --linked
```

Verify the project reference before linking and pushing. This checkout is now cloud-linked; do not run `setup:local` in it. That command intentionally refuses linked workspaces. The migrations create access rules, recipe history, cooking notes, grants, and the token hook; do not use reset or seed commands on a live project.

## 3. Configure hosted authentication

In your own Supabase project:

- Set the Auth site URL to the exact `APP_ORIGIN`, and allow the exact `${APP_ORIGIN}/auth/callback` redirect.
- Disable public and anonymous signup. Set the minimum password length to twelve characters. `supabase/config.toml` configures local development; it does not automatically configure your hosted Auth service.
- Keep the **email/password provider enabled** so provisioned members can sign in. This is separate from allowing public signup: the local equivalent is `[auth] enable_signup = false` with `[auth.email] enable_signup = true`.
- Enable OAuth Server and dynamic client registration, with `/oauth/consent` as the authorization path.
- Enable the Custom Access Token hook pointing to `public.custom_access_token_hook`, which the migrations installed.
- Use an asymmetric JWT signing key (ES256 or RS256). Verify that the Auth JWKS endpoint advertises it and OAuth discovery advertises PKCE S256 and registration.
- Keep email recovery disabled in Recetario until you have configured and tested delivery. Initial setup can use private links without sending email.

The integration depends on Supabase OAuth Server's authorization/client metadata and internal schema. Local CI pins a compatible Auth version and exercises real consent, refresh, and revocation. Re-run the manual hosted acceptance check when provider behavior changes. Supabase setup references: [OAuth Server](https://supabase.com/docs/guides/auth/oauth-server), [access-token hooks](https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook), and [JWT signing keys](https://supabase.com/docs/guides/auth/signing-keys).

## 4. Provision your members explicitly

Create private configuration files in the deployment checkout:

```sh
mkdir -p .private
chmod 700 .private
cp .env.example .private/instance.env
cp members.example.json .private/members.json
chmod 600 .private/instance.env .private/members.json
```

Edit `.private/instance.env` with your own Supabase URL, public key, administrative key, and exact deployed `APP_ORIGIN`. Do not name this file `.env.production.local`: Next.js would automatically load it during local production builds. Replace the fictional addresses and names in `.private/members.json` with the intended members, then run:

```sh
node --env-file=.private/instance.env scripts/provision-household.mjs --members-file=.private/members.json
```

The members file accepts one to one hundred `{email, name}` records. No default real accounts exist. The command preserves existing passwords, adds new members to the existing household, leaves omitted members intact, and does not reactivate disabled members. It rejects mismatched households or application origins before creating accounts. Private setup links are written to `.private/household-setup.json`; share each link only with its intended person. Reruns generate fresh single-use links without changing chosen passwords.

Provisioning establishes the canonical MCP resource `${APP_ORIGIN}/api/mcp`. Existing clients and agents rely on that identity. Treat later domain/issuer changes as a separate migration, not a routine provisioning rerun.

## 5. Deploy and verify

Deploy through your own Vercel project's Git integration. Sign in with a provisioned account, save a test recipe, and verify its notes, sources, history, and private export. Connect your MCP client using the README instructions.

For comprehensive hosted acceptance, run this **manually**, with target arguments independently copied from your intended project/domain:

```sh
node --env-file=.private/instance.env scripts/smoke-deployment.mjs \
  --expect-project-ref YOUR_NEW_PROJECT_REF \
  --expect-origin https://YOUR_APP_DOMAIN
```

The command refuses CI and any mismatch with the environment file. It creates a temporary QA household/account/client, exercises the deployed flows, and removes only its generated records. A private journal records the run IDs and any cleanup failures. Never add this command or cloud credentials to contributor CI.

Most MCP clients use automatic registration. If a client explicitly requires manual registration, use its exact callback URL:

```sh
MCP_CLIENT_NAME='My agent' \
MCP_REDIRECT_URIS='["EXACT_CALLBACK_FROM_CLIENT"]' \
node --env-file=.private/instance.env scripts/register-mcp.mjs
```

The command requires an already-provisioned canonical resource and refuses mismatches or disabled clients. It does not grant household access; each person must still sign in and approve the connection.

## Keep the installation private

No public recipes, hosted signup, billing, or cross-household sharing are enabled. Use synthetic data for public previews, retain private backups, and import upstream changes only after review. See [SECURITY.md](../SECURITY.md) and [UPGRADING.md](UPGRADING.md). Your project URL and publishable key identify the service; authentication, membership, and database policies enforce access.
