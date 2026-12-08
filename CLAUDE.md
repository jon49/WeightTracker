# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm start` — Vite dev server on :8008, proxying `/api/*` to a local ImageBase server on :4001 (`WEIGHT_API` to change it).
- `npm run server` — production build into `./server/public`, served by `vite preview` on :8018.
- `npm run start:full` — runs `start`, `server`, and weight's own ImageBase backend (`make -C ../ImageBase dev DATA=data/weight ADDRESS=localhost:4001`) concurrently.
- `./server/start.sh [--rebuild]` — production-shaped local harness: builds into `./server/public`, starts the ImageBase server on :4001, and runs a tiny Node static + reverse proxy on :8008.
- `npm run build` — production build into `./deploy`.
- `npm run check` — `tsc --noEmit`, and the same for `e2e/`.
- `npm test` — the unit tests (`npm run test:unit`, `node:test` via tsx on `src/**/*.test.ts`), then the end-to-end tests (`npm run e2e`: Playwright in `e2e/`, the real app in Vite's dev server against a throwaway ImageBase server from `e2e/backend.sh`, on ports 8011/4011). The `User` fixture in `e2e/fixtures.ts` is one device; `user.tap(action, ...)` taps and waits for that page action to finish (`app:done`), and `saveField` / `press` wait for whichever action runs.
- `npm run fmt` / `fmt:check` — format with oxfmt.
- `npm run build:native` / `install:native` / `test:native` — the native desktop and Android client in `native/`, written in V (`make -C native android` for the APK). See `native/README.md`.
- `tasks/*.sh` — one script per command the user runs by hand (setup, building and installing the APK, the emulator, phone logs, tests). When telling the user to run a command they will want again, add or update a script here.

The `/api` path is owned by the ImageBase server (separate repo at `../ImageBase`, a Goose program). One ImageBase server serves one app, so weight runs its own: :4001 with data in `../ImageBase/data/weight` locally (soccer's is :4000), and its own process and data dir in production. The Vite dev server and NGINX in production both forward `/api/*` there.

## Architecture

An **offline-first PWA** whose pages render **in the browser**, from IndexedDB, as `../soccer`'s do. There is no web server for the app: ImageBase is only a sync target. What the two apps share lives in `../jon49-web` (the page side: `@jon49/web/app/*.js`, including `auth.js` and `sync-queue.js`, and `auth-page.js`) and `../jon49-sw` (the worker side and the build: `@jon49/sw/app-worker.js`, `vite.js`); change it there, for both.

- `src/web/index.html` is the app shell: the header, `<main id=main data-root>`, the toasts, and `src/web/app/main.ts`. Every page of the app (`/web/entries`, `/web/charts`, ...) is this one document: the service worker, the Vite dev server and NGINX all answer them with the shell.
- `src/web/app/main.ts` registers the service worker, the actions every page can use (`theme`, `syncNow`, `confirm`, `redirect`) and the route table, and starts `@jon49/web/app/router.js`: it loads each page module with `import()` the first time it's opened and renders it into `<main>`, with the header from `app/layout.ts`. Links, back/forward and `navigate()` render in place with `history.pushState`; `refresh()` draws the current page again (after a sync brings new data). An action mustn't wait for `refresh()`: it runs after the action.
- A page module (`src/web/pages/*.page.ts`) exports `default { render({ query, url }), actions }`. `render` returns `{ title, main }`. HTML is rendered with tagged-template-literal streams from `html-template-tag-stream`.
- `@jon49/web/compact-html.js` (`../jon49-web/lib/`, from `../timer`; shared with ../soccer), a Vite plugin, takes the whitespace out of every `` html`...` `` template in `src/` before Vite strips the types, the way JSX does: a run of whitespace with a line break goes away between two tags, a tag and a `${}`, or a `${}` and the template's start or end; next to text it becomes one space. It sees only the literal parts, so a space that has to show next to a `${}` stays on the same line as it (the header's `${themeView(theme)} ${syncCountView(...)}`); and it doesn't know `<pre>`, `<textarea>`, `<script>`, `<style>` or comments. oxfmt leaves the templates as written (`embeddedLanguageFormatting: "off"` in `.oxfmtrc.json`). `node node_modules/@jon49/web/lib/compact-html-print.js file.ts` prints what a file becomes.
- Ids are camelCase (`entryForm`, `chartsLocation`, `${chart.id}Button`), and only where something uses them: `replace()` (and the focus it keeps), `prepend`/`fill`/`remove`, `label for`, links, CSS, a script or a test.
- **Actions** (`@jon49/web/app/action.js`): the markup names them, `_click=toggleChart`, `_change=save`, `_submit=save`, `_load=redirect`. The dispatcher looks the name up on the element's `app`, then `<main>`'s (the page's `actions`), then the global ones. An action gets `{ ev, el, form, submitter, query, data }` (`data` is the form's fields). Actions run **one at a time, in order**; `immediate()` ones (like `confirm`) run as the event fires and can stop it. A returned or rejected string or list is toasted. Each finished action fires `app:done` on `document`.
- **No diffing.** An action changes the page itself with `@jon49/web/app/dom.js`: `replace(...views)` swaps in each top-level element by its id, `prepend`/`append`/..., `fill`, `remove`, `toast`. Forms that save as each field changes (the Entry and User Settings pages) don't draw themselves again, so the next field keeps focus.
- The Charts page draws its charts on canvases (`src/web/js/charts/_chart-view.ts`, after the native client's `chart_view.v`); the page calls its `mount()` after adding, closing or redrawing a chart.

### The service worker

`src/web/sw.ts` is `@jon49/sw/app-worker.js`: it keeps the build's files in a cache (the build fills in `__FILES__` and `__VERSION__`), and answers navigations under `/web/` with the shell. It doesn't sync or touch IndexedDB; the page does. In development (`npm start`) it's registered as a module worker from `/web/sw.ts` and does nothing. In a build it's `/web/sw.js`, a **classic** script: it must stay one, as browsers that installed an earlier version registered it as one.

The production build (`vite.config.ts`, `@jon49/sw/vite.js`) writes the HTML pages, hashed modules and CSS under `/web/assets/`, copies `src/web/images` unhashed (the manifest names them), then builds `/web/sw.js` with the list of every file.

The auth pages (`/login`, `/register`, `/forgot-password`, `/reset-password`) and `/` are plain HTML pages of their own, outside the worker's scope; `src/js/app.js` (`@jon49/web/auth-page.js`) is their script, and writes the login tokens into the same IndexedDB.

### Data and sync

- All app data lives in **IndexedDB via `idb-keyval`**. `src/web/data/db.ts` wraps `set`/`update` so that anything with a `_rev` field is added to the `"updated"` set on write (and, in a page, fires `db:changed`, which the header's sync count follows). `sync: false`, or a value with no `_rev`, keeps it local-only (settings, chart settings, the login tokens).
- `src/web/data/sync.ts` is the sync against ImageBase at `/api/data`, run in the page, through `@jon49/web/app/auth.js`'s `authFetch`, which refreshes the login token once on a 401. User settings changed on two devices are merged.
- The sync, deleting the account and clearing the device run one at a time (`afterSync`, `@jon49/web/app/sync-queue.js`), so the sync button can't start a sync over auto-sync's, and a sync can't write its data back after the device was cleared. The queue lives in the page, which the app's links don't load again; a sync cut off by a reload or a closed tab is sent again by the next one.
- Syncing is by the header's button only (no auto-sync, unlike soccer's).

## Native client

`native/` is a second client, written in V on gg/sokol (the same stack as `../soccer/native`, which started from this one; keep the two `gui/` toolkits and Android glue alike where they overlap). It syncs with the same ImageBase endpoint (`/api/data`) and stores records under the same keys and shapes as the web client, so changes to a record's shape, its key, or the sync protocol must be made in both clients.
