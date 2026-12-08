// Test ng dashboard ng company: dark sidebar (pareho ng admin) at mapa ng technician/customer (096_company_map.sql).
// Patakbuhin: node tests/comap.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml", ".css": "text/css" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
const MOCK = fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8");
const seed = `;(()=>{const T=new Date().toISOString(),since=new Date(Date.now()-864e5).toISOString(),P=(id,role,name,x={})=>({id,role,name,email:id+'@test.com',phone:'09170000000',addr:'Quezon City',services:[],cert_type:null,docs:{},doc_status:'aprubado',doc_note:'',online:false,lat:null,lng:null,google:false,created_at:T,company_id:null,company_name:'',company_ok:false,...x});
 __DB.profiles.push(P('lamig','company','Juan Dela Cruz'),P('maria','customer','Maria Reyes'),
  P('ben','technician','Ben Cruz',{online:true,lat:14.65,lng:121.03,company_id:'lamig',company_name:'Lamig',company_ok:true,company_since:since}),
  P('ana','technician','Ana Santos',{lat:14.60,lng:121.00,company_id:'lamig',company_name:'Lamig',company_ok:true,company_since:since}),
  P('solo','technician','Solo Reyes',{online:true,lat:14.66,lng:121.04}));
 __users.push({id:'lamig',email:'lamig@test.com',password:'password123'});
 __DB.companies.push({id:'lamig',name:'Lamig Aircon Services',reg_no:'',addr:'Quezon City',status:'aprubado',note:'',created_at:T,logo:null,socials:{},permits:[],join_code:'abcd1234',join_open:true,rates:{}});
 const B=(id,tech,status,x={})=>__DB.bookings.push({id,code:'CF-'+id,customer_id:'maria',tech_id:tech,cust_name:'Maria Reyes',tech_name:'',svc:'Aircon Cleaning',address:'12 Mabini St, Quezon City',amt:1500,booking_fee:49,discount:0,status,created_at:T,cust_lat:14.67,cust_lng:121.05,...x});
 B(601,'ben','Papunta na'); B(602,'ana','Natapos'); B(603,'solo','Papunta na');
 __DB.cust_pings.push({user_id:'c1',lat:14.651,lng:121.031,seen_at:T},{user_id:'c2',lat:14.651,lng:121.031,seen_at:T},{user_id:'c3',lat:10.3,lng:123.9,seen_at:T});
})();`;

(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  const p = await ctx.newPage();
  p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: MOCK + seed }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.route(/tile\.openstreetmap\.org/, r => r.fulfill({ status: 204 }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.fill("#f_e", "lamig@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(1000);

  ok(await p.evaluate(() => document.body.classList.contains("adm")), "company dashboard uses the admin dark theme");
  ok(await p.evaluate(() => getComputedStyle(document.getElementById("tabs")).flexDirection == "column"), "tabs are a left sidebar");
  ok(await p.locator("#tabs .tab svg").count() == await p.locator("#tabs .tab").count(), "every sidebar tab has an icon");
  ok(await p.isVisible(".comap .leaflet-container, .comap.leaflet-container"), "map is shown on the dashboard");
  ok(await p.locator(".comap .leaflet-marker-icon").count() == 3, "map shows 2 company techs + 1 customer (not the solo tech's)");
  ok(await p.locator(".comap .cmav").count() == 2, "company techs are shown with their photo or initials");
  ok(await p.locator(".comap path.leaflet-interactive").count() == 2, "route line for the tech on the way + nearby customer circle (far one hidden)");
  const tx = await p.textContent("#auth");
  ok(tx.includes("1 online · 1 aktibong booking · 2 customer na malapit"), "map summary counts");
  ok(tx.includes("CF-601") && tx.includes("Ben Cruz → Maria Reyes") && !tx.includes("CF-603"), "active trip listed with tech → customer");
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, "comap.png"), fullPage: true });
  await p.click("[data-t=jo]"); await p.waitForTimeout(300); await p.click("[data-t=co]"); await p.waitForTimeout(500);
  ok(await p.locator(".comap .leaflet-marker-icon").count() == 3, "map survives switching tabs");
  await p.click("#lo"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => !document.body.classList.contains("adm") && CM.map === null), "log out clears theme and map");
  ok(errs.length == 0, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
