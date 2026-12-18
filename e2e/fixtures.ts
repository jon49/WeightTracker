import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { API_PORT, DB } from "./env.js";

const PASSWORD = "E2eTest!12345";

export function sql(query: string): string {
  return execFileSync("sqlite3", [DB, query], { encoding: "utf8" }).trim();
}

// Signs up through the API like a user would, then marks the address
// verified (unverified users can't log in), as `imagebase user verify` does.
async function registerVerified(email: string) {
  let res = await fetch(`http://localhost:${API_PORT}/api/auth/v1/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD, password_repeat: PASSWORD }),
  });
  expect(res.ok, `register ${email}: ${res.status}`).toBe(true);
  sql(`UPDATE _user SET email = unverified_email, unverified_email = NULL
       WHERE unverified_email = '${email}';`);
}

export interface SyncResult {
  status: number;
}

export interface ActionResult {
  failed: boolean;
  messages: string[];
}

// Entry keys are dates, YYYY-MM-DD.
const isEntryKey = (key: unknown) => typeof key === "string" && /^\d{4}-\d\d-\d\d$/.test(key);

// One user on one device: a browser context of its own, logged in unless it
// is a guest's (email "").
export class User {
  constructor(
    readonly email: string,
    readonly context: BrowserContext,
    readonly page: Page,
  ) {}

  static async create(browser: Browser, email: string) {
    let context = await browser.newContext();
    let page = await context.newPage();
    page.on("dialog", (x) => x.accept());
    return new User(email, context, page);
  }

  // With `link`, moves within the app that's open, by a link, as the app's
  // own links do: the page isn't loaded again, so what it's running (a sync)
  // carries on.
  async goto(path: string, { link = false } = {}) {
    if (link && new URL(this.page.url()).pathname.startsWith("/web/")) {
      await this.page.evaluate(
        (href) =>
          new Promise<void>((resolve) => {
            document.addEventListener("app:page", () => resolve(), { once: true });
            let a = document.createElement("a");
            a.href = href;
            document.body.append(a);
            a.click();
            a.remove();
          }),
        path,
      );
      return;
    }
    await this.page.goto(path);
    await this.page.waitForLoadState("networkidle");
    // The app shell draws the page (@jon49/web/app/router.js).
    if (path.startsWith("/web/")) await this.page.locator("#main > *").first().waitFor();
  }

  // Runs `tap`, then waits for the page's action (`action`, or the first one
  // to finish) to finish. Returns the toasts it showed, and whether it failed.
  async tap(action: string | null, tap: () => Promise<void>): Promise<ActionResult> {
    let done = this.page.evaluate(
      (action) =>
        new Promise<ActionResult>((resolve) => {
          // A toast from an earlier action can still be showing.
          let earlier = new Set(document.querySelectorAll("#toasts .message"));
          let done = (e: Event) => {
            let detail = (e as CustomEvent).detail;
            if (action && detail?.action !== action) return;
            document.removeEventListener("app:done", done);
            let messages = Array.from(document.querySelectorAll("#toasts .message"))
              .filter((x) => !earlier.has(x))
              .map((x) => x.textContent ?? "");
            resolve({ failed: !!detail.failed, messages });
          };
          document.addEventListener("app:done", done);
        }),
      action,
    );
    await tap();
    return done;
  }

  async login() {
    await this.page.goto("/login/");
    await this.fillLogin();
    // /web/?login=success -> /web/ -> /web/entries/edit
    await this.page.waitForURL(/\/web\/entries\/edit/);
    await this.serviceWorker();
  }

  async fillLogin() {
    await this.page.fill("#email", this.email);
    await this.page.fill("#password", PASSWORD);
    await this.page.click("button[type=submit]");
  }

  // The first visit installs the service worker; until it controls the page,
  // /web/ requests don't reach the app.
  async serviceWorker() {
    await expect
      .poll(
        async () => {
          try {
            let ok = await this.page.evaluate(() => !!navigator.serviceWorker?.controller);
            if (!ok) await this.page.reload();
            return ok;
          } catch {
            // The page navigated mid-check (e.g. a client-side redirect).
            return false;
          }
        },
        { timeout: 20_000 },
      )
      .toBe(true);
  }

  async logout() {
    await this.page.goto("/login/?logout");
    // Clears the tokens, then /web/?loggedOut=true -> /web/ -> /web/entries/edit.
    await this.page.waitForURL(/\/web\/entries\/edit/);
    await this.page.waitForLoadState("networkidle");
    expect(await this.idb("auth_token")).toBeFalsy();
  }

  // Opens the app the first time, as a guest: the loader installs the
  // service worker, then goes on to the Entry page.
  async open() {
    await this.page.goto("/web/");
    await this.page.waitForURL(/\/web\/entries\/edit/);
    await this.serviceWorker();
  }

  // Saves today's weight from the Entry page.
  async addEntry(weight: string) {
    await this.goto("/web/entries/edit");
    await this.saveField("input[name=weight]", weight);
    expect(await this.entryKeys()).toHaveLength(1);
  }

  // Changes a field on a form that saves on change, and waits for the save.
  async saveField(selector: string, value: string): Promise<string[]> {
    let field = this.page.locator(selector);
    let { failed, messages } = await this.tap(null, async () => {
      if (await field.evaluate((x) => x instanceof HTMLSelectElement)) {
        await field.selectOption(value);
      } else {
        await field.fill(value);
        await field.press("Tab");
      }
    });
    expect(failed, messages.join(" ")).toBe(false);
    return messages;
  }

  // Presses a button that runs an action, and waits for it.
  async press(selector: string): Promise<ActionResult> {
    let result = await this.tap(null, () => this.page.click(selector));
    expect(result.failed, result.messages.join(" ")).toBe(false);
    return result;
  }

  // Deletes the account from User Settings (the confirm is accepted);
  // returns the toasts the app showed.
  async deleteAccount({ link = false } = {}): Promise<string[]> {
    await this.goto("/web/user-settings/edit", { link });
    let { messages } = await this.tap("deleteAccount", () =>
      this.page.click("#account button:has-text('Delete account')"),
    );
    return messages;
  }

  // Syncs as the sync button does (src/web/app/sync.ts), once the page is
  // drawn again. 200 when the sync went through, with or without new data
  // (the sync says 204 for none), else the server's status.
  async sync(): Promise<SyncResult> {
    let result: SyncResult = await this.page.evaluate(() => (window as any).appSync());
    return { status: result.status === 204 ? 200 : result.status };
  }

  /*** IndexedDB (the app's local data) ***/

  async idb<T = any>(key: unknown): Promise<T | undefined> {
    return this.page.evaluate(
      (key) =>
        new Promise<any>((resolve, reject) => {
          let open = indexedDB.open("keyval-store");
          open.onsuccess = () => {
            let req = open.result
              .transaction("keyval")
              .objectStore("keyval")
              .get(key as IDBValidKey);
            req.onsuccess = () => resolve(req.result instanceof Set ? [...req.result] : req.result);
            req.onerror = () => reject(req.error);
          };
        }),
      key,
    );
  }

  async idbKeys(): Promise<unknown[]> {
    return this.page.evaluate(
      () =>
        new Promise<unknown[]>((resolve) => {
          let open = indexedDB.open("keyval-store");
          open.onsuccess = () => {
            let req = open.result.transaction("keyval").objectStore("keyval").getAllKeys();
            req.onsuccess = () => resolve(req.result);
          };
        }),
    );
  }

  async entryKeys(): Promise<unknown[]> {
    return (await this.idbKeys()).filter(isEntryKey);
  }

  // The keys waiting to be synced.
  async pending(): Promise<unknown[]> {
    return (await this.idb<unknown[]>("updated")) ?? [];
  }

  // Writes records straight into the app's storage, as if saved earlier.
  async seed(records: Record<string, unknown>) {
    await this.page.evaluate(
      (records) =>
        new Promise<void>((resolve, reject) => {
          let open = indexedDB.open("keyval-store");
          open.onsuccess = () => {
            let tx = open.result.transaction("keyval", "readwrite");
            for (let [key, value] of Object.entries(records)) {
              tx.objectStore("keyval").put(value, key);
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          };
        }),
      records,
    );
  }
}

interface Fixtures {
  // Creates a new verified user. Call `device()` again with the same email for
  // a second device of the same user.
  newUser: (name: string) => Promise<User>;
  device: (email: string) => Promise<User>;
  // A device with no account, the app opened and ready.
  guest: () => Promise<User>;
}

export const test = base.extend<Fixtures>({
  device: async ({ browser }, use) => {
    let users: User[] = [];
    await use(async (email) => {
      let user = await User.create(browser, email);
      users.push(user);
      await user.login();
      return user;
    });
    await Promise.all(users.map((x) => x.context.close()));
  },

  guest: async ({ browser }, use) => {
    let users: User[] = [];
    await use(async () => {
      let user = await User.create(browser, "");
      users.push(user);
      await user.open();
      return user;
    });
    await Promise.all(users.map((x) => x.context.close()));
  },

  newUser: async ({ device }, use) => {
    await use(async (name) => {
      let email = `${name}-${randomUUID().slice(0, 8)}@example.com`;
      await registerVerified(email);
      return device(email);
    });
  },
});

export { expect };
