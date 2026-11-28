// The app: registers the service worker and the actions every page can use,
// and renders the page the address names (@jon49/web/app/router.js).
import { globalActions, immediate } from "@jon49/web/app/action.js";
import { replace } from "@jon49/web/app/dom.js";
import { navigate, start } from "@jon49/web/app/router.js";
import { registerServiceWorker } from "@jon49/web/app/update.js";
import db from "../data/global-model.js";
import { headerView, themeView } from "./layout.js";
import { syncNow, updateSyncCount } from "./sync.js";

Object.assign(globalActions, {
  // The header's theme button.
  async theme({ el }) {
    let theme: "dark" | "light" = el.dataset.theme === "dark" ? "dark" : "light";
    await db.setTheme(theme);
    document.documentElement.dataset.theme = theme;
    await replace(themeView(theme));
  },

  syncNow,

  // A button with data-confirm asks first; "Cancel" stops it.
  confirm: immediate(({ ev, el }) => {
    if (!window.confirm(el.dataset.confirm)) ev.preventDefault();
  }),

  // `_load=redirect data-url=...`: goes to that page instead.
  redirect({ el }) {
    navigate(el.dataset.url || "/web/entries/edit", { replace: true });
  },
} satisfies typeof globalActions);

registerServiceWorker(import.meta.env.DEV);

// The saved theme, in case the shell's copy of it is missing.
db.settings().then(({ theme }) => {
  if (theme !== "dark" && theme !== "light") return;
  if (document.documentElement.dataset.theme !== theme) db.setTheme(theme);
  document.documentElement.dataset.theme = theme;
});

// A record to sync was saved (data/db.ts).
document.addEventListener("db:changed", () => updateSyncCount());

start({
  routes: {
    "/web/": () => import("../pages/index.page.js"),
    "/web/entries/": () => import("../pages/entries.page.js"),
    "/web/entries/edit/": () => import("../pages/entries/edit.page.js"),
    "/web/charts/": () => import("../pages/charts.page.js"),
    "/web/user-settings/edit/": () => import("../pages/user-settings/edit.page.js"),
  },
  title: (title) => `${title} - Weight`,
  header: () => headerView(),
  async beforeRender(url) {
    if (url.searchParams.get("login") === "success") await db.setLoggedIn(true);
  },
});
