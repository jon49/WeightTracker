// The header's sync button: the service worker syncs (sw.ts), and the button
// says how it went. When the sync brought new data, the page is drawn again.
// The count beside it follows every change.
import { replace } from "@jon49/web/app/dom.js";
import { refresh } from "@jon49/web/app/router.js";
import db from "../data/global-model.js";
import { loginView, syncCountView } from "./layout.js";
import { call } from "./worker.js";

export async function updateSyncCount() {
  await replace(syncCountView(await db.updatedCount()));
}

async function sync() {
  let result = await call("sync");
  await updateSyncCount();
  return result;
}

// For the e2e tests (e2e/fixtures.ts): a sync, as the button does, with the
// worker's result, once the page is drawn again.
(window as any).appSync = async () => {
  let result = await sync();
  if (result.status === 200) await refresh();
  return result;
};

export async function syncNow() {
  let result;
  try {
    result = await sync();
  } catch (e) {
    console.error("sync failed", e);
    return "Unknown error!";
  }
  // Drawn after this action (an action that waits for refresh() never ends:
  // it runs after the action).
  if (result.status === 200) refresh();
  switch (result.status) {
    case 200:
    case 204:
      return "Synced!";
    case 401:
    case 403:
      await replace(loginView());
      return "You are not logged in!";
    case 502:
      return "The server is currently down. Try again later.";
    case 503:
      return "Hold your horses! You are syncing too fast!";
    default:
      return "Unknown error!";
  }
}
