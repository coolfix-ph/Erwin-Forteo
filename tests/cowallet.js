// Test ng wallet, promo code, reviews at chat ng company (097_company_wallet.sql, 098_company_promo.sql).
// Patakbuhin: node tests/cowallet.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
const MOCK = fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8");
const seed = `;(()=>{const T=new Date().toISOString(),since=new Date(Date.now()-864e5).toISOString(),P=(id,role,name,x={})=>({id,role,name,email:id+'@test.com',phone:'09170000000',addr:'Quezon City',services:['Aircon cleaning'],cert_type:'nc2',docs:{vid:{path:'v'},nc2:{path:'n'}},doc_status:'aprubado',doc_note:'',online:false,lat:14.65,lng:121.03,google:false,created_at:T,company_id:null,company_name:'',company_ok:false,...x});
 __DB.profiles.push(P('lamig','company','Juan Dela Cruz'),P('maria','customer','Maria Reyes'),
  P('ben','technician','Ben Cruz',{company_id:'lamig',company_name:'Lamig Aircon Services',company_ok:true,company_since:since}),
  P('solo','technician','Solo Reyes'));
 ['lamig','maria','ben','solo'].forEach(id=>__users.push({id,email:id+'@test.com',password:'password123'}));
 __DB.companies.push({id:'lamig',name:'Lamig Aircon Services',reg_no:'',addr:'Quezon City',status:'aprubado',note:'',created_at:T,logo:null,socials:{},permits:[],join_code:'abcd1234',join_open:true,rates:{}});
 __DB.settings.push({key:'wallet_required',value:true},{key:'wallet_min',value:200},{key:'booking_fee',value:49},{key:'topup_info',value:{gcash:{number:'09171112222',name:'CoolFix'},maya:{number:'',name:''}}});
 __DB.wallets.push({tech_id:'lamig',balance:1000});
 __DB.bookings.push({id:701,code:'CF-701',customer_id:'maria',tech_id:'ben',cust_name:'Maria Reyes',tech_name:'Ben Cruz',svc:'Aircon Cleaning',address:'Quezon City',amt:1500,extra_amt:0,rate:20,booking_fee:49,discount:0,status:'Dumating na',created_at:T,rating:5,review:'Ang galing at malinis magtrabaho!',rated_at:T});
})();`;

(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  const p = await ctx.newPage();
  p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) }); p.on("dialog", d => d.accept());
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: MOCK + seed }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.route(/tile\.openstreetmap\.org/, r => r.fulfill({ status: 204 }));
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true }) };
  const login = async who => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", who + "@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(900) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(350) };
  const bal = id => p.evaluate(id => (__DB.wallets.find(w => w.tech_id == id) || { balance: 0 }).balance, id);
  await p.goto(url); await p.waitForTimeout(300);

  // 1) Wallet ng company: commission ng technician nila, sa wallet ng company ibinabawas
  await login("ben");
  ok((await p.textContent(".wmini")).includes("Lamig Aircon Services"), "tech under a company sees the company pays the wallet");
  await p.evaluate(() => sb.from("bookings").update({ status: "Natapos" }).eq("id", 701)); await p.waitForTimeout(300);
  ok(await bal("lamig") == 1000 - 300 - 49 && await bal("ben") == 0, "commission + booking fee come out of the company wallet, not the tech's");
  ok(await p.evaluate(() => __DB.wallet_tx.at(-1).note.includes("Ben Cruz")), "company wallet history names the technician");
  await p.click(".wmini"); await p.waitForTimeout(250);
  ok((await p.textContent("#auth")).includes("Hindi mo na kailangang mag-top up") && !(await p.isVisible("#tps")), "tech wallet page: no top-up form, explains the company pays");

  await login("lamig"); await tab("wl");
  ok((await p.textContent("#auth")).includes("₱651") && (await p.textContent("#auth")).includes("mga technician mo"), "company Wallet tab shows its balance and rules");
  await p.click('[data-ta="500"]'); await p.fill("#tref", "1012 345 678 901");
  await p.setInputFiles("#tpf", path.join(__dirname, "fixtures/nc2.png")); await p.click("#tps"); await p.waitForTimeout(500);
  ok(await p.evaluate(() => __DB.topups.length == 1 && __DB.topups[0].tech_id == "lamig" && __DB.topups[0].amt == 500), "company submits a top-up (admin approves it like a tech's)");
  await shot("cw-1-wallet");

  // 2) Promo code ng company
  await tab("pm");
  await p.fill("#tpc", "LAMIG100"); await p.fill("#tpv", "100"); await p.click("#tps"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.promo_codes.some(x => x.code == "LAMIG100" && x.owner == "lamig")), "company creates a promo code");
  ok((await p.textContent("#auth")).includes("LAMIG100") && (await p.textContent("#auth")).includes("kahit sinong kumpirmadong technician mo"), "promo page explains the code works for all its techs");
  await shot("cw-2-promo");

  // 3) Reviews at chat sa dashboard
  await tab("co"); await p.click("[data-cor=ben]"); await p.waitForTimeout(400);
  ok((await p.textContent("#corv")).includes("Ang galing at malinis"), "company sees a tech's reviews");
  await p.click("[data-coc=ben]"); await p.waitForTimeout(400);
  await p.fill("#mi", "Ben, may bagong job sa QC"); await p.click("#sn"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.messages.some(m => m.sender == "c" && m.body.includes("bagong job"))), "company sends a chat message to its technician");
  await shot("cw-3-chat");

  // 4) Customer: magagamit ang code sa tech ng company, hindi sa iba
  await login("maria");
  const r1 = await p.evaluate(async () => (await sb.rpc("check_promo", { p_code: "LAMIG100", p_amt: 1500, p_tech: "ben" })));
  const r2 = await p.evaluate(async () => (await sb.rpc("check_promo", { p_code: "LAMIG100", p_amt: 1500, p_tech: "solo" })));
  ok(r1.data == 100 && !r1.error, "company code works for the company's tech");
  ok(r2.error, "company code is refused for another tech");
  // 5) Technician: nakikita ang mensahe ng company
  await login("ben"); await tab("chat");
  ok((await p.textContent("#auth")).includes("Lamig Aircon Services"), "tech sees the company chat in Mensahe");

  // 6) Online/Offline switch ng company: Offline = offline lahat ng tech
  await p.evaluate(() => { __DB.profiles.find(x => x.id == "ben").online = true });
  await login("lamig");
  ok((await p.textContent("#coon")).includes("Online ang company"), "company switch shows Online");
  await p.click("#coon"); await p.waitForTimeout(500);
  ok((await p.textContent("#coon")).includes("Offline ang company") && await p.evaluate(() => __DB.companies[0].off && !__DB.profiles.find(x => x.id == "ben").online), "company goes Offline and its techs are set offline");
  await shot("cw-4-offline");
  await p.click("#coon"); await p.waitForTimeout(500);
  ok((await p.textContent("#coon")).includes("Online ang company") && await p.evaluate(() => !__DB.companies[0].off), "company goes back Online");

  // 6b) Delete button: tinatanggal sa company at may delete request sa admin
  await p.evaluate(() => { window.prompt = () => "Umalis na at ayaw nang gumamit ng app" });
  await p.click("[data-cod=ben]"); await p.waitForTimeout(500);
  ok(await p.evaluate(() => { const b = __DB.profiles.find(x => x.id == "ben"); return !b.company_ok && !b.company_id && __DB.reports.some(r => r.body.includes("DELETE REQUEST")) }), "company Delete removes the tech and sends a delete request to admin");
  ok((await p.textContent("#auth")).includes("Naipadala sa CoolFix admin"), "company sees the request was sent");
  await shot("cw-4b-delete");
  await p.evaluate(() => Object.assign(__DB.profiles.find(x => x.id == "ben"), { company_id: 'lamig', company_name: 'Lamig Aircon Services', company_ok: true, company_since: new Date(Date.now() - 864e5).toISOString() }));

  // 7) Mapa ng customer: logo ng company ang pin ng online na technician nila
  await p.evaluate(() => { __DB.companies[0].logo = 'lamig/logo.png'; __DB.profiles.find(x => x.id == "ben").online = true });
  await login("maria");
  ok(await p.evaluate(async () => { TCO = null; await loadTCO(); return !!TCL.ben && !TCL.solo }), "customer gets the company logo of a company tech only");
  const pu = await p.evaluate(async () => { TCL.ben = 'img/tech-pin.png'; pinUrl({ id: 'ben' }); await new Promise(r => setTimeout(r, 500)); return [pinUrl({ id: 'ben' }), pinUrl({ id: 'solo' })] });
  ok(pu[0].startsWith('data:image/png') && pu[1] == 'img/tech-pin.png', "company tech gets a logo pin, others keep the CoolFix pin");
  await shot("cw-5-custmap");

  // 8) Customer → company na chat (113), at ipapasa ng company sa technician
  await p.evaluate(async () => { TAB = 'find'; show(); await techSearch('lamig aircon'); home() }); await p.waitForTimeout(400);
  ok(await p.isVisible("[data-cm=lamig]"), "company card has a message button");
  await p.click("[data-cm=lamig]"); await p.waitForTimeout(400);
  await p.fill("#mi", "Hello po, magkano ang cleaning ng 2 aircon?"); await p.click("#sn"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.messages.some(m => m.sender == "c" && m.body.includes("magkano ang cleaning")) && __DB.conversations.some(c => c.customer_id == "maria" && c.tech_id == "lamig")), "customer messages the company itself");
  await login("lamig"); await tab("chat");
  ok((await p.textContent("#auth")).includes("Maria"), "company sees the customer's message in Mensahe");
  await p.click("[data-k]:has-text('Maria')"); await p.waitForTimeout(300);
  await p.fill("#mi", "Salamat po! Saan po ang lugar ninyo?"); await p.click("#sn"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.messages.some(m => m.sender == "t" && m.body.includes("Saan po ang lugar"))), "company replies on the company side of the chat");
  ok(!(await p.textContent(".msgs")).includes("Simulan"), "both messages show in the company chat");
  await shot("cw-6-cochat");
  await p.click("#cen"); await p.waitForTimeout(400);
  ok(await p.inputValue("#en_n") == "Maria Reyes", "I-endorse from the chat opens the endorse form with the customer's name");

  // 9) Booking sa company (114): sa company muna, hindi sa technician, hanggang ipasa nila
  await login("maria"); await p.evaluate(async () => { CART = []; cat = null; TAB = 'find'; show(); await techSearch('lamig aircon'); home() }); await p.waitForTimeout(400);
  await p.click("#tsb .tsc [data-rbco]"); await p.waitForTimeout(400);
  if (!(await p.isVisible("#bk"))) { await pickCat(p, '.cat[data-c="0"]'); await p.waitForTimeout(200); await p.click('.sv[data-g="1"][data-x="1"]'); await p.waitForTimeout(200); await p.click("#bkgo"); await p.waitForTimeout(500) }
  await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(600);
  const hb = await p.evaluate(() => __DB.bookings.at(-1));
  ok(hb && hb.co_hold == "lamig" && hb.status == "Bago", "booking through the company card goes to the company first");
  ok((await p.textContent("#panel")).includes("Natanggap ng Lamig Aircon Services ang booking mo"), "customer sees the company has the booking");
  await shot("cw-7-held-cust");
  await login("ben"); await p.waitForTimeout(300);
  ok(await p.evaluate(id => !TX.some(b => b.id == id), hb.id), "technician does not see the booking before the company forwards it");
  await login("lamig"); await p.waitForTimeout(600);
  ok(await p.isVisible("#cohb") && (await p.textContent("#cohb")).includes("1 booking na naghihintay"), "company dashboard shows the waiting booking");
  await p.click("#cohb"); await p.waitForTimeout(500);
  ok(await p.isVisible(`[data-jofw="${hb.id}"]`) && !(await p.isVisible(`[data-joen="${hb.id}"]`)), "job orders show Ipasa sa technician for the held booking");
  await shot("cw-8-held-co");
  await p.click(`[data-jofw="${hb.id}"]`); await p.waitForTimeout(500);
  ok(await p.evaluate(id => { const b = __DB.bookings.find(x => x.id == id); return !b.co_hold && b.tech_id == "ben" }, hb.id), "company forwards the booking to its technician");
  ok(!(await p.isVisible(`[data-jofw="${hb.id}"]`)), "forward control is gone after forwarding");
  await login("ben"); await p.waitForTimeout(300);
  ok(await p.evaluate(id => TX.some(b => b.id == id && b.st == "Bago"), hb.id), "technician now sees the booking to accept");

  ok(errs.length == 0, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
