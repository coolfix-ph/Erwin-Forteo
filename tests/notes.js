// Test ng Notes na may paalala para sa technician at company (116_notes.sql).
// Patakbuhin: node tests/notes.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".css": "text/css", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
const MOCK = fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8");
const seed = `;(()=>{const T=new Date().toISOString(),P=(id,role,name,x={})=>({id,role,name,email:id+'@test.com',phone:'09170000000',addr:'Quezon City',services:role=='technician'?['Aircon cleaning']:[],cert_type:role=='technician'?'nc2':null,docs:role=='technician'?{vid:{path:'v'},nc2:{path:'n'}}:{},doc_status:'aprubado',doc_note:'',online:false,lat:14.68,lng:121.05,google:false,created_at:T,company_id:null,company_name:'',company_ok:false,...x});
 __DB.profiles.push(P('lamig','company','Juan Dela Cruz'),P('ben','technician','Ben Cruz'),P('maria','customer','Maria Reyes'));
 ['lamig','ben','maria'].forEach(id=>__users.push({id,email:id+'@test.com',password:'password123'}));
 __DB.wallets.push({tech_id:'ben',balance:1000}); __DB.settings.push({key:'booking_fee',value:49});
 __DB.companies.push({id:'lamig',name:'Lamig Aircon Services',reg_no:'DTI 123',addr:'Quezon City',status:'aprubado',note:'',created_at:T,logo:null,socials:{},permits:[],join_code:'abcd1234',join_open:true,rates:{}});
 const H=36e5,ago=new Date(Date.now()-2*864e5).toISOString(),N=(id,user_id,title,h,x={})=>({id,user_id,title,body:'',due_at:new Date(Date.now()+h*H).toISOString(),done:false,set_at:ago,created_at:ago,updated_at:ago,r1_at:null,r2_at:null,...x});
 __DB.notes.push(N(9001,'ben','Cleaning kay Aling Nena',20,{body:'2 unit split'}),N(9002,'ben','Repair sa Makati',2),N(9003,'ben','Malayo pa',72),N(9004,'lamig','Survey sa mall',22));
})();`;

(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, timezoneId: "Asia/Manila", geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"], serviceWorkers: "block" });
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now()); ["ben", "lamig"].forEach(u => { if (!localStorage.getItem("cf_nread_" + u)) localStorage.setItem("cf_nread_" + u, Date.now() - 864e5) }); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } window.confirm = () => true });
  const p = await ctx.newPage();
  p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: MOCK + seed }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(400) };
  const login = async email => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(300) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(900) };
  await p.goto(url); await p.waitForTimeout(300);

  // 1) Technician: may Notes tab at paalala sa bell
  await login("ben@test.com");
  ok(await p.isVisible("[data-t=nt]"), "technician has a Notes tab");
  const nt = await p.evaluate(() => notifs().filter(n => n.nt).map(n => n.t));
  ok(nt.some(t => t.startsWith("Paalala: bukas na · Cleaning kay Aling Nena")), "1-day reminder shows in notifications");
  ok(nt.some(t => t.startsWith("Paalala: 3 oras na lang · Repair sa Makati")), "3-hour reminder shows in notifications");
  ok(!nt.some(t => t.includes("Malayo pa")), "no reminder yet for a note 3 days away");
  ok(await p.isVisible("#npop"), "reminders pop up on the dashboard");
  await shot("nt-1-tech-popup", false);
  await tab("nt");
  ok(await p.isVisible("#nt_d") && await p.isVisible("#nt_cal") && await p.isVisible("#nt_h"), "form has a date with calendar button and a time");
  ok((await p.textContent("#auth")).includes("1 araw bago") && (await p.textContent("#auth")).includes("3 oras bago"), "explains both reminders");
  const order = await p.$$eval(".jb.nt b", x => x.map(e => e.textContent));
  ok(order.indexOf("Repair sa Makati") < order.indexOf("Cleaning kay Aling Nena") && order.indexOf("Cleaning kay Aling Nena") < order.indexOf("Malayo pa"), "upcoming notes are sorted by time");

  // 2) Bagong note: kailangan ng pamagat, hindi pwede ang nakalipas
  await p.click("#nt_go"); ok((await p.textContent("#nte")).includes("Ilagay kung ano"), "asks what the job is");
  await p.fill("#nt_t", "Installation sa Bulacan"); await p.fill("#nt_b", "1.5 HP split, magdala ng bracket");
  await p.fill("#nt_d", "2020-01-01"); await p.fill("#nt_h", "10:00"); await p.click("#nt_go");
  ok((await p.textContent("#nte")).includes("Nakalipas na"), "past date is rejected");
  const day = await p.evaluate(() => new Date(Date.now() + 8 * 3600e3 + 3 * 864e5).toISOString().slice(0, 10));
  await p.fill("#nt_d", day); await p.fill("#nt_h", "14:30");
  await shot("nt-2-tech-form", false);
  await p.click("#nt_go"); await p.waitForTimeout(400);
  const saved = await p.evaluate(() => __DB.notes.find(n => n.title == "Installation sa Bulacan"));
  ok(saved && saved.user_id == "ben" && saved.due_at == new Date(day + "T14:30:00+08:00").toISOString(), "note saved with date and time in Philippine time");
  ok((await p.textContent("#auth")).includes("Ipapaalala namin 1 araw bago at 3 oras bago"), "confirms both reminders");
  ok((await p.textContent(`#nt-${saved.id}`)).includes("2:30"), "new note listed with its time");
  await shot("nt-3-tech-list");

  // 3) I-edit, tapos na, burahin
  await p.click(`[data-nte="${saved.id}"]`); await p.waitForTimeout(200);
  ok((await p.inputValue("#nt_t")) == "Installation sa Bulacan" && (await p.inputValue("#nt_h")) == "14:30", "edit fills in the form");
  await p.fill("#nt_h", "08:00"); await p.click("#nt_go"); await p.waitForTimeout(400);
  ok(await p.evaluate(d => __DB.notes.find(n => n.title == "Installation sa Bulacan").due_at == new Date(d + "T08:00:00+08:00").toISOString(), day), "edit saves the new time");
  await p.click('[data-ntd="9002"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.notes.find(n => n.id == 9002).done), "mark as done");
  ok(!(await p.evaluate(() => notifs().some(n => n.nt == 9002))), "done note no longer reminds");
  await p.click('[data-ntx="9003"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => !__DB.notes.some(n => n.id == 9003)), "note deleted");

  // 4) Paalala habang bukas ang app: lumalabas kapag umabot na ang oras
  await p.evaluate(() => { const n = __DB.notes.find(x => x.title == "Installation sa Bulacan"); n.due_at = new Date(Date.now() + 3 * 3600e3 - 5e3).toISOString(); n.set_at = new Date(Date.now() - 864e5).toISOString(); return loadNotes() });
  await p.evaluate(() => { NTSEEN = {} ; ntNotifs().filter(n => n.nt != __DB.notes.find(x => x.title == "Installation sa Bulacan").id).forEach(n => NTSEEN[n.key] = 1) });
  await p.waitForTimeout(31000);
  ok(await p.isVisible("#toast") && (await p.textContent("#toast")).includes("3 oras na lang · Installation sa Bulacan"), "reminder pops up while the app is open");
  await shot("nt-4-tech-toast", false);
  await p.click("#toast .tgo"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => VIEW == 'nt'), "tapping the reminder opens Notes");

  // 5) Note na nailagay 10 oras bago: 3 oras na lang ang paalala
  await p.evaluate(() => { __DB.notes.push({ id: 9010, user_id: 'ben', title: 'Huling minuto', body: '', due_at: new Date(Date.now() + 10 * 3600e3).toISOString(), done: false, set_at: new Date().toISOString(), created_at: new Date().toISOString(), r1_at: null, r2_at: null }); return loadNotes() });
  await tab("nt");
  ok((await p.textContent("#nt-9010")).includes("wala na, malapit na"), "late note says the 1-day reminder is skipped");

  // 6) Company: may Notes din; customer: wala
  await login("lamig@test.com");
  ok(await p.isVisible("[data-t=nt]"), "company has a Notes tab");
  ok(await p.evaluate(() => notifs().some(n => n.nt == 9004)), "company gets its own reminder");
  await tab("nt");
  ok((await p.textContent("#auth")).includes("Survey sa mall") && !(await p.textContent("#auth")).includes("Cleaning kay Aling Nena"), "company sees only its own notes");
  await shot("nt-5-company");
  await login("maria@test.com");
  ok(!(await p.isVisible("[data-t=nt]")), "customer has no Notes tab");
  ok(!errs.length, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
