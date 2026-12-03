# Releases and private deployments

Public contributions and personal production deployments are separate. A merged pull request does not deploy or migrate anyone's private cookbook.

## Import a reviewed release

1. Record the public tag/commit last reviewed and the private deployment's current commit and deployment ID. Keep this mapping in the private repository.
2. Export the current cookbook privately and retain an appropriate database/auth backup. Record recipe/version/note IDs and checksums. Existing IDs and historical snapshots must survive an upgrade; additional cooking activity is allowed.
3. Fetch the public repository as a read-only upstream in the private checkout. Create a private upgrade branch. Review the diff between public releases and apply the selected changes; resolve installation-specific configuration and branding deliberately.
4. Run type checks, tests, build, and local database/MCP checks against an isolated local installation. Review any new migration separately. Never reset or reseed production as part of an upgrade.
5. Merge the private upgrade branch only after review, then deploy using that private repository's existing pipeline. Preserve the Supabase project, user IDs, household ID, application origin, OAuth audience, and client grants unless a separate migration explicitly requires a change.
6. Verify that previously saved versions, source snapshots, and notes remain intact. Record the imported public tag and resulting private deployment.

The first public release uses fresh history. Do not merge a private repository's historical commits into the public project to establish ancestry. Keep environment values in private configuration; for an existing personal presentation, set the three `NEXT_PUBLIC_BOOK_*` settings before rebuilding.

## Rollback

Revert or roll back the application deployment. Do not restore an older database over notes or recipes added since the release. Database schema changes need a separately reviewed compatibility/rollback strategy; the initial Recetario release does not require a database migration for existing installations.

## Backups

The authenticated website export includes all recipe versions, original source excerpts, notes and their source snapshots, IDs, authorship, and timestamps. It excludes users/password state, household membership, OAuth settings/clients/grants, and write receipts; there is no JSON importer.

For a complete recovery plan, keep a protected PostgreSQL archive including the application, auth, and migration schemas, plus the hosted configuration/signing-key recovery information supported by your provider. Inspect archive contents and checksums. Archive inspection is not a restore test; practice restoration only in a separate disposable environment.
