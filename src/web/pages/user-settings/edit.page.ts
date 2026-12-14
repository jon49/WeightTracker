import html from "html-template-tag-stream";
import type { Actions, Page } from "@jon49/web/app/page.js";
import { replace } from "@jon49/web/app/dom.js";
import { refresh } from "@jon49/web/app/router.js";
import {
  createDateString,
  createPositiveNumber,
  createTimeString,
  maybe,
} from "@jon49/sw/validation.js";
import { validateObject } from "promise-validation";
import { loginView } from "../../app/layout.js";
import { clearData, deleteAccount } from "../../data/account.js";
import * as db from "../../data/db.js";
import type { UserSettings } from "../../data/db.js";
import globalDb from "../../data/global-model.js";
import { dateToString, formatNumber } from "../../js/utils.js";

async function render() {
  let [userSettings, loggedIn] = await Promise.all([
    db.get("user-settings"),
    globalDb.isLoggedIn(),
  ]);
  let { earliestDate, height, goalWeight, bedtime } = userSettings ?? <UserSettings>{};

  return html`
<h2>User Settings</h2>

<p><button type=button _click=downloadData>Download data as JSON</button></p>
<p><button type=button _click=clearData>Clear All Data</button></p>

<form _change=userSettings _submit=userSettings>
    <input name=earliestDate type=hidden value="${earliestDate}">
    <div class=grid>
        <label>Height (inches):
            <input name=height type=number step=any value="${height ? formatNumber(height) : null}">
        </label>
        <label>Goal Weight:
            <input name=goalWeight type=number step=any value="${goalWeight ? formatNumber(goalWeight) : null}">
        </label>
    </div>
    <label>
        Bedtime:
        <input name=bedtime type=time value="${bedtime}">
    </label>
</form>

${accountView(loggedIn)}`;
}

// accountView: deleting the account, while logged in.
function accountView(loggedIn: boolean) {
  if (!loggedIn)
    return html`
      <div id="account"></div>
    `;
  return html`
    <section id="account" class="danger-zone">
      <h3>Delete account</h3>
      <p>
        Permanently deletes your account and the entries and settings you've synced, from the server and
        from this device. This can't be undone.
      </p>
      <p>
        Other devices you use this app on keep their own copy of your data. They are logged out the next
        time they sync, but you'll need to remove the data on each of them yourself.
      </p>
      <button
        type="button"
        class="danger"
        data-confirm="Delete your account and all of its data? This can't be undone. Other devices keep their copy until you remove it there."
        _click="confirm deleteAccount"
      >
        Delete account
      </button>
    </section>
  `;
}

const userSettingsValidator = {
  earliestDate: maybe(createDateString("Earliest Date")),
  height: maybe(createPositiveNumber("Height")),
  goalWeight: maybe(createPositiveNumber("Goal Weight")),
  bedtime: maybe(createTimeString("Bedtime")),
};

// downloadData saves what syncs (the entries, by date, and the settings with a
// _rev) as a JSON file, keyed as IndexedDB keys them.
async function downloadData() {
  let data: Record<string, unknown> = {};
  for (let [k, v] of await db.entries()) {
    if (!v || typeof v !== "object" || !("_rev" in v)) continue;
    data[Array.isArray(k) ? JSON.stringify(k) : String(k)] = v;
  }
  let json = JSON.stringify(data, null, 2);
  let url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  let a = document.createElement("a");
  a.href = url;
  a.download = `weight-data-${dateToString(new Date())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1e3);
}

const actions: Actions = {
  downloadData,

  async userSettings({ data }) {
    let o = await validateObject(data, userSettingsValidator);
    let original = await db.get("user-settings");
    if (!original) {
      original = {} as UserSettings;
    }
    // Without a _rev, db.set does not mark the settings for sync.
    original._rev ??= 0;
    await db.set("user-settings", { ...original, ...o });
  },

  async deleteAccount() {
    let status = await deleteAccount();
    if (status === 401) {
      return "Log in again, then delete your account.";
    }
    if (status === 0) {
      return "You appear to be offline. Connect to the internet and try again.";
    }
    if (status < 200 || status >= 300) {
      return `Could not delete your account (status ${status}).`;
    }
    await replace(accountView(false), loginView());
    return "Your account and its data were deleted.";
  },

  // Everything on this device goes, and the page shows it (drawn after this
  // action).
  async clearData() {
    await clearData();
    refresh();
  },
};

export default {
  async render() {
    return { title: "User Settings", main: await render() };
  },
  actions,
} satisfies Page;
