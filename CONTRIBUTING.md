# Contributing

Fork the repository, create a branch, and open a pull request into `main`. The maintainer reviews and merges contributions. You do not need access to anyone else's cookbook, database, hosting account, or credentials.

Use Node 24 and Docker. Start with the README's local setup and fictional demo. Keep changes focused; explain the problem, resulting behavior, and how you checked it. Preserve the minimal reading interface and the distinction between cooking notes and deliberate recipe edits.

Before opening a PR:

```sh
npm ci
npm run setup:local
npm run check
npm run test:db
npm run test:integration:server
npm run test:provision
```

CI repeats these checks from a fresh checkout with disposable local services. Pull requests and required checks protect `main`; force pushes and branch deletion are disabled. CI has no production secrets or deployment integration. Never add cloud setup, `smoke-deployment.mjs`, privileged PR triggers, or a self-hosted runner to contributor CI.

Use fictional fixtures and `example.test`/`example.com` addresses. Do not attach real recipes, source excerpts, screenshots, database exports, environment files, or setup links to public issues or pull requests. For a security issue, follow SECURITY.md instead.

Database migrations are append-only once released. Keep existing IDs, versions, source snapshots, attribution, authorization checks, and old MCP payload compatibility. Test changes that affect preservation or access with the local database/integration suite. Pure visual/text edits need proportionate checks rather than duplicate tests of implementation details.

Changes to application code do not deploy the maintainer's private cookbook. Private deployments import reviewed release changes separately, as described in docs/UPGRADING.md. A contribution is offered under the project's MIT license; preserve required third-party notices.
