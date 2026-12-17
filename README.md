# Muse

Phase 4 · CP4.1 · Local auth schema

The web and mobile apps open a navigation demo with local sample designs. No real accounts or production data are involved.

| Workspace | Purpose | Development command |
| --- | --- | --- |
| apps/web | Next.js App Router | `npm run dev -w @muse/web` |
| apps/mobile | Expo and React Native | `npm start -w @muse/mobile` |
| apps/api | NestJS liveness and v1 status | `npm start -w @muse/api` |
| packages/contracts | Shared contracts and typed API adapter | `npm run build -w @muse/contracts` |
| packages/design | Tokens, EN/TH labels, navigation policy and demo artwork | `npm run typecheck -w @muse/design` |

## Start Muse on mobile

From the repository root, with Node 24.24.0 and npm 11.21.3 installed, run

```sh
npm ci --ignore-scripts
npm run build -w @muse/contracts
npm start -w @muse/mobile
```

Open the Expo project on a compatible device or simulator. To try web in parallel, run `npm run dev -w @muse/web` in another terminal and open http://localhost:3000. No API server or credentials are needed for these journeys.

## Try the app

- Open an idea, select Save, log in with the sample account, choose a collection or create one, then open Library. The saved card displays the selected collection. Select the bookmark on a feed card for quick save or removal as a member.
- Open Demo → Welcome or use the sign-in link from a member-only screen. Try the language and theme options. All sign-in options simulate a local member and never ask for credentials.
- Search for `dark dashboard`, choose Filters → Mobile → Apply filters, open Sora, preview the template and close. Go back to the same filtered results or clear the filter.
- Choose Create → Idea, edit the sample and save a draft. Reopen it through Library → My drafts. Save changes to update that draft.
- Only theme and locale preferences persist. Reloading or switching roles clears the mock session. Use fictional examples only. The screen directory remains available for design review.

## Set up

Use Node 24.24.0 with npm 11.21.3. Run these commands at the repository root.

```sh
node --version
npm --version
npm ci --ignore-scripts
npm run verify
```

The verification command runs lint, strict type checks, tests, production builds and smoke tests. It builds the shared package before the clients and API. The smoke tests start local servers on temporary loopback ports, check the API and rendered web page, then verify both Expo bundle files. They do not produce signed native binaries.

After verification, use separate terminals for the development commands above. Visit http://localhost:3000 or http://127.0.0.1:3001/health. Start the Expo client on a compatible simulator or device. Rebuild contracts after editing shared code. After editing the API run `npm run build -w @muse/api` before restarting. The API reads PORT from the process environment and defaults to 3001. No external service or account key is needed.

## Try the screen directory

Choose **Demo → Screen directory** on web or Expo, or open http://localhost:3000/directory. Search by ID, Thai title or English title, then open a card and use Back. Direct links such as `/directory/S02` and `muse://directory/S34` also work as review entries. See the [screen matrix](docs/checkpoints/CP_03_04.md) for all IDs and product paths.

- Try `/welcome` and `/auth/sign-in` as Guest. Use the language button to switch between English and Thai. Theme changes are in Demo. The password control reveals a fixed, fictional string. No account information is requested or sent.
- The directory uses sample content even for member views. Product routes still require the appropriate demo role. S26 and S36 are isolated states. Future concepts (S37–S47) require the directory.
- S48–S53 are web-only. Open **Demo → Admin** to inspect the internal mock and five unapproved proposals. The in-memory selector is only for design review and offers no production authorization.
- Run `npm run test:directory` after a production build. The browser setup below also applies to this check.

## Run the local API check

The demo on both platforms still uses in-memory fixtures. The typed API adapter is available for explicit diagnostics without enabling network traffic in the app.

After installing dependencies, use the repository root in two terminals. In the first terminal run

```sh
npm run build -w @muse/contracts
npm run build -w @muse/api
npm start -w @muse/api
```

In the second terminal run

```sh
npm run api:check
```

Expect `service: Muse`, `status: ok`, `version: 1`, `mode: mock` and `environment: local`. You can inspect [status](http://127.0.0.1:3001/v1/status) and [liveness](http://127.0.0.1:3001/health) while the service is running. Stop the server with Ctrl+C. Loopback stays on the machine hosting the API. A physical phone's loopback does not reach your laptop.

The [local settings](.env.example) document the defaults. The service and diagnostic read shell variables directly. For a custom port use matching settings in both terminals. For example, in a POSIX shell start the built service with `PORT=3100 npm start -w @muse/api` and run `MUSE_API_ORIGIN=http://127.0.0.1:3100 npm run api:check` in the other terminal.

### Typed adapter

```ts
import { createClient, readConfig, type FoundationStatus } from '@muse/contracts';

const config = readConfig({ MUSE_ENV: 'local', MUSE_API_ORIGIN: 'http://127.0.0.1:3001' });
const status: FoundationStatus = await createClient(config).status();
```

The adapter accepts a loopback origin, sends a fixed GET with credentials omitted and validates the response at runtime. The default five-second deadline includes JSON decoding. Callers can handle `ApiError.code` values `network`, `timeout`, `http` and `contract`. A configuration error throws `RangeError` before the request. HTTP errors include the status code and omit the response body.

The staging contract test uses the reserved origin `https://staging.muse.invalid` and an injected in-memory transport. Neither the API server nor the diagnostic allows staging. Run `node --test test/client.test.mjs` to exercise isolation without an account. Production and unknown environment values are rejected. No real staging host, service keys or deployment are configured.

## Try the navigation demo

Open the web root or Expo. The bottom bar shows five destinations below 600 logical pixels. At larger widths a rail adds templates, resources, notifications and settings. Use the search box to search the local fixtures. Try `dark dashboard`, open a result, then use Back. Browser Back and Escape close the active demo dialog before leaving the screen.

- The **Demo** menu changes language, theme and the in-memory guest/member role. The web demo also offers an admin role. Roles and saves reset on reload. A URL cannot grant access.
- Try `/explore`, `/ideas/juniper`, `/templates/sora`, `/search/results?q=dark%20dashboard`, `/library`, `/settings` and the web-only `/admin/moderation`.
- The Expo Router entry point uses the `muse` scheme. Open `muse://ideas/juniper` with a development build that registers it. On Android test the system Back action. On iOS open a card from the feed and swipe back. In Expo Go, use the development server URL with the `/--/ideas/juniper` suffix.
- Demo roles only exercise navigation. The preview does not request credentials, write to a service or implement publishing and moderation workflows.

## Try the component gallery

1. After setup, run `npm run dev -w @muse/web` and open http://localhost:3000/design-system or choose **Demo → Design system** on either platform.
2. Choose Light, Dark or System and EN or TH. Reload to check persistence. When storage is unavailable, changes last for the current session.
3. Use Compare to view both palettes. Wide screens show them side by side. Narrow screens stack them.
4. Try the nine button states, edit the error field, toggle the switches and checkboxes, and open the sample card dialog. Saving only changes the local preview. No entered email is sent or persisted.

For browser regression checks, run `npm run test:gallery` and `npm run test:navigation` after the production build. It launches the installed Chrome browser through Playwright Core. Set `CHROME_PATH` to a Chromium executable if Chrome is unavailable.

Inter and Noto Sans Thai load from installed packages without a font CDN. See the [Inter](apps/web/public/licenses/inter.txt) and [Noto Sans Thai](apps/web/public/licenses/noto-sans-thai.txt) notices. Keep these notices with distributions.

## Independent checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run smoke
npm run test:gallery
npm run test:navigation
npm run test:directory
npm run test:journeys
npm run test:parity
npm run check -w @muse/mobile
npm run doctor -w @muse/mobile
npm audit
```

The final three checks require network access. Review [known dependency risks and local evidence](docs/checkpoints/PHASE_03_REVIEW.md) before release. Dependencies use a committed lockfile and automatic lifecycle scripts are disabled. Keep local credentials out of this workspace.


Run `npm run test:parity` after building to check S01, S02 and S06 across the viewport, language and theme matrix. To capture the 390 px and 1440 px explicit-theme screenshots locally use `MUSE_CAPTURE_DIR=coverage/parity npm run test:parity`. Review the [UI comparison](docs/checkpoints/UI_PARITY.md) and [Phase 3 report](docs/checkpoints/PHASE_03_REVIEW.md) for known limits.

## Local auth schema

CP4.1 adds database structure only. The UI still uses fictional accounts. No real login, sessions, Supabase project or cloud keys are configured. See the [schema decision and permission matrix](docs/architecture/ADR-002-AUTH-SCHEMA.md) and [checkpoint evidence](docs/checkpoints/CP_04_01.md).

Prepare a dedicated local PostgreSQL 17 database, for example `muse_auth_local`, and a local migration login with permission to create its schema and the two NOLOGIN database roles. Install `psql` on PATH. Keep application credentials separate from this migration owner. Use fictional fixtures only; the tests require an otherwise empty dedicated database and never drop it.

```sh
export MUSE_AUTH_MODE=local-schema
export MUSE_AUTH_DATABASE_URL=postgresql://local_migrator@127.0.0.1:5432/muse_auth_local
npm run db:migrate:auth
npm run test:auth:pg
```

Use your prepared local login instead of `local_migrator`. Keep any password in the local environment and out of shell history or committed files. Migrations use one transaction, serialize concurrent runners, preserve existing records on reapply and reject changed/missing migration history. The integration suite fails rather than skips if PostgreSQL is unavailable. CI provisions its own PostgreSQL service and runs the same command.

Leave `MUSE_AUTH_MODE` unset for the mock app; it defaults to `disabled`. When finished, unset both variables. Hosted staging is rejected even if credentials are supplied. Server auth/database settings must never use `NEXT_PUBLIC_` or `EXPO_PUBLIC_` prefixes. No client service key is needed.
