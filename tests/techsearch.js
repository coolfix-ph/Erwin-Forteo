// Test: search ng customer para sa dating technician (pangalan, cellphone, email), at i-book o i-message.

// Patakbuhin: node tests/techsearch.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml", ".css": "text/css" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"], acceptDownloads: true }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: 14.68, longitude: 121.05 } }), 0) } catch (e) { }
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } };
    Object.defineProperty(window, "speechSynthesis", { value: { speak() { }, cancel() { }, getVoices: () => [] } });
  });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.route("**/tile.openstreetmap.org/**", r => r.fulfill({ status: 404, body: "" }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"), P("jun", "technician", "Jun Bautista", { phone: "+63 917 222 3333", email: "jun.b@test.com" }), P("pedro", "technician", "Pedro Lim", { online: false, phone: "0918-444-5555" }), P("junjun", "technician", "Junjun Dela Cruz", { phone: "09190000000" }));
    ["maria", "jun", "pedro", "junjun"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.settings.push({ key: "booking_fee", value: 49 });
    const c0 = CAT.find(c => c.k == "Aircon cleaning"), s0 = c0.g[0][1][1], d = new Date(Date.now() - 40 * 864e5).toISOString();
    __DB.bookings.push({ id: 900, code: "CF-0900", customer_id: "maria", tech_id: "pedro", cust_name: "Maria Reyes", tech_name: "Pedro Lim", svc: "Aircon Cleaning: " + s0[0], items: { cart: [{ c: "Aircon cleaning", n: s0[0], q: 1 }], extras: [] }, address: "12 Mabini St, Quezon City", status: "Natapos", amount: s0[1] + 49, fee: 49, created_at: d, updated_at: d, done_at: d });
  });
  const login = async who => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", who + "@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const names = () => p.$$eval("#tsb > .tsr:not(.tsc) .tsn", r => r.map(x => x.textContent));
  const cos = () => p.$$eval("#tsb .tsc > .tph .tsn", r => r.map(x => x.textContent)), coTechs = () => p.$$eval("#tsb .tsc details .tsn", r => r.map(x => x.textContent));
  const find = async q => { await p.fill("#tsq", q); await p.click("#tsf [type=submit]"); await p.waitForTimeout(250) };

  await login("maria");
  ok(await p.isVisible("#tsq"), "customer home has the technician search box");
  await find("jun");
  ok((await names()).join() == "Jun Bautista,Junjun Dela Cruz", "name search finds both Juns");
  await find("lim pedro");
  let n = await names(); ok(n.join() == "Pedro Lim", "name search works with words in any order");
  ok((await p.textContent(".tsr")).includes("Nagawa na sa iyo"), "shows that this tech worked for the customer before");
  ok(!(await p.textContent("#tsb")).includes("0918"), "phone number is never shown");
  await p.click(".tsr details summary"); await p.waitForTimeout(150);
  await p.evaluate(() => { $("tsb").scrollIntoView({ block: "start" }); scrollBy(0, -200) }); await shot("ts-1-name", false);
  await find("0917 222 3333");
  ok((await names()).join() == "Jun Bautista", "finds +63 phone when typed as 0917");
  await p.evaluate(() => { $("tsb").scrollIntoView({ block: "start" }); scrollBy(0, -200) }); await shot("ts-2-phone", false);
  await find("0917 222");
  ok((await p.textContent("#tsb")).includes("buong cellphone") && !(await names()).length, "partial phone number is not searched");
  await find("JUN.B@test.com");
  ok((await names()).join() == "Jun Bautista", "finds technician by exact email (any case)");
  await find("jun.b@test");
  ok(!(await names()).length, "partial email finds nothing");
  await find("09175550000");
  ok((await p.textContent("#tsb")).includes("Walang technician na tugma"), "no-match message");

  // Message
  await find("pedro");
  await p.click(".tsr [data-tm]"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.conversations.some(c => c.customer_id == "maria" && c.tech_id == "pedro")), "Mag-message opens a chat with the technician");
  await p.evaluate(() => { TAB = "find"; show() }); await p.waitForTimeout(250);
  ok((await names()).join() == "Pedro Lim", "results stay after coming back");

  // I-book: dating serbisyo ang ilalagay sa cart
  await p.click(".tsr [data-rb]"); await p.waitForTimeout(300);
  ok((await p.textContent("#panel")).includes("Pedro Lim") && await p.evaluate(() => CART.length == 1 && sel && sel.id == "pedro"), "I-book opens booking for that technician with the last service in the cart");
  await shot("ts-3-book", false);

  // I-book sa technician na wala pang dating booking: pipili muna ng serbisyo
  await p.evaluate(() => { CART = []; cat = null; TAB = "find"; show() }); await p.waitForTimeout(250);
  await find("junjun"); await p.click(".tsr [data-rb]"); await p.waitForTimeout(250);
  ok((await p.textContent(".note.want")).includes("Ibu-book mo si Junjun"), "asks to pick a service first, remembering the technician");
  await pickCat(p, ".cat:not(.soon)"); await p.waitForTimeout(150); await p.click(".sv"); await p.waitForTimeout(150);
  ok((await p.textContent("#gocart")).includes("I-book kay Junjun"), "book button goes to the chosen technician");
  await p.evaluate(() => { document.querySelector(".note.want").scrollIntoView({ block: "start" }); scrollBy(0, -200) }); await shot("ts-4-want", false);
  await p.click("#gocart"); await p.waitForTimeout(250);
  ok(await p.evaluate(() => sel && sel.id == "junjun" && VIEW == "pick"), "books the chosen technician, not the nearest");

  // Company / business name (099_tech_companies.sql): kumpirmadong technician lang ng aprubadong company
  await p.evaluate(() => {
    __DB.companies.push({ id: "acme", name: "Malamig Aircon Services", status: "aprubado" }, { id: "pend", name: "Bagong Lamig Trading", status: "sinusuri" });
    Object.assign(__DB.profiles.find(x => x.id == "pedro"), { company_id: "acme", company_name: "Malamig Aircon Services", company_ok: true });
    Object.assign(__DB.profiles.find(x => x.id == "jun"), { company_id: "acme", company_name: "Malamig Aircon Services", company_ok: false });
    Object.assign(__DB.profiles.find(x => x.id == "junjun"), { company_id: "pend", company_name: "Bagong Lamig Trading", company_ok: true });
    TCO = null; CART = []; cat = null; WANT = null; TAB = "find"; show();
  }); await p.waitForTimeout(250);
  await find("malamig aircon");
  ok((await cos()).join() == "Malamig Aircon Services" && !(await names()).length, "company name shows the company profile, not a technician");
  ok((await coTechs()).join() == "Pedro Lim", "company profile lists only its confirmed technicians");
  const cc = await p.textContent("#tsb .tsc");
  ok(cc.includes("Verified ng CoolFix") && cc.includes("1 technician") && cc.includes("I-book sa Malamig Aircon Services"), "company card shows verified badge, technician count and a book button");
  // I-book sa company: company ang nakikita sa booking, hindi ang technician
  await p.evaluate(() => { CART = []; cat = null }); await p.click("#tsb .tsc [data-rbco]"); await p.waitForTimeout(250);
  // May dating booking si Pedro kaya diretso sa booking page (napuno ang cart mula sa huling booking)
  const pk = await p.textContent("#panel");
  ok(pk.includes("Malamig Aircon Services") && pk.includes("Verified ng CoolFix") && pk.includes("ang magpapadala ng technician"), "booking page shows the company profile");
  ok(await p.textContent("#bk") == "I-book sa Malamig Aircon Services" && (await p.textContent("#mg")).includes("Mag-message sa Malamig Aircon Services"), "book and message buttons name the company");
  ok(await p.evaluate(() => sel && sel.id == "pedro"), "the booking still goes to the company's technician");
  await p.evaluate(() => $("panel").scrollIntoView()); await shot("ts-6-cobook", false); await p.evaluate(() => $("bk").scrollIntoView({ block: "center" })); await shot("ts-7-cobk", false);
  await p.evaluate(() => { WANT = sel; CART = []; cat = null; home() }); await p.waitForTimeout(200);
  ok((await p.textContent(".note.want")).includes("Ibu-book mo ang Malamig Aircon Services"), "with an empty cart, the reminder names the company, not the technician");
  await pickCat(p, ".cat:not(.soon)"); await p.waitForTimeout(150); await p.click(".sv"); await p.waitForTimeout(150);
  ok((await p.textContent("#gocart")).includes("I-book sa Malamig Aircon Services"), "cart button books the company");
  await p.evaluate(() => { CART = []; cat = null; WANT = null; BCO = null; TAB = "find"; show() }); await p.waitForTimeout(200);
  await find("pedro"); await p.click(".tsr:not(.tsc) [data-rb]"); await p.waitForTimeout(250);
  ok(await p.textContent("#bk") == "I-book si Pedro" && !(await p.textContent("#panel")).includes("ang magpapadala ng technician"), "booking the technician card still shows the technician");
  await p.evaluate(() => { CART = []; cat = null; WANT = null; TAB = "find"; show() }); await p.waitForTimeout(200);
  await find("malamig aircon");
  await find("MALAMIG");
  ok((await cos()).join() == "Malamig Aircon Services", "company search ignores case");
  await find("pedro malamig");
  ok((await names()).join() == "Pedro Lim", "name and company words can be mixed");
  await find("bagong lamig");
  ok(!(await names()).length && !(await cos()).length, "company not yet approved by CoolFix is not searchable");
  await find("malamig");
  await p.evaluate(() => { $("tsb").scrollIntoView({ block: "start" }); scrollBy(0, -200) }); await shot("ts-5-company", false);
  await find("walang ganitong company");
  ok((await p.textContent("#tsb")).includes("pangalan ng company"), "no-match hint mentions company name");
  await shot("ts-6-company-none", false);

  ok(!errs.length, "no page errors " + errs.join("; "));
  await b.close(); srv.close(); console.log("ALL OK");
})().catch(e => { console.error(e); process.exit(1) });
