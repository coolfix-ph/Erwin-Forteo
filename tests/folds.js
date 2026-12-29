// Test ng dropdown ng resibo at naka-save na technician sa dashboard ng customer.
// Patakbuhin: node tests/folds.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: process.env.DARK ? "dark" : "light", timezoneId: "Asia/Manila" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png") }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { }
    try { navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: 14.68, longitude: 121.05 } }), 0) } catch (e) { }
  });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: [], cert_type: null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: "aprubado", doc_note: "", online: false, lat: 14.68, lng: 121.05, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"), P("ben", "customer", "Ben Santos"), P("jun", "technician", "Jun Bautista", { services: ["Aircon cleaning", "Aircon repair"], online: true }), P("leo", "technician", "Leo Cruz", { services: ["Aircon cleaning"] }));
    ["maria", "ben", "jun", "leo"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1000 }, { tech_id: "leo", balance: 1000 }); __DB.settings.push({ key: "booking_fee", value: 49 });
    const c = CAT.find(c => c.k == "Aircon cleaning"), s = c.g[0][1][0];
    [[52, "jun", "Jun Bautista", 1], [51, "leo", "Leo Cruz", 3]].forEach(([id, t, n, d]) => { const D = new Date(Date.now() - d * 864e5).toISOString(); __DB.bookings.push({ id, code: "CF-10" + id, customer_id: "maria", tech_id: t, cust_name: "Maria Reyes", tech_name: n, svc: "Aircon Cleaning: " + s[0], address: "12 Mabini St, Quezon City", amt: s[1], booking_fee: 49, discount: 0, promo: "", status: "Natapos", created_at: D, updated_at: D, done_at: D, final_amt: s[1], commission: 100, site: "bahay", pmo: "wala", pmo_fee: 0, q_status: "wala", extra_amt: 0, warranty_of: null, rating: 5, items: { cart: [{ c: c.k, n: s[0], q: 1 }] } }) });
    (__DB.saved_techs = __DB.saved_techs || []).push({ customer_id: "maria", tech_id: "jun" }, { customer_id: "maria", tech_id: "leo" });
  });
  const login = async who => { await p.fill("#f_e", who + "@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const btn = (k, root = "#panel") => `${root} [data-fold="${k}"]`, open = (k, root) => p.getAttribute(btn(k, root), "aria-expanded");
  const see = k => p.evaluate(k => document.querySelector(k).scrollIntoView({ block: "center" }), btn(k));

  // 1) Nakasara muna ang dalawa, kita ang bilang
  await login("maria");
  ok(await open("rcpt") == "false" && await open("savd") == "false" && !(await p.isVisible("#panel [data-rcp]")) && !(await p.isVisible("#panel [data-rb]")), "both lists start closed");
  ok((await p.innerText(btn("rcpt"))).includes("2 resibo") && (await p.innerText(btn("savd"))).includes("2 technician"), "closed dropdowns show how many are inside");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll on a phone");
  await see("savd"); await shot("fd-1-closed");

  // 2) Resibo: bukas, nada-download, sarado; hindi ginagalaw ang isa pa
  await p.click(btn("rcpt")); await p.waitForTimeout(300);
  ok(await open("rcpt") == "true" && await p.locator("#panel [data-rcp]:visible").count() == 2 && await open("savd") == "false", "tap opens the receipts only");
  await shot("fd-2-receipts");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('#panel [data-rcp="52"]')]);
  ok(/CoolFix-Resibo/.test(dl.suggestedFilename()), "receipt still downloads from inside the dropdown");
  await p.evaluate(() => home()); ok(await open("rcpt") == "true", "stays open when the home refreshes");
  await p.click(btn("rcpt")); ok(await open("rcpt") == "false" && !(await p.isVisible("#panel [data-rcp]")), "second tap closes it");

  // 3) Naka-save na technician, gamit ang keyboard
  await p.focus(btn("savd")); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  ok(await open("savd") == "true" && await p.locator("#panel [data-rb]:visible").count() == 2, "saved technicians open with the keyboard");
  await see("savd"); await shot("fd-3-saved");
  await p.evaluate(() => CFLang.set("en")); await p.waitForTimeout(200); await shot("fd-4-saved-en");
  const en = await p.innerText("#panel");
  ok(en.includes("2 receipts · Tap to view") && en.includes("Receipts for your completed services") && en.includes("Your saved technicians") && !/I-tap para makita/.test(en), "English text");
  await p.evaluate(() => CFLang.set("tl")); await p.waitForTimeout(100);

  // 4) Account page: dropdown din
  await p.click("#hav"); await p.waitForTimeout(400);
  if (await open("savd", "#auth") == "false") await p.click(btn("savd", "#auth"));
  ok(await p.isVisible('#auth [data-rb="jun"]'), "account page has the same dropdown"); 
  await p.click(btn("savd", "#auth")); ok(!(await p.isVisible('#auth [data-rb="jun"]')), "and it closes there too");
  await p.click("[data-t=find]"); await p.waitForTimeout(300);

  // 5) I-book ulit mula sa dropdown
  if (await open("savd") == "false") await p.click(btn("savd"));
  await p.click('#panel [data-rb="jun"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => VIEW == "pick" && sel && sel.id == "jun" && CART.length == 1), "I-book ulit opens the booking with the same technician and service");

  // 6) Logout: nakasara ulit; walang dropdown kapag walang laman
  await p.click("#lo"); await p.waitForTimeout(300); await login("maria");
  ok(await open("rcpt") == "false" && await open("savd") == "false", "closed again after logging out");
  await p.click("#lo"); await p.waitForTimeout(300); await login("ben");
  ok(!(await p.$("#panel [data-fold]")), "customer with no receipts or saved technicians sees no empty dropdown");
  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
