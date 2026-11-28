// The web app's build and dev server (@jon49/sw/vite.js, shared with
// ../soccer): src/web/index.html is the app shell, which renders every page of
// the app (/web/entries, /web/charts, ...); /, /login/, /register/,
// /forgot-password/ and /reset-password/ are pages of their own; /web/sw.js is
// built last, as a classic script, with the list of every file to keep offline.
import path from "node:path";
import { defineConfig } from "vite";
import { appConfig } from "@jon49/sw/vite.js";

export default defineConfig(
  appConfig({
    name: "weight",
    root: path.resolve(import.meta.dirname, "src"),
    outDir: path.resolve(import.meta.dirname, "deploy"),
    port: 8008,
    api: process.env.WEIGHT_API ?? "http://localhost:4001",
  }),
);
