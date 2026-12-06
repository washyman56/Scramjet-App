# AGENTS.md

Repository instructions for coding agents. Read `README.md` first for the project overview.

## Repository context

This is the WashyHub fork of Mercury Workshop's Scramjet web proxy. Production runs on Render at `https://scramjet-app-va72.onrender.com`.

- The deployed app is the default proxy template under `packages/create-proxy-app/templates/default`.
- `server.js` at the repository root delegates to that template's `server.js`. Render runs `pnpm start`.
- `packages/demo` is a development playground only. Changes there do not affect the deployed UI.
- `packages/core`, `packages/controller`, `packages/utils`, and `packages/bootstrap` are the proxy engine and its support libraries.
- `packages/bootstrap` downloads published npm packages at startup. It does not serve local workspace builds.

## Commands

| Task | Command |
| --- | --- |
| Install | `pnpm i` |
| First build | `cd packages/core && pnpm rewriter:build && pnpm build` |
| Dev demo | `pnpm dev` (demo on 4141, Wisp on 4142) |
| Dev with bundle report | `pnpm dev:debug` |
| Run production template | `pnpm start` (port from `PORT`, default 3030) |
| Package validation | `pnpm test:package` |
| Template tests | `pnpm exec ava tests/ci/createProxyTemplate.js` |
| Browser tests | `cd packages/runway && OMIT_WPT=1 pnpm test --parallel 4` |
| Rewriter tests | `cd packages/core/rewriter/native && cargo test` |
| Lint core | `cd packages/core && pnpm lint` |
| Format | `cd packages/core && pnpm format` |

`pnpm test:package` needs a completed build. Run `pnpm exec playwright install chromium` once before the browser tests.

## Key files

| Path | Responsibility |
| --- | --- |
| `server.js` | Production entry point. Imports the default template server. |
| `devserver.ts` | Vite demo plus local Wisp server. |
| `devlib.ts` | Dev banner, rspack watch wrapper, URL-escape warning. |
| `rspack.config.ts` | All bundle configs, type generation, and the external stub plugin. |
| `packages/core/src` | Proxy engine, rewriter bindings, client and worker code. |
| `packages/core/rewriter` | Rust rewriter. Build output feeds `scramjet.wasm`. |
| `packages/controller/src` | Service worker, inject script, controller API. |
| `packages/bootstrap/src/server.ts` | Wisp server, bundle routes, npm tarball downloads. |
| `packages/bootstrap/src/client.ts` | Browser bootstrap and transport setup. |
| `packages/create-proxy-app/templates/default/server.js` | Express server for the deployed proxy. |
| `packages/create-proxy-app/templates/default/public` | Deployed home page, toolbar, and proxy client. |
| `tests/ci/createProxyTemplate.js` | AVA tests for the template UI. |

## Invariants

### The deployed UI is the template, not the demo

Edit `packages/create-proxy-app/templates/default/public/*` for anything users see in production. Do not assume `packages/demo` changes ship.

The template is plain HTML, CSS, and JavaScript with no bundler. Keep it that way.

### Template element IDs and behavior are tested

`tests/ci/createProxyTemplate.js` runs the template script in a VM. Keep these IDs working:

`sj-form`, `sj-address`, `sj-search-engine`, `sj-frame-wrapper`, `sj-frame`, `sj-frame-url`, `sj-back`, `sj-forward`, `sj-reset`, `sj-error`, `sj-error-code`.

Keep these behaviors:

- Plain text becomes a search URL. Domains and full URLs navigate directly.
- The selected search engine is stored in `localStorage` under `sj-search-engine`.
- Back, forward, and home buttons work.
- A navigation error is shown in the panel and hides the frame.
- `?goto=` navigates on load and clears itself from the address bar.

### Search engines are allowlisted in two places

`SEARCH_ENGINES` in `public/index.js` and the `<select>` options in `public/index.html` must agree. Update both and the template tests when adding an engine.

### Runtime packages come from npm

The template imports `@mercuryworkshop/proxy-bootstrap`, which downloads Scramjet, controller, utils, and transport tarballs from the npm registry. Major version pins live in `packages/bootstrap/src/common.ts`.

A local change to `packages/core` does not reach the production template until the package is published and the pin allows it. Use the demo server to test local engine changes.

### Build config names are referenced by package scripts

Package `build` scripts call `rspack build --config-name <name>`. The names are defined in `rspack.config.ts`. Renaming a config breaks those scripts.

The rspack config also reads `packages/core/dist/scramjet.wasm` at load time. Build the rewriter before running rspack.

### Do not break the engine's safety rails

The core lint config bans globals in `packages/core/src` and bans `instanceof`. Do not weaken those rules or add global access without a deliberate reason.

Keep existing error handling and validation when moving or merging code.

### Branding

The template title is `washyhub's proxy` and the footer is `WashyHub © 2026`. Change branding only when the user asks.

## Testing checklist

1. Run `pnpm exec ava tests/ci/createProxyTemplate.js` after any template change.
2. Run `pnpm test:package` after changing bundles, exports, or build config.
3. Run the runway suite after changing core, controller, or utils behavior.
4. Run `cargo test` after changing the Rust rewriter.
5. Smoke test the template locally with `pnpm start`: home page, search, direct URL, back, forward, home, `?goto=`, and search engine persistence.

## Conventions

- Node 24 in CI, pnpm 10.12.1. Do not add npm, yarn, or another package manager.
- TypeScript and ESM throughout. Package scripts and imports are ESM.
- Tabs for indentation in package source. Prettier handles formatting.
- Core lint enforces double quotes and `no-var`.
- Keep AGPL-3.0-only headers in generated template files.
- Comments explain only non-obvious behavior.
- Do not commit `node_modules`, `dist`, rewriter build output, or bootstrap download caches.

## Generated and ignored files

- `node_modules`, `dist`, `packages/core/rewriter/target`, and `packages/core/rewriter/wasm/out` are ignored.
- `packages/core/README.md` is copied during `prepack`. Do not edit it in place.
- `pnpm-lock.yaml` is generated. Change it only through pnpm commands.
- `patches/htmlparser2@12.0.0.patch` is applied by pnpm. Do not delete it.
