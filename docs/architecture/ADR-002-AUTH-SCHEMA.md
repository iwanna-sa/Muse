# ADR-002 · Local auth schema

Historical schema decision for CP4.1. [ADR-003](ADR-003-LOCAL-EMAIL-FLOWS.md) records the first verified caller and registration consent added by CP4.2. The [owner decision](https://github.com/iwanna-sa/Muse/pull/6#issuecomment-7797156373) approves Supabase Auth with PostgreSQL, starting locally. No hosted project, staging secrets, provider network access or deployment is authorized or configured. This narrows the Supabase Auth choice from CP2.5 ADR-001 to the schema work needed now.

## Identity and data

Muse user IDs are random UUIDs independent of the Supabase Auth user UUID. A unique `(provider, subject)` constraint and a per-subject transaction lock make provisioning replay-safe, including simultaneous requests. Only `supabase` is accepted. One Supabase subject maps to one Muse account. Provisioning takes no email, target user ID or role. It creates a member with private profile and system preferences in one transaction. Inactive accounts cannot be recreated through replay.

The subject is the stable Supabase Auth user ID from a verified identity, not an upstream social identity or email. CP4.1 does not validate JWTs or create sessions. Before any caller is connected in CP4.2–4.3, the trusted backend must verify issuer/project, audience, signature, expiry and confirmed account state. Never accept a subject or role directly from a client. Do not reuse this database for a different provider project; changing projects requires an explicit mapping migration.

The CP2.3 ERD is implemented for user, identity, profile and preference ownership, UUID keys, UTC timestamps, revision, private defaults and unique constraints. `email_key` is nullable and unique; no raw email or key is collected. Verified-email lookup, keyed digest algorithm and key custody remain decisions for CP4.2. A handle is nullable until profile setup; supplied handles must already be lowercase ASCII and unique. Interests, consent, sessions and data requests remain in their later checkpoints. Revision columns reserve optimistic update support; no update API or synchronization is enabled.

Provider subjects, profile text and email lookup keys are personal data. They are owned by the Muse user and cascade on physical user deletion; no credentials are stored. Only fictional local fixtures are used. Production retention, backup erasure, export/delete workflows and approved consent remain gated by the CP2.3 lifecycle plan and CP4.5. Cascades are not a claim that those workflows exist.

## Server permissions

The schema is private, with no PUBLIC usage or function execution. Two NOLOGIN roles grant only function execution. The provisioning role can establish a verified subject mapping; the runtime role can evaluate a permission. Neither can read raw tables, update accounts, change mappings or grant roles. The migration owner alone controls stored roles. Deployment must use separate non-owner credentials and must never grant these roles to browser/native connections or Supabase `anon`/`authenticated` roles.

| Permission | Guest / unknown subject | Active member | Active creator | Active admin |
| --- | --- | --- | --- | --- |
| Public browse predicate | Yes | Yes | Yes | Yes |
| Account read, profile write, preferences read/write predicate | No | Own user only | Own user only | Own user only |
| Other user's private account | No | No | No | No |
| Role assignment | No | No | No | No |
| Moderation or other unknown action | No | No | No | No |

Guest is the absence of an account, never a stored elevated role. Inactive accounts fail private predicates. Public browsing here is only an auth predicate; future resource visibility rules still apply. Admin does not replace the scoped StaffGrant and audit requirements in the threat model. Domain publishing/moderation is outside this migration. Demo navigation roles remain local UI state and cannot reach the database.

Functions use qualified table names, a fixed safe search path and explicit execution grants in the migration transaction. There is no direct table access to secure through RLS in this slice. Future read/update functions must enforce ownership, field allowlists and revision checks before receiving execution grants.

## Configuration and migration

Auth defaults to disabled. Explicit `local-schema` mode accepts only loopback PostgreSQL databases with a `muse_` prefix. Remote hosts, URL query overrides, unknown modes/providers and public auth/secret settings are rejected. Hosted staging stays disabled until separately approved and secrets are available. The mock UI and local liveness service need no database.

Numbered SQL, SHA-256 checksums and an advisory transaction lock apply with `psql -X --single-transaction` and `ON_ERROR_STOP`. DDL and ledger commit together; failed statements roll back. Reapply preserves records; changed or missing history fails. No destructive down migration is supplied. Local fixtures can be discarded by their operator; any later data rollback needs a reviewed forward repair and backup plan.

No npm dependency was added. PostgreSQL tooling is an explicit local/CI prerequisite. Tests use actual PostgreSQL 17, dedicated fixture data, non-owner roles and separate concurrent connections.

References: [Supabase user data](https://supabase.com/docs/guides/auth/managing-user-data), [JWT claims](https://supabase.com/docs/guides/auth/jwt-fields), [PostgreSQL function security](https://www.postgresql.org/docs/17/sql-createfunction.html).
