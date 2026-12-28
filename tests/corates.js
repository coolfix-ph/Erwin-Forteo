// Test ng rate guide ng company (094_company_rates.sql): ine-edit ng company ang presyo,
// at iyon ang nakikita at sinisingil sa customer na nag-book sa technician nila.
// Patakbuhin: node tests/corates.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
const MOCK = fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8");
const seed = `;(()=>{const T=new Date().toISOString(),P=(id,role,name,x={})=>({id,role,name,email:id+'@test.com',phone:'09171234567',addr:'Quezon City',services:[],cert_type:null,docs:{},doc_status:'kulang',doc_note:'',online:false,lat:14.681,lng:121.052,google:false,created_at:T,company_id:null,company_name:'',company_ok:false,...x});
 __DB.profiles.push(P('lamig','company','Juan Dela Cruz'),P('maria','customer','Maria Reyes'),
  P('ben','technician','Ben Cruz',{services:['Aircon cleaning','Aircon repair'],cert_type:'nc2',docs:{vid:{path:'v'},nc2:{path:'n'}},doc_status:'aprubado',online:true,company_id:'lamig',company_name:'Lamig Aircon Services',company_ok:true,company_since:new Date(Date.now()-864e5).toISOString()}));
 ['lamig','maria','ben'].forEach(id=>__users.push({id,email:id+'@test.com',password:'password123'}));
 __DB.wallets.push({tech_id:'ben',balance:1000});
 __DB.companies.push({id:'lamig',name:'Lamig Aircon Services',reg_no:'',addr:'Quezon City',status:'aprubado',note:'',created_at:T,logo:null,socials:{},permits:[],join_code:'abcd1234',join_open:true,rates:{}});
 __DB.settings.push({key:'booking_fee',value:49})})();`;
const SVC = "Window Inverter 1.0 HP";   // CoolFix: ₱1,250, puwede ₱625–₱1,875

(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] });
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  const p = await ctx.newPage();
  p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) }); p.on("dialog", d => d.accept());
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: MOCK + seed }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true }) };
  const login = async email => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(700) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(300) };
  const inp = `[data-rn="${SVC}"]`;
  await p.goto(url); await p.waitForTimeout(300);

  // 1) Company: rate guide
  await login("lamig@test.com"); await tab("rt");
  ok((await p.textContent("#auth")).includes("Rate guide") && (await p.getAttribute(inp, "placeholder")) == "1250", "company sees every service with the CoolFix price");
  ok((await p.textContent("#auth")).includes("₱625–₱1,875"), "allowed range (±50%) is shown");
  await p.fill("#rtq", "inverter 1.0"); await p.waitForTimeout(200);
  ok(await p.isVisible(inp) && await p.locator("[data-rn]").count() < 10, "search narrows the list");
  await p.fill(inp, "3000"); await p.click("#rts"); await p.waitForTimeout(200);
  ok((await p.textContent("#rte")).includes("Labas sa puwedeng presyo") && !Object.keys(await p.evaluate(() => __DB.companies[0].rates)).length, "price above +50% is rejected");
  await p.fill(inp, "1500"); await p.click("#rts"); await p.waitForTimeout(300);
  ok((await p.evaluate(() => __DB.companies[0].rates))["Aircon cleaning"][SVC] == 1500, "company saves its own price");
  ok((await p.textContent("#auth")).includes("Na-save") && (await p.textContent("#auth")).includes("1 serbisyo ang may sariling presyo"), "save is confirmed");
  await shot("rt-1-company");

  // 2) Customer: presyo ng company kapag nag-book sa technician nila
  await login("maria@test.com"); await p.waitForTimeout(300);
  await pickCat(p, '.cat[data-c="0"]'); await p.waitForTimeout(200); await p.click('.sv[data-g="1"][data-x="1"]'); await p.waitForTimeout(200);
  ok((await p.textContent(".cartbar")).includes("1,299"), "before picking a technician the cart shows the CoolFix price (1,250 + 49)");
  await p.click("#bkgo"); await p.waitForTimeout(600);
  ok((await p.textContent("#panel")).includes("Presyo ng Lamig Aircon Services"), "booking screen says the prices are the company's");
  ok((await p.textContent("#cart")).includes("₱1,500") && (await p.textContent("#sum")).includes("₱1,500"), "cart and summary show the company price");
  await shot("rt-2-customer");
  await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(500);
  const bk = await p.evaluate(() => __DB.bookings.at(-1));
  ok(bk && bk.tech_id == "ben" && bk.amt == 1800, "booking is charged the company price (1,500 + 300 home service), got " + (bk && bk.amt));

  // 3) Ibalik sa presyo ng CoolFix
  await login("lamig@test.com"); await tab("rt"); await p.click("#rtx"); await p.waitForTimeout(300);
  ok(!Object.keys(await p.evaluate(() => __DB.companies[0].rates)).length, "company can reset everything to CoolFix prices");

  ok(errs.length == 0, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
