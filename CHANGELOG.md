# Muse changelog

## Unreleased · CP5.2

- Added opt-in [local draft image intake](docs/checkpoints/CP_05_02.md), signed private image access, and thumbnail generation.

## CP5.1

- Added local content migration 004, the shared Discover card and cursor contract, and database regression coverage.

## CP4.4

- Added owner-scoped account profile editor, optional interest onboarding and persisted account settings on Web and Mobile.
- Added local migration 003 and a validated shared contract with atomic revision checks, private defaults and duplicate-handle handling.
- Preserved existing local session controls, guest reference continuation and isolated demo/directory states. Public publishing and actual notification delivery remain unavailable.

## CP4.3

- Added loopback-only Muse sessions backed by verified Supabase identities, scoped logout, expiry and serialized provider renewal.
- Web sessions use a Secure HttpOnly cookie with same-origin and per-session CSRF validation. Native stores the device handle in Expo SecureStore.
- Guest sign-in can return to the original public reference and reopen a collection picker preview. Demo role switches and private product writes stay outside the local account mode.

## CP4.2

- Added opt-in loopback email registration, confirmation, password sign-in and recovery for fictional accounts.
- Added bilingual web and native forms, local terms, validation, pending and error feedback, and safe continuation to guest browsing.
- Connected verified Supabase subjects to CP4.1 provisioning and durable, versioned consent. Account sessions and OAuth remain gated.
- Preserved offline sample credentials in the default demo and the screen directory.

## CP4.1

- Added transactional local PostgreSQL auth migrations, unique Supabase subject mapping and private account/profile/preferences defaults.
- Restricted provisioning and permission predicates to separate server database roles; demo roles cannot grant server privileges.
- Added fail-closed server configuration, PostgreSQL-backed CI tests and the local run guide. Hosted staging remains disabled.
- Recorded owner approval of Phase 3, native QA deferral until before Alpha and the local provider decision. PR #7 merged the schema and configuration.

## CP3.6

- Updated Expo to 58.1.4 and Expo Router to 58.1.1 to satisfy the SDK 58 compatibility check.
- Added the loopback NestJS status endpoint, runtime-checked shared client and explicit diagnostic command. The original health response is unchanged.
- Isolated local configuration from staging fixtures and added transport, contract, error, timeout and environment tests.
- Added Chromium layout checks for both languages and explicit or system themes. Documented local setup, visual differences, native tooling and the Phase 3 review gate.

## CP3.5

- Connected Discover, detail, collection selection and Library through shared in-memory sample state on React Native and web.
- Added simulated sign-in, query filters, template previews and draft creation and editing. The session clears on role change or reload.
- Added guest entry points, bilingual mock labels and browser checks for offline fixture journeys. No new packages or credentials.

## CP3.4

- Added a bilingual screen directory with grouped search, direct entry and return navigation on web and Expo.
- Added local mock screens, including welcome and sign-in with fixed sample credentials, plus visibly separated future and internal review entries.
- Added route, access and browser coverage in CI. No new dependencies, account services or external assets.

## CP3.3

- Added a compact bottom bar, adaptive rail, search, direct entry and back/close behavior on web and Expo.
- Shared route checks, local illustrated fixtures, and mock roles. The web-only admin preview is restricted separately.
- Preserved the CP3.2 component gallery at /design-system. Added navigation regression checks to CI.

## CP3.2

- Added the shared Muse color, typography and state definitions plus English and Thai labels.
- Added interactive component galleries to Next.js and Expo with persisted theme and language, comparison views and storage fallback.
- Added preference, input and browser regression checks. No changes to the API or production data.

## CP3.1

- Added npm workspaces for web, mobile, API and shared contracts.
- Added local verification, CI configuration and a loopback-only health endpoint.
- Preserved Phase 2 documentation as a separate handoff. No database, account service or production environment was changed.
