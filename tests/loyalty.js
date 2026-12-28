// Test ng digital loyalty card ng customer (117_loyalty_card.sql).
// Patakbuhin: node tests/loyalty.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".css": "text/css", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
const MOCK = fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8");
// Si Maria: 18 natapos na booking (18 stamps) at 2 bukas na booking. Si Pedro: walang stamp.
const seed = `;(()=>{const T=new Date().toISOString(),P=(id,role,name,x={})=>({id,role,name,email:id+'@test.com',phone:'09170000000',addr:'Quezon City',services:role=='technician'?['Aircon cleaning']:[],cert_type:role=='technician'?'nc2':null,docs:role=='technician'?{vid:{path:'v'},nc2:{path:'n'}}:{},doc_status:'aprubado',doc_note:'',online:true,lat:14.68,lng:121.05,google:false,created_at:T,company_id:null,company_name:'',company_ok:false,...x});
 __DB.profiles.push(P('ben','technician','Ben Cruz'),P('maria','customer','Maria Reyes'),P('pedro','customer','Pedro Santos'),P('boss','admin','Admin'));
 ['ben','maria','pedro','boss'].forEach(id=>__users.push({id,email:id+'@test.com',password:'password123'}));
 __DB.wallets.push({tech_id:'ben',balance:1000}); __DB.settings.push({key:'booking_fee',value:49});
 const B=(id,st,d,x={})=>({id,code:'CF-'+id,customer_id:'maria',tech_id:'ben',cust_name:'Maria Reyes',tech_name:'Ben Cruz',svc:'Aircon Cleaning: Split 1.0 HP',address:'Quezon City',amt:1300,booking_fee:49,discount:0,promo:'',status:st,created_at:new Date(Date.now()-d*864e5).toISOString(),updated_at:T,done_at:st=='Natapos'?new Date(Date.now()-d*864e5).toISOString():null,final_amt:st=='Natapos'?1300:null,commission:st=='Natapos'?260:null,rate:20,site:'bahay',pmo:'wala',pmo_fee:0,q_status:'wala',extra_amt:0,warranty_of:null,items:{},...x});
 for(let i=0;i<18;i++){const b=B(500+i,'Natapos',200-i*10);__DB.bookings.push(b);__DB.loyalty_stamps.push({id:7000+i,customer_id:'maria',booking_id:b.id,code:b.code,created_at:b.done_at})}
 __DB.bookings.push(B(601,'Dumating na',0),B(602,'Dumating na',0),B(603,'Dumating na',0,{warranty_of:517,amt:0}));
})();`;

(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, timezoneId: "Asia/Manila", geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"], serviceWorkers: "block" });
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now()); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } window.confirm = () => true });
  const p = await ctx.newPage();
  p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: MOCK + seed }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  const shot = async (n, full = true) => { if (SHOTS) await p.evaluate(() => { const t = document.getElementById("toast"); if (t) t.remove() }); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(400) };
  const login = async email => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(300) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(900) };
  const finish = id => p.evaluate(id => sb.from('bookings').update({ status: 'Natapos' }).eq('id', id), id);
  await p.goto(url); await p.waitForTimeout(300);

  // 1) Customer na bago pa: may Loyalty card tab, walang stamp
  await login("pedro@test.com");
  const tabs = await p.$$eval("#tabs .tab span", x => x.map(e => e.textContent));
  ok(JSON.stringify(tabs) == JSON.stringify(["Hanapin", "Rate guide", "Mensahe", "Report", "Loyalty card", "Account"]), "customer has a separate Loyalty card tab: " + tabs.join(", "));
  await tab("ly");
  ok(await p.isVisible(".lycard .lylogo"), "card shows the CoolFix logo");
  ok((await p.$$(".lyg .lys")).length == 20, "card has 20 stamp slots");
  ok((await p.$$(".lyg .lys.on")).length == 0 && (await p.textContent("#lyn")) == "0/20", "new customer has 0/20");
  ok((await p.textContent("#auth")).includes("20 booking na lang"), "says 20 bookings to go");
  await shot("ly-1-new-customer", false);

  // 2) Si Maria: 18 stamps
  await login("maria@test.com");
  await tab("ly");
  ok((await p.$$(".lyg .lys.on")).length == 18 && (await p.textContent("#lyn")) == "18/20", "18 stamps shown with the logo");
  ok((await p.textContent("#auth")).includes("2 booking na lang"), "2 to go");
  await shot("ly-2-eighteen-stamps", false);

  // 3) Natapos ang ika-19: may stamp agad (realtime), at isang beses lang kahit ulitin
  await finish(601); await p.waitForTimeout(500);
  ok((await p.textContent("#lyn")) == "19/20", "completed booking adds a stamp automatically");
  await p.waitForTimeout(6500); const tt = await p.evaluate(() => ($("toast") || {}).textContent || ""); ok(tt.includes("May bagong stamp ka: 19/20"), "toast for the new stamp: " + tt);
  await p.evaluate(() => sb.from('bookings').update({ status: 'Natapos' }).eq('id', 601)); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.loyalty_stamps.filter(x => x.booking_id == 601).length) == 1, "only one stamp per booking");
  ok((await p.textContent("#auth")).includes("Isang booking na lang"), "one more booking to go");

  // 4) Warranty: walang stamp
  await finish(603); await p.waitForTimeout(400);
  ok((await p.textContent("#lyn")) == "19/20", "warranty booking gets no stamp");

  // 5) Ika-20: kumpleto, may reward na pagpipilian
  await finish(602); await p.waitForTimeout(500);
  ok((await p.textContent("#lyn")) == "20/20" && (await p.$$(".lyg .lys.on")).length == 20, "20th stamp completes the card");
  ok(await p.isVisible("#lyrw") && (await p.textContent("#lyrw")).includes("regular na cleaning") && (await p.textContent("#lyrw")).includes("50% off"), "reward box explains free regular/minor and 50% off for heavy jobs");
  ok(await p.isVisible("[data-t=ly] .dot"), "tab has a dot while the reward is unused");
  await shot("ly-3-complete-reward", false);

  // 6) Mabigat (Floor Standing cleaning ₱3,000): 50% off
  await p.click("#lygo"); await p.waitForTimeout(400);
  await pickCat(p, '.cat[data-c="0"]'); await p.click('.sv[data-g="3"][data-x="0"]'); await p.waitForTimeout(100);
  await p.click("#bkgo"); await p.waitForTimeout(500);
  ok(await p.isChecked("#lyu"), "booking has 'Gamitin ang loyalty reward' checked");
  ok((await p.textContent("#lyb")).includes("50% off sa mabigat na cleaning") && (await p.textContent("#lyb")).includes("−₱1,500"), "heavy cleaning shows 50% off (₱1,500)");
  ok((await p.textContent("#sum")).includes("Loyalty reward"), "bill shows the loyalty discount");
  await p.evaluate(() => $("lyb").scrollIntoView()); await shot("ly-4-booking-heavy-50", false);
  await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(600);
  let bk = await p.evaluate(() => __DB.bookings.at(-1)), rw = await p.evaluate(() => __DB.loyalty_rewards[0]);
  ok(bk.promo == "LOYALTY" && bk.discount == 1500 && bk.loyalty_id == rw.id, "booking saved with ₱1,500 loyalty discount");
  ok(rw.status == "ginamit" && rw.heavy && rw.booking_id == bk.id, "reward is marked used (heavy)");
  const twice = await p.evaluate(async id => (await sb.from('bookings').insert({ customer_id: 'maria', tech_id: 'ben', amt: 900, items: { cart: [{ c: 'Aircon cleaning', n: 'Window Non-Inverter 0.5 HP', q: 1 }] }, loyalty_id: id })).error, rw.id);
  ok(twice && twice.message.includes("Nagamit mo na"), "a used reward cannot be used again");

  // 7) Kinansela: babalik ang reward. Regular cleaning (Window ₱900): libre
  await p.evaluate(id => sb.from('bookings').update({ status: 'Kinansela' }).eq('id', id), bk.id); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.loyalty_rewards[0].status) == "handa", "cancelled booking gives the reward back");
  await tab("find"); await pickCat(p, '.cat[data-c="0"]'); await p.click('.sv[data-g="0"][data-x="0"]'); await p.waitForTimeout(100);
  await p.click("#bkgo"); await p.waitForTimeout(500);
  ok((await p.textContent("#lyb")).includes("Libreng regular cleaning") && (await p.textContent("#lyb")).includes("−₱900"), "regular cleaning is free (₱900)");
  await p.evaluate(() => $("lyb").scrollIntoView()); await shot("ly-5-booking-regular-free", false);
  await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(600);
  bk = await p.evaluate(() => __DB.bookings.at(-1));
  ok(bk.promo == "LOYALTY" && bk.discount == 900, "regular cleaning booked for free: " + JSON.stringify([bk.promo, bk.discount, bk.amt]));
  await finish(bk.id); await p.waitForTimeout(400);
  ok(await p.evaluate(id => !__DB.loyalty_stamps.some(x => x.booking_id == id), bk.id), "the free booking gets no stamp");
  await tab("ly");
  ok((await p.textContent("#lyn")) == "0/20" && (await p.textContent(".lyno")) == "Card #2", "a new card #2 starts");
  ok((await p.textContent("#auth")).includes("Libreng regular cleaning · −₱900"), "used reward listed");
  ok(!(await p.isVisible("[data-t=ly] .dot")), "dot is gone after using the reward");
  await shot("ly-6-used-new-card", true);

  // 8) Hindi sakop (installation) at ibang customer
  const inst = await p.evaluate(async () => { __DB.loyalty_rewards.push({ id: 9901, customer_id: 'maria', card_no: 9, status: 'handa', kind: null, amt: null, created_at: new Date().toISOString() }); return (await sb.from('bookings').insert({ customer_id: 'maria', tech_id: 'ben', amt: 5000, items: { cart: [{ c: 'Aircon install', n: 'x', q: 1 }] }, loyalty_id: 9901 })).error });
  ok(inst && inst.message.includes("cleaning o repair lang"), "reward cannot be used on a non-cleaning, non-repair job");
  await login("pedro@test.com");
  const other = await p.evaluate(async () => (await sb.from('bookings').insert({ customer_id: 'pedro', tech_id: 'ben', amt: 900, items: { cart: [{ c: 'Aircon cleaning', n: 'Window Non-Inverter 0.5 HP', q: 1 }] }, loyalty_id: 9901 })).error);
  ok(other && other.message.includes("Walang ganitong"), "another customer cannot use it");

  // 9) Admin: halaga ng reward sa Promo
  await login("boss@test.com");
  await tab("pm");
  ok(await p.isVisible("#lyca") && await p.isVisible("#lyra") && await p.isVisible("#lyp") && await p.isVisible("#lyw"), "admin can set the limits, the heavy-job discount and the heavy words");
  await p.fill("#lyca", "2500"); await p.fill("#lyp", "40"); await p.click("#lys"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.settings.find(x => x.key == 'loyalty_clean_max').value == 2500 && __DB.settings.find(x => x.key == 'loyalty_heavy_pct').value == 40 && Array.isArray(__DB.settings.find(x => x.key == 'loyalty_heavy_words').value)), "admin saved the loyalty rules");
  if (SHOTS) { const el = await p.$("#lyca"); await el.scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, "ly-6-admin.png") }) }

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close(); console.log("ALL OK");
})().catch(e => { console.error(e); process.exit(1) });
