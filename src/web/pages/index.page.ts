import html from "html-template-tag-stream";
import type { Page } from "@jon49/web/app/page.js";

// /web/ goes on to today's entry.
export default {
  async render() {
    return {
      title: "Weight Tracking",
      main: html`
        <i _load="redirect" data-url="/web/entries/edit">Redirecting...</i>
      `,
    };
  },
} satisfies Page;
