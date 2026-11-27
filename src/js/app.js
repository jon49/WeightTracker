(() => {
  const doc = document;

  // idb-keyval-compatible store: same dbName/storeName so the service worker
  // can read tokens written here.
  function idbSet(key, value) {
    return new Promise((resolve, reject) => {
      let req = indexedDB.open("keyval-store", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("keyval");
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        let db = req.result;
        let tx = db.transaction("keyval", "readwrite");
        tx.objectStore("keyval").put(value, key);
        tx.oncomplete = () => (db.close(), resolve());
        tx.onerror = tx.onabort = () => reject(tx.error);
      };
    });
  }

  async function saveTokens({ auth_token, refresh_token, csrf_token }) {
    await Promise.all(
      [
        auth_token != null && idbSet("auth_token", auth_token),
        refresh_token != null && idbSet("refresh_token", refresh_token),
        csrf_token != null && idbSet("csrf_token", csrf_token),
        idbSet("loggedIn", true),
      ].filter(Boolean),
    );
  }

  function formToJson(form) {
    let obj = {};
    new FormData(form).forEach((v, k) => (obj[k] = v));
    return obj;
  }

  doc.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const action = form.action;
    const payload = formToJson(form);

    let response;
    try {
      response = await fetch(action, {
        method: form.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      writeMessage("Network error. Please try again.");
      return;
    }

    let data;
    if (response.headers.get("content-type")?.includes("application/json")) {
      try {
        data = await response.json();
      } catch {}
    }

    if (!response.ok) {
      writeMessage(data?.message || data?.error || friendlyStatus(response.status, action));
      return;
    }

    if (action.includes("/api/auth/v1/login")) {
      if (data?.auth_token) await saveTokens(data);
      location.href = "/web/?login=success";
      return;
    }

    if (action.includes("/api/auth/v1/register")) {
      // The server requires email verification before login works. Don't
      // attempt auto-login — direct the user to check their email.
      writeMessage("Registration received. Check your email for a verification link, then log in.");
      return;
    }

    if (action.includes("/api/auth/v1/reset_password/update")) {
      // Logging the user in after a reset requires their email; just send
      // them to /login.
      location.href = "/login";
      return;
    }

    if (action.includes("/api/auth/v1/reset_password/request")) {
      writeMessage("If that email is registered, a reset link will be sent.");
      return;
    }
  });

  // The server refuses with 429 a second reset email within an hour, and a
  // login after 10 failures in 15 minutes (ImageBase auth.goose).
  function friendlyStatus(status, action = "") {
    if (status === 429) {
      if (action.includes("/api/auth/v1/reset_password/request")) {
        return "A reset email was already sent in the last hour. Check your inbox (and spam), or try again in an hour.";
      }
      if (action.includes("/api/auth/v1/login")) {
        return "Too many failed logins. Please wait 15 minutes and try again.";
      }
      return "Too many attempts. Please try again later.";
    }
    if (status >= 500) {
      return "The server is temporarily unavailable. Please try again in a moment.";
    }
    return `Something went wrong (error ${status}). Please try again.`;
  }

  // The message can come from the server, so it is set as text, not HTML.
  function writeMessage(msg) {
    let message = doc.createElement("p");
    message.className = "message";
    message.textContent = msg;
    doc.querySelector("main").prepend(message);
  }
})();
