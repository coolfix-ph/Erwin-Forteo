// Test: 068 (revision #5 at #16): address sa sign-up ng technician, at pagsuri ng admin sa Valid ID.
// Patakbuhin: node tests/techid068.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, serviceWorkers: "block" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => errs.push(e.message));
  const shot = async (n, sel) => { if (SHOTS) sel ? await p.locator(sel).first().screenshot({ path: path.join(SHOTS, n + ".png") }) : await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    __RPC.signup_check = () => "";
    __DB.settings.push({ key: "booking_fee", value: 49 }, { key: "require_doc_approval", value: true });
    const T = new Date().toISOString();
    __DB.profiles.push({ id: "admin", role: "admin", name: "CoolFix Admin", email: "admin@test.com", phone: "", addr: "", services: [], docs: {}, doc_status: "kulang", created_at: T });
    __users.push({ id: "admin", email: "admin@test.com", password: "password123" });
  });

  // 1) #16: address sa sign-up ng technician
  await p.click("[data-m=signup]"); await p.click("[data-r=technician]"); await p.waitForTimeout(200);
  ok(await p.isVisible("#f_ha"), "technician sign-up has an address field");
  await p.fill("#f_n", "Ramon Dela Cruz"); await p.fill("#f_p", "9171112233"); await p.fill("#f_e", "ramon@test.com"); await p.fill("#f_w", "password123");
  await p.click('[data-v="Aircon cleaning"]'); await p.fill("#f_a", "Quezon City, Marikina");
  await p.selectOption("#f_it", { index: 1 }); await p.setInputFiles("#fd_vid", path.join(__dirname, "fixtures/nc2.png"));
  await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("buong address"), "sign-up is refused without an address");
  await p.fill("#f_ha", "QC"); await p.evaluate(() => { SUF.pin = { role, lat: 14.676, lng: 121.044 } }); /* pin sa mapa (105) */ await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("buong address"), "a too-short address is refused");
  await p.fill("#f_ha", "12 Mabini St, Brgy Malinis, Quezon City, Metro Manila"); await p.evaluate(() => { SUF.pin = { role, lat: 14.676, lng: 121.044 } }); /* pin sa mapa (105) */
  ok((await p.textContent(".au")).includes("Susuriin ng admin ang litrato ng ID mo"), "sign-up says the admin checks the ID photo");
  await p.locator("#f_ha").scrollIntoViewIfNeeded(); await shot("ta-1-signup-address", ".au");
  await p.click("#go"); await p.waitForTimeout(800);
  const u = await p.evaluate(() => __users.find(x => x.email == "ramon@test.com"));
  ok(u, "account is created once the address is filled in");
  const meta = await p.evaluate(() => { const c = __DB.profiles.find(x => x.email == "ramon@test.com"); return c ? c : null });
  ok(meta && meta.home_addr == "12 Mabini St, Brgy Malinis, Quezon City, Metro Manila", "address is saved to the technician's profile");
  ok(meta.id_type && meta.id_no == "", "sign-up saves the ID type with no ID number");

  // 2) #5: admin sees name and ID number beside the ID photo, with quick reject reasons
  await p.evaluate(() => { const c = __DB.profiles.find(x => x.email == "ramon@test.com"); Object.assign(c, { id_type: "UMID", id_no: "0111-2222333-4", docs: { vid: { path: "r/vid.jpg", name: "id.jpg" } }, cert_type: null, doc_status: "sinusuri" }) });
  if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) }
  if (await p.isVisible("[data-m=login]")) await p.click("[data-m=login]");
  await p.fill("#f_e", "admin@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800);
  await p.click("[data-t=rq]"); await p.waitForTimeout(250);
  const card = await p.textContent("section.card.rq:has-text('Ramon')");
  ok(card.includes("UMID") && card.includes("0111-2222333-4") && card.includes("Mabini"), "requirements list shows ID type, ID number and address");
  await shot("ta-2-admin-list", "section.card.rq:has-text('Ramon')");
  await p.click("section.card.rq:has-text('Ramon') [data-rv]"); await p.waitForTimeout(300);
  const box = await p.textContent(".idchk");
  ok(box.includes("Ramon Dela Cruz") && box.includes("0111-2222333-4"), "review page shows the name and ID number to compare with the photo");
  await p.click("[data-rj='0']");
  ok((await p.inputValue("#dn")) == "Hindi tugma ang pangalan sa ID", "quick reject reason fills the reason");
  await shot("ta-3-admin-check", ".panel");
  await p.click("#dno"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => { const c = __DB.profiles.find(x => x.email == "ramon@test.com"); return c.doc_status == "tinanggihan" && c.doc_note == "Hindi tugma ang pangalan sa ID" }), "admin rejects a mismatched ID");
  // 3) Bug: "permission denied for table profiles" kapag nag-save ng ID number ang technician.
  //    Pribado ang id_type, id_no at acct_status (walang SELECT grant), kaya bawal ibalik sa .select().
  await p.evaluate(() => {
    const T = new Date().toISOString();
    __DB.profiles.push({ id: "leo", role: "technician", name: "Leo Garcia", email: "leo@test.com", phone: "09171230000", addr: "Pasig", services: ["Aircon cleaning"], cert_type: null, docs: { vid: { path: "v" } }, doc_status: "aprubado", doc_note: "", online: false, lat: 14.58, lng: 121.06, google: false, created_at: T, acct_status: "active", id_type: "", id_no: "", avail: {}, radius_km: null });
    __users.push({ id: "leo", email: "leo@test.com", password: "password123" }); __DB.wallets.push({ tech_id: "leo", balance: 1000 });
    const PRIV = /\b(id_type|id_no|acct_status|acct_note|cert_no|home_addr|phone|email|docs|doc_note)\b/, from = sb.from.bind(sb);
    sb.from = t => { const q = from(t); if (t != "profiles") return q; const upd = q.update.bind(q); q.update = v => { const u = upd(v), sel = u.select.bind(u); u.select = c => PRIV.test(c || "") ? { single: async () => ({ data: null, error: { message: "permission denied for table profiles" } }) } : sel(c); return u }; return q };
  });
  await p.click("#lo"); await p.waitForTimeout(250);
  await p.fill("#f_e", "leo@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800);
  ok(await p.isVisible("#idf") && !(await p.$("#idn")), "technician without an ID number is asked for an ID photo, not a number");
  await p.locator(".jb:has(#idf)").scrollIntoViewIfNeeded(); await shot("ta-4-tech-upload-id", ".jb:has(#idf)");
  await p.click("#ids"); await p.waitForTimeout(200);
  ok((await p.textContent("#ide")).includes("uri ng ID"), "ID type is required");
  await p.selectOption("#idt", { index: 3 }); await p.click("#ids"); await p.waitForTimeout(200);
  ok((await p.textContent("#ide")).includes("litrato"), "ID photo is required");
  await p.setInputFiles("#idf", path.join(__dirname, "fixtures/nc2.png")); await p.click("#ids"); await p.waitForTimeout(800);
  ok(!(await p.isVisible("#idf")), "ID photo saves without a permission error");
  ok(await p.evaluate(() => { const c = __DB.profiles.find(x => x.id == "leo"); return !!c.id_type && /^leo\/vid-/.test(c.docs.vid.path) }), "ID type and the new ID photo are stored");
  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
