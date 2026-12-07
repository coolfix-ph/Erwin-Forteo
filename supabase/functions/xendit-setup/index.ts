// CoolFix: isang beses na setup. Itinuturo sa Xendit kung saan ipapadala ang "bayad na" na abiso ng invoice,
// at itinatago ang callback token sa pm_config (server lang ang nakakabasa). Walang key na ibinabalik o ipinapakita.
// Ligtas tawagin ulit.
import { createClient } from "jsr:@supabase/supabase-js@2";

const out = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });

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

// Admin lang ang pwedeng tumawag (login token ng admin, o ang service role key ng project).
async function isAdmin(req: Request, admin: ReturnType<typeof createClient>): Promise<boolean> {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return false;
  if (jwt === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return true;
  const { data } = await admin.auth.getUser(jwt);
  const uid = data?.user?.id;
  if (!uid) return false;
  const { data: p } = await admin.from("profiles").select("role").eq("id", uid).maybeSingle();
  return p?.role === "admin";
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return out({ error: "POST lang" }, 405);
  const XK = xKey();
  if (!XK.key) return out({ error: "walang XENDIT_SECRET_KEY" }, 503);
  const mode = XK.live ? "live" : "test";
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  if (!(await isAdmin(req, admin))) return out({ error: "Admin lang" }, 403);

  const { data: have } = await admin.from("pm_config").select("key, value").in("key", ["xendit_token", "xendit_mode"]);
  const got = Object.fromEntries((have ?? []).map((r) => [r.key, r.value]));
  if (got.xendit_token && got.xendit_mode === mode) return out({ status: "already", mode });

  const r = await fetch("https://api.xendit.co/callback_urls/invoice", {
    method: "POST",
    headers: { authorization: xAuth(XK.key), accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ url: `${url}/functions/v1/xendit-webhook` }),
  });
  const j = await r.json().catch(() => ({}));
  const token = j?.callback_token as string | undefined;
  if (!r.ok || !token) {
    console.error("Xendit callback url", r.status, JSON.stringify(j));
    return out({ error: "Hindi na-set ang webhook", status: r.status, code: j?.error_code ?? null, detail: j?.message ?? null }, 502);
  }
  const now = new Date().toISOString();
  const { error } = await admin.from("pm_config").upsert([
    { key: "xendit_token", value: token, updated_at: now }, { key: "xendit_mode", value: mode, updated_at: now },
  ]);
  if (error) { console.error("pm_config", error.message); return out({ error: "Hindi na-save" }, 500); }
  return out({ status: "created", mode, environment: j?.environment ?? null });
});
