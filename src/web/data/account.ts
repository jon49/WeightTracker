// Deleting the user's account, and this device's data. ImageBase's
// `DELETE /api/auth/v1/delete` removes the account and its sessions, and
// ImageBase's triggers remove the data it synced (see ../ImageBase README,
// "Deleting an account"). Both run in the service worker (sw.ts), after any
// sync in flight from any page, so that sync can't write data back.
import { authFetch } from "@jon49/sw/auth.js";
import { afterSync } from "@jon49/sw/sync-queue.js";
import { clear } from "./db.js";
import db from "./global-model.js";

const DELETE_URL = "/api/auth/v1/delete";

// clearDevice deletes everything this device holds, logging it out, keeping
// only the theme.
async function clearDevice() {
  let { theme } = await db.settings();
  await clear();
  if (theme) await db.setTheme(theme);
}

// clearData deletes everything on this device, but leaves the account and
// what it synced on the server.
export function clearData(): Promise<void> {
  return afterSync(clearDevice);
}

// deleteAccount deletes the account on the server and then everything this
// device holds. Returns the server's status (0 when offline, 401 when not
// logged in).
export function deleteAccount(): Promise<number> {
  return afterSync(async () => {
    let res = await authFetch(DELETE_URL, { method: "DELETE" });
    if (!res.ok) return res.status;
    await clearDevice();
    return res.status;
  });
}
