// CoolFix: tinatawag ng Xendit kapag bayad na ang invoice. Dito pumapasok ang credits sa Tech Wallet.
// Sinusuri ang x-callback-token (galing sa xendit-setup, nakatago sa pm_config), tapos kinukumpirma mismo sa Xendit
// na bayad na ang invoice bago magpasok ng credits. I-deploy nang walang JWT check (--no-verify-jwt).
import { createClient } from "jsr:@supabase/supabase-js@2";

const same = (a: string, b: string) => {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const ok = (msg = "ok", status = 200) => new Response(msg, { status });

// Secret key ng Xendit mula sa Supabase > Edge Functions > Secrets: XENDIT_SECRET_KEY
// (xnd_development_... para sa test, xnd_production_... para sa totoong bayad). Hindi ito ibinabalik o ipinapakita.
function xKey(): { key: string; live: boolean } {
  const env = Deno.env.toObject();
  const clean = (v?: string) => (v ?? "").trim().replace(/^["']|["']$/g, "");
  let key = clean(env.XENDIT_SECRET_KEY);
  if (!/^xnd_(development|production)_/.test(key)) {
    // Kung iba ang pangalan (hal. "XENDIT KEY"), hanapin ang secret na nagsisimula sa XENDIT
    for (const n of Object.keys(env)) if (/^XENDIT/i.test(n.trim()) && /^xnd_(development|production)_/.test(clean(env[n]))) { key = clean(env[n]); break; }
  }
  return { key: /^xnd_(development|production)_/.test(key) ? key : "", live: key.startsWith("xnd_production_") };
}
const xAuth = (key: string) => "Basic " + btoa(key + ":");

Deno.serve(async (req) => {
  const XK = xKey();
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: cfg } = await admin.from("pm_config").select("key, value").in("key", ["xendit_token", "xendit_mode"]);
  const got = Object.fromEntries((cfg ?? []).map((r) => [r.key, r.value]));
  const TOKEN = (Deno.env.get("XENDIT_CALLBACK_TOKEN") ?? got.xendit_token ?? "").trim();

  // GET: pang-check lang kung kumpleto ang setup (walang ibinubunyag na key)
  if (req.method === "GET") return new Response(JSON.stringify({
    secret_key: XK.key ? (XK.live ? "production (totoong pera)" : "development (test)") : false,
    callback_token: !!TOKEN, callback_mode: got.xendit_mode ?? null,
  }), { headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });
  if (req.method !== "POST") return ok("POST lang", 405);
  if (!XK.key || !TOKEN) { console.error("Kulang ang setup"); return ok("not configured", 503); }

  // 1) Galing ba talaga sa Xendit?
  if (!same(req.headers.get("x-callback-token") ?? "", TOKEN)) { console.warn("Maling callback token"); return ok("bad token", 401); }
  let ev: any;
  try { ev = await req.json(); } catch { return ok("bad json", 400); }
  const inv = String(ev?.id ?? "");
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(inv)) return ok("no invoice", 400);

  // 2) Kumpirmahin mismo sa Xendit (hindi lang umaasa sa laman ng mensahe)
  const r = await fetch(`https://api.xendit.co/v2/invoices/${encodeURIComponent(inv)}`, {
    headers: { accept: "application/json", authorization: "Basic " + btoa(XK.key + ":") },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("Xendit GET", r.status, JSON.stringify(j)); return ok("retry", 502); }
  if (!["PAID", "SETTLED"].includes(String(j?.status))) return ok("not paid yet");
  const pesos = Number(j?.paid_amount ?? j?.amount ?? 0);
  const centavos = Math.round(pesos * 100);
  const via = String(j?.payment_channel || j?.payment_method || "").toLowerCase().replace("paymaya", "maya");

  // 3) Ipasok ang credits (isang beses lang, kahit ilang beses tumawag ang Xendit)
  const { data, error } = await admin.rpc("online_paid", { meth: "xendit", sess: inv, pay_id: String(j?.payment_id || j?.external_id || inv), centavos, via });
  if (error) { console.error("online_paid", error.message); return ok("retry", 500); }
  console.log("online_paid", inv, data);
  return ok(String(data));
});
