<h1 align="center">Scramjet App</h1>
<div align="center">
  <img src="assets/scramjet.png" height="200" />
</div>

<div align="center">
  <a href="https://www.npmjs.com/package/@mercuryworkshop/scramjet"><img src="https://img.shields.io/npm/v/@mercuryworkshop/scramjet.svg?maxAge=3600" alt="npm version" /></a>
  <img src="https://img.shields.io/github/issues/MercuryWorkshop/scramjet?style=flat&color=orange" />
  <img src="https://img.shields.io/github/stars/MercuryWorkshop/scramjet?style=flat&color=orange" />
</div>

---

Scramjet is an experimental interception-based web proxy designed to evade internet censorship and bypass arbitrary browser restrictions.<br><br>
Scramjet allows you to sandbox arbitrary web content, bypass CORS restrictions on loading websites, and instrument and debug websites inside the browser itself. This is accomplished through a combination of interception, rewriting, and sandboxing techniques. You can learn more about the technical details <a href="https://developer.puter.com/blog/how-I-ported-the-web-to-the-web/"><strong>here</strong></a>.<br><br>

This repository is the WashyHub fork of [MercuryWorkshop/scramjet](https://github.com/MercuryWorkshop/scramjet). It ships a themed proxy home page and a Render-ready server entry point.

**Live instance:** <https://scramjet-app-va72.onrender.com>

## Repository layout

| Path | Purpose |
| --- | --- |
| `packages/core` | Proxy engine, rewriter, and browser client. |
| `packages/controller` | Service worker, injection, and controller API. |
| `packages/utils` | URL watcher and escaped-link helper plugins. |
| `packages/bootstrap` | Server/client bootstrap. Serves bundles and runs the Wisp server. |
| `packages/create-proxy-app` | Scaffolding CLI and the default proxy template. |
| `packages/demo` | Vite demo UI used for local development. |
| `packages/runway` | Playwright-based browser test suite. |
| `server.js` | Production entry point. Starts the default proxy template. |
| `devserver.ts` | Development entry point. Runs the Vite demo and a local Wisp server. |
| `rspack.config.ts` | Build configuration for every published bundle. |
| `tests/ci` | AVA tests for package structure and the proxy template. |

The deployed UI lives in `packages/create-proxy-app/templates/default/public`. It is plain HTML, CSS, and JavaScript with no build step.

## Supported sites

Some of the popular websites that Scramjet supports include:

- [Google](https://google.com)
- [Youtube](https://youtube.com)
- [Instagram](https://instagram.com)
- [ChatGPT](https://chatgpt.com)
- [Reddit](https://reddit.com)
- [Twitter](https://twitter.com)
- [Discord](https://discord.com)
- [Spotify](https://spotify.com)
- [GeForce NOW](https://play.geforcenow.com/)
- [now.gg](https://now.gg)

## Requirements

- Node.js 22 or newer. CI uses Node 24.
- `pnpm` 10.12.1. The root `preinstall` script rejects npm and yarn.
- For rewriter work only: `rustup`, `wasm-bindgen` 0.2.105, [Binaryen `wasm-opt`](https://github.com/WebAssembly/binaryen), and [this `wasm-snip` fork](https://github.com/r58Playz/wasm-snip).

## Development

### First-time setup

```sh
git clone --recursive https://github.com/washyman56/Scramjet-App
cd Scramjet-App
pnpm i
cd packages/core
pnpm rewriter:build
pnpm build
cd ../..
```

`pnpm dev` reads `packages/core/dist/scramjet.wasm` when the rspack config loads, so run one full build before the first dev session.

`pnpm rewriter:build` runs `bash build.sh` and needs a Bash shell. On Windows, use Git Bash or WSL.

### Demo server

```sh
pnpm dev
```

- Demo UI: <http://localhost:4141>
- Local Wisp server: `ws://localhost:4142/`
- Set `DEMO_PORT` and `WISP_PORT` to override the ports.
- Set `VITE_WISP_URL` to use a remote Wisp server.
- `pnpm dev:debug` enables the Rsdoctor bundle report.

The demo rebuilds on file changes, except for the Rust rewriter.

### Production template locally

```sh
pnpm start
```

The server listens on `PORT`, or `3030` when unset.

The production template downloads published Scramjet packages from npm on first boot. It does not serve local `packages/core/dist` builds. Use the demo server for local engine changes.

## Tests

```sh
pnpm test:package
```

Validates the packed core package structure, source maps, and type declarations. It needs a completed `pnpm build`.

```sh
pnpm exec ava tests/ci/createProxyTemplate.js
```

Covers search, direct URL navigation, toolbar buttons, reset, search engine persistence, error display, and layout.

```sh
cd packages/runway
pnpm exec playwright install chromium
OMIT_WPT=1 pnpm test --parallel 4
```

Runs the browser test suite against built bundles.

```sh
cd packages/core/rewriter/native
cargo test
```

Runs the Rust rewriter tests.

## Deployment

The repository deploys to Render as a Node web service.

| Setting | Value |
| --- | --- |
| Build command | `pnpm install` |
| Start command | `pnpm start` |

Render provides `PORT`. No core build is required: `postinstall` installs the template dependencies, and the bootstrap fetches the current published Scramjet, controller, utils, and transport packages at startup.

Package major versions are pinned in `packages/bootstrap/src/common.ts`. Update those pins to move the deployment to a new major line.

## License

AGPL-3.0-only. Scramjet is built by Mercury Workshop and contributors.
