/* ============================================================
   tracker.js — MyPersonalCreditScore.com
   Project: ekqhkkdastbmnrhxbtsi
   Sends pageviews, clicks, scroll, time-on-page to Supabase.
   ============================================================ */
(function () {
  "use strict";

  const ENDPOINT = "https://ekqhkkdastbmnrhxbtsi.supabase.co/functions/v1/track-visitor";
  const SITE     = "MyPersonalCreditScore.com";

  console.log("[tracker] init →", ENDPOINT);

  function estTs() {
    try {
      const n = new Date();
      const p = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/New_York",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
      }).formatToParts(n).reduce((a, x) => (a[x.type] = x.value, a), {});
      const tz = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York", timeZoneName: "longOffset"
      }).formatToParts(n).find(x => x.type === "timeZoneName").value.replace("GMT", "") || "-05:00";
      return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${tz}`;
    } catch {
      return new Date().toISOString();
    }
  }

  const PAGE_MAP = [
    ["unsubscribe", "Unsubscribe"],
    ["subscribe",   "Subscribe"],
    ["privacy",     "Privacy"],
    ["terms",       "Terms"],
    ["disclosure",  "Disclosures"],
    ["about",       "About"],
    ["contact",     "Contact"],
    ["sitemap",     "Sitemap"],
    ["partner",     "Partners"],
    ["blog",        "Blog"],
    ["404",         "Not Found"],
  ];

  function pageInfo() {
    const path = location.pathname.toLowerCase().replace(/\.html?$/, "");
    const pageName = (PAGE_MAP.find(([k]) => path.includes(k)) || [, "Home"])[1];
    return {
      pageName,
      href: location.href,
      path: location.pathname,
      lang: document.documentElement.lang || "en",
    };
  }

  function uid() {
    let id = localStorage.getItem("_mpcs_uid");
    if (!id) {
      id = "u_" + Date.now() + "_" + Math.random().toString(36).slice(2, 10);
      localStorage.setItem("_mpcs_uid", id);
    }
    return id;
  }

  function sid() {
    let id = sessionStorage.getItem("_mpcs_sid");
    if (!id) {
      id = "s_" + Date.now() + "_" + Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem("_mpcs_sid", id);
    }
    return id;
  }

  function landing() {
    let lp = sessionStorage.getItem("_mpcs_landing");
    if (!lp) {
      lp = location.href;
      sessionStorage.setItem("_mpcs_landing", lp);
    }
    return lp;
  }

  async function track(data) {
    try {
      const i = pageInfo();
      const payload = {
        event_type: data.event_type || "pageview",
        site: SITE,
        page: i.href,
        page_path: i.path,
        page_name: i.pageName,
        page_lang: i.lang,
        referrer: document.referrer || "",
        landing_page: landing(),
        browser: navigator.userAgent,
        device: /Mobi|Android/i.test(navigator.userAgent) ? "Mobile" : "Desktop",
        screen: screen.width + "x" + screen.height,
        language: navigator.language,
        timezone: "America/New_York",
        user_id: uid(),
        session_id: sid(),
        utm_source:   new URLSearchParams(location.search).get("utm_source")   || "",
        utm_medium:   new URLSearchParams(location.search).get("utm_medium")   || "",
        utm_campaign: new URLSearchParams(location.search).get("utm_campaign") || "",
        client_ts_est: estTs(),
        ...data,
      };

      console.log("[tracker] →", payload.event_type, payload.page_name);

      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      });

      const text = await res.text();
      console.log("[tracker] ←", res.status, text);
      return res;
    } catch (e) {
      console.error("[tracker] failed:", e);
    }
  }

  // Expose globally so pages can fire custom events
  window.__TRACK__ = track;

  // ---------- PAGEVIEW ----------
  const start = Date.now();
  function firePageview() {
    setTimeout(() => track({ event_type: "pageview" }), 400);
  }
  if (document.readyState === "complete") firePageview();
  else window.addEventListener("load", firePageview);

  // ---------- CLICKS ----------
  document.addEventListener("click", function (e) {
    const card = e.target.closest && e.target.closest("a.card");
    if (card) {
      track({
        event_type: "partner_click",
        partner: (card.querySelector("h3") || {}).textContent || "unknown",
        destination: card.getAttribute("href") || "",
      });
      return;
    }
    const a = e.target.closest && e.target.closest("a[href^='http']");
    if (a && !a.href.includes(location.hostname)) {
      track({ event_type: "outbound_click", destination: a.href });
    }
  });

  // ---------- SCROLL ----------
  let maxS = 0, timer;
  window.addEventListener("scroll", function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (h <= 0) return;
      const pct = Math.min(100, Math.floor((window.scrollY / h) * 100));
      const m = Math.floor(pct / 25) * 25;
      if (m > maxS && m > 0) {
        maxS = m;
        track({ event_type: "scroll", scroll_percent: m });
      }
    }, 400);
  });

  // ---------- TIME ON PAGE ----------
  let sent = false;
  function onLeave() {
    if (sent) return;
    sent = true;
    const sec = Math.round((Date.now() - start) / 1000);
    if (sec < 3) return;

    const i = pageInfo();
    const payload = {
      event_type: "time_spent",
      site: SITE,
      page: i.href,
      page_path: i.path,
      page_name: i.pageName,
      page_lang: i.lang,
      time_spent: sec,
      user_id: uid(),
      session_id: sid(),
      device: /Mobi|Android/i.test(navigator.userAgent) ? "Mobile" : "Desktop",
      client_ts_est: estTs(),
    };

    if (navigator.sendBeacon) {
      navigator.sendBeacon(
        ENDPOINT,
        new Blob([JSON.stringify(payload)], { type: "application/json" })
      );
    } else {
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      });
    }
  }
  window.addEventListener("beforeunload", onLeave);
  window.addEventListener("pagehide", onLeave);

  console.log("[tracker] ready →", pageInfo().pageName);
})();
