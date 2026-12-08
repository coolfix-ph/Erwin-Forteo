// Test ng company profile (logo, social media, permits) at invite link ng company (093_company_profile.sql).
// Patakbuhin: node tests/coprof.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS, FX = path.join(__dirname, "fixtures");
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
const MOCK = fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8");
// Company na aprubado na, may join code na abcd1234 (open = bukas ang link)
const seed = open => `;(()=>{const T=new Date().toISOString(),P=(id,role,name)=>({id,role,name,email:id+'@test.com',phone:'09171234567',addr:'Quezon City',services:[],cert_type:null,docs:{},doc_status:'kulang',doc_note:'',online:false,lat:null,lng:null,google:false,created_at:T,company_id:null,company_name:'',company_ok:false});
 __DB.profiles.push(P('admin','admin','CoolFix Admin'),P('lamig','company','Juan Dela Cruz'));['admin','lamig'].forEach(id=>__users.push({id,email:id+'@test.com',password:'password123'}));
 __DB.companies.push({id:'lamig',name:'Lamig Aircon Services',reg_no:'DTI 1234567',addr:'Quezon City',status:'aprubado',note:'',created_at:T,logo:null,socials:{},permits:[],join_code:'abcd1234',join_open:${open}});
 __DB.settings.push({key:'booking_fee',value:49})})();`;

(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(), errs = [];
  const page = async (open = true) => {
    const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] });
    await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
    const p = await ctx.newPage();
    p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) }); p.on("dialog", d => d.accept());
    await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: MOCK + seed(open) }));
    await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
    return p;
  };
  let p = await page();
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true }) };
  const login = async email => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(700) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(300) };
  const co = () => p.evaluate(() => __DB.companies[0]);
  await p.goto(url); await p.waitForTimeout(300);

  // 1) Dashboard: Verified badge at invite link
  await login("lamig@test.com");
  ok((await p.textContent("#auth")).includes("Verified ng CoolFix"), "approved company shows the Verified badge");
  ok((await p.inputValue("#cjl")).endsWith("?join=abcd1234"), "dashboard shows the company's invite link");
  await shot("cp-1-invite");
  await p.click("#cjo"); await p.waitForTimeout(200);
  ok(!(await co()).join_open && !(await p.isVisible("#cjl")) && (await p.textContent("#cjb")).includes("Sarado"), "owner can close the link");
  await p.click("#cjo"); await p.waitForTimeout(200); ok((await co()).join_open, "owner can open it again");
  await p.click("#cjn"); await p.waitForTimeout(200);
  const code = (await co()).join_code; ok(code != "abcd1234" && (await p.inputValue("#cjl")).endsWith("?join=" + code), "new link replaces the old code");

  // 2) Account: logo, social media, permits
  await tab("me");
  await p.setInputFiles("#clf", path.join(FX, "nc2.png")); await p.waitForTimeout(500);
  ok(/^lamig\//.test((await co()).logo || "") && await p.isVisible("img.colgx"), "company uploads a logo");
  await p.fill("#cso-tt", "bad name!"); await p.click("#csos"); await p.waitForTimeout(150);
  ok((await p.textContent("#csoe")).includes("TikTok"), "bad TikTok username is rejected");
  for (const [k, v] of [["fb", "coolfixph"], ["tt", "@coolfix"], ["ig", "@coolfix.ph"], ["vb", "09171234567"], ["wa", "0917 123 4567"], ["tg", "@coolfixph"]]) await p.fill("#cso-" + k, v);
  await p.click("#csos"); await p.waitForTimeout(300);
  const so = (await co()).socials;
  ok(so.fb == "https://facebook.com/coolfixph" && so.tt == "https://www.tiktok.com/@coolfix" && so.ig == "https://instagram.com/coolfix.ph" && so.vb == "viber://chat?number=%2B639171234567" && so.wa == "https://wa.me/639171234567" && so.tg == "https://t.me/coolfixph", "all six social links saved as working links");
  ok(await p.locator(".socb").count() == 6, "saved social links are shown as buttons");
  const d10 = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
  await p.click("#cpu"); ok((await p.textContent("#cpe")).includes("Pumili ng file"), "permit upload needs a file");
  await p.selectOption("#cpk", "mayor"); await p.fill("#cpx", d10); await p.setInputFiles("#cpf", path.join(FX, "permit.pdf")); await p.click("#cpu"); await p.waitForTimeout(500);
  const pm = (await co()).permits;
  ok(pm.length == 1 && pm[0].k == "mayor" && pm[0].exp == d10 && /^lamig\/permit-.+\.pdf$/.test(pm[0].path), "Mayor's permit saved with its expiry date");
  ok((await p.textContent("#auth")).includes("Mag-e-expire sa 10 araw"), "permit shows it expires in 10 days");
  await shot("cp-2-account");
  await tab("co"); ok((await p.textContent("#auth")).includes("Mayor's / Business Permit") && (await p.textContent("#auth")).includes("mag-e-expire"), "dashboard warns about the expiring permit");
  ok(await p.isVisible("img.colg"), "dashboard shows the logo");

  // 3) Admin: nakikita ang logo, social media at permits
  await login("admin@test.com"); await p.setViewportSize({ width: 1280, height: 900 }); await tab("cp");
  ok(await p.locator(".cosoc a").count() == 6 && (await p.textContent("#auth")).includes("Mayor's / Business Permit") && await p.isVisible("[data-pf]"), "admin sees the company's social links and permit");
  await shot("cp-3-admin");
  await p.setViewportSize({ width: 420, height: 900 });

  // 4) Alisin ang permit
  await login("lamig@test.com"); await tab("me"); await p.click("[data-pmx='0']"); await p.waitForTimeout(300);
  ok((await co()).permits.length == 0, "owner removes the permit");

  // 5) Invite link: technician sign-up na naka-pili na ang company
  p = await page(); await p.goto(url + "?join=abcd1234"); await p.waitForTimeout(600);
  ok(!(await p.evaluate(() => location.search)).includes("join"), "join code is removed from the address bar");
  ok((await p.textContent("#auth")).includes("Inimbitahan ka ng Lamig Aircon Services"), "invite link opens technician sign-up with the company's name");
  ok(await p.inputValue("#f_ci") == "lamig" && await p.isVisible("#cob"), "company is already picked");
  await shot("cp-4-join-signup");
  await p.fill("#f_n", "Ben Cruz"); await p.fill("#f_p", "9183334444"); await p.fill("#f_e", "ben@test.com"); await p.fill("#f_w", "password123");
  await p.click('[data-v="Aircon cleaning"]'); await p.fill("#f_a", "Quezon City"); await p.selectOption("#f_it", { index: 1 }); await p.fill("#f_ha", "12 Mabini St, Brgy Malinis, Quezon City"); await p.evaluate(() => { SUF.pin = { role, lat: 14.676, lng: 121.044 } }); /* pin sa mapa (105) */
  await p.click("[data-ct=nc2]"); await p.setInputFiles("#fd_vid", path.join(FX, "nc2.png")); await p.setInputFiles("#fd_nc2", path.join(FX, "nc2.png"));
  await p.click("#go"); await p.waitForTimeout(900);
  const ben = await p.evaluate(() => __DB.profiles.find(x => x.email == "ben@test.com"));
  ok(ben && ben.company_id == "lamig" && !ben.company_ok, "technician from the link joins the company, waiting for the owner");
  ok(!(await p.evaluate(() => localStorage.getItem("cf_join"))), "invite is cleared after sign-up");

  // 6) Saradong link: normal na log in, walang imbitasyon
  p = await page(false); await p.goto(url + "?join=abcd1234"); await p.waitForTimeout(600);
  ok(!(await p.textContent("#auth")).includes("Inimbitahan") && await p.isVisible("[data-m=login][aria-pressed=true]"), "closed link does nothing");

  ok(errs.length == 0, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
