// What the service worker (sw.ts) does for a page, over postMessage
// (@jon49/web/app/worker.js): sync, and the calls to the server that need the
// login token.
import { call as workerCall, type Call } from "@jon49/web/app/worker.js";
import type { SyncResult } from "../data/sync.js";

export type Ops = {
  sync(): SyncResult;
  deleteAccount(): number;
  clearData(): void;
};

export const call: Call<Ops> = workerCall;
