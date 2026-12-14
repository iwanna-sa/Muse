# Muse

Phase 3 · CP3.1 · Repository foundation

The workspaces below demonstrate local builds and basic startup. The product screens and sign-in flow are outside this checkpoint.

| Workspace | Purpose | Development command |
| --- | --- | --- |
| apps/web | Next.js App Router | `npm run dev -w @muse/web` |
| apps/mobile | Expo and React Native | `npm start -w @muse/mobile` |
| apps/api | NestJS liveness probe | `npm start -w @muse/api` |
| packages/contracts | Shared TypeScript exports | `npm run build -w @muse/contracts` |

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

## Independent checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run smoke
npm run check -w @muse/mobile
npm run doctor -w @muse/mobile
npm audit
```

The final three checks require network access. Review [known dependency risks and local evidence](docs/checkpoints/CP_03_01.md) before release. Dependencies use a committed lockfile and automatic lifecycle scripts are disabled. Keep local credentials out of this workspace.
