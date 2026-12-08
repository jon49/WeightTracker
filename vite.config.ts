// The web app's build and dev server (@jon49/sw/vite.js, shared with
// ../soccer): src/web/index.html is the app shell, which renders every page of
// the app (/web/entries, /web/charts, ...); /, /login/, /register/,
// /forgot-password/ and /reset-password/ are pages of their own; /web/sw.js is
// built last, as a classic script, with the list of every file to keep offline.
// The html`...` templates lose the whitespace between their tags
// (@jon49/web/compact-html.js, from ../timer), so a page
// drawn from one doesn't make a text node for each indent.
import path from "node:path";
import { defineConfig } from "vite";
import { appConfig } from "@jon49/sw/vite.js";
// @ts-ignore: plain JavaScript, with no types.
import compactHtml from "@jon49/web/compact-html.js";

let root = path.resolve(import.meta.dirname, "src");
let app = appConfig({
  name: "weight",
  root,
  outDir: path.resolve(import.meta.dirname, "deploy"),
  port: 8008,
  api: process.env.WEIGHT_API ?? "http://localhost:4001",
});

export default defineConfig({
  ...app,
  plugins: [compactHtml({ root: root + "/" }), ...app.plugins],
});
