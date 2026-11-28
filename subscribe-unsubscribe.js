/* ============================================================
   subscribe-unsubscribe.js
   Handles both subscribe.html and unsubscribe.html forms.
   Requires: <form data-su-mode="subscribe|unsubscribe"> ...
   ============================================================ */
(function () {
  "use strict";

  const ENDPOINT = "https://fmrmiylqjokyrsztfmgp.supabase.co/functions/v1/subscriber-action";

  function setStatus(form, type, msg) {
    const box = form.querySelector("[data-su-status]");
    if (!box) return;
    box.textContent = msg;
    box.dataset.type = type; // 'success' | 'error' | 'info'
    box.hidden = false;
  }

  function setBusy(form, busy) {
    const btn = form.querySelector("button[type='submit']");
    if (!btn) return;
    btn.disabled = busy;
    btn.dataset.busy = busy ? "1" : "0";
  }

  async function submit(form) {
    const mode  = form.dataset.suMode || "subscribe";
    const input = form.querySelector("input[type='email']");
    const email = (input?.value || "").trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setStatus(form, "error", "Please enter a valid email address.");
      input?.focus();
      return;
    }

    setBusy(form, true);
    setStatus(form, "info", mode === "subscribe" ? "Subscribing…" : "Unsubscribing…");

    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: mode,
          email,
          source: `website:${location.pathname}`,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        setStatus(form, "error", data.error || "Something went wrong. Please try again.");
        return;
      }

      setStatus(form, "success", data.message || "Done!");
      form.reset();

      // Fire tracker event if the universal tracker is present
      if (window.__TRACK__) {
        window.__TRACK__({
          event_type: mode === "subscribe" ? "subscribe_success" : "unsubscribe_success",
          email_domain: email.split("@")[1] || "",
        });
      }

    } catch (e) {
      setStatus(form, "error", "Network error. Please try again.");
    } finally {
      setBusy(form, false);
    }
  }

  document.querySelectorAll("form[data-su-mode]").forEach((form) => {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submit(form);
    });
  });
})();
