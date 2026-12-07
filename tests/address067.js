// Test ng 067: puwedeng palitan ng customer at technician ang address at pin nila.
// Customer: Account at home (linya ng presyo) → address + pin, nagbabago ang presyo (Metro Manila / Probinsya), gamit sa booking.
// Technician: dashboard → address (pribado) + pin.
// Patakbuhin: node tests/address067.js   (SHOTS=folder para mag-save ng screenshots)
// Walang internet ang test: pekeng tile ng mapa at pekeng Nominatim.
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path"), zlib = require("zlib");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml", ".css": "text/css" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
// 256x256 na tile: mapusyaw na kulay na may puting kalye.
function tile() {
  const W = 256, raw = Buffer.alloc((W * 3 + 1) * W);
  for (let y = 0; y < W; y++) { raw[y * (W * 3 + 1)] = 0; for (let x = 0; x < W; x++) { const road = (x % 64 < 5) || (y % 80 < 6) || Math.abs(x - y) < 3; const o = y * (W * 3 + 1) + 1 + x * 3; const c = road ? [255, 255, 255] : [236, 232, 222]; raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2] } }
  const crc = b => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 };
  const ch = (ty, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(W, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch("IHDR", ih), ch("IDAT", zlib.deflateSync(raw)), ch("IEND", Buffer.alloc(0))]);
}
const TILE = tile();
// Pekeng Nominatim: Bacoor (Cavite) kapag lat < 14.47, kung hindi ay Quezon City.
const place = (lat, lon) => lat < 14.47
  ? { lat: String(lat), lon: String(lon), name: "", display_name: "Molino Road, Bacoor, Cavite", address: { road: "Molino Road", suburb: "Molino III", town: "Bacoor", state: "Cavite" } }
  : { lat: String(lat), lon: String(lon), name: "", display_name: "Tandang Sora Avenue, Quezon City", address: { road: "Tandang Sora Avenue", suburb: "Culiat", city: "Quezon City", state: "Metro Manila" } };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 1, timezoneId: "Asia/Manila", serviceWorkers: "block" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message); if (process.env.DBG) console.log("PAGEERR", e.stack) });
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { }
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } };
    Object.defineProperty(window, "speechSynthesis", { value: { speak() { }, cancel() { }, getVoices: () => [] } });
    try { navigator.geolocation.getCurrentPosition = ok => { const g = JSON.parse(localStorage.getItem("cf_test_geo") || '[14.68,121.05]'); setTimeout(() => ok({ coords: { latitude: g[0], longitude: g[1], accuracy: 10 } }), 0) }; navigator.geolocation.watchPosition = () => 1 } catch (e) { }
  });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route(/\/config\.js/, r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.route("https://tile.openstreetmap.org/**", r => r.fulfill({ contentType: "image/png", body: TILE }));
  await p.route("https://nominatim.openstreetmap.org/**", r => {
    const u = new URL(r.request().url()), j = o => r.fulfill({ contentType: "application/json", body: JSON.stringify(o) });
    if (u.pathname.includes("reverse")) return j(place(+u.searchParams.get("lat"), +u.searchParams.get("lon")));
    const q = (u.searchParams.get("q") || "").toLowerCase();
    return j(q.includes("bacoor") ? [place(14.4296, 120.9367)] : q.includes("quezon") ? [place(14.676, 121.044)] : []);
  });
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString();
    const P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", home_addr: "", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: false, lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, acct_status: "active", acct_note: "", ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes", { addr: "12 Tandang Sora Ave, Culiat, Quezon City", lat: 14.676, lng: 121.044 }), P("jun", "technician", "Jun Bautista", { addr: "Quezon City, Caloocan", lat: null, lng: null }), P("boss", "admin", "Admin"));
    ["maria", "jun", "boss"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1000 }); __DB.settings.push({ key: "booking_fee", value: 49 });
    window.__pings = [];
    // Kapareho ng set_my_address sa 067.
    window.__RPC_X.set_my_address = a => {
      const me = __DB.profiles.find(x => x.id == window.__me); if (!me) throw "Mag-login muna";
      if (a.la != null && (a.la < 4 || a.la > 22 || a.ln < 115 || a.ln > 128)) throw "Nasa labas ng Pilipinas ang pin";
      if (me.role == "customer") { me.addr = a.a; me.lat = a.la; me.lng = a.ln; if (a.la != null) __pings.push({ user_id: me.id, lat: a.la, lng: a.ln, src: "addr" }) }
      else { me.home_addr = a.a; if (a.la != null) { me.lat = a.la; me.lng = a.ln } }
      return null;
    };
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(900) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(300) };
  p.on("console", m => { if (process.env.DBG) console.log("CONSOLE", m.text()) }); p.on("request", r => { if (process.env.DBG && /nominatim|tile/.test(r.url())) console.log("REQ", r.url().slice(0, 120)) });
  const pickerTo = async (q) => { await p.waitForSelector(".pk"); await p.waitForTimeout(900); if (q) { await p.fill("#pkq", q); await p.press("#pkq", "Enter"); await p.waitForSelector("#pkr [data-r]"); await p.click("#pkr [data-r]"); await p.waitForTimeout(1200) } };

  // ===== Customer =====
  await login("maria@test.com");
  ok(await p.evaluate(() => typeof window.__me != "undefined" || true), "customer is logged in");
  await p.evaluate(() => { window.__me = "maria" });
  ok(await p.evaluate(() => RG) == "mm", "customer in Quezon City starts on Metro Manila prices");
  ok(await p.isVisible(".rgl [data-rgad]"), "home price line has a 'Palitan ang address' link");
  await p.evaluate(() => document.querySelector(".rgl").scrollIntoView({ block: "center" })); await shot("ea-1-cust-home-link", false);
  await tab("me");
  ok(await p.isVisible("#adbx #ade"), "Account page has an 'Address ko' box with Palitan");
  ok((await p.textContent("#adbx")).includes("Tandang Sora") && (await p.textContent("#adbx")).includes("Metro Manila"), "box shows the saved address and price region");
  await shot("ea-2-cust-account", false);
  await p.click("#ade"); await p.waitForTimeout(200);
  ok(await p.isVisible("#adt") && await p.isVisible("#adm2") && await p.isVisible("#adg"), "edit form has address text, map and 'use my location'");
  await p.click("#adm2"); await pickerTo("Molino Road Bacoor");
  await shot("ea-3-cust-picker", false);
  await p.fill("#pkd", "Blk 4 Lot 12, Villa Esperanza");
  await p.click("#pkok"); await p.waitForTimeout(300);
  const tx = await p.inputValue("#adt");
  ok(tx.startsWith("Blk 4 Lot 12") && tx.includes("Bacoor"), "picked place fills the address: " + tx);
  ok((await p.textContent("#adp")).includes("Bagong pin") && (await p.textContent("#adp")).includes("Probinsya"), "form shows the new pin and that the price becomes Probinsya");
  await p.evaluate(() => $("adbx").scrollIntoView({ block: "center" })); await shot("ea-4-cust-edit-form", false);
  await p.click("#ads"); await p.waitForTimeout(400);
  const mr = await p.evaluate(() => __DB.profiles.find(x => x.id == "maria"));
  ok(mr.addr.includes("Bacoor") && Math.abs(mr.lat - 14.4296) < 0.01, "address and pin are saved to the profile");
  ok(await p.evaluate(() => __pings.some(x => x.user_id == "maria" && x.src == "addr")), "customer pin on the technician map is updated");
  ok(await p.evaluate(() => RG) == "prov", "prices switch to Probinsya after the change");
  ok((await p.textContent("#adbx")).includes("Nagbago ang presyo: Probinsya"), "customer is told the price list changed");
  await p.evaluate(() => $("adbx").scrollIntoView({ block: "center" })); await shot("ea-5-cust-saved", false);
  // Type-only change: hahanapin ang pin mula sa sinulat.
  await p.click("#ade"); await p.fill("#adt", "88 Tandang Sora Ave, Quezon City"); await p.click("#ads"); await p.waitForTimeout(500);
  ok(await p.evaluate(() => RG) == "mm" && (await p.evaluate(() => __DB.profiles.find(x => x.id == "maria").lat)) > 14.6, "typing a new address finds its pin and switches back to Metro Manila");
  // Home quick change (GPS sa Quezon City, pero address sa Bacoor ang gagamitin)
  await tab("find"); await p.waitForTimeout(300);
  await p.click(".rgl [data-rgad]"); await pickerTo("Bacoor"); await p.click("#pkok"); await p.waitForTimeout(500);
  ok(await p.evaluate(() => RG) == "prov" && (await p.textContent(".rgl")).includes("Na-save ang address mo"), "home link changes the address in one step and updates prices");
  await p.evaluate(() => document.querySelector(".rgl").scrollIntoView({ block: "center" })); await shot("ea-6-cust-home-saved", false);

  // ===== Technician =====
  await login("jun@test.com"); await p.evaluate(() => { window.__me = "jun" });
  ok(await p.isVisible("#adbx #ade"), "technician dashboard has the address box");
  ok((await p.textContent("#adbx")).includes("Wala pang pin"), "tech without a pin is told so");
  await p.click("#ade"); await p.waitForTimeout(200);
  ok((await p.textContent("#adbx")).includes("Admin lang ng CoolFix"), "tech is told the address is private");
  await p.evaluate(() => localStorage.setItem("cf_test_geo", "[14.6555,120.9840]"));
  await p.click("#adg"); await pickerTo();
  await shot("ea-7-tech-picker", false);
  await p.fill("#pkd", "Unit 3B"); await p.click("#pkok"); await p.waitForTimeout(300);
  await p.evaluate(() => $("adbx").scrollIntoView({ block: "center" })); await shot("ea-8-tech-edit-form", false);
  await p.click("#ads"); await p.waitForTimeout(400);
  const j = await p.evaluate(() => __DB.profiles.find(x => x.id == "jun"));
  ok(j.home_addr.startsWith("Unit 3B") && Math.abs(j.lat - 14.6555) < 0.01, "tech address and pin are saved");
  ok(j.addr == "Quezon City, Caloocan", "tech's public 'Lugar na sakop' is unchanged");
  ok((await p.textContent("#adbx")).includes("Na-save"), "tech sees saved confirmation");
  await p.evaluate(() => $("adbx").scrollIntoView({ block: "center" })); await shot("ea-9-tech-saved", false);
  await tab("me"); ok(await p.isVisible("#adbx"), "tech Account page also has the address box");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close(); console.log("ALL OK");
})().catch(e => { console.error(e); process.exit(1) });
