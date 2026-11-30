/// <reference lib="webworker" />
// The service worker (@jon49/sw/app-worker.js): keeps the build's files
// offline (the build fills in __FILES__ and __VERSION__) and answers every
// page under /web/ with the app shell. The page syncs itself (data/sync.ts).
import { startAppWorker } from "@jon49/sw/app-worker.js";

declare const __FILES__: string[];
declare const __VERSION__: string;

startAppWorker({
  name: "weight",
  files: typeof __FILES__ === "undefined" ? null : __FILES__,
  version: typeof __VERSION__ === "undefined" ? null : __VERSION__,
});
