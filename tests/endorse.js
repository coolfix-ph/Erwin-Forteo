// Test ng endorsement ng customer mula sa company papunta sa technician nila (106_company_endorse.sql).
// Patakbuhin: node tests/endorse.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".css": "text/css", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
const MOCK = fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8");
const seed = `;(()=>{const T=new Date().toISOString(),P=(id,role,name,x={})=>({id,role,name,email:id+'@test.com',phone:'09170000000',addr:'Quezon City',services:role=='technician'?['Aircon cleaning','Aircon repair']:[],cert_type:role=='technician'?'nc2':null,docs:role=='technician'?{vid:{path:'v'},nc2:{path:'n'}}:{},doc_status:'aprubado',doc_note:'',online:false,lat:14.68,lng:121.05,google:false,created_at:T,company_id:null,company_name:'',company_ok:false,...x});
 const since=new Date(Date.now()-5*864e5).toISOString(),co={company_id:'lamig',company_name:'Lamig Aircon Services',company_ok:true,company_since:since};
 __DB.profiles.push(P('lamig','company','Juan Dela Cruz'),P('maria','customer','Maria Reyes',{phone:'09171112222'}),
  P('ben','technician','Ben Cruz',{...co,online:true}),P('ana','technician','Ana Santos',co),
  P('pend','technician','Pedro Hindi Pa',{company_id:'lamig',company_name:'Lamig Aircon Services'}),P('solo','technician','Solo Reyes'));
 ['lamig','ben','ana','solo'].forEach(id=>__users.push({id,email:id+'@test.com',password:'password123'}));
 ['ben','ana','solo'].forEach(id=>__DB.wallets.push({tech_id:id,balance:1000}));
 __DB.settings.push({key:'booking_fee',value:49});
 __DB.companies.push({id:'lamig',name:'Lamig Aircon Services',reg_no:'DTI 123',addr:'Quezon City',status:'aprubado',note:'',created_at:T,logo:null,socials:{},permits:[],join_code:'abcd1234',join_open:true,rates:{}});
 __DB.bookings.push({id:601,cust_lat:14.64,cust_lng:121.04,code:'CF-1601',customer_id:'maria',tech_id:'ana',cust_name:'Maria Reyes Santos',tech_name:'Ana Santos',svc:'Aircon Cleaning: Split 1.5 HP',address:'12 Mabini St, Brgy Malinis, Quezon City',amt:1500,booking_fee:49,discount:0,status:'Bago',cust_note:'Tumutulo ang tubig',sched_at:new Date(Date.now()+864e5).toISOString(),created_at:T,updated_at:T});
})();`;

(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"], serviceWorkers: "block" });
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  const p = await ctx.newPage();
  p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  p.on("popup", w => w.close());
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: MOCK + seed }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(400) };
  const login = async email => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(300) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(900) };
  await p.goto(url); await p.waitForTimeout(300);

  // 1) Company: bagong endorsement mula sa inquiry
  await login("lamig@test.com");
  ok(await p.isVisible("[data-t=en]"), "company has an Endorse tab");
  ok(await p.isVisible("#coen"), "company dashboard has an I-endorse button");
  await p.click("#coen"); await p.waitForTimeout(300);
  ok(await p.isVisible("#en_t"), "dashboard button opens the endorse form");
  await tab("en");
  const opts = await p.$$eval("#en_t option", o => o.map(x => x.value));
  ok(opts.includes("ben") && opts.includes("ana") && !opts.includes("pend") && !opts.includes("solo"), "only confirmed technicians can be chosen");
  await p.click("#en_go"); ok((await p.textContent("#ene")).includes("Piliin ang technician"), "asks for a technician first");
  await p.selectOption("#en_t", "ben");
  await p.fill("#en_n", "Juan Santos"); await p.fill("#en_p", "0917 555 1234"); await p.fill("#en_a", "5 Rizal Ave, Brgy Poblacion, Makati");
  await p.fill("#en_s", "Aircon repair: hindi lumalamig ang 1.5 HP split type");
  await p.fill("#en_o", "Nag-message sa Facebook page. Sa gate, hanapin si Aling Nena.");
  ok(await p.isVisible("#enpb"), "inquiry form has a pin-on-map button");
  await p.evaluate(() => { ENPIN = { lat: 14.556, lng: 121.023 } });  // ang addressPicker mismo ay sinubukan na sa sign-up
  await shot("en-1-company-form", false);
  await p.click("#en_go"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => { const e = __DB.endorsements.find(x => x.cust_name == "Juan Santos"); return e.cust_lat == 14.556 && e.cust_lng == 121.023 }), "inquiry endorsement keeps the company's pin");
  ok((await p.textContent("#auth")).includes("Naipasa na kay Ben Cruz"), "company sees confirmation");
  ok(await p.evaluate(() => __DB.endorsements.length == 1 && __DB.endorsements[0].tech_id == "ben" && __DB.endorsements[0].source == "inquiry"), "endorsement saved for Ben");
  ok((await p.textContent("#enl")).includes("Juan Santos"), "endorsement listed for the company");

  // 2) Company: galing sa booking (Job orders → I-endorse)
  await tab("jo");
  ok(await p.isVisible("[data-joen='601']"), "active job order has an I-endorse button");
  await p.click("[data-joen='601']"); await p.waitForTimeout(500);
  ok(!(await p.isVisible("#enpin")), "pin button is hidden when the customer comes from a booking (booking pin is used)");
  ok(await p.inputValue("#en_n") == "Maria Reyes Santos" && await p.inputValue("#en_p") == "09171112222" && (await p.inputValue("#en_a")).includes("Mabini"), "booking details are filled in");
  await p.selectOption("#en_t", "ben"); await p.click("#en_go"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.endorsements.some(e => e.booking_id == 601 && e.source == "booking")), "endorsement from a booking is linked to it");
  await shot("en-2-company-list");

  // 3) Technician: Endorsements sa dashboard
  await login("ben@test.com");
  ok(await p.isVisible("[data-t=en]") && (await p.textContent("[data-t=en]")).includes("2"), "technician has an Endorsement tab with the count of new ones");
  ok((await p.textContent("#auth")).includes("May 2 bagong endorsement"), "dashboard points to new endorsements");
  await p.setViewportSize({ width: 1280, height: 700 }); await p.waitForTimeout(200); await shot("en-3a-tech-tabs", false); await p.setViewportSize({ width: 420, height: 900 });
  await p.click("[data-goen]"); await p.waitForTimeout(300);
  const d = await p.textContent("#auth");
  ok(d.includes("Endorsement") && d.includes("Lamig Aircon Services") && d.includes("Juan Santos") && d.includes("0917 555 1234") && d.includes("5 Rizal Ave"), "technician sees customer details from the company");
  ok(await p.isVisible("a[href='tel:09175551234']"), "customer phone is tappable");
  ok(await p.evaluate(() => notifs().some(n => n.en && /Endorsement mula sa Lamig/.test(n.t))), "endorsement shows in notifications");
  const bid = await p.evaluate(() => __DB.endorsements.find(e => e.booking_id == 601).id), iid = await p.evaluate(() => __DB.endorsements.find(e => !e.booking_id).id);
  ok(await p.evaluate(id => { const h = document.querySelector(`#en-${id} a[href*="maps/dir"]`); return !!h && h.href.includes("destination=14.64,121.04") }, bid), "booking endorsement gives directions to the customer's exact pin");
  ok(await p.isVisible(`[data-enm='${bid}']`) && !(await p.isVisible(`[data-enm='${iid}']`)), "message button only on an endorsement from a CoolFix booking");
  await p.click(`[data-enm='${bid}']`); await p.waitForTimeout(500);
  ok(await p.isVisible("#mi") && await p.evaluate(() => __DB.conversations.some(c => c.tech_id == "ben" && c.customer_id == __DB.bookings.find(b => b.id == 601).customer_id)), "technician opens a chat with the booking's customer");
  await p.click("[data-t=en]"); await p.waitForTimeout(300);
    await shot("en-3-tech-dashboard", false);

  // realtime: bagong endorsement habang bukas ang app → toast
  await p.evaluate(() => { const e = { id: 900, code: "EN-1900", company_id: "lamig", tech_id: "ben", booking_id: null, source: "inquiry", cust_name: "Lito Garcia", cust_phone: "", address: "8 Luna St, Pasig", svc: "Ref repair", sched_at: null, note: "", status: "Bago", tech_note: "", created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; __DB.endorsements.unshift(e);});
  await p.evaluate(() => onEn(__DB.endorsements[0])); await p.waitForTimeout(200);
  ok((await p.textContent("#toast")).includes("Endorsement mula sa Lamig Aircon Services"), "live alert for a new endorsement");
  await shot("en-4-tech-alert", false);
  await p.click("#toast .tx");

  const jid = await p.evaluate(() => __DB.endorsements.find(e => e.cust_name == "Juan Santos").id);
  await p.click(`#en-${jid} [data-ens=Tinanggap]`); await p.waitForTimeout(400);
  await p.click(`#en-${jid} [data-ens='Papunta na']`); await p.waitForTimeout(400);
  ok(await p.evaluate(id => __DB.endorsements.find(e => e.id == id).status == "Papunta na", jid), "technician accepts and goes");
  await p.click(`#en-${jid} [data-ens=Natapos]`); await p.waitForTimeout(400);
  ok(await p.evaluate(id => __DB.endorsements.find(e => e.id == id).status == "Natapos", jid), "technician marks it done");
  ok(!(await p.isVisible(`#en-${jid} [data-ens]`)), "done endorsement has no more buttons");
  // Hindi kaya
  const mid = await p.evaluate(() => __DB.endorsements.find(e => e.booking_id == 601).id);
  await p.click(`#en-${mid} details summary`); await p.click(`[data-enx='${mid}']`);
  ok((await p.textContent("#ene")).includes("dahilan"), "needs a reason to return it");
  await p.fill(`#enx-${mid}`, "May ibang job ako bukas ng umaga"); await p.click(`[data-enx='${mid}']`); await p.waitForTimeout(400);
  ok(await p.evaluate(id => __DB.endorsements.find(e => e.id == id).status == "Hindi kaya", mid), "technician can return it to the company");

  // 4) Company: nakikita ang status at dahilan; i-endorse sa iba; bawiin
  await login("lamig@test.com");
  ok(await p.evaluate(() => notifs().some(n => n.en && /Hindi kaya ni Ben/.test(n.t))), "company is notified of the technician's answer");
  await tab("en");
  let l = await p.textContent("#enl");
  ok(l.includes("Natapos") && l.includes("Hindi kaya") && l.includes("May ibang job ako"), "company sees status and reason");
  // Lokasyon ng technician sa card kapag papunta na
  await p.evaluate(async id => { __DB.endorsements.find(e => e.id == id).status = "Papunta na"; Object.assign(__DB.profiles.find(x => x.id == "ben"), { lat: 14.6, lng: 121.0, loc_at: new Date(Date.now() - 120e3).toISOString() }); CM.at = 0; await loadEn(); enList() }, jid);
  await p.waitForTimeout(600);
  const lc = await p.textContent(`#en-${jid} [data-enloc]`);
  ok(lc.includes("mula sa customer"), "company sees how far the technician is from the customer's pin");
  ok(lc.includes("Lokasyon ni") && lc.includes("2 min ang nakalipas") && await p.isVisible(`#en-${jid} .enlm .cmav`), "company sees the technician's live location on an on-the-way endorsement");
  ok(!(await p.isVisible(`#en-${mid} [data-enloc]`)), "no location box on a returned endorsement");
  if (process.env.SHOTS) await p.waitForTimeout(1500), await p.locator(`#en-${jid}`).screenshot({ path: require("path").join(process.env.SHOTS, "en-loc.png") });
  await p.evaluate(async id => { __DB.endorsements.find(e => e.id == id).status = "Natapos"; await loadEn(); enList() }, jid);
  await p.click(`[data-enr='${mid}']`); await p.waitForTimeout(400);
  ok(await p.inputValue("#en_n") == "Maria Reyes Santos", "re-endorse fills in the same customer");
  await p.selectOption("#en_t", "ana"); await p.click("#en_go"); await p.waitForTimeout(400);
  const aid = await p.evaluate(() => __DB.endorsements.find(e => e.tech_id == "ana").id);
  p.once("dialog", d => d.accept()); await p.click(`[data-enc='${aid}']`); await p.waitForTimeout(400);
  ok(await p.evaluate(id => __DB.endorsements.find(e => e.id == id).status == "Binawi", aid), "company can withdraw an endorsement");
  await p.setViewportSize({ width: 1100, height: 900 }); await tab("en"); await shot("en-5-company-status");

  // 5) Solo technician: walang Endorsements
  await p.setViewportSize({ width: 420, height: 900 });
  await login("solo@test.com");
  ok(!(await p.isVisible("[data-t=en]")), "solo technician has no Endorsement tab");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
