# ADR-005 · Local account profile and interests

## Decision

CP4.4 uses the existing opt-in local Supabase session and PostgreSQL store. The Web and Native clients share a runtime-checked profile contract. No provider configuration, auth signing, session lifetime, CORS, hosted service or database credential changes are needed.

The S05 interest onboarding offers the six choices in the approved preview (Mobile, Web, Minimal, Editorial, Productivity, Health) and a skip action. A completed choice or skip is stored. Signed-in users returning to Discover with no unfinished save intent are directed to onboarding until they complete or skip it. Existing validated reference continuation still takes precedence. S32 edits display name, optional unique lower-case handle, bio and visibility. S34 stores theme, locale and the notification preference; saving applies appearance and language to the current device. Availability of a profile and its saved settings is shared across sessions. Device appearance is still independently configurable in demo mode.

## Contract and ownership

- GET and POST `/v1/auth/profile`, via the same-origin `/api/auth/profile` on web. The native client retains the existing opaque device token in SecureStore.
- A verified session supplies both provider subject and Muse account ID. The `X-Muse-Account` header is only an equality precondition against that checked session so a stale tab cannot write the old account's draft to a replacement account. Client payloads cannot select an owner, role, credential or provider.
- Existing loopback-only checks, no-cookie API, Secure HttpOnly cookie, exact browser Origin, per-session CSRF, fixed upstream and no-store responses remain in place.
- Migration 003 adds private default display name, interests and onboarding completion. The existing unique handle, bio, visibility and per-user preferences remain. Only the restricted runtime role receives EXECUTE on the two owner-checked functions, with no direct table access. The private snapshot helper is not granted. The update locks the active user/profile and increments the profile revision once with its preference write in one transaction.
- The revision protects against lost updates. A stale revision or unexpected active account returns conflict. A duplicate handle returns handle_taken and the transaction leaves both tables unchanged. A client reloads before retrying a conflicting write. Inputs are allowlisted and bounded (display name 80, bio 500 Unicode characters, handle 3–32 ASCII lower-case characters/numbers/underscores or empty, six distinct allowed interest IDs).
- Only three private product screens receive a checked account capability (S05, S32, S34). All other private product routes remain mock/directory-only. The directory stays isolated even with an active account.

## Limits

Visibility and notification preferences persist without exposing a public profile or delivering notifications. Avatar/media upload, creator portfolio publishing, recommendation ranking, privacy export/delete, actual device networking and signed native packages are later work. The application remains local-only with fictional fixtures. A physical iPhone can use the offline demo through Expo Go, but the loopback account API is reachable only on its host or an appropriately configured simulator. No staging or production deployment is implied.
