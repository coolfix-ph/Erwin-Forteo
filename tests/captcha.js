// Test: CAPTCHA (Cloudflare Turnstile) sa log-in, sign-up at forgot password.
// Patakbuhin: node tests/captcha.js
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www");
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
// __tsErr: true = laging pumapalya; numero = ilang beses papalya bago pumasa. __tsResets = ilang beses inulit.
const FAKE_TS = `window.__tsn=0;window.__tsResets=0;window.turnstile={_o:null,_go(){const o=this._o;if(window.__tsErr===true||window.__tsErr>0){if(window.__tsErr!==true)window.__tsErr--;setTimeout(()=>o['error-callback']('600010'),60)}else if(!window.__tsHold){const n=++window.__tsn;setTimeout(()=>o.callback('tok-'+n),60)}},render(el,o){this._o=o;el.textContent='widget';this._go();return 'w'},reset(){window.__tsResets++;this._go()},remove(){}};window.__ts&&window.__ts();`;
async function run(b, url, key) {
  const ctx = await b.newContext({ serviceWorkers: "block" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => errs.push(e.message));
  let tsLoads = 0;
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1") });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: `window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y",captchaKey:${JSON.stringify(key)}}` }));
  await p.route("https://challenges.cloudflare.com/**", r => { tsLoads++; r.fulfill({ contentType: "application/javascript", body: FAKE_TS }) });
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    window.__calls = [];
    // __needCaptcha = naka-on ang Captcha sa Supabase: tinatanggihan ang request na walang token (nasa __rejected).
    window.__rejected = 0;
    window.__wrap = k => { const o = sb.auth[k].bind(sb.auth); sb.auth[k] = (...a) => { const opt = k == "resetPasswordForEmail" ? a[1] : a[0].options; if (window.__needCaptcha && !(opt || {}).captchaToken) { __rejected++; return Promise.resolve({ data: {}, error: { message: "captcha protection: request disallowed (no captcha_token found)" } }) } __calls.push([k, JSON.parse(JSON.stringify(a))]); return o(...a) } };
    ["signInWithPassword", "signUp", "resetPasswordForEmail"].forEach(__wrap);
  });
  return { p, ctx, errs, loads: () => tsLoads };
}
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch();

  // 1) Walang captchaKey: walang Turnstile na nilo-load, walang token
  let { p, ctx, errs, loads } = await run(b, url, "");
  if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(200) }
  await p.fill("#f_e", "nobody@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(500);
  let c = await p.evaluate(() => __calls);
  ok(c[0] && c[0][0] == "signInWithPassword" && !(c[0][1][0].options || {}).captchaToken, "CAPTCHA off: log-in sends no token");
  ok(loads() == 0, "CAPTCHA off: Turnstile script is not loaded");
  ok(!errs.length, "CAPTCHA off: no page errors " + errs.join(" | "));
  await ctx.close();

  // 2) May captchaKey: bawat log-in at forgot password ay may bagong token
  // 2a) May captchaKey pero naka-off ang Captcha sa Supabase: walang security check, tuloy ang log-in
  ({ p, ctx, errs, loads } = await run(b, url, "1x00000000000000000000AA"));
  if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(200) }
  await p.fill("#f_e", "nobody@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800);
  c = await p.evaluate(() => __calls);
  ok(c[0] && c[0][0] == "signInWithPassword" && !c[0][1][0].options.captchaToken, "Supabase CAPTCHA off: log-in goes through without a security check");
  ok(loads() == 0 && !(await p.$(".tsbox")), "Supabase CAPTCHA off: Turnstile is never loaded or shown");
  await ctx.close();

  // 2b) Naka-on ang Captcha sa Supabase: lalabas ang security check at may token ang log-in
  ({ p, ctx, errs, loads } = await run(b, url, "1x00000000000000000000AA"));
  await p.evaluate(() => { window.__needCaptcha = true });
  if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(200) }
  await p.fill("#f_e", "nobody@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800);
  c = await p.evaluate(() => __calls);
  ok(c[0] && c[0][0] == "signInWithPassword" && c[0][1][0].options.captchaToken == "tok-1", "CAPTCHA on: log-in sends the Turnstile token");
  ok(!(await p.$(".tsbox")), "CAPTCHA on: security check box closes after it passes");
  await p.click("#go"); await p.waitForTimeout(800);
  c = await p.evaluate(() => __calls);
  ok(c[1] && c[1][1][0].options.captchaToken == "tok-2", "CAPTCHA on: a second try gets a fresh token");
  ok(loads() == 1, "CAPTCHA on: Turnstile script loads only once");

  // 3) Kinansela ang security check: hindi tumuloy ang log-in, may malinaw na mensahe
  await p.evaluate(() => { window.__tsHold = true; __calls.length = 0 });
  await p.click("#go"); await p.waitForTimeout(300);
  ok(await p.isVisible(".tsbox"), "CAPTCHA on: security check box shows while waiting");
  await p.click(".tsx"); await p.waitForTimeout(300);
  ok((await p.evaluate(() => __calls.length)) == 0, "cancelled CAPTCHA: no log-in request is sent");
  ok((await p.textContent("#er")).includes("security check"), "cancelled CAPTCHA: shows a clear message");
  const fg = await p.$("#fp"); ok(!!fg, "forgot password button exists"); { await p.evaluate(() => { window.__tsHold = false; __calls.length = 0 }); await fg.click(); await p.waitForTimeout(800); c = await p.evaluate(() => __calls); const r = c.find(x => x[0] == "resetPasswordForEmail"); ok(r && /^tok-/.test(r[1][1].captchaToken || ""), "CAPTCHA on: forgot password sends a token") }
  // 4) Pumalya ang Turnstile widget (hal. maling key): tuloy pa rin ang log-in nang walang token, Supabase ang magpapasya
  await p.evaluate(() => { window.__tsErr = true; __rejected = 0; __calls.length = 0 });
  if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(200) }
  if (!(await p.isVisible("#go"))) { await p.goto(url); await p.waitForTimeout(300); await p.evaluate(() => { window.__tsErr = true; window.__needCaptcha = true; window.__calls = []; __wrap("signInWithPassword") }); if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(200) } }
  await p.fill("#f_e", "nobody@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800);
  c = await p.evaluate(() => __calls);
  await p.waitForTimeout(3500); c = await p.evaluate(() => __calls);
  ok(!c.length && (await p.evaluate(() => __rejected)) == 2, "widget error: after 3 tries, log-in is tried once more without a token");
  ok((await p.textContent("#er")).includes("code 600010"), "widget error: message shows the Turnstile code");
  ok((await p.evaluate(() => __tsResets)) == 2, "widget error: the security check is retried twice before giving up");
  ok(!(await p.$(".tsbox")), "widget error: security check box closes after giving up");
  // 5) Pumalya isang beses tapos pumasa sa ulit: may token ang log-in
  await p.evaluate(() => { window.__tsErr = 1; window.__tsResets = 0; __calls.length = 0 });
  if (!(await p.isVisible("#go"))) { await p.goto(url); await p.waitForTimeout(300); await p.evaluate(() => { window.__tsErr = 1; window.__needCaptcha = true; window.__tsResets = 0; window.__calls = []; __wrap("signInWithPassword") }); if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(200) } await p.fill("#f_e", "nobody@test.com"); await p.fill("#f_w", "password123") }
  await p.click("#go"); await p.waitForTimeout(2500); c = await p.evaluate(() => __calls);
  ok(c[0] && /^tok-/.test(c[0][1][0].options.captchaToken || "") && (await p.evaluate(() => __tsResets)) == 1, "widget error once: retry passes and log-in sends a token");
  // 6) Error message mula sa Supabase ay may code ng Turnstile
  ok(await p.evaluate(() => { TSERR = '600010'; return authErr({ message: 'captcha protection: request disallowed (no captcha_token found)' }).includes('code 600010') }), "captcha error message shows the Turnstile code");
  ok(!errs.length, "CAPTCHA on: no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
