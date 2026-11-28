/* ============================================================
   MyPersonalCreditScore.com — Visitor Tracker v1.0
   Sends to Supabase. Times in US Eastern.
   ============================================================ */
(function () {
  "use strict";

  // ---------- CONFIG ----------
  const ENDPOINT = "https://fmrmiylqjokyrsztfmgp.supabase.co/functions/v1/track-visitor";
  const SITE_NAME = "MyPersonalCreditScore.com";
  const DEBUG = false; // set true only while testing

  // ---------- EST TIMESTAMP ----------
  function estTimestamp() {
    const now = new Date();
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/New_York",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit",
        hour12: false,
      }).formatToParts(now).reduce((a, p) => (a[p.type] = p.value, a), {});

      const tzName = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        timeZoneName: "longOffset",
      }).formatToParts(now).find(p => p.type === "timeZoneName").value;

      const offset = tzName.replace("GMT", "") || "-05:00";
      return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
    } catch (e) {
      return now.toISOString();
    }
  }

  // ---------- PAGE DETECTION ----------
  const PAGE_MAP = [
    ["unsubscribe",   "Unsubscribe"],
    ["unsub",         "Unsubscribe"],
    ["thankyou",      "Thank You"],
    ["thanks",        "Thank You"],
    ["privacy",       "Privacy"],
    ["terms",         "Terms"],
    ["disclosure",    "Disclosures"],
    ["about",         "About"],
    ["contact",       "Contact"],
    ["sitemap",       "Sitemap"],
    ["partner",       "Partners"],
    ["blog",          "Blog"],
    ["404",           "Not Found"],
  ];

  function detectPageInfo() {
    const path = window.location.pathname.toLowerCase();
    // strip .html for matching
    const clean = path.replace(/\.html?$/, "");
    const pageName = PAGE_MAP.find(([key]) => clean.includes(key))?.[1] || "Home";

    return {
      site: SITE_NAME,
      pageName,
      href: window.location.href,
      path: window.location.pathname,
      lang: document.documentElement.lang || "en",
    };
  }

  // ---------- IDs ----------
  function getUserId() {
    let id = localStorage.getItem("_mpcs_uid");
    if (!id) {
      id = "u_" + Date.now() + "_" + Math.random().toString(36).slice(2, 10);
      localStorage.setItem("_mpcs_uid", id);
    }
    return id;
  }
  function getSessionId() {
    let sid = sessionStorage.getItem("_mpcs_sid");
    if (!sid) {
      sid = "s_" + Date.now() + "_" + Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem("_mpcs_sid", sid);
    }
    return sid;
  }
  function getLandingPage() {
    let lp = sessionStorage.getItem("_mpcs_landing");
    if (!lp) {
      lp = window.location.href;
      sessionStorage.setItem("_mpcs_landing", lp);
    }
    return lp;
  }

  // ---------- SEND ----------
  async function track(eventData) {
    try {
      const info = detectPageInfo();

      const payload = {
        event_type: eventData.event_type || "pageview",
        site: info.site,
        page: info.href,
        page_path: info.path,
        page_name: info.pageName,
        page_lang: info.lang,
        referrer: document.referrer || "",
        landing_page: getLandingPage(),

        browser: navigator.userAgent,
        device: /Mobi|Android/i.test(navigator.userAgent) ? "Mobile" : "Desktop",
        screen: screen.width + "x" + screen.height,
        language: navigator.language,
        timezone: "America/New_York",

        user_id: getUserId(),
        session_id: getSessionId(),

        utm_source: new URLSearchParams(location.search).get("utm_source") || "",
        utm_medium: new URLSearchParams(location.search).get("utm_medium") || "",
        utm_campaign: new URLSearchParams(location.search).get("utm_campaign") || "",

        client_ts_est: estTimestamp(),
        client_ts_utc: new Date().toISOString(),

        ...eventData,
      };

      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      });

      if (DEBUG) console.log("📤", payload.event_type, "→", res.status, payload);
    } catch (e) {
      if (DEBUG) console.warn("Tracker error:", e);
    }
  }

  // Expose so page-specific scripts can call it
  window.__TRACK__ = track;

  // ---------- PAGEVIEW ----------
  const startTime = Date.now();
  function firePageview() {
    setTimeout(() => track({ event_type: "pageview" }), 400);
  }
  if (document.readyState === "complete") firePageview();
  else window.addEventListener("load", firePageview);

  // ---------- PARTNER CLICKS (high value) ----------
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

    // Any other outbound link
    const a = e.target.closest && e.target.closest("a[href^='http']");
    if (a && !a.href.includes(location.hostname)) {
      track({
        event_type: "outbound_click",
        destination: a.href,
        element: a.tagName,
        element_id: a.id || "",
        element_class: a.className || "",
      });
    }
  });

  // ---------- SCROLL MILESTONES ----------
  let maxScroll = 0, scrollTimer;
  window.addEventListener("scroll", function () {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () {
      const docH = document.documentElement.scrollHeight - window.innerHeight;
      if (docH <= 0) return;
      const pct = Math.min(100, Math.floor((window.scrollY / docH) * 100));
      const milestone = Math.floor(pct / 25) * 25;
      if (milestone > maxScroll && milestone > 0) {
        maxScroll = milestone;
        track({ event_type: "scroll", scroll_percent: maxScroll });
      }
    }, 400);
  });

  // ---------- TIME ON PAGE ----------
  let sent = false;
  function sendTimeSpent() {
    if (sent) return;
    sent = true;
    const seconds = Math.round((Date.now() - startTime) / 1000);
    if (seconds < 3) return;

    const info = detectPageInfo();
    const payload = {
      event_type: "time_spent",
      site: info.site,
      page: info.href,
      page_name: info.pageName,
      page_lang: info.lang,
      time_spent: seconds,
      user_id: getUserId(),
      session_id: getSessionId(),
      device: /Mobi|Android/i.test(navigator.userAgent) ? "Mobile" : "Desktop",
      client_ts_est: estTimestamp(),
      client_ts_utc: new Date().toISOString(),
    };

    if (navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, new Blob([JSON.stringify(payload)], { type: "application/json" }));
    } else {
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      });
    }
  }
  window.addEventListener("beforeunload", sendTimeSpent);
  window.addEventListener("pagehide", sendTimeSpent);

  if (DEBUG) {
    const i = detectPageInfo();
    console.log("📊 Tracker ready:", i.pageName, "(" + i.site + ")");
  }
})();
