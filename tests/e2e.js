// End-to-end test ng CoolFix gamit ang in-memory na mock ng Supabase (tests/mock-supabase.js).
// Sinusubok ang UI flow: sign-up, booking, status, chat at admin. Hindi nito sinusubok ang RLS.
// Patakbuhin: node tests/e2e.js
const { chromium } = require("playwright");
const { pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www");
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": f.endsWith(".js") ? "application/javascript" : f.endsWith(".html") ? "text/html" : "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ serviceWorkers: "block", geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => errs.push(e.message));
  await ctx.addInitScript(() => localStorage.setItem("cf_pwa_x", Date.now())); // banner ng app: tinest sa pwa.js
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  ok((await p.textContent("#auth")).includes("Terms"), "first open shows Terms and Privacy");
  await p.click("#agree"); await p.waitForTimeout(200);
  if (await p.$("#lno")) await p.click("#lno");
  await p.reload(); await p.waitForTimeout(300); ok(await p.$("[data-m=signup]"), "Terms are not asked again");
  await p.click("[data-m=signup]"); await p.click("[data-r=technician]");
  await p.fill("#f_n", "Rodel Santos"); await p.fill("#f_p", "917 123 4567"); await p.fill("#f_e", "rodel@test.com"); await p.fill("#f_w", "password123");
  await p.click('[data-v="Aircon cleaning"]'); await p.fill("#f_a", "Quezon City"); await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("uri ng valid ID"), "technician sign-up requires the ID type");
  ok(!(await p.$("#f_in")), "technician sign-up no longer asks for the ID number");
  await p.selectOption("#f_it", { index: 1 }); await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("litrato ng valid ID"), "technician sign-up requires a photo of the valid ID");
  await p.setInputFiles("#fd_vid", path.join(__dirname, "fixtures/nc2.png")); await p.fill("#f_ha", "Quezon City"); await p.evaluate(() => { SUF.pin = { role, lat: 14.676, lng: 121.044 } }); /* pin sa mapa (105) */ await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("buong address"), "technician sign-up requires a full home address (#16)");
  await p.fill("#f_ha", "12 Mabini St, Brgy Malinis, Quezon City"); await p.evaluate(() => { SUF.pin = { role, lat: 14.676, lng: 121.044 } }); /* pin sa mapa (105) */ await p.click("[data-ct=nc2]"); await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("NC II"), "if NC II is picked, its file must be uploaded");
  ok(!(await p.locator("[data-ct=dti_bir]").count()) && await p.locator("[data-ct=training]").count() == 1, "sign-up offers NC II or training certificate, no DTI + BIR");
  await p.setInputFiles("#fd_nc2", path.join(__dirname, "fixtures/nc2.png")); await p.click("#go"); await p.waitForTimeout(600);
  ok(await p.evaluate(() => __DB.profiles[0].doc_status == "sinusuri" && Object.keys(__FILES).length == 2), "valid ID and NC II uploaded and waiting for review");
  ok((await p.getAttribute("#ol", "aria-disabled")) == "true", "technician cannot go online before approval");
  await p.click("#ol", { force: true }); await p.waitForTimeout(200);
  ok((await p.textContent("#olm")).includes("Hinihintay pa ang pag-apruba ng admin") && (await p.textContent("#ol")).includes("Offline ka"), "tapping the locked Online button says why, right under the button");
  await p.evaluate(() => { const r = __DB.profiles[0]; r.doc_status = "aprubado" }); await p.click("#lo"); await p.fill("#f_e", "rodel@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(400);
  await p.click("#ol"); await p.waitForTimeout(400); ok((await p.textContent("#ol")).includes("Online ka"), "technician can go online");
  await p.click("#lo"); await p.waitForTimeout(300);
  await p.click("[data-m=signup]"); await p.fill("#f_n", "Maria Reyes"); await p.fill("#f_p", "09181234567"); await p.fill("#f_e", "maria@test.com"); await p.fill("#f_w", "password123"); await p.fill("#f_a", "Brgy. Kamuning, QC"); await p.click("#go"); await p.waitForTimeout(600);
  await pickCat(p, '.cat[data-c="0"]'); await p.click('.sv[data-g="2"][data-x="1"]'); await p.click("#bkgo"); await p.click("#bk"); await p.waitForTimeout(400);
  ok((await p.textContent("#panel")).includes("Naghihintay"), "customer booking created");
  await p.click("#tc"); await p.waitForTimeout(300); await p.fill("#mi", "Hello po"); await p.click("#sn"); await p.waitForTimeout(300);
  ok((await p.textContent("#ms")).includes("Hello po"), "customer can send a message");
  await p.click("#lo"); await p.fill("#f_e", "rodel@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(500);
  for (const s of ["Papunta na", "Dumating na", "Natapos"]) { await p.click(`[data-s="${s}"]`); await p.waitForTimeout(300); if (s == "Papunta na") { ok(await p.isVisible(".tmap"), "map guide opens when the technician accepts"); await p.click("#tmx") } }
  ok(await p.evaluate(() => __DB.bookings[0].status) == "Natapos", "technician completes the job");
  await p.click("#lo"); await p.fill("#f_e", "maria@test.com"); await p.fill("#f_w", "bad"); await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("Mali"), "wrong password is rejected");
  await p.evaluate(() => { __DB.profiles.find(x => x.email == "maria@test.com").role = "admin" });
  await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(500);
  for (const t of ["tx", "tt", "sv", "pr", "rg"]) { await p.click(`[data-t=${t}]`); await p.waitForTimeout(150) }
  await p.evaluate(() => { __DB.profiles[0].doc_status = "sinusuri" }); await p.click("#lo"); await p.fill("#f_e", "maria@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(400);
  ok((await p.textContent("#auth")).includes("naghihintay ng pag-apruba"), "admin overview shows pending documents");
  await p.click("#gotc"); await p.waitForTimeout(400);
  ok(await p.locator(".card.rq .dv img").count() == 0 && await p.locator(".card.rq .dvb").count() == 2, "Requirements tab lists the valid ID and NC II without downloading them");
  while (await p.locator(".card.rq .dvb").count()) { await p.locator(".card.rq .dvb").first().click(); await p.waitForTimeout(100) }
  ok(await p.locator(".card.rq .dv img").count() == 2, "pressing Tingnan shows the valid ID and NC II");
  await p.click("[data-rv]"); await p.waitForTimeout(300);
  ok(await p.locator(".dv img").count() == 2, "admin can open the technician's requirements (already opened, no new download)");
  await p.click("#dno"); ok((await p.textContent("#dre")).includes("bakit"), "rejecting needs a reason");
  await p.fill("#dn", "Malabo ang litrato"); await p.click("#dno"); await p.waitForTimeout(200);
  ok(await p.evaluate(() => __DB.profiles[0].doc_status) == "tinanggihan", "admin can reject documents");
  await p.click("[data-rf=tinanggihan]"); await p.click("[data-rv]"); await p.waitForTimeout(200); await p.click("#dok"); await p.waitForTimeout(200);
  ok(await p.evaluate(() => __DB.profiles[0].doc_status) == "aprubado", "admin can approve documents");
  await p.click("[data-t=sv]"); await p.click("#ss"); await p.waitForTimeout(200); ok((await p.textContent("#se")).includes("Na-save"), "admin saves services");
  ok(errs.length == 0, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
