// Supabase Edge Function: track-visitor
// Receives tracker payloads, inserts into visitor_events.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL       = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY   = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Comma-separated list of origins allowed to POST. Update as needed.
const ALLOWED_ORIGINS = [
  "https://mypersonalcreditscore.com",
  "https://www.mypersonalcreditscore.com",
  "https://mypersonalcreditscore.pages.dev",   // ← if using Cloudflare Pages
  "http://localhost:8788",                     // ← local dev
];

function corsHeaders(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
  };
}

serve(async (req) => {
  const origin = req.headers.get("origin");

  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders(origin) });
  }

  let body: any;
  try {
    // sendBeacon may send text/plain or application/json depending on browser
    const raw = await req.text();
    body = JSON.parse(raw);
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  // Whitelist fields we accept (prevents someone stuffing random columns)
  const row = {
    event_type:      String(body.event_type ?? "pageview").slice(0, 64),
    site:            body.site ?? null,
    page:            body.page ?? null,
    page_path:       body.page_path ?? null,
    page_name:       body.page_name ?? null,
    page_lang:       body.page_lang ?? null,
    referrer:        body.referrer ?? null,
    landing_page:    body.landing_page ?? null,
    browser:         body.browser ?? null,
    device:          body.device ?? null,
    screen:          body.screen ?? null,
    language:        body.language ?? null,
    timezone:        body.timezone ?? null,
    user_id:         body.user_id ?? null,
    session_id:      body.session_id ?? null,
    utm_source:      body.utm_source ?? null,
    utm_medium:      body.utm_medium ?? null,
    utm_campaign:    body.utm_campaign ?? null,
    partner:         body.partner ?? null,
    destination:     body.destination ?? null,
    scroll_percent:  Number.isFinite(+body.scroll_percent) ? +body.scroll_percent : null,
    time_spent:      Number.isFinite(+body.time_spent)     ? +body.time_spent     : null,
    has_token:       typeof body.has_token === "boolean" ? body.has_token : null,
    token_prefix:    body.token_prefix ?? null,
    has_email_param: typeof body.has_email_param === "boolean" ? body.has_email_param : null,
    email_domain:    body.email_domain ?? null,
    reason:          body.reason ?? null,
    client_ts_est:   body.client_ts_est ?? null,   // ISO string with offset
    raw:             body,
  };

  const { error } = await supabase.from("visitor_events").insert(row);

  if (error) {
    console.error("insert error:", error);
    return new Response(JSON.stringify({ ok: false, error: error.message }), {
      status: 500,
      headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
});
