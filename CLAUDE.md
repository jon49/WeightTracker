# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm start` — dev server on :8008, proxying `/api/*` to a local ImageBase server on :4001.
- `npm run start:full` — runs `start`, `server`, and weight's own ImageBase backend (`make -C ../ImageBase dev DATA=data/weight ADDRESS=localhost:4001`) concurrently.
- `npm run build` — production build into `./deploy`.
- `npm run check` — `tsc --noEmit`, and the same for `e2e/`.
- `npm test` — the unit tests (`npm run test:unit`, `node:test` via tsx on `src/**/*.test.ts`), then the end-to-end tests (`npm run e2e`: Playwright in `e2e/`, the real app against a throwaway ImageBase server from `e2e/backend.sh`, on ports 8011/4011).
- `npm run fmt` / `fmt:check` — format with oxfmt.
- `npm run build:native` / `install:native` / `test:native` — the native desktop and Android client in `native/`, written in V (`make -C native android` for the APK). See `native/README.md`.
- `tasks/*.sh` — one script per command the user runs by hand (setup, building and installing the APK, the emulator, phone logs, tests). When telling the user to run a command they will want again, add or update a script here.

The `/api` path is owned by the ImageBase server (separate repo at `../ImageBase`, a Goose program). One ImageBase server serves one app, so weight runs its own: :4001 with data in `../ImageBase/data/weight` locally (soccer's is :4000), and its own process and data dir in production.

## Native client

`native/` is a second client, written in V on gg/sokol (the same stack as `../soccer/native`, which started from this one; keep the two `gui/` toolkits and Android glue alike where they overlap). It syncs with the same ImageBase endpoint (`/api/data`) and stores records under the same keys and shapes as the web client, so changes to a record's shape, its key, or the sync protocol must be made in both clients.
