# ADR-003 · Local email account flows

Historical flow decision for CP4.2. [ADR-004](ADR-004-LOCAL-SESSIONS.md) describes the session contract added in CP4.3.

CP4.2 implements the email portion of S01–S04 and the confirmation split in CP2.5 contract gap A1. The default product and the design directory stay on fictional offline previews. In opt-in local account mode, verified sign-in ends at an explicit public-browsing continuation. S05 and private account access await CP4.3 sessions. A2 remains open. A3 passwordless and social-provider sign-in are visibly unavailable. The existing demo onboarding remains available for design review.

## API contract

All actions use JSON POST bodies under `/v1/auth`. Web uses same-origin `/api/auth`. Requests and responses carry no session cookies or client tokens. The API accepts fictional `.test` addresses and clamps credentials to a 72 UTF-8 byte password maximum. New passwords require at least 10 characters. Password whitespace is significant.

| Action | Input | Success |
| --- | --- | --- |
| `register` | `name`, `email`, `password`, `consent: "muse-local-terms-v1"` | 202 `confirmation_required` |
| `confirm` | `email`, six-digit `code` | 200 `confirmed` |
| `login` | `email`, `password`, optional `returnTo` | 200 `signed_in`, sanitized `returnTo` |
| `recovery` | `email` | 202 `recovery_requested` |
| `reset` | `email`, six-digit `code`, `password` | 200 `password_reset` |

Success bodies contain `status` and the table's optional continuation field. Errors contain a local error code. Malformed input, extraneous fields, remote origins and oversized bodies fail before reaching Auth. Only `/`, `/explore`, `/screens`, `/templates` and `/resources` can be returned. Everything else falls back to `/`. Confirmation and recovery codes remain out of URLs and are usable from a second test client. GoTrue enforces expiration and one-time consumption. Recovery request replies avoid revealing whether an account exists. An interrupted password update may consume the code. The user can request a new one.

CP2.5 described preliminary session responses and idempotency headers. This local slice emits only the completion states above. The forms suppress concurrent submit. The database writes replay safely and GoTrue owns the handling of repeated email requests and OTPs. CP4.3 owns session issuance, persistence, renewal and revocation.

## Trust and data

- The API and provider must use configured loopback endpoints. The web proxy accepts same-origin local JSON and forwards only its bounded request body to the loopback API. The native client receives only the local API origin. Disabled mode does not dispatch provider requests.
- Account activation relies on email verification. The server checks the provider settings before registration, confirmation, sign-in and reset and fails closed on auto-confirmation. It asks the pinned provider to verify the exact token at `/user`, then checks issuer, audience, expiry, subject, non-anonymous confirmed account and matching email. A request cannot select a subject or role.
- The server signs the revision and acceptance time with a server-only HMAC bound to its provider and normalized email. The signed receipt travels in editable Supabase user metadata. Verification and provisioning accept only a matching server signature from the verified account's provider record. The display name remains in provider metadata pending profile work.
- The first confirmed password sign-in uses a single database transaction to call CP4.1 provisioning and record the required local terms revision. Repeated sign-in preserves the first accepted revision timestamp. The non-owner provisioner can execute the function, with raw consent rows private. The Muse schema stores no raw email or keyed lookup value. Consent cascades with its account on physical deletion.
- Provider tokens remain ephemeral inside the API. They are used to verify the account and authorize the provider password update and are never emitted or saved by Muse. The provider runs its own built-in auth lifecycle. This checkpoint adds no Muse session or refresh/revocation API. Signing into a local test account grants no private-route privilege or demo role.

The tested environment uses GoTrue 2.200.0, PostgreSQL 17.12 and loopback SMTP capture. The proof is specific to the fictional local test terms. A production terms version, consent withdrawal and retention, legal review, abuse controls, deliverability and hosted integration are later decisions. See the [local setup](../../README.md#local-email-account-testing), [GoTrue API](https://github.com/supabase/auth/blob/master/openapi.yaml) and [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates).
