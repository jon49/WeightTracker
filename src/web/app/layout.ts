// The header around every page: the logo, the theme and sync buttons, login,
// and the tabs.
import html from "html-template-tag-stream";
import { when } from "@jon49/sw/utils.js";
import type { Theme } from "../data/db.js";
import db from "../data/global-model.js";

const sunIcon = "&#127774;",
  moonIcon = "&#127762;";

// The page's theme is <html data-theme> (base.css maps it to color-scheme).
export function themeView(theme: Theme | undefined) {
  if (theme !== "light" && theme !== "dark") {
    // No saved theme: the page follows the system, so offer whichever theme
    // the system isn't showing. app.css hides the other button.
    return html`<span id=theme>
${themeButton("dark", "theme-system-light")}
${themeButton("light", "theme-system-dark")}
</span>`;
  }
  return html`<span id=theme data-theme="${theme}">
${themeButton(theme === "dark" ? "light" : "dark")}
</span>`;
}

function themeButton(next: "light" | "dark", className = "") {
  return html`<button
    type=button
    _click=theme
    data-theme="${next}"
    class="bg ${className}"
    aria-label="Switch to ${next} theme">$${next === "dark" ? moonIcon : sunIcon}</button>`;
}

export function syncCountView(count: number) {
  let label = count
    ? `${count} ${count === 1 ? "change" : "changes"} not synced yet. Tap to sync now.`
    : "Everything is synced. Tap to sync now.";
  return html`
    <button
        id=syncCount
        type=button
        _click=syncNow
        class=bg
        title="${label}"
        aria-label="${label}"
        >&#128259; ${when(count, (count) => html`(${count})`)}</button>`;
}

export function loginView() {
  return html`
    <a id="auth-link" href="/login/">Login</a>
  `;
}

export async function headerView() {
  let {
    isLoggedIn,
    updatedCount,
    settings: { theme },
  } = await db.pageState();
  return html`
<header id=header>
    <nav role=navigation>
        <ul>
            <li>
                <a href="/web/entries/edit"><img style="height:2.25em;" src="/web/images/weight.svg" alt="Weight: today's entry"></a>
            </li>
        </ul>
        <ul>
            <li>
                ${themeView(theme)}

                ${syncCountView(updatedCount)}

                ${
                  isLoggedIn
                    ? html`
                        <a id="auth-link" href="/login/?logout" role="button" class="nc-button">Logout</a>
                      `
                    : loginView()
                }
            </li>
        </ul>
    </nav>

    <nav role=navigation>
        <ul class=overflow-auto>
            <li><a href="/web/entries">Entries</a></li>
            <li><a href="/web/entries/edit">Entry</a></li>
            <li><a href="/web/charts">Charts</a></li>
            <li><a href="/web/user-settings/edit">User Settings</a></li>
        </ul>
    </nav>
</header>`;
}
