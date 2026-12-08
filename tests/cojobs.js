// Test ng Job orders at Report ng bawat technician ng company (095_company_jobs.sql).
// Patakbuhin: node tests/cojobs.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
const MOCK = fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8");
const seed = `;(()=>{const now=Date.now(),iso=d=>new Date(now-d*864e5).toISOString(),T=iso(0),P=(id,role,name,x={})=>({id,role,name,email:id+'@test.com',phone:'09170000000',addr:'Quezon City',services:[],cert_type:null,docs:{},doc_status:'aprubado',doc_note:'',online:false,lat:14.68,lng:121.05,google:false,created_at:T,company_id:null,company_name:'',company_ok:false,...x});
 const since=new Date(new Date().getFullYear(),new Date().getMonth(),1,0,0,1).toISOString();
 __DB.profiles.push(P('lamig','company','Juan Dela Cruz'),P('maria','customer','Maria Reyes',{phone:'09171112222'}),
  P('ben','technician','Ben Cruz',{company_id:'lamig',company_name:'Lamig',company_ok:true,company_since:since}),
  P('ana','technician','Ana Santos',{company_id:'lamig',company_name:'Lamig',company_ok:true,company_since:since}),
  P('solo','technician','Solo Reyes'));
 ['lamig'].forEach(id=>__users.push({id,email:id+'@test.com',password:'password123'}));
 __DB.companies.push({id:'lamig',name:'Lamig Aircon Services',reg_no:'DTI 123',addr:'Quezon City',status:'aprubado',note:'',created_at:T,logo:null,socials:{},permits:[],join_code:'abcd1234',join_open:true,rates:{}});
 const B=(id,tech,status,ago,x={})=>__DB.bookings.push({id,code:'CF-'+id,customer_id:'maria',tech_id:tech,cust_name:'Maria Reyes Santos',tech_name:'',svc:'Aircon Cleaning: Split 1.0 HP; Home service',address:'12 Mabini St, Brgy Malinis, Quezon City',amt:1500,final_amt:status=='Natapos'?1500:null,booking_fee:49,discount:0,commission:status=='Natapos'?300:null,rating:null,status,created_at:new Date(Date.now()-ago*60e3).toISOString(),...x});
 B(501,'ben','Natapos',30,{rating:5,done_at:T}); B(502,'ben','Papunta na',20); B(503,'ana','Kinansela',10); B(504,'ana','Natapos',5,{final_amt:2000,commission:400,rating:4,done_at:T});
 B(505,'solo','Natapos',5); B(506,'ben','Natapos',60*24*400);   // ibang technician; bago pa kinumpirma
})();`;

(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  const p = await ctx.newPage();
  p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: MOCK + seed }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true }) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(400) };
  await p.goto(url); await p.waitForTimeout(300);
  await p.fill("#f_e", "lamig@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800);

  // 1) Job orders
  await tab("jo");
  const jo = await p.textContent("#auth");
  ok(["CF-501", "CF-502", "CF-503", "CF-504"].every(c => jo.includes(c)) && !jo.includes("CF-505") && !jo.includes("CF-506"), "job orders list only this company's bookings since confirmation");
  ok(jo.includes("Maria Reyes Santos") && jo.includes("09171112222") && jo.includes("12 Mabini St"), "job order shows full customer name, phone and address");
  ok(jo.includes("₱1,549"), "job order shows the total (service + booking fee)");
  await shot("jo-1-list");
  await p.selectOption("#jotc", "ana"); await p.waitForTimeout(200);
  let t = await p.textContent("#auth"); ok(t.includes("CF-503") && !t.includes("CF-501"), "filter by technician");
  await p.selectOption("#jotc", ""); await p.selectOption("#jost", "aktibo"); await p.waitForTimeout(200);
  t = await p.textContent("#auth"); ok(t.includes("CF-502") && !t.includes("CF-501") && !t.includes("CF-503"), "filter by status (ginagawa pa)");
  await p.selectOption("#jost", "");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("[data-jopdf='501']")]);
  ok(dl.suggestedFilename() == "Job-Order-CF-501.pdf", "job order downloads as PDF"); if (SHOTS) await dl.saveAs(path.join(SHOTS, "jo-501.pdf"));
  await p.click("[data-jp=last]"); await p.waitForTimeout(400);
  ok((await p.textContent("#auth")).includes("Walang job order"), "last month has no job orders");
  await p.click("[data-jp=month]"); await p.waitForTimeout(400);

  // 2) Report ng bawat technician
  await tab("tr");
  const rows = await p.$$eval(".cotab tbody tr", r => r.map(x => [...x.children].map(c => c.textContent.trim())));
  const ben = rows.find(r => r[0] == "Ben Cruz"), ana = rows.find(r => r[0] == "Ana Santos"), tot = rows.find(r => r[0] == "Kabuuan");
  ok(ben && ben[1] == "2" && ben[2] == "1" && ben[3] == "1" && ben[4] == "0" && ben[5] == "₱1,549" && ben[7] == "★ 5", "Ben's report: 2 bookings, 1 done, 1 in progress, ₱1,549, 5 stars");
  ok(ana && ana[1] == "2" && ana[2] == "1" && ana[4] == "1" && ana[5] == "₱2,049" && ana[6] == "₱400", "Ana's report: 1 done, 1 cancelled, ₱2,049, ₱400 fee");
  ok(tot && tot[1] == "4" && tot[5] == "₱3,598", "totals row adds everything up");
  await shot("jo-2-report");
  const [x] = await Promise.all([p.waitForEvent("download"), p.click("#trx")]);
  ok(/report-\d{4}-\d{2}-\d{2}\.xlsx$/.test(x.suggestedFilename()) && fs.statSync(await x.path()).size > 1000, "report downloads as Excel");

  // 3) Pagka-log out, wala nang naiwang job order sa memorya
  await p.click("#lo"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => JOBS === null), "job orders are cleared on log out");
  ok(errs.length == 0, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
