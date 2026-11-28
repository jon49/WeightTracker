/// <reference lib="webworker" />
// The service worker (@jon49/sw/app-worker.js): keeps the build's files
// offline (the build fills in __FILES__ and __VERSION__), answers every page
// under /web/ with the app shell, and syncs and calls the server for the pages,
// one at a time for every tab.
import { startAppWorker } from "@jon49/sw/app-worker.js";
import { clearData, deleteAccount } from "./data/account.js";
import sync from "./data/sync.js";

declare const __FILES__: string[];
declare const __VERSION__: string;

startAppWorker({
  name: "weight",
  files: typeof __FILES__ === "undefined" ? null : __FILES__,
  version: typeof __VERSION__ === "undefined" ? null : __VERSION__,
  ops: { sync, deleteAccount, clearData },
});
