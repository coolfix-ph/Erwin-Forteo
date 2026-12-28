// Test ng listahan ng presyo sa home, ipa-quote muna bago mag-book, at tawad (bawas) mula sa technician.
// Patakbuhin: node tests/quote.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": f.endsWith(".js") ? "application/javascript" : f.endsWith(".html") ? "text/html" : f.endsWith(".png") ? "image/png" : "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async (n, sel) => { if (!SHOTS) return; if (sel) await (await p.$(sel)).screenshot({ path: path.join(SHOTS, n + ".png") }); else await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1") });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, ...x });
    __DB.profiles.push(P("rodel", "technician", "Rodel Santos"), P("maria", "customer", "Maria Reyes", { phone: "09181234567" }));
    ["rodel", "maria"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.settings.push({ key: "booking_fee", value: 49 });
  });
  const login = async who => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(200) } await p.fill("#f_e", who + "@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(600) };
  const txt = () => p.textContent("#panel");

  // 1) Customer: wala na sa home ang listahan ng presyo; nasa Rate guide na (may Metro Manila/Probinsya)
  await login("maria");
  ok(!(await p.isVisible(".plist")) && await p.isVisible("[data-gorg]"), "home has a Rate guide link instead of the price list");
  await p.click("[data-gorg]"); await p.waitForTimeout(200);
  ok(await p.isVisible(".plist") && (await p.$$(".plist .pl")).length > 3, "rate guide lists service prices");
  ok((await p.textContent("body")).includes("Presyo para sa"), "rate guide shows the region line");
  ok((await p.textContent("body")).includes("Hindi kasama ang parts o materials na bibilhin"), "materials-not-included note in the rate guide");
  await p.click(".plist .pl summary"); await p.waitForTimeout(150);
  ok((await p.textContent(".plist .pl[open]")).includes("₱"), "tapping a service shows its prices");
  await shot("qt-1-rateguide-prices", ".panel:has(.plist)");
  await p.click("[data-t=find]"); await p.waitForTimeout(300);
  await pickCat(p, '.cat[data-c="0"]'); ok((await txt()).includes("Hindi kasama ang parts o materials na bibilhin"), "note also shows inside a category");
  await p.click('.sv[data-g="2"][data-x="1"]'); await p.click("#bkgo"); await p.waitForTimeout(200);

  // 2) #17 (068): wala na ang "Ipa-quote muna" sa ilalim ng I-book. Gumagana pa rin ang lumang request ng quotation
  //    (hal. mula sa lumang bersyon ng app), kaya dito ginagawa ang request nang direkta.
  ok(!(await p.$(".qask")) && !(await p.$("#qask")), "no quotation request under the I-book button");
  await p.evaluate(async () => {
    const t = TECHS.find(x => x.id == "rodel"), lines = [{ n: cartLine(CART[0]), p: CART[0].p * CART[0].q }, ...OC.filter(o => o.a && o.k == 'fixed').map(o => ({ n: o.n, p: o.p }))], tot = lines.reduce((n, l) => n + l.p, 0), note = "May tagas po ang isa. Pwede po bang tawaran?";
    const { data: qid } = await sb.rpc("quote_ask", { p_tech: t.id, p_items: { cart: CART.map(x => ({ c: x.c, n: x.n, q: x.q })), extras: [] }, p_svc: CART.map(cartLine).join('; '), p_amt: tot, p_note: note, p_lines: lines });
    await qChat(USER.id, t.id, USER.name, t.n, 'c', `📋 Request ng quotation #${qid}\n${lines.map(l => `• ${l.n} · ${l.p ? fmt(l.p) : 'custom'}`).join('\n')}\nTantiya: ${fmt(tot)}\n\nComment: ${note}`);
    CART = []; await loadQ(); home();
  }); await p.waitForTimeout(400);
  const q0 = await p.evaluate(() => __DB.quote_requests[0]);
  ok(q0 && q0.status == "hinihintay" && q0.lines.length == 2 && q0.lines[0].o == 1600, "request carries itemized services and prices");
  ok(await p.evaluate(() => __DB.messages.some(m => m.body.includes("• Aircon Cleaning: Split 1.5 HP · ₱1,600") && m.body.includes("Comment:"))), "chat message is an itemized list");
  ok(await p.evaluate(() => __DB.bookings.length) == 0, "no booking yet before agreeing on a price");
  ok((await txt()).includes("Hinihintay ang presyo"), "home shows the pending quotation");
  await p.click("[data-t=chat]"); await p.waitForTimeout(300); await p.click("[data-k]"); await p.waitForTimeout(300);
  ok((await p.textContent("#ms")).includes("• Aircon Cleaning"), "chat shows the itemized request"); await shot("qt-2b-chat", "#ms");
  await p.click("[data-t=find]"); await p.waitForTimeout(300);

  // 3) Technician: mula sa Mensahe, buksan ang request, bawasan ang presyo kada serbisyo, tapos i-approve
  await login("rodel");
  ok(await p.isVisible(`.qtop #qr-${q0.id}`), "quotation request is at the top of the tech dashboard");
  await shot("qt-3a-tech-dash", ".qtop");
  await p.click("[data-t=chat]"); await p.waitForTimeout(300); await p.click("[data-k]"); await p.waitForTimeout(300);
  ok((await p.textContent(`[data-qopen="${q0.id}"]`)).includes("I-customize ang quotation"), "chat has a button to customize the quotation");
  await shot("qt-3b-tech-chat", "#ms");
  await p.click(`[data-qopen="${q0.id}"]`); await p.waitForTimeout(300);
  ok(await p.isVisible(`#qr-${q0.id}`) && (await p.textContent("#auth")).includes("Quotation para kay Maria"), "customize screen opens from chat");
  await p.fill(`[data-qlp="${q0.id}:0"]`, "1300"); await p.fill(`[data-qlp="${q0.id}:1"]`, "200"); await p.fill(`#qt-${q0.id}`, "Tawad na po. Hindi kasama ang parts.");
  ok((await p.textContent(`#qtot-${q0.id}`)).includes("₱1,500"), "new total updates as the tech lowers prices");
  await shot("qt-3-tech-reply", "#auth .panel");
  await p.click(`[data-qrs="${q0.id}"]`); await p.waitForTimeout(500);
  const q1 = await p.evaluate(() => __DB.quote_requests[0]);
  ok(q1.status == "may_presyo" && q1.price == 1500 && q1.lines[0].p == 1300, "technician approves the lowered prices");
  ok((await p.textContent("#ms")).includes("✅ Quotation #" + q0.id) && (await p.textContent("#ms")).includes("Bagong total: ₱1,500"), "approved quotation is posted back in the chat");

  // 4) Customer: payag, i-book sa bagong presyo
  await login("maria");
  await p.click("[data-t=chat]"); await p.waitForTimeout(300); await p.click("[data-k]"); await p.waitForTimeout(300);
  ok((await p.textContent("#ms")).includes("Tingnan at i-approve"), "customer chat has a button to approve the quotation");
  await shot("qt-4a-cust-chat", "#ms");
  await p.click(`[data-qopen="${q0.id}"]:last-of-type`); await p.waitForTimeout(400);
  ok((await p.textContent(".qreq")).includes("₱1,500") && (await p.$(".qreq s")), "customer sees old and new prices");
  await shot("qt-4-cust-price", ".qreq");
  await p.click("[data-qbk]"); await p.waitForTimeout(300);
  ok((await txt()).includes("Napagkasunduang presyo") && (await p.textContent("#bk")).includes("₱1,500"), "booking form uses the agreed price");
  await shot("qt-5-cust-book", "#panel");
  await p.click("#bk"); await p.waitForTimeout(400);
  const bk = await p.evaluate(() => __DB.bookings[0]);
  ok(bk.amt == 1500 && bk.quote_id == q0.id, "booking price is the agreed price");
  ok(await p.evaluate(() => __DB.quote_requests[0].status) == "nai-book", "quotation is marked booked");

  // 5) Technician: walang quote form habang "Bago"; tawad habang ginagawa
  await login("rodel");
  ok(!(await p.$(`#job-${bk.id} .qf`)), "no in-booking quote while the booking is new");
  for (const s of ["Papunta na", "Dumating na"]) { await p.click(`#job-${bk.id} [data-s="${s}"]`); await p.waitForTimeout(300); if (await p.isVisible("#tmx")) { await p.click("#tmx"); await p.waitForTimeout(200) } }
  await p.click(`#job-${bk.id} .qf summary`); await p.selectOption(`#qk-${bk.id}`, "-1"); await p.fill(`#qa-${bk.id}`, "99999"); await p.fill(`#qn-${bk.id}`, "Tawad"); await p.click(`[data-q="${bk.id}"]`); await p.waitForTimeout(200);
  ok((await p.textContent("#de")).includes("Masyadong malaki ang bawas"), "a discount larger than the price is blocked");
  await p.fill(`#qa-${bk.id}`, "300"); await p.fill(`#qn-${bk.id}`, "Tawad para sa suki"); await p.click(`[data-q="${bk.id}"]`); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.bookings[0].q_amt) == -300, "technician can still send a discount while on the job");
  await login("maria"); await p.click("#ab"); await p.waitForTimeout(300);
  ok((await txt()).includes("Bawas sa presyo (tawad)"), "customer sees the discount quote");
  await p.click("#qok"); await p.waitForTimeout(300);
  await login("rodel");
  const total = 1500 - 300 + 49;
  ok((await p.textContent(`[data-s="Natapos"]`)).includes("₱" + total.toLocaleString("en-PH")), "finish amount uses the agreed price: " + total);
  await p.click('[data-s="Natapos"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.bookings[0].status) == "Natapos", "job finishes");
  ok(errs.length == 0, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
