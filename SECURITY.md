# Security

Report vulnerabilities using GitHub's private vulnerability reporting form on this repository's **Security → Advisories → Report a vulnerability** page. Do not put exploit credentials, household data, or private instance URLs in a public issue.

## Data boundaries

The public repository contains application code, migrations, and fictional examples. Each installation owns its Supabase project, Vercel project, accounts, and cookbook. Public signup is disabled; active household membership is required. Database row-level security and guarded RPCs enforce access even when the database API is reached directly.

Runtime requests use the public Supabase key and the signed-in person's token, never an administrative key. MCP additionally requires a registered active client, the installation's exact resource audience, and that member's unrevoked read/write grant. Automatic client registration does not grant access. Disconnect connections through the application; database grant revocation is checked on subsequent requests.

`MCP_CLIENT_IDS` is an additional allowlist at the website/MCP endpoints. It is not a database-wide revocation mechanism. To remove a client's access everywhere, revoke its application grant or deactivate its `oauth_clients` registry entry. Do not rely on changing the environment allowlist alone.

Authorized agents receive the recipes users ask them to read. Supabase and your hosting provider process your installation's data; this is not an offline or end-to-end encrypted application.

## Operating an installation

- Keep public signup disabled, strong unique passwords, and explicit member provisioning. Leave the email/password provider enabled for provisioned members. The new-install password minimum is twelve characters in both the UI and Supabase configuration.
- Keep administrative keys and password setup links private. Never place them in `NEXT_PUBLIC_*` variables, deployed runtime configuration, logs, CI artifacts, or browser code.
- Use separate databases for development/previews and production. Do not deploy unreviewed contributor code with production configuration.
- Keep backups private. JSON exports preserve cookbook content, but account recovery also requires database/auth configuration backups. Do not restore an old database to roll back an application release.
- Install dependency security updates through reviewed changes and run the access/preservation tests before release.

There is no production administration or automatic deployment workflow in this repository. Manual deployment smoke checks require explicit independent target arguments, refuse CI, and use temporary records with scoped cleanup. They are still administrative operations; run them only against an installation you own.
