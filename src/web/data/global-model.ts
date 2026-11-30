import { isLoggedIn, setLoggedIn } from "@jon49/web/app/auth.js";
import { Settings, Theme, Updated, get, getMany, update } from "./db.js";

function parseKey(key: unknown): string | number {
  return typeof key === "string" && key.startsWith("[")
    ? JSON.parse(key)
    : (key as string | number);
}

const settingDefaults: Settings = {
  lastSyncedId: 0,
  theme: "neither",
};

function pendingKeys(updated: Updated | undefined): (string | number)[] {
  return Array.from(updated ?? new Set()).map(parseKey);
}

class GlobalDB {
  async updated(): Promise<(string | number)[]> {
    return pendingKeys(await get("updated"));
  }

  async updatedCount(): Promise<number> {
    return (await get("updated"))?.size ?? 0;
  }

  // pageState is what every page's header shows, in one read.
  async pageState(): Promise<{ isLoggedIn: boolean; updatedCount: number; settings: Settings }> {
    let [loggedIn, authToken, updated, settings] = await getMany([
      "loggedIn",
      "auth_token",
      "updated",
      "settings",
    ]);
    return {
      isLoggedIn: !!(loggedIn || authToken),
      updatedCount: (updated as Updated | undefined)?.size ?? 0,
      settings: { ...settingDefaults, ...(settings ?? {}) },
    };
  }

  // The login tokens: @jon49/web/app/auth.js.
  setLoggedIn = setLoggedIn;
  isLoggedIn = isLoggedIn;

  async settings(): Promise<Settings> {
    return { ...settingDefaults, ...((await get("settings")) ?? {}) };
  }

  async setTheme(theme: Theme): Promise<void> {
    // A copy the app shell (web/index.html) reads before the first draw.
    try {
      if (theme === "dark" || theme === "light") localStorage.setItem("theme", theme);
      else localStorage.removeItem("theme");
    } catch {}
    await update("settings", (v) => ({ ...(v ?? settingDefaults), theme }), { sync: false });
  }
}

const globalDB = new GlobalDB();
export default globalDB;
