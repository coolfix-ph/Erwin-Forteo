// Test ng 105: sa sign-up ng customer, technician at company, puwedeng hanapin at i-pin ang address sa mapa.
// Customer: opsyonal ang pin. Technician at company: kailangan ang pin. Naise-save ang pin sa profile (lat, lng).
// Patakbuhin: node tests/signuppin.js   (SHOTS=folder para mag-save ng screenshots)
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
  await p.evaluate(() => { __DB.settings.push({ key: "booking_fee", value: 49 }) });
  const pick = async (q, n) => {
    await p.click("#supb"); await p.waitForSelector(".pk"); await p.waitForTimeout(300);
    ok(await p.isVisible("#pkm .leaflet-tile, #pkm"), "map picker opens full screen");
    await p.fill("#pkq", ""); await p.type("#pkq", q, { delay: 20 }); await p.waitForSelector("#pkr [data-r]", { timeout: 4000 });
    ok(true, "search results appear while typing (" + q + ")");
    await shot(n + "-search", false);
    await p.click("#pkr [data-r]"); await p.waitForTimeout(1300);
    await p.fill("#pkd", "Blue gate");
    await shot(n + "-pin", false);
    await p.click("#pkok"); await p.waitForTimeout(400);
  };
  const fill = async (n, ph, e) => { await p.fill("#f_n", n); await p.fill("#f_p", ph); await p.fill("#f_e", e); await p.fill("#f_w", "password123") };

  // 1) Customer: opsyonal ang pin, pero puwedeng hanapin at i-pin
  await p.click("[data-m=signup]"); await p.waitForTimeout(200);
  ok(await p.isVisible("#supb") && !(await p.isVisible("#supm")), "customer sign-up has a 'pin on map' button under the address");
  await fill("Maria Reyes", "9171234567", "maria@test.com");
  await p.fill("#f_a", "Tandang Sora");
  await pick("quezon", "sp-1-cust");
  ok((await p.inputValue("#f_a")).includes("Tandang Sora Avenue") && (await p.inputValue("#f_a")).includes("Blue gate"), "address text is filled from the map");
  ok(await p.isVisible("#supm") && await p.isVisible("#supm .leaflet-marker-icon"), "a small map shows where the pin is");
  await p.locator("#supm").scrollIntoViewIfNeeded(); await shot("sp-1-cust-form", false);
  await p.click("#go"); await p.waitForTimeout(800);
  const maria = await p.evaluate(() => __DB.profiles.find(x => x.email == "maria@test.com"));
  ok(maria && Math.abs(maria.lat - 14.676) < 0.001 && Math.abs(maria.lng - 121.044) < 0.001, "customer profile saved with the map pin (lat, lng)");
  await p.click("#lo"); await p.waitForTimeout(300);

  // 2) Technician: kailangan ang pin
  await p.click("[data-m=signup]"); await p.click("[data-r=technician]"); await p.waitForTimeout(200);
  await fill("Ramon Dela Cruz", "9171112233", "ramon@test.com");
  await p.click('[data-v="Aircon cleaning"]'); await p.fill("#f_a", "Bacoor, Imus");
  await p.selectOption("#f_it", { index: 1 }); await p.setInputFiles("#fd_vid", path.join(__dirname, "fixtures/nc2.png"));
  await p.fill("#f_ha", "12 Mabini St, Brgy Molino III, Bacoor, Cavite");
  await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("I-pin ang address mo sa mapa"), "technician cannot sign up without pinning the address");
  ok(!(await p.evaluate(() => __users.some(x => x.email == "ramon@test.com"))), "no account made without the pin");
  await pick("bacoor", "sp-2-tech");
  ok((await p.textContent("#er")) == "", "the pin error clears after pinning");
  await p.locator("#supm").scrollIntoViewIfNeeded(); await shot("sp-2-tech-form", false);
  await p.click("#go"); await p.waitForTimeout(900);
  const ramon = await p.evaluate(() => __DB.profiles.find(x => x.email == "ramon@test.com"));
  ok(ramon && Math.abs(ramon.lat - 14.4296) < 0.001 && ramon.home_addr.includes("Molino Road"), "technician profile saved with home address and map pin");
  if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(300) }

  // 3) Company: kailangan ang pin ng negosyo
  await p.evaluate(() => { CO_OPEN = true; window.__CO_OPEN = true; mode = "signup"; authView() }); await p.waitForTimeout(150);
  await p.click("[data-r=company]"); await p.waitForTimeout(150);
  ok(!(await p.isVisible("#supm")), "pin from another role is not carried over");
  await fill("Juan Dela Cruz", "9171112222", "lamig@test.com");
  await p.fill("#f_co", "Lamig Aircon Services"); await p.fill("#f_rg", "DTI 1234567"); await p.fill("#f_a", "Brgy. Culiat, Quezon City");
  await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("I-pin ang address mo sa mapa"), "company cannot sign up without pinning the business address");
  await pick("quezon", "sp-3-co");
  await p.locator("#supm").scrollIntoViewIfNeeded(); await shot("sp-3-co-form", false);
  await p.click("#go"); await p.waitForTimeout(800);
  const co = await p.evaluate(() => { const pr = __DB.profiles.find(x => x.email == "lamig@test.com"); return pr && { pr, c: __DB.companies.find(x => x.id == pr.id) } });
  ok(co && Math.abs(co.pr.lat - 14.676) < 0.001 && co.c && Math.abs(co.c.lat - 14.676) < 0.001, "company profile and company record saved with the map pin");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close(); console.log("signuppin: lahat pumasa");
})().catch(e => { console.error(e); process.exit(1) });
