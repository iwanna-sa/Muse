# Phase 4 review · local accounts

| Checkpoint | Evidence |
| --- | --- |
| CP4.1 | [Auth schema, role matrix and PostgreSQL tests](CP_04_01.md) |
| CP4.2 | [Confirmed local email registration and recovery](CP_04_02.md) |
| CP4.3 | [Web cookies, native bearer sessions and provider integration](CP_04_03.md) |
| CP4.4 | [Profile, preferences and interests](CP_04_04.md) · [merged PR #10](https://github.com/iwanna-sa/Muse/pull/10) |
| CP4.5 | Local privacy controls and QA under review |

## CP4.5 behavior

The loopback API accepts up to 12 validated requests for each email action in a rolling minute across both clients. Each request takes a slot before provider I/O. A full budget returns HTTP 429 with the existing try_later message. All accounts share this limit, so a busy local client can temporarily delay another. The quota resets on process restart and is intended for one local API process. Registration and recovery preserve generic acceptance for provider email cooldowns. Login uses the same credentials error for provider cooldown and failed credentials.

Signed-in settings explain the export and deletion gate in Thai and English. Both operations are unavailable for local test accounts. The existing database role matrix restricts private account data to the active owner. The database role tests exercise denied role assignment and moderation actions for all application roles.

## Retention and disposal

| Data | Current lifetime and cleanup |
| --- | --- |
| Throttle timestamps | At most 12 monotonic timestamps for each email action in process memory. Expired entries stop counting after 60 seconds. Idle entries disappear on replacement or restart. |
| Muse session and provider tokens | Local process memory until revocation, expiry and pruning, or process exit. The absolute device-session ceiling is eight hours. |
| Account, consent, profile and preferences | Persist in the local test database until the fixture owner disposes of the database. Use fictional data. A schema cascade covers dependent Muse rows only. |
| Provider account, email capture and backups | The operator must separately dispose of the dedicated provider store, captured mail and fixture copies after testing. Configure and verify retention windows, export identity checks and erasure across restored backups before accepting real users. |

## Acceptance evidence

Local checks passed for 61 unit tests, lint, type checking, API and web builds, Android/iOS JS exports and the privacy smoke.

Run npm test for quota expiry and generic response tests. Run npm run verify for lint, types, builds and smoke. After building, node scripts/smoke.mjs --privacy exercises the real Next proxy and Nest API using a recovery-provider fixture. PostgreSQL role and owner isolation coverage lives in npm run test:auth:pg. The CI auth UI job also runs the privacy smoke.

Physical native sign-in against a reachable approved backend and full web/native E2E with a live provider remain open for this checkpoint. The previous Expo Go launch and JS exports cover startup and packaging only. Phase 4 release acceptance awaits that evidence and the owner's review.
