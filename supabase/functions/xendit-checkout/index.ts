// CoolFix: gumawa ng Xendit invoice (bayad page) para sa top-up ng Tech Wallet.
// Tinatawag ng app (naka-login na technician). Ibinabalik ang checkout_url na bubuksan ng app.
// Naka-off ang JWT check ng Supabase (--no-verify-jwt); ang function mismo ang nagche-check ng login sa ibaba.
// Opsyonal: XENDIT_METHODS (hal. "QRPH,GCASH,PAYMAYA"), APP_URL (hal. "https://coollfix.com/").
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });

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
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return out({ error: "POST lang" }, 405);

  const XK = xKey();
  if (!XK.key) return out({ error: "Hindi pa naka-set up ang online na bayad. Makipag-ugnayan sa admin.", setup: "walang XENDIT_SECRET_KEY" }, 503);

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // Sino ang nagtatanong (mula sa login token ng app)
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = await admin.auth.getUser(jwt);
  const uid = who?.user?.id;
  if (!uid) return out({ error: "Mag-login muna." }, 401);

  const { data: prof } = await admin.from("profiles").select("id, role, name, email").eq("id", uid).single();
  if (!prof || prof.role !== "technician") return out({ error: "Technician lang ang pwedeng mag-top up." }, 403);

  const { data: sets } = await admin.from("settings").select("key, value").in("key", ["paymongo_on", "paymongo_testers", "xendit_methods"]);
  const sv = (k: string) => (sets ?? []).find((x) => x.key === k)?.value;
  const testers = Array.isArray(sv("paymongo_testers")) ? sv("paymongo_testers") as string[] : [];
  if (sv("paymongo_on") !== true && !testers.includes(uid)) return out({ error: "Naka-off pa ang online na top-up." }, 403);

  let body: { amt?: unknown } = {};
  try { body = await req.json(); } catch { /* walang laman */ }
  const amt = Math.round(Number(body.amt));
  if (!(amt >= 100 && amt <= 50000)) return out({ error: "Ang halaga ay dapat ₱100 hanggang ₱50,000." }, 400);

  // Iwas spam: hanggang 5 hindi pa bayad na checkout sa loob ng 1 oras
  await admin.rpc("pm_expire_old");
  const since = new Date(Date.now() - 3600e3).toISOString();
  const { count } = await admin.from("topups").select("id", { count: "exact", head: true })
    .eq("tech_id", uid).eq("method", "xendit").eq("status", "naghihintay").gte("created_at", since);
  if ((count ?? 0) >= 5) return out({ error: "Marami ka pang hindi natapos na bayad. Subukan ulit mamaya." }, 429);

  const app = (Deno.env.get("APP_URL") ?? "https://coollfix.com/").replace(/\/?$/, "/");
  // Paraan ng bayad: settings.xendit_methods (hal. ["QRPH","GCASH"]) o XENDIT_METHODS. Kung wala: lahat ng naka-activate sa Xendit.
  const sm = sv("xendit_methods");
  const methods = (Array.isArray(sm) && sm.length ? sm.map(String) : (Deno.env.get("XENDIT_METHODS") ?? "").split(","))
    .map((s) => s.trim().toUpperCase()).filter(Boolean);

  const ext = `cf-${uid.slice(0, 8)}-${Date.now()}`;
  const xr = await fetch("https://api.xendit.co/v2/invoices", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", authorization: xAuth(XK.key) },
    body: JSON.stringify({
      external_id: ext,
      amount: amt,
      currency: "PHP",
      description: `CoolFix Wallet credits: top-up ng Tech Wallet (${amt} credits)`,
      invoice_duration: 86400,
      success_redirect_url: app + "?topup=ok",
      failure_redirect_url: app + "?topup=cancel",
      items: [{ name: "CoolFix Wallet credits", quantity: 1, price: amt }],
      ...(prof.email ? { payer_email: prof.email, customer: { given_names: prof.name || "CoolFix Technician", email: prof.email } } : {}),
      ...(methods.length ? { payment_methods: methods } : {}),
      metadata: { tech_id: uid, app: "coolfix" },
    }),
  });
  const j = await xr.json().catch(() => ({}));
  const inv = j?.id as string | undefined, checkout = j?.invoice_url as string | undefined;
  if (!xr.ok || !inv || !checkout) {
    console.error("Xendit error", xr.status, JSON.stringify(j));
    return out({ error: "Hindi makakonekta sa Xendit ngayon. Subukan ulit." }, 502);
  }

  const { error } = await admin.from("topups").insert({ tech_id: uid, amt, method: "xendit", ref: inv });
  if (error) {
    console.error("topup insert", error.message);
    return out({ error: "Hindi na-save ang top-up. Subukan ulit." }, 500);
  }
  return out({ checkout_url: checkout });
});
