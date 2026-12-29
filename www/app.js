// CoolFix app — Supabase version
const CFG = window.COOLFIX_CONFIG || {};
const $ = id => document.getElementById(id);
const A = $("auth");
// Mga column ng profile na nakikita ng ibang user. Ang phone, email at dokumento ay sa may-ari at admin lang (my_profile / admin_profiles).
const PUB = "id,role,name,services,online,lat,lng,addr,cert_type,doc_status,google,created_at,avatar,bio,years_exp,brands,gallery";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Isinulat ng tao (chat, review, report): hindi isinasalin ng i18n.js
const uTxt = s => `<span translate="no">${esc(s)}</span>`;
const cfT = s => window.T(s);
const fmt = n => "₱" + Number(n || 0).toLocaleString("en-PH");
// Komisyon ng CoolFix: % ng bayad sa serbisyo (hindi kasama ang booking fee). Galing sa settings (commission_pct).
let RATE = .2, PCT = '20%', TPCT = '80%';
const setRate = p => { RATE = p / 100; PCT = Math.round(p) + '%'; TPCT = Math.round(100 - p) + '%' };
const fee = a => Math.round(a * RATE);
// Bayad sa serbisyo ng isang booking: base + aprubadong quote. Ang commission ay itinatala ng server pagka-Natapos.
// Parts/materyales na binili ng technician (#22): kasama sa babayaran, pero hindi kinukunan ng commission.
const gross = x => x.final_amt ?? ((x.amt || 0) + (x.extra_amt || 0) + (x.parts_amt || 0));
const comm = x => x.commission ?? Math.max(0, Math.round((gross(x) - (x.pmo_fee || 0) - (x.parts_amt || 0) - (x.promo_tech ? x.discount || 0 : 0)) * (x.rate ?? RATE * 100) / 100));
// Tech Wallet (prepaid credits) at iba pang setting ng bayad.
let WMIN = 500, TMIN = 200, WREQ = false, PMON = false, PMT = [], OPROV = 'xendit', PMRET = '', WDAYS = 30, WCLEAN = 7, WREPAIR = 45, PMOFEE = 150, TOPUP = { gcash: { name: '', number: '' }, maya: { name: '', number: '' } };
let WAL = null, WTX = [], TOPS = [], TOPOK = [], STATS = {};
const wLow = () => !PAYER && WREQ && (WAL ? WAL.balance : 0) < WMIN;
// Technician na ang company ang nagbabayad ng commission (097_company_wallet.sql): {id, name} ng company, o null.
var PAYER = null;
async function loadPayer() { if (!USER || USER.role != 'technician' || !sb.rpc) return; const { data, error } = await sb.rpc('wallet_payer'); PAYER = error ? null : data || null }
const dstr = t => new Date(t).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
const tm = t => new Date(t).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });
const cl = x => JSON.parse(JSON.stringify(x));
const ini = n => String(n || "?").trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
const first = n => String(n || "").split(" ")[0];

if (!CFG.supabaseUrl || !CFG.supabaseAnonKey || !window.supabase) {
  A.innerHTML = `<div class="panel au"><h2>Hindi pa naka-setup ang CoolFix</h2><p class="mute">Ilagay ang Supabase URL at anon key sa <b>config.js</b>.</p></div>`;
  throw new Error("CoolFix: missing Supabase config");
}
const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);

// ---------- Static data ----------
const SVL = { 'Computer repair': 'Laptop/Computer repair', Housekeeping: 'Housekeeping/Cleaner' }, svl = x => SVL[x] || x;
const SERVICES = ["Lahat", "Aircon cleaning", "Aircon repair", "Aircon install", "Ref cleaning", "Ref repair", "Freon refill", "Washing machine", "Electrician", "Plumber", "Civil works", "TV repair", "Computer repair", "Water heater", "Cellphone repair", "CCTV", "Internet"];
const DEFCAT = [
  { k: 'Aircon cleaning', t: 'Aircon Cleaning', d: 'General cleaning / preventive maintenance', n: 'Presyo ayon sa uri at laki (HP) ng aircon.', g: [['Window Type · Non-Inverter', [['Window Non-Inverter 0.5 HP', 900], ['Window Non-Inverter 1.0 HP', 900], ['Window Non-Inverter 1.5 HP', 900], ['Window Non-Inverter 2.0 HP', 1100], ['Window Non-Inverter 2.5 HP', 1100]]], ['Window Type · Inverter', [['Window Inverter 0.5 HP', 1250], ['Window Inverter 1.0 HP', 1250], ['Window Inverter 1.5 HP', 1250], ['Window Inverter 2.0 HP', 1400], ['Window Inverter 2.5 HP', 1400]]], ['Split Type', [['Split 1.0 HP', 1300], ['Split 1.5 HP', 1600], ['Split 2.0 HP', 1800], ['Split 2.5 HP', 2000]]], ['Floor Standing at Cassette', [['Floor Standing', 3000], ['Ceiling Cassette', 3500]]]] },
  { k: 'Aircon repair', t: 'Aircon Repair', d: 'Check-up, parts, freon at compressor', n: 'Labor lang ang presyo. Hindi kasama ang parts o materials na bibilhin.', g: [['Check-up', [['Initial Check-up', 500], ['Diagnosis', 600]]], ['Electrical at parts', [['Capacitor Replacement (Non-Inverter)', 1000], ['Fan Motor Replacement (Inverter)', 5500], ['Thermostat Replacement', 1000], ['PCB Troubleshooting', 700], ['PCB Replacement', 6000], ['Electrical Wiring Repair', 700]]], ['Drainage at refrigerant', [['Drainage Repair', 1800], ['Refrigerant Leak Detection', 1500], ['Refrigerant Recharging', 3500], ['Compressor Replacement', 3500]]]] },
  { k: 'Ref cleaning', t: 'Refrigerator Cleaning', d: 'General cleaning at maintenance', n: 'Presyo ayon sa uri ng ref o freezer.', g: [['Refrigerator', [['Single Door', 600], ['Two Door', 750], ['No Frost Refrigerator', 1000], ['Side-by-Side Refrigerator', 1250], ['French Door Refrigerator', 1500]]], ['Commercial at Freezer', [['Commercial Refrigerator', 2250], ['Chest Freezer', 950], ['Upright Freezer', 1150]]]] },
  { k: 'Ref repair', t: 'Refrigerator Repair', d: 'Thermostat, fan motor, gasket, freon, compressor', n: 'Labor lang ang presyo. Hindi kasama ang parts o materials na bibilhin.', g: [['Check-up', [['Check-up / Diagnosis', 500]]], ['Electrical at parts', [['Thermostat Repair', 2000], ['Defrost Timer Replacement', 1500], ['Fan Motor Replacement', 2500], ['Relay Replacement', 750], ['Overload Protector Replacement', 750]]], ['Pinto at drainage', [['Door Gasket Replacement', 3000], ['Drainage Repair', 1000]]], ['Refrigerant system', [['Refrigerant Leak Detection', 1500], ['Refrigerant Charging', 3500], ['Compressor Replacement', 6500]]]] }];
// Iba pang serbisyo (bukod sa aircon at ref). Labor lang ang presyo; ang (kada sqm/araw/point/piraso/tangke) ay ayon sa dami.
DEFCAT.push(...[{"k": "Washing machine", "t": "Washing Machine", "d": "Linis at repair ng washing machine", "n": "Labor lang. Hindi kasama ang parts o materials na bibilhin. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Check-up / diagnosis", 500], ["General cleaning: top load", 1500], ["General cleaning: front load", 2500], ["Hindi umiikot / hindi nag-spin", 1500], ["Drain pump repair o replacement", 1500], ["Belt replacement", 900], ["Water inlet valve replacement", 1000], ["Timer / control board repair", 2000], ["Motor replacement", 2000], ["Bearing replacement (front load)", 3500], ["Leak repair", 1200], ["Installation", 1000]]]]}, {"k": "Electrician", "t": "Electrician", "d": "Outlet, ilaw, breaker, wiring", "n": "Labor lang. Hindi kasama ang parts o materials na bibilhin. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Inspection / check-up", 500], ["Outlet o switch install/palit (kada point)", 350], ["Light fixture install (kada piraso)", 500], ["Ceiling fan install", 1000], ["Troubleshooting (short circuit, nagti-trip)", 1500], ["Circuit breaker replacement", 800], ["Panel board install", 5000], ["Dedicated line para sa aircon", 3500], ["Water heater install (electrical)", 1500], ["Rewiring (kada point)", 600], ["Meralco / bagong metro, tulong sa requirements", 8000]]]]}, {"k": "Plumber", "t": "Plumber", "d": "Barado, tulo, gripo, inidoro", "n": "Labor lang. Hindi kasama ang parts o materials na bibilhin. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Inspection / check-up", 500], ["Barado na lababo o drain", 1200], ["Barado na inidoro", 1500], ["Faucet replacement", 600], ["Bidet install", 600], ["Leaking pipe repair", 1500], ["Leak detection", 3000], ["Lababo / sink install", 1500], ["Toilet (inidoro) install", 2000], ["Shower / water heater install (plumbing)", 1500], ["Water pump install", 3000], ["Septic tank siphoning (malabas) (kada tangke)", 12000]]]]}, {"k": "Civil works", "t": "Civil Works", "d": "Mason, tiles, pintura, kisame, bubong", "n": "Labor lang. Hindi kasama ang parts o materials na bibilhin. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Mason / karpintero (kada araw)", 1200], ["Helper (kada araw)", 800], ["Tile installation (kada sqm)", 450], ["Painting (kada sqm)", 150], ["Ceiling install (gypsum o hardiflex) (kada sqm)", 600], ["Wall plastering (kada sqm)", 300], ["CHB wall (kada sqm)", 500], ["Waterproofing (kada sqm)", 350], ["Roof leak repair", 5000], ["Pinto install (door + jamb)", 1500]]]]}, {"k": "TV repair", "t": "TV Technician", "d": "Repair, wall mount at setup ng TV", "n": "Labor lang. Hindi kasama ang parts o materials na bibilhin. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Check-up / diagnosis", 500], ["Walang power (power supply repair)", 2000], ["May sound pero walang picture (backlight)", 2500], ["Mainboard repair", 2500], ["T-con board repair o palit", 1800], ["Walang sound / speaker repair", 1200], ["Software / firmware update, reset", 800], ["TV wall mount installation", 1200], ["TV setup (cable, WiFi, apps)", 600], ["Pull-out / home service fee", 500]]]]}, {"k": "Computer repair", "t": "Laptop/Computer Repair", "d": "Laptop, desktop, printer at WiFi", "n": "Labor lang. Hindi kasama ang parts o materials na bibilhin. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Check-up / diagnosis", 500], ["OS reformat / reinstall + drivers", 1000], ["Virus / malware removal", 800], ["Software install", 500], ["Data backup / transfer", 800], ["Data recovery", 5000], ["RAM / SSD upgrade install", 600], ["Laptop cleaning + thermal paste", 1000], ["Desktop cleaning", 600], ["Laptop screen replacement", 1000], ["Laptop keyboard replacement", 1000], ["Charging port / DC jack repair", 1500], ["Motherboard repair (chip-level)", 4000], ["PC build / assembly", 2000], ["Printer repair / setup", 1000], ["WiFi / network setup", 2000]]]]}, {"k": "Water heater", "t": "Water Heater Technician", "d": "Install at repair ng water heater", "n": "Labor lang. Hindi kasama ang parts o materials na bibilhin. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Check-up / diagnosis", 500], ["Installation: single point", 1500], ["Installation: multi-point / storage type", 4000], ["Ayaw uminit (heating element o thermostat)", 1200], ["Nagti-trip ang breaker / may kuryenteng tumatagas", 1500], ["Leak repair", 1200], ["Descaling at cleaning", 1000], ["PCB / control board replacement", 1500], ["Lipat o reinstall", 1500]]]]}, {"k": "Cellphone repair", "t": "Cellphone Technician", "d": "Screen, battery, charging port, software", "n": "Labor lang. Hindi kasama ang parts o materials na bibilhin. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Check-up / diagnosis", 300], ["Screen / LCD replacement (Android)", 800], ["Screen replacement (iPhone)", 1500], ["Battery replacement", 800], ["Charging port repair o palit", 800], ["Back glass replacement", 1500], ["Speaker / mic repair", 700], ["Camera repair o palit", 800], ["Software reflash / reset", 800], ["FRP / Google account bypass", 800], ["Water damage cleaning", 1500], ["Board-level repair", 3000], ["Data transfer / backup", 500], ["Tempered glass install", 150]]]]}]);
// Aircon Installation (ayon sa brand at HP, dismantling, bracket at add-ons) at dagdag sa Aircon Repair.
DEFCAT.splice(2, 0, {"k": "Aircon install", "t": "Aircon Installation", "d": "Bagong kabit ayon sa brand at HP, bracket at add-ons", "n": "Kasama na ang standard installation materials at unang 10 ft ng tubo. Ang sobrang tubo (excess pipe) ay kada ft. Hiwalay ang add-ons.", "g": [["Daikin · unang 10 ft ng tubo", [["Daikin Split Wall 0.8 HP", 7500], ["Daikin Split Wall 1 HP", 7500], ["Daikin Split Wall 1.5 HP", 7500], ["Daikin Split Wall 2 HP", 8500], ["Daikin Split Wall 2.5 HP", 8500], ["Daikin Split Wall 3 HP", 9000], ["Daikin Floor Mounted 3 HP", 10500], ["Daikin Floor Mounted 3 TR", 13500], ["Daikin Floor Mounted 5 TR", 15500], ["Daikin Wall 0.8 HP excess pipe (kada ft)", 400], ["Daikin Wall 1 HP excess pipe (kada ft)", 400], ["Daikin Wall 1.5 HP excess pipe (kada ft)", 400], ["Daikin Wall 2 HP excess pipe (kada ft)", 450], ["Daikin Wall 2.5 HP excess pipe (kada ft)", 450], ["Daikin Wall 3 HP excess pipe (kada ft)", 500], ["Daikin Floor 3 HP excess pipe (kada ft)", 500], ["Daikin Floor 3 TR excess pipe (kada ft)", 500], ["Daikin Floor 5 TR excess pipe (kada ft)", 600]]], ["Mitsubishi · unang 10 ft ng tubo", [["Mitsubishi Split Wall 1 HP", 7500], ["Mitsubishi Split Wall 1.5 HP", 7500], ["Mitsubishi Split Wall 2 HP", 7500], ["Mitsubishi Split Wall 2.5 HP", 8500], ["Mitsubishi Split Wall 3 HP", 8500], ["Mitsubishi Split Wall 4 HP", 9500], ["Mitsubishi Floor Mounted 3 TR", 14000], ["Mitsubishi Floor Mounted 5 TR", 14000], ["Mitsubishi Wall 1 HP excess pipe (kada ft)", 400], ["Mitsubishi Wall 1.5 HP excess pipe (kada ft)", 400], ["Mitsubishi Wall 2 HP excess pipe (kada ft)", 450], ["Mitsubishi Wall 2.5 HP excess pipe (kada ft)", 450], ["Mitsubishi Wall 3 HP excess pipe (kada ft)", 500], ["Mitsubishi Wall 4 HP excess pipe (kada ft)", 550], ["Mitsubishi Floor 3 TR excess pipe (kada ft)", 550], ["Mitsubishi Floor 5 TR excess pipe (kada ft)", 550]]], ["Carrier / Condura · unang 10 ft ng tubo", [["Carrier / Condura Split Wall 1 HP", 8000], ["Carrier / Condura Split Wall 1.5 HP", 8500], ["Carrier / Condura Split Wall 2 HP", 8500], ["Carrier / Condura Split Wall 2.5 HP", 9000], ["Carrier / Condura Split Wall 3 HP", 9000], ["Carrier / Condura Floor Mounted 3 HP", 9000], ["Carrier / Condura Floor Mounted 3 TR", 12000], ["Carrier / Condura Floor Mounted 5 TR", 14000], ["Carrier / Condura Wall 1 HP excess pipe (kada ft)", 330], ["Carrier / Condura Wall 1.5 HP excess pipe (kada ft)", 350], ["Carrier / Condura Wall 2 HP excess pipe (kada ft)", 350], ["Carrier / Condura Wall 2.5 HP excess pipe (kada ft)", 400], ["Carrier / Condura Wall 3 HP excess pipe (kada ft)", 400], ["Carrier / Condura Floor 3 HP excess pipe (kada ft)", 400], ["Carrier / Condura Floor 3 TR excess pipe (kada ft)", 400], ["Carrier / Condura Floor 5 TR excess pipe (kada ft)", 450]]], ["TCL · unang 10 ft ng tubo", [["TCL Split Wall 0.8 HP", 7500], ["TCL Split Wall 1 HP", 7500], ["TCL Split Wall 1.5 HP", 7500], ["TCL Split Wall 2 HP", 8500], ["TCL Split Wall 2.5 HP", 8500], ["TCL Split Wall 3 HP", 9000], ["TCL Floor Mounted 3 HP", 15000], ["TCL Floor Mounted 3 TR", 15000], ["TCL Floor Mounted 5 TR", 18000], ["TCL Wall 0.8 HP excess pipe (kada ft)", 400], ["TCL Wall 1 HP excess pipe (kada ft)", 400], ["TCL Wall 1.5 HP excess pipe (kada ft)", 450], ["TCL Wall 2 HP excess pipe (kada ft)", 450], ["TCL Wall 2.5 HP excess pipe (kada ft)", 550], ["TCL Wall 3 HP excess pipe (kada ft)", 550], ["TCL Floor 3 HP excess pipe (kada ft)", 500], ["TCL Floor 3 TR excess pipe (kada ft)", 550], ["TCL Floor 5 TR excess pipe (kada ft)", 550]]], ["Samsung · unang 10 ft ng tubo", [["Samsung Split Wall 1 HP", 7500], ["Samsung Split Wall 1.5 HP", 8000], ["Samsung Split Wall 2 HP", 8500], ["Samsung Split Wall 2.5 HP", 8500], ["Samsung Split Wall 3 HP", 9000], ["Samsung Floor Mounted 3 HP", 10500], ["Samsung Floor Mounted 3 TR", 13500], ["Samsung Floor Mounted 5 TR", 15500], ["Samsung Wall 1 HP excess pipe (kada ft)", 400], ["Samsung Wall 1.5 HP excess pipe (kada ft)", 450], ["Samsung Wall 2 HP excess pipe (kada ft)", 450], ["Samsung Wall 2.5 HP excess pipe (kada ft)", 500], ["Samsung Wall 3 HP excess pipe (kada ft)", 500], ["Samsung Floor 3 HP excess pipe (kada ft)", 500], ["Samsung Floor 3 TR excess pipe (kada ft)", 500], ["Samsung Floor 5 TR excess pipe (kada ft)", 600]]], ["Hitachi · unang 10 ft ng tubo", [["Hitachi Split Wall 0.8 HP", 8000], ["Hitachi Split Wall 1 HP", 8000], ["Hitachi Split Wall 1.5 HP", 8500], ["Hitachi Split Wall 2 HP", 8500], ["Hitachi Split Wall 2.5 HP", 9000], ["Hitachi Split Wall 3 HP", 9000], ["Hitachi Floor Mounted 3 TR", 14000], ["Hitachi Floor Mounted 5 TR", 15500], ["Hitachi Wall 0.8 HP excess pipe (kada ft)", 400], ["Hitachi Wall 1 HP excess pipe (kada ft)", 400], ["Hitachi Wall 1.5 HP excess pipe (kada ft)", 400], ["Hitachi Wall 2 HP excess pipe (kada ft)", 450], ["Hitachi Wall 2.5 HP excess pipe (kada ft)", 450], ["Hitachi Wall 3 HP excess pipe (kada ft)", 500], ["Hitachi Floor 3 TR excess pipe (kada ft)", 450], ["Hitachi Floor 5 TR excess pipe (kada ft)", 500]]], ["Special bracket", [["Special bracket: L type / indoor / side / roof type", 2500], ["Special bracket: may catwalk", 4500]]], ["Add-ons (hindi kasama sa standard installation)", [["Indoor breaker", 1500], ["Outdoor breaker (NEMA3R)", 2500], ["Feeder line / supply wire at labor (kada metro)", 300], ["Electrical labor: unang 3 metro", 800], ["Electrical labor: 4 metro pataas", 1500], ["Glass cutting", 2500], ["Restoration ng ceiling (kung kailangan)", 2500], ["Ceiling layout (copper tube o electrical)", 1500], ["Chipping (kada metro)", 500], ["Coring (kada butas)", 500], ["Excess PVC drain (kada piraso)", 250], ["Cladding (kada metro)", 1500], ["Scaffolding (kada set)", 1500]]]]}, {"k": "Aircon dismantling", "m": "Aircon install", "t": "Aircon Dismantling", "d": "Pagtanggal at hauling ng aircon", "n": "Presyo ayon sa uri at laki ng aircon.", "g": [["Dismantling at hauling", [["Window Type (lahat ng HP)", 500], ["Split Type 0.8-3 HP", 2500], ["Floor Standing / Ceiling Cassette 3-5 TR", 4500], ["Hauling ng aircon (ACU) 6 ft pataas", 2000]]]]});
DEFCAT[1].g[0][1].push(...[["Check-up fee: window at wall mounted", 600], ["Check-up fee: 3 TR at ceiling cassette", 1000]]); DEFCAT[1].g.push(["Reprocess / refrigerant charging", [["Reprocess / Refrigerant Charging 0.8-2 HP", 4500], ["Reprocess / Refrigerant Charging 2.5-3 HP", 5000], ["Reprocess / Refrigerant Charging 3-5 TR (floor mounted / ceiling cassette)", 8500]]]);
// CCTV at Internet Technician (033). Labor lang, maliban sa package na may kasamang gamit.
DEFCAT.push({ k: 'CCTV', t: 'CCTV Technician', d: 'Install, repair at remote viewing ng CCTV', n: 'Labor lang, maliban sa package na may kasamang gamit. Hiwalay ang camera, cable at materyales kung hindi package. Base sa Metro Manila rates.', g: [['Mga serbisyo', [['Ocular / site inspection', 500], ['Labor-only install (kada camera)', 800], ['Concealed wiring / chipping ng concrete wall (kada camera)', 2500], ['4-camera wired system install (labor)', 3000], ['4-camera package, supply at install (DVR, 1TB, mobile view)', 15000], ['Pagdagdag o paglipat ng camera (kada camera)', 800], ['HDD install / upgrade', 500], ['Mobile app / remote viewing setup', 500], ['Repair at troubleshooting (walang video, offline sa app, sirang adapter)', 800], ['Preventive maintenance (linis ng lens, check ng recording)', 1000]]]] },
  { k: 'Internet', t: 'Internet Technician', d: 'WiFi, router, mesh, LAN cabling at network', n: 'Labor lang. Hindi kasama ang router, cable at materyales. Base sa Metro Manila rates.', g: [['Mga serbisyo', [['Home service / troubleshooting visit (mabagal o putol-putol na internet)', 300], ['Router o modem setup at configuration', 300], ['Mesh o WiFi extender setup', 500], ['UTP / LAN cabling (kada drop)', 250], ['Access point install (kada unit)', 500], ['Piso WiFi setup', 1500], ['Small office network (switch, printer sharing)', 3000]]]] });
// Housekeeping/Cleaner at Pet Grooming (119). Naka-off muna ang dalawa (121, "Soon to open"); sa Admin → Serbisyo bubuksan. Ang k na 'Housekeeping' ay hindi pinapalitan: iyon ang naka-save sa mga account at booking.
// Kasama na ang gamit at panlinis/shampoo. Base sa Metro Manila rates (Disyembre 2026).
DEFCAT.push({ k: 'Housekeeping', t: 'Housekeeping/Cleaner', off: true, d: 'Linis ng bahay at condo, sofa, kutson at carpet', n: 'Kasama na ang panlinis at gamit ng housekeeper. Presyo kada pagbisita, maliban kung may (kada oras/sqm). Base sa Metro Manila rates.', g: [
  ['General cleaning (regular na linis)', [['Housekeeper kada oras (minimum 4 oras)', 350], ['Studio o 1BR condo', 1200], ['2BR condo o apartment', 1800], ['Bahay, hanggang 3 kwarto', 2500], ['Malaking bahay, 4 kwarto pataas', 3500]]],
  ['Deep cleaning', [['Deep cleaning: studio o 1BR', 3000], ['Deep cleaning: 2BR', 4500], ['Deep cleaning: bahay, hanggang 3 kwarto', 6500], ['Move-in / move-out: studio o 1BR', 3500], ['Move-in / move-out: 2BR', 5000], ['Move-in / move-out: bahay, 3 kwarto', 7000]]],
  ['Kusina at banyo', [['Kitchen deep cleaning', 2500], ['Banyo / CR deep cleaning (kada banyo)', 1500], ['Ref at oven, linis sa loob', 1500], ['Bintana at salamin', 600]]],
  ['Sofa, kutson at carpet', [['Sofa shampoo: 2-seater', 1200], ['Sofa shampoo: 3-seater', 1500], ['Sofa shampoo: L-shape', 2200], ['Kutson / mattress: single', 1200], ['Kutson / mattress: queen o king', 1800], ['Carpet shampoo (kada sqm)', 300], ['Kurtina, linis sa lugar (kada panel)', 300]]]] },
  { k: 'Pet grooming', t: 'Pet Grooming', off: true, d: 'Home service na ligo, gupit at linis ng aso at pusa', n: 'Home service. Kasama na ang shampoo at gamit ng groomer. Ayon sa timbang ng aso ang presyo. Base sa Metro Manila rates.', g: [
  ['Full grooming · Aso (ligo, blow dry, gupit, nail trim, ear cleaning)', [['Full grooming: small dog (hanggang 5 kg)', 750], ['Full grooming: medium dog (5-10 kg)', 850], ['Full grooming: large dog (10-20 kg)', 1000], ['Full grooming: XL dog (20 kg pataas)', 1200]]],
  ['Ligo at blow dry · Aso', [['Ligo at blow dry: small dog (hanggang 5 kg)', 450], ['Ligo at blow dry: medium dog (5-10 kg)', 550], ['Ligo at blow dry: large dog (10-20 kg)', 750], ['Ligo at blow dry: XL dog (20 kg pataas)', 900]]],
  ['Pusa', [['Full grooming: pusa', 900], ['Ligo at blow dry: pusa', 650]]],
  ['Add-ons', [['Nail trim', 100], ['Ear cleaning', 100], ['Toothbrushing', 100], ['Medicated / tick at flea bath (dagdag)', 200], ['Special o breed cut (dagdag)', 250], ['Dematting: small dog', 400], ['Dematting: medium dog', 600], ['Dematting: large o XL dog', 800]]]] });
// Mechanic (120): kotse at motor. Naka-off muna ("Soon to open"); sa Admin → Serbisyo ito bubuksan. Panimulang presyo lang, i-review bago i-ON.
DEFCAT.push({ k: 'Mechanic', t: 'Mechanic', d: 'Home service na mekaniko para sa kotse at motor', n: 'Labor lang. Hindi kasama ang langis, piyesa, baterya at gulong. Kung may kailangang bilhin, magpapadala muna ng quote ang mekaniko.', off: true, g: [
  ['Kotse · Check-up at emergency', [['Kotse: check-up / diagnosis', 600], ['Kotse: OBD computer scan', 800], ['Kotse: jumpstart (ayaw umandar)', 600], ['Kotse: palit ng flat na gulong (may spare)', 500]]],
  ['Kotse · Maintenance', [['Kotse: change oil at oil filter', 600], ['Kotse: palit ng baterya', 400], ['Kotse: palit ng spark plug (4-cylinder)', 700], ['Kotse: brake cleaning at adjust (4 na gulong)', 1200], ['Kotse: tune-up (gas, 4-cylinder)', 1800]]],
  ['Kotse · Repair', [['Kotse: brake pad replacement (harap)', 900], ['Kotse: alternator replacement', 1800], ['Kotse: starter replacement', 1800], ['Kotse: radiator hose replacement', 900], ['Kotse: drive belt replacement', 900]]],
  ['Motor · Check-up at emergency', [['Motor: check-up / diagnosis', 350], ['Motor: ayaw umandar, troubleshooting', 450], ['Motor: vulcanize o palit ng interior', 350]]],
  ['Motor · Maintenance', [['Motor: change oil', 200], ['Motor: tune-up', 500], ['Motor: CVT cleaning (scooter)', 600], ['Motor: FI o carburetor cleaning', 700], ['Motor: palit ng baterya', 200]]],
  ['Motor · Repair', [['Motor: brake pad o brake shoe replacement', 300], ['Motor: chain at sprocket replacement', 500], ['Motor: clutch lining replacement', 900]]]] });
// Sign-up bilang Housekeeping, Pet Groomer o Mechanic: technician account din ito, pero iisa lang ang serbisyo at rate guide.
const PROV = { housekeeper: { s: 'Housekeeping', n: 'Housekeeping/Cleaner', w: 'Housekeeper/Cleaner', soon: true }, groomer: { s: 'Pet grooming', n: 'Pet Groomer', w: 'Pet Groomer', soon: true }, mechanic: { s: 'Mechanic', n: 'Mechanic', w: 'Mechanic', soon: true } };
// soon: sarado rin ang sign-up hangga't naka-off ang serbisyo sa Admin → Serbisyo; kusang bubukas kapag in-ON.
const provShut = k => !!PROV[k].soon && isSoon(provCat(k));
const provChips = () => Object.keys(PROV).map(k => provShut(k) ? `<button class="chip soon" type="button" disabled aria-disabled="true" title="Soon to open">${PROV[k].n} <span class="sbadge">Soon to open</span></button>` : `<button class="chip" aria-pressed="${role == 'technician' && PK == k}" data-r="technician" data-pk="${k}">${PROV[k].n}</button>`).join('');
const provOf = u => { const s = (u && (u.services || u.s)) || []; return s.length ? Object.keys(PROV).find(k => s.every(x => x == PROV[k].s)) || '' : '' };
const roleName = u => u.role == 'customer' ? 'Customer' : u.role == 'admin' ? 'Admin' : u.role == 'company' ? 'Company' : provOf(u) ? PROV[provOf(u)].w : 'Technician';
// Revision 040: iisang Check-up / Diagnosis (₱600) sa aircon at ref repair, bagong presyo ng washing machine,
// at mga serbisyong naka-off muna ("Soon to open") hangga't wala pang technician (off: true).
const SOON0 = ['Civil works', 'TV repair', 'Computer repair', 'Water heater', 'Cellphone repair', 'CCTV', 'Internet'];
{
  const C = k => DEFCAT.find(c => c.k == k) || { g: [[]] };
  C('Aircon repair').g[0][1] = [['Check-up / Diagnosis', 600], ['Check-up / Diagnosis: 3 TR at ceiling cassette', 1000]];
  C('Ref repair').g[0][1] = [['Check-up / Diagnosis', 600]];
  // Revision 041/042: bagong Re-process prices (kapalit ng lumang Reprocess / refrigerant charging).
  const AR = C('Aircon repair'); AR.g = AR.g.filter(g => g[0] != 'Reprocess / refrigerant charging').concat([
    ['Re-process · Window type (non-inverter at inverter)', [['Re-process Window 0.5 HP', 4500], ['Re-process Window 1.0 HP', 4500], ['Re-process Window 1.5 HP', 4500], ['Re-process Window 2.0 HP', 5000], ['Re-process Window 2.5 HP', 5500]]],
    ['Re-process · Split type', [['Re-process Split 1.0 HP', 5500], ['Re-process Split 1.5 HP', 5500], ['Re-process Split 2.0 HP', 6000], ['Re-process Split 2.5 HP', 6500]]],
    ['Re-process · Floor standing at cassette', [['Re-process Floor Standing', 10500], ['Re-process Ceiling Cassette', 10500]]],
    // 043: freon charging. Ang "kg" = aktwal na kilo ang ilalagay ng technician (pwedeng may decimal).
    ['Freon charging (walang warranty)', [['Freon charging 1-1.5 HP', 1500], ['Freon charging 2 HP pataas, bawat kilo', 1000, 'kg']]]]);
  C('Washing machine').g = [['Check-up', [['Check-up / diagnosis', 800]]],
    ['Cleaning', [['General cleaning: front load', 2500], ['General cleaning: top load', 4500], ['Deep cleaning: top load automatic', 2500], ['Deep cleaning: front load automatic', 3500]]],
    ['Repair at parts', [['Hindi umiikot / hindi nag-spin', 1500], ['Drain pump repair o replacement', 1500], ['Belt replacement', 900], ['Water inlet valve replacement', 1500], ['Timer / control board repair', 2000], ['Motor replacement', 2000], ['Bearing replacement (front load)', 7500], ['Leak repair', 4500], ['System reprocess (kasama na ang materials)', 5000]]],
    ['Installation at drainage', [['Installation', 1000], ['Drainage / pipeline declogging (gamit ang declogging machine)', 4000]]]];
  SOON0.forEach(k => { const c = DEFCAT.find(x => x.k == k); if (c) c.off = true });
}
const DEFOC = [{ n: 'Home Service / Dispatch Fee', k: 'fixed', p: 300, a: true }, { n: 'Additional Unit Inspection', k: 'fixed', p: 250, a: false }, { n: 'Emergency Service', k: 'pct', p: 30, a: false }, { n: 'After-hours Service', k: 'pct', p: 20, a: false }, { n: 'Out-of-town Service', k: 'custom', a: false }, { n: 'Ladder (kung wala kayo, magdadala si tech)', k: 'fixed', p: 350, a: false }];
const SVM = { "Aircon cleaning": ["Aircon cleaning"], "Aircon repair": ["Aircon repair", "Freon refill"], "Ref cleaning": ["Ref cleaning"], "Ref repair": ["Ref repair", "Freon refill"] };
const DEF = { 'Aircon cleaning': 500, 'Aircon repair': 900, 'Aircon install': 2500, 'Ref cleaning': 600, 'Ref repair': 700, 'Freon refill': 650 };
const ACTIVE = ["Bago", "Tinanggap", "Papunta na", "Dumating na"];

// ---------- State ----------
let USER = null, TECHS = [], TX = [], CONVS = [], PROFILES = [];
let CAT = cl(DEFCAT), OC = cl(DEFOC), PRICES = { ...DEF };
// Mga request ng quotation bago mag-book (quote_requests), at ang quotation na ibu-book ngayon.
let QREQ = [], QBK = null;
let mode = "login", role = "customer", err = "", sset = new Set(), PK = "";
let TAB = "find", CUR = null, VIEW = "", TRACK = null, sel = null, cat = null;
let channel = null, watchId = null, lastLoc = 0;
let ED = null, EC = 0, AF = { st: 'Lahat', q: '' };
let CT = null, FILES = {}, REQ = true, RE = false;
// Sign-up ng technician na under ng company (UNDER), at listahan ng aprubadong company (COS).
let UNDER = false, COID = '', COS = null, COLD = false;
// Booking fee (sa customer, buong napupunta sa CoolFix).
let FEE = 49;
const certified = t => t && t.cert == 'nc2' && t.ds == 'aprubado';
// Badge na "Certified and Verified Technician": may aprubadong NC II (sign-up) o kahit isang aprubadong certificate.
const verified = t => certified(t) || (t && t.cert == 'training' && t.ds == 'aprubado') || CERTS.some(c => c.tech_id == t.id && c.status == 'aprubado' && PUBK.includes(c.kind));
const CERT = `<span class="cert" title="May NC II o training certificate na sinuri at inaprubahan ng CoolFix"><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M12 2l2.6 2.2 3.4-.3.9 3.3 2.9 1.8-1.3 3.2 1.3 3.2-2.9 1.8-.9 3.3-3.4-.3L12 22l-2.6-2.2-3.4.3-.9-3.3-2.9-1.8L3.5 12 2.2 8.8l2.9-1.8.9-3.3 3.4.3z" fill="currentColor"/><path d="M8 12.5l2.6 2.5L16 9.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>Certified and Verified Technician</span>`;
const total = b => gross(b) + (b.booking_fee || 0) - (b.discount || 0) + (b.cancel_due || 0) + taxOf(b);
// #11 (068): wala nang dagdag na tax kapag humingi ng Service Receipt. Ang lumang natapos na booking na may tax_amt
// ay ipinapakita pa rin ayon sa nakatala sa server, para tama ang lumang resibo.
let CXFEE = 100;
const taxOf = b => !b || !b.want_receipt ? 0 : b.st == 'Natapos' || b.status == 'Natapos' ? (b.tax_amt || 0) : 0;
// Halaga ng quote na may sign: positibo = dagdag na singil, negatibo = bawas o tawad mula sa technician.
const qsg = a => (a < 0 ? '− ' : '+ ') + fmt(Math.abs(a || 0));

// ---------- Technician documents: Valid ID + NC II o training certificate (dating opsyon: DTI Permit + BIR COR) ----------
const DOCS = { vid: 'Valid ID', nc2: 'NC II Certificate', tr: 'Training Certificate', dti: 'DTI Business Permit', bir: 'BIR COR (Form 2303)' };
const docKeys = ct => ['vid', ...(ct == 'nc2' ? ['nc2'] : ct == 'training' ? ['tr'] : ct == 'dti_bir' ? ['dti', 'bir'] : [])];
const HINT = { vid: 'Government ID na may litrato: PhilSys/National ID, UMID, Driver’s License, Passport, PRC ID, Postal ID o Voter’s ID.' };
// Naka-upload na ba ang dokumentong ito (para hindi na kailangang ulitin)?
const have = k => USER && USER.role == 'technician' && USER.docs && USER.docs[k] && (k == 'vid' || USER.cert_type == CT);
const ctName = ct => ct == 'nc2' ? 'NC II Certificate' : ct == 'training' ? 'Training Certificate' : ct == 'dti_bir' ? 'DTI Permit + BIR COR' : 'Valid ID';
// Sign-up ng technician (#3, #12): uri at numero ng valid ID, NC II number, at fingerprint (SHA-256) ng mga file.
const IDT = ['PhilSys / National ID', 'UMID', 'Driver’s License', 'Passport', 'PRC ID', 'Postal ID', 'Voter’s ID', 'SSS ID', 'PhilHealth ID', 'TIN ID', 'Senior Citizen ID', 'Iba pang government ID'];
let SUF = { it: '', in: '', cn: '', ha: '', ad: '', pin: null }, FBPAGE = '', SUPMAIL = '', FBTRY = false;
const nnm = x => String(x || '').toLowerCase().replace(/[^a-zñ]+/g, ' ').trim();
// Pangalang halatang hindi totoo (kapareho ng cf_name_bad sa server).
const nameBad = n => { const s = String(n || '').trim(), w = nnm(s).split(' ').filter(Boolean); return !/^[A-Za-zÑñÀ-ÿ][A-Za-zÑñÀ-ÿ.'\- ]+$/.test(s) || w.length < 2 || w.some(x => x.length < 2 && x != 'm' && x != 'n') || /(^| )(test|testing|asdf|qwerty|sample|admin|coolfix|fake|dummy|user|none|na|xxx+)( |$)/.test(nnm(s)) || /([a-z])\1\1/.test(nnm(s)) };
const nid = x => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// #16: address ng technician sa sign-up (kapareho ng cf_haddr_bad sa 068).
const haBad = x => { const s = String(x || '').replace(/\s+/g, ' ').trim(); return s.length < 10 || !/[A-Za-zÑñ]{3}/.test(s) || s.split(/[ ,]+/).filter(Boolean).length < 3 };
const sha256 = async f => { try { const h = await crypto.subtle.digest('SHA-256', await f.arrayBuffer()); return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('') } catch (e) { return '' } };
const fbLink = () => FBPAGE ? `<a href="${esc(FBPAGE)}" target="_blank" rel="noopener">Facebook page ng CoolFix</a>` : 'Facebook page ng CoolFix';
// Email ng customer service at Facebook page: galing sa settings (support_email, support_fb), napapalitan ng admin.
const mailLink = () => SUPMAIL ? `<a href="mailto:${esc(SUPMAIL)}">${esc(SUPMAIL)}</a>` : 'ang email ng CoolFix customer service';
const contactH = () => `mag-email sa ${SUPMAIL ? mailLink() : 'CoolFix customer service'} o mag-message sa ${fbLink()}`;
const BLK = k => `${k == 'banned' ? 'Naka-ban' : k == 'paused' ? 'Naka-pause' : 'Hindi pa pwede'} ang technician account na ito, kaya hindi ka makakagawa ng bagong account. Para sa reactivation ng account mo, ${contactH()}.`;
const loadFbPage = async () => { try { const { data } = await sb.from('settings').select('key,value'); (data || []).forEach(r => { if (typeof r.value == 'string') { if (r.key == 'support_fb') FBPAGE = r.value; else if (r.key == 'support_email') SUPMAIL = r.value } else if (!USER && r.key == 'catalog' && Array.isArray(r.value) && r.value.length) CATM = r.value }) } catch (e) { } };
const DST = { kulang: ['Kulang pa', 'no'], sinusuri: ['Sinusuri', 'wt'], aprubado: ['Aprubado', 'ok'], tinanggihan: ['Tinanggihan', 'no'] };
const dpill = s => { const d = DST[s] || DST.kulang; return `<span class='pill ${d[1]}'>${d[0]}</span>` };
// Sign-up: ang Valid ID ay nasa tabi ng "Uri ng valid ID" (pumalit sa ID number), kaya hindi na inuulit sa ibaba.
function vidField() { return `<div id="vz">${docFl('vid')}</div>` }
function bindFk(el) { el.querySelectorAll('[data-fk]').forEach(i => i.onchange = () => { const f = i.files[0], s = i.nextElementSibling; if (f) FILES[i.dataset.fk] = f; s.className = f ? 'okt' : 'mute'; s.textContent = f ? '✓ ' + f.name : 'Litrato (JPG/PNG) o PDF, hanggang 5 MB' }) }
const docFl = k => `<label class="fl">${k == 'vid' && mode == 'signup' ? 'Litrato ng valid ID' : DOCS[k]} <b>(kailangan)</b>${HINT[k] ? `<small class="mute">${HINT[k]}</small>` : ''}<input type="file" id="fd_${k}" data-fk="${k}" accept="image/jpeg,image/png,application/pdf"><small class="${FILES[k] || have(k) ? 'okt' : 'mute'}">${FILES[k] ? '✓ ' + esc(FILES[k].name) : have(k) ? '✓ Naka-upload na. Pumili lang ng bago kung papalitan.' : 'Litrato (JPG/PNG) o PDF, hanggang 5 MB'}</small></label>`;
function mountDocs(el, noVid) {
  if (CT == 'dti_bir') CT = null; // Hindi na hinihingi ang DTI Permit + BIR COR. Valid ID lang ang kailangan.
  const fl = docFl;
  el.innerHTML = `${noVid ? '' : `<p class="mute" style="margin:14px 0 0">Mga requirement ng technician</p>${fl('vid')}`}<p class="mute" style="margin:12px 0 6px">May NC II o training certificate ka ba? <b>(hindi kailangan)</b><small style="display:block">Kapag naaprubahan, magkakaroon ka ng badge na Certified and Verified Technician.</small></p><div class="chips"><button class="chip" type="button" data-ct="nc2" aria-pressed="${CT == 'nc2'}">May NC II ako</button><button class="chip" type="button" data-ct="training" aria-pressed="${CT == 'training'}">Training certificate</button><button class="chip" type="button" data-ct="" aria-pressed="${!CT}">Wala</button></div>
  ${docKeys(CT).slice(1).map(fl).join('')}${CT == 'nc2' && !(USER && USER.cert_no) ? `<label>NC II certificate number (nasa certificate, kung meron)<input id="f_cno" maxlength="40" autocomplete="off" value="${esc(SUF.cn)}" placeholder="hal. 21130302001234"></label>` : ''}`;
  if (el.querySelector('#f_cno')) el.querySelector('#f_cno').oninput = e => { SUF.cn = e.target.value };
  el.querySelectorAll('[data-ct]').forEach(b => b.onclick = () => { CT = b.dataset.ct || null; mountDocs(el, noVid) });
  bindFk(el);
}
function docErr() {
  if (!FILES.vid && !have('vid')) return "I-upload ang Valid ID mo.";
  for (const k of docKeys(CT)) {
    const f = FILES[k];
    if (!f && have(k)) continue;
    if (!f) return `I-upload ang ${DOCS[k]}.`;
    if (!/^(image\/(jpeg|png)|application\/pdf)$/.test(f.type)) return `JPG, PNG o PDF lang ang pwede para sa ${DOCS[k]}.`;
    if (f.size > 5 * 1024 * 1024) return `Masyadong malaki ang ${DOCS[k]}. Hanggang 5 MB lang.`;
  }
  return "";
}
async function uploadDocs(ct, files) {
  const docs = {}, old = USER.docs || {};
  for (const k of docKeys(ct)) {
    const f = files[k];
    if (!f) { if (old[k] && (k == 'vid' || USER.cert_type == ct)) docs[k] = old[k]; continue }
    // Litrato: pinapaliit muna (1600 px, JPG) para mas mabilis at mas mura i-download ng admin. PDF: as is.
    let blob = f, type = f.type, ext = ((f.name || '').split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
    if (/^image\//.test(f.type || '')) { try { blob = await shrink(f, 1600, false); type = 'image/jpeg'; ext = 'jpg' } catch (e) { blob = f; type = f.type } }
    const path = `${USER.id}/${k}-${Date.now()}.${ext}`;
    const { error } = await sb.storage.from('tech-docs').upload(path, blob, { upsert: true, contentType: type, cacheControl: '31536000' });
    if (error) return 'Hindi na-upload ang ' + DOCS[k] + ': ' + error.message;
    docs[k] = { path, name: f.name || k, type, at: new Date().toISOString(), sha: await sha256(f) };
  }
  const { data, error } = await sb.from('profiles').update({ cert_type: ct, docs, doc_status: 'sinusuri' }).eq('id', USER.id).select(PUB).single();
  if (error) return 'Hindi na-save ang dokumento: ' + error.message;
  USER = { ...USER, cert_type: ct, docs, ...data }; return '';
}
// Habang hinihintay ang email confirmation, itinatabi ang mga file sa device (IndexedDB) at ina-upload sa unang log in.
const idb = (mode, fn) => new Promise(res => { try { const r = indexedDB.open('coolfix', 1); r.onupgradeneeded = () => r.result.createObjectStore('docs'); r.onsuccess = () => { const tx = r.result.transaction('docs', mode), q = fn(tx.objectStore('docs')); tx.oncomplete = () => res(q.result); tx.onerror = () => res(null) }; r.onerror = () => res(null) } catch (e) { res(null) } });
const stashDocs = (email, v) => idb('readwrite', s => s.put(v, email));
const takeDocs = email => idb('readonly', s => s.get(email));
const dropDocs = email => idb('readwrite', s => s.delete(email));

// ---------- Location helpers ----------
let C = { lat: 14.676, lng: 121.0437 }, CK = false; // CK: totoong lokasyon na ng customer (GPS o pinili sa mapa)
const KM = .09;
const hv = (a, b) => { const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lng - a.lng) * r, h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)) };
const ll = (x, y) => ({ lat: C.lat + (50 - y) * 0.000808, lng: C.lng + (x - 50) * 0.000836 });
const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) };
function place(t) {
  if (t.lat != null && t.lng != null) {
    t.x = Math.min(95, Math.max(5, 50 + (t.lng - C.lng) / 0.000836));
    t.y = Math.min(95, Math.max(5, 50 - (t.lat - C.lat) / 0.000808));
  } else { const h = hash(t.id); t.x = 15 + h % 70; t.y = 15 + (h >> 8) % 70; if (Math.abs(t.x - 50) < 6 && Math.abs(t.y - 50) < 6) t.x += 12 }
  return t;
}
const tpos = t => t.lat != null ? { lat: t.lat, lng: t.lng } : ll(t.x, t.y);
const dist = t => t.lat != null ? hv(C, { lat: t.lat, lng: t.lng }) : Math.hypot(t.x - 50, t.y - 50) * KM;
const eta = t => Math.max(4, Math.round(dist(t) * 5 + 3));
// May sariling taning (12 s): sa ilang cellphone/WebView, hindi sumasagot ang GPS kapag nakabinbin o naisara ang tanong sa permiso,
// kaya dati ay naiipit ang Online button sa "Kinukuha ang lokasyon mo…".
const getLoc = () => new Promise(r => { if (!navigator.geolocation) return r(null); const t = setTimeout(() => r(null), 12000), done = v => { clearTimeout(t); r(v) }; try { navigator.geolocation.getCurrentPosition(p => done({ lat: p.coords.latitude, lng: p.coords.longitude }), () => done(null), { enableHighAccuracy: true, timeout: 8000 }) } catch (e) { done(null) } });

// ---------- Data loading ----------
const toTech = p => place({ id: p.id, n: p.name, s: p.services || [], online: p.online, lat: p.lat, lng: p.lng, addr: p.addr, cert: p.cert_type, ds: p.doc_status, av: p.avatar || null, bio: p.bio || "", yx: p.years_exp ?? null, br: p.brands || [], gl: p.gallery || [], avl: p.avail || null, rad: p.radius_km || null });
// ---------- Komunidad at social media ng technician ----------
let GC_LINK = "https://m.me/j/6zfKIc_s_N1CLkz1/?send_source=gc:copy_invite_link_c", COMM_LINK = "";
const SOC = {
  fb: { n: 'Facebook', ph: 'facebook.com/pangalan mo', c: '#1877F2', i: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v7h4v-7h3l1-4h-4V8z" fill="currentColor"/>',
    norm: v => { v = v.trim().replace(/^@/, ''); if (!v) return ''; if (/^(https?:\/\/)?((www|m|web)\.)?(facebook|fb)\.com\/[\w.?=&/-]+$/i.test(v)) return 'https://' + v.replace(/^https?:\/\//i, '').replace(/^(www|m|web)\./i, ''); if (/^[\w.]{3,60}$/.test(v)) return 'https://facebook.com/' + v; return null } },
  wa: { n: 'WhatsApp', ph: '09XX XXX XXXX', c: '#25D366', i: '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zm4.6 12.6c-.2.6-1.2 1.1-1.7 1.2-.4 0-1 .1-3.2-.8-2.7-1.1-4.4-3.9-4.5-4.1-.1-.2-1.1-1.4-1.1-2.7s.7-1.9.9-2.2c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.3 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.6 2.1 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.8.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3z" fill="currentColor"/>',
    norm: v => { v = v.trim(); if (!v) return ''; const m = v.match(/wa\.me\/(\d{10,15})/); let d = m ? m[1] : v.replace(/[^\d]/g, ''); if (/^09\d{9}$/.test(d)) d = '63' + d.slice(1); if (/^9\d{9}$/.test(d)) d = '63' + d; return /^\d{10,15}$/.test(d) ? 'https://wa.me/' + d : null } },
  vb: { n: 'Viber', ph: '09XX XXX XXXX', c: '#7360F2', i: '<path d="M12 2.5c-5.3 0-8.8 2.9-8.8 8 0 2.9 1.2 5 3.3 6.3v3.9l3.2-2.4c.7.1 1.5.2 2.3.2 5.3 0 8.8-3 8.8-8S17.3 2.5 12 2.5zm3.9 11.3c-.3.6-1.1 1-1.7.9-2.6-.4-5.4-3.1-5.9-5.8-.1-.6.3-1.4.9-1.6l.9.1.8 1.8-.6.8c.4 1 1.3 1.9 2.3 2.3l.8-.6 1.8.8.1.9z" fill="currentColor"/>',
    norm: v => { v = v.trim(); if (!v) return ''; const m = v.match(/number=(?:%2B|\+)?(\d{10,15})/); let d = m ? m[1] : v.replace(/[^\d]/g, ''); if (/^09\d{9}$/.test(d)) d = '63' + d.slice(1); if (/^9\d{9}$/.test(d)) d = '63' + d; return /^\d{10,15}$/.test(d) ? 'viber://chat?number=%2B' + d : null } },
  tg: { n: 'Telegram', ph: '@username', c: '#229ED9', i: '<path d="M21.5 4.3 2.9 11.5c-1.3.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.4l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.5c.3-1.3-.5-1.9-1.3-1.2zM8.6 14l9.6-6c.5-.3.9-.1.5.2l-8 7.2-.3 3.4-1.8-4.8z" fill="currentColor"/>',
    norm: v => { v = v.trim(); if (!v) return ''; const m = v.match(/^(?:https?:\/\/)?(?:t|telegram)\.me\/([A-Za-z0-9_]{5,32})\/?$/) || v.match(/^@?([A-Za-z0-9_]{5,32})$/); return m ? 'https://t.me/' + m[1] : null } }
};
// Company lang: TikTok at Instagram (093_company_profile.sql). Pagkakasunod sa company profile: COSOC.
const SOC2 = {
  tt: { n: 'TikTok', ph: '@username', c: '#000000', i: '<path d="M16.6 3h-3.2v12.2a2.8 2.8 0 1 1-2.8-2.8c.3 0 .6 0 .9.1V9.2a6 6 0 1 0 5.1 6V9.1a7 7 0 0 0 4.2 1.4V7.3a4.2 4.2 0 0 1-4.2-4.3z" fill="currentColor"/>',
    norm: v => { v = v.trim(); if (!v) return ''; const m = v.match(/^(?:https?:\/\/)?(?:www\.|m\.)?tiktok\.com\/@([\w.]{2,24})\/?(?:\?.*)?$/i) || v.match(/^@?([\w.]{2,24})$/); return m ? 'https://www.tiktok.com/@' + m[1] : null } },
  ig: { n: 'Instagram', ph: '@username', c: '#E1306C', i: '<rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.2" cy="6.8" r="1.2" fill="currentColor"/>',
    norm: v => { v = v.trim(); if (!v) return ''; const m = v.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([\w.]{1,30})\/?(?:\?.*)?$/i) || v.match(/^@?([\w.]{1,30})$/); return m ? 'https://instagram.com/' + m[1] : null } }
};
const COSOC = ['fb', 'tt', 'ig', 'vb', 'wa', 'tg'], socD = k => SOC[k] || SOC2[k];
const socIcon = (k, px = 18) => `<svg viewBox="0 0 24 24" width="${px}" height="${px}" aria-hidden="true">${socD(k).i}</svg>`;
const socShow = (k, u) => k == 'vb' ? '+' + (u.split('%2B')[1] || '') : k == 'wa' ? '+' + u.split('/').pop() : k == 'tg' || k == 'ig' ? '@' + u.split('/').pop() : k == 'tt' ? u.split('/').pop() : u.replace(/^https:\/\//, '');
let SED = false;
function commBox(u) {
  const so = u.socials || {}, has = Object.keys(SOC).some(k => so[k]);
  const gc = GC_LINK ? `<a class="btn gcb" href="${esc(GC_LINK)}" target="_blank" rel="noopener">${socIcon('fb', 20)} Sumali sa group chat sa Facebook</a>` : '';
  const cm = COMM_LINK ? `<a class="btn alt gcb" href="${esc(COMM_LINK)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="9" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="9" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M15 14.3c3.3-.6 6.5 1.4 6.5 5.7" fill="none" stroke="currentColor" stroke-width="2"/></svg> Sumali sa CoolFix community</a>` : '';
  const form = `<div class="socf">${Object.keys(SOC).map(k => `<label class="socr"><span class="soci" style="background:${SOC[k].c}">${socIcon(k)}</span><span class="socl">${SOC[k].n}<input id="so-${k}" value="${esc(so[k] ? socShow(k, so[k]) : '')}" placeholder="${SOC[k].ph}" autocomplete="off" inputmode="${k == 'wa' ? 'tel' : 'text'}"></span></label>`).join('')}<p class="err" id="soe" role="alert"></p><button class="btn" id="sos">I-save ang social media</button>${has ? `<button class="btn alt" id="sox">Huwag na</button>` : ''}</div>`;
  const view = `<div class="socv">${Object.keys(SOC).filter(k => so[k]).map(k => `<a class="socb" href="${esc(so[k])}" target="_blank" rel="noopener" style="--sc:${SOC[k].c}"><span class="soci" style="background:${SOC[k].c}">${socIcon(k)}</span><span><b>${SOC[k].n}</b><small>${esc(socShow(k, so[k]))}</small></span></a>`).join('')}</div><button class="chip" id="soed">Baguhin</button>`;
  return `<div class="jb comm"><b>Komunidad ng CoolFix technicians</b><p class="mute" style="margin:2px 0 8px;font-size:14px">Sumali para sa mga anunsyo, tips at tulong mula sa kapwa technician at sa CoolFix team.</p>${gc}${cm}
  <h3 style="margin:16px 0 2px;font-size:16px">Social media mo</h3><p class="mute" style="margin:0 0 6px;font-size:13px">Facebook, Viber, WhatsApp at Telegram mo, para makontak ka ng CoolFix team. Admin lang ang nakakakita nito, hindi ang mga customer.</p>${has && !SED ? view : form}</div>`;
}
function bindComm() {
  if ($("soed")) $("soed").onclick = () => { SED = true; techDash(); const i = $("so-fb"); if (i) i.focus() };
  if ($("sox")) $("sox").onclick = () => { SED = false; techDash() };
  if ($("sos")) $("sos").onclick = async () => {
    const out = {}, bad = [];
    Object.keys(SOC).forEach(k => { const v = SOC[k].norm($("so-" + k).value); if (v === null) bad.push(SOC[k].n); else if (v) out[k] = v });
    if (bad.length) { $("soe").textContent = `Pakitingnan ang ${bad.join(' at ')}. ${bad.includes('WhatsApp') || bad.includes('Viber') ? 'Number na 09XXXXXXXXX ang WhatsApp at Viber. ' : ''}${bad.includes('Telegram') ? 'Ang Telegram ay @username (5 o higit pang letra). ' : ''}${bad.includes('Facebook') ? 'Ang Facebook ay link ng profile mo o username.' : ''}`.trim(); return }
    busy("sos", true);
    const { error } = await sb.from("profiles").update({ socials: out }).eq("id", USER.id).select(PUB).single();
    busy("sos", false);
    if (error) { $("soe").textContent = "Hindi na-save: " + error.message; return }
    USER = { ...USER, socials: out }; SED = false; techDash();
  };
}
// ---------- Mga review ng technician ----------
const RVC = {};
const starRow = n => `<span class="star" aria-label="${n} sa 5 star">${'★'.repeat(n)}<span class="st0">${'★'.repeat(5 - n)}</span></span>`;
async function reviewsInto(el, id, nm) {
  if (!el || !sb.rpc) return;
  let L = RVC[id] && Date.now() - RVC[id].at < 60e3 ? RVC[id].L : null;
  if (!L) { const { data, error } = await sb.rpc('tech_reviews', { t: id, n: 20 }); if (error) return; L = data || []; RVC[id] = { L, at: Date.now() } }
  if (!el.isConnected) return;
  const s = STATS[id], avg = L.length ? L.reduce((n, x) => n + x.rating, 0) / L.length : 0, dist = [5, 4, 3, 2, 1].map(k => [k, L.filter(x => x.rating == k).length]);
  el.innerHTML = `<div class="rvw"><h3>${nm ? 'Mga review kay ' + esc(nm) : 'Mga review mo'}</h3>${L.length ? `<div class="rvs"><div class="rva"><b>${(s && s.rating ? Number(s.rating) : avg).toFixed(1)}</b>${starRow(Math.round(s && s.rating ? Number(s.rating) : avg))}<small>${s && s.reviews || L.length} rating</small></div><div class="rvd">${dist.map(([k, c]) => `<div><span>${k}★</span><i><em style="width:${L.length ? c / L.length * 100 : 0}%"></em></i><small>${c}</small></div>`).join('')}</div></div>
  ${L.filter(x => x.review).slice(0, 8).map(x => `<div class="rvi">${starRow(x.rating)} <b>${esc(x.who || 'Customer')}</b><small> · ${x.rated_at ? dabs(x.rated_at) : ''}</small><p>${uTxt(x.review)}</p></div>`).join('') || '<p class="mute" style="font-size:14px">Wala pang nakasulat na komento.</p>'}` : `<p class="mute" style="font-size:14px">${nm ? 'Wala pang review si ' + esc(nm) + '. Ikaw ang mauna pagkatapos ng trabaho.' : 'Wala ka pang review. Lalabas dito ang rating ng mga customer pagkatapos ng trabaho.'}</p>`}</div>`;
}
// ---------- Profile picture at public profile ng technician ----------
// Nasa public na bucket na 'avatars' ang litrato (<user id>/<file>.jpg). Sariling folder lang ang pwedeng i-upload (015_profile_pics.sql).
const AVB = 'avatars', AVS = {};
const avId = id => AVS[id] || (TECHS.find(x => x.id == id) || {}).av || null;
const purl = p => p ? sb.storage.from(AVB).getPublicUrl(p).data.publicUrl : '';
const avH = (name, path, cls = '') => path ? `<img class="av ${cls}" src="${esc(purl(path))}" alt="" loading="lazy">` : `<div class="av ${cls}">${esc(ini(name))}</div>`;
// Litrato ng kausap/ka-booking (technician: lahat; customer: ng technician na may booking o chat sa kanya).
async function loadAvs() {
  if (!USER || !sb.rpc) return;
  const ids = [...new Set([...TX.map(b => b.customer_id), ...TX.map(b => b.tech_id), ...CONVS.map(c => c.customer_id), ...CONVS.map(c => c.tech_id)].filter(x => x && x != USER.id))];
  if (!ids.length) return;
  const { data } = await sb.rpc('avatars_of', { ids }); (data || []).forEach(r => { AVS[r.id] = r.avatar });
}
// Pinapaliit muna sa phone bago i-upload: parisukat na 512 px para sa profile pic, 1280 px para sa litrato ng trabaho.
async function shrink(f, max, square) {
  const u = URL.createObjectURL(f);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Hindi mabasa ang litrato. Subukan ang JPG o PNG.')); i.src = u });
    let w = im.naturalWidth, h = im.naturalHeight, sx = 0, sy = 0, sw = w, sh = h;
    if (square) { const m = Math.min(w, h); sx = (w - m) / 2; sy = (h - m) / 2; sw = sh = w = h = m }
    const k = Math.min(1, max / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    const c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(im, sx, sy, sw, sh, 0, 0, cw, ch);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); if (!b) throw new Error('Hindi ma-proseso ang litrato.'); return b;
  } finally { URL.revokeObjectURL(u) }
}
async function upPic(f, max, square) {
  if (!f || (f.type && !/^image\//.test(f.type))) return { e: 'Litrato lang ang pwede (JPG o PNG).' };
  if (f.size > 25e6) return { e: 'Masyadong malaki ang file (max 25 MB).' };
  let b; try { b = await shrink(f, max, square) } catch (e) { return { e: e.message } }
  const path = `${USER.id}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`;
  const { error } = await sb.storage.from(AVB).upload(path, b, { contentType: 'image/jpeg', cacheControl: '31536000' });
  return error ? { e: 'Hindi na-upload: ' + error.message } : { path };
}
const rmPics = ps => { ps = ps.filter(Boolean); if (ps.length && sb.storage.from(AVB).remove) sb.storage.from(AVB).remove(ps).then(() => {}, () => {}) };
async function saveProf(upd) { const { data, error } = await sb.from('profiles').update(upd).eq('id', USER.id).select(PUB).single(); if (error) return error.message; USER = { ...USER, ...data }; return '' }
// Profile pic: litrato + Palitan/Alisin. after() = i-render ulit ang screen.
function picBox() {
  const u = USER;
  return `<div class="pbox"><label class="pav" title="Palitan ang profile pic">${avH(u.name, u.avatar, 'xl')}<span class="pcam" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M4 7h3l2-3h6l2 3h3v13H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/></svg></span><input type="file" id="pvf" accept="image/*" hidden></label>
  <div style="min-width:0"><h2 style="margin:0">${esc(u.name)}</h2><span class="mute">${roleName(u)}${u.google ? ' · Google' : ''}</span>${u.avatar ? '' : `<small class="mute" style="display:block">${u.role == 'technician' ? 'Maglagay ng malinaw na litrato ng mukha mo para mas makilala ka ng customer.' : 'Maglagay ng litrato para makilala ka ng technician pagdating niya.'}</small>`}<div class="pact"><label class="chip" for="pvf">${u.avatar ? 'Palitan' : 'Maglagay ng litrato'}</label>${u.avatar ? `<button class="chip" id="pvx" type="button">Alisin</button>` : ''}</div><p class="err" id="pve" role="alert"></p></div></div>`;
}
function bindPic(after) {
  const f = $('pvf'); if (!f) return;
  f.onchange = async () => {
    const x = f.files[0]; if (!x) return; $('pve').textContent = ''; $('pve').insertAdjacentHTML('afterbegin', '<span class="mute">Ina-upload…</span>');
    const r = await upPic(x, 512, true); if (r.e) { $('pve').textContent = r.e; return }
    const old = USER.avatar, e = await saveProf({ avatar: r.path }); if (e) { rmPics([r.path]); $('pve').textContent = 'Hindi na-save: ' + e; return }
    rmPics([old]); after();
  };
  if ($('pvx')) $('pvx').onclick = async () => { const old = USER.avatar, e = await saveProf({ avatar: null }); if (e) { $('pve').textContent = 'Hindi natanggal: ' + e; return } rmPics([old]); after() };
}
// Public profile ng technician na nakikita ng customer (t = galing sa toTech)
const BRANDS = ['Carrier', 'Koppel', 'Panasonic', 'LG', 'Samsung', 'Daikin', 'Kolin', 'Condura', 'Aux', 'TCL', 'Midea', 'Hitachi', 'Sharp', 'Fujidenzo', 'Haier', 'Whirlpool'];
const yrs = n => n == 0 ? 'Bago pa lang' : n + ' taon ng karanasan';
function techAbout(t, me) {
  const facts = [t.yx != null ? yrs(t.yx) : '', t.addr ? 'Sakop: ' + t.addr : ''].filter(Boolean);
  const ch = certsH(t.id), any = t.bio || facts.length || t.br.length || t.gl.length || ch;
  if (!any) return me ? `<p class="mute" style="font-size:14px">Wala pang nakalagay. Punan ang profile mo sa ibaba.</p>` : '';
  return `<div class="tab2">${facts.length ? `<p class="tfacts">${facts.map(x => `<span>${esc(x)}</span>`).join('')}</p>` : ''}${t.bio ? `<p class="tbio">${esc(t.bio)}</p>` : ''}${ch}${t.br.length ? `<p class="gh">Brand na kabisado</p><div class="chips">${t.br.map(b => `<span class="chip st">${esc(b)}</span>`).join('')}</div>` : ''}${t.gl.length ? `<p class="gh">Mga natapos na trabaho</p><div class="tgal">${t.gl.map(g => `<a href="${esc(purl(g))}" target="_blank" rel="noopener"><img src="${esc(purl(g))}" alt="Litrato ng trabaho ni ${esc(first(t.n))}" loading="lazy"></a>`).join('')}</div>` : ''}</div>`;
}
// ---------- Certificate ng technician na nakikita ng customer (023_tech_certs.sql) ----------
// Nasa pribadong bucket na 'tech-certs'. Ang aprubado ng admin lang ang nakikita ng customer, gamit ang pansamantalang link.
const CRB = 'tech-certs', CKIND = { nc2: 'NC II', training: 'Training certificate', brgy: 'Barangay Clearance', nbi: 'NBI Clearance', coe: 'Certificate of Employment (COE)' }, CSURL = {};
// Ipinapakita sa customer (kapag aprubado). Ang Brgy Clearance, NBI at COE ay pribado: technician at admin lang.
const PUBK = ['nc2', 'training'], XDOC = { brgy: ['Barangay Clearance', 'Mula sa barangay kung saan ka nakatira.'], nbi: ['NBI Clearance (pinakabago)', 'Ang pinakabago mong NBI Clearance na hindi pa expired.'], coe: ['COE (kung meron)', 'Certificate of Employment mula sa dati o kasalukuyang pinagtatrabahuhan.'] };
let CERTS = [], CERT_AT = 0;
async function loadCerts() { const { data } = await sb.from('tech_certs').select('*').order('created_at'); CERTS = data || []; CERT_AT = Date.now() }
const certsOf = (id, all) => CERTS.filter(c => c.tech_id == id && PUBK.includes(c.kind) && (all || c.status == 'aprubado'));
const xdocOf = (id, k) => CERTS.filter(c => c.tech_id == id && c.kind == k).slice(-1)[0] || null;
const cmeta = c => [CKIND[c.kind], c.issuer, c.issued_year].filter(x => x && x != c.title).map(x => esc(String(x))).join(' · ');
const VCHK = `<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// Tile ng certificate (litrato o PDF). Pinupunan ng fillCerts() ang link at thumbnail.
const certTile = (c, x = '') => `<div class="tcrt"><a class="tci" data-cp="${esc(c.path)}" data-cm="${esc(c.mime)}" target="_blank" rel="noopener" aria-label="Buksan ang ${esc(c.title)}"><span class="mute">Naglo-load…</span></a><span class="tct"><b>${esc(c.title)}</b><small>${cmeta(c)}</small>${c.status == 'aprubado' ? `<span class="vbd">${VCHK}Verified ng CoolFix</span>` : ''}${x}</span></div>`;
function certsH(id) {
  const L = certsOf(id); if (!L.length) return '';
  setTimeout(fillCerts, 0);
  return `<p class="gh">Mga certificate</p><div class="tcrts">${L.map(c => certTile(c)).join('')}</div><p class="mute" style="font-size:12px;margin:2px 0 0">Sinuri ng CoolFix ang mga certificate na ito bago ipakita.</p>`;
}
async function fillCerts() {
  for (const el of [...document.querySelectorAll('[data-cp]:not([href])')]) {
    const p = el.dataset.cp; let u = CSURL[p];
    if (!u || u.t < Date.now() - 3e6) { const { data } = await sb.storage.from(CRB).createSignedUrl(p, 3600); u = CSURL[p] = { url: data && data.signedUrl, t: Date.now() } }
    if (!el.isConnected) continue; const i = el;
    if (!u.url) { i.innerHTML = `<span class="err">Hindi mabuksan</span>`; continue }
    el.href = u.url; i.innerHTML = /^image\//.test(el.dataset.cm) ? `<img src="${esc(u.url)}" alt="" loading="lazy">` : `<span class="pdf">PDF</span>`;
  }
}
const certPill = c => c.status == 'aprubado' ? `<span class="pill ok">${PUBK.includes(c.kind) ? 'Verified' : 'Natanggap'}</span>` : c.status == 'tinanggihan' ? `<span class="pill no">Tinanggihan</span>` : `<span class="pill wt">Sinusuri</span>`;
let CFM = { kind: 'nc2', t: '', i: '', y: '' }, CFILE = null;
// Sa Tech dashboard: listahan ng certificate, pagdagdag, at shortcut para gamitin ang NC II na na-upload sa sign-up.
function certBox() {
  const u = USER, L = certsOf(u.id, true), sk = u.cert_type == 'nc2' ? 'nc2' : u.cert_type == 'training' ? 'tr' : '', sig = sk && u.docs && u.docs[sk] && !L.some(c => c.kind == (sk == 'tr' ? 'training' : 'nc2')), full = L.length >= 8;
  return `<div class="jb cbox" id="cbox"><b>Mga certificate at dokumento mo</b><p class="mute" style="margin:4px 0 8px;font-size:14px">Ipakita ang NC II o training certificate mo para makita ng customer na legit ka. Susuriin muna ito ng admin. Kapag naaprubahan, magkakaroon ka ng badge na <b>Certified and Verified Technician</b> at lalabas ang certificate sa profile mo. Kung wala kang NC II o training certificate, walang badge.</p>
  ${L.length ? `<div class="tcrts">${L.map(c => certTile(c, `<span class="tcs">${certPill(c)}${c.status == 'tinanggihan' && c.note ? `<small>Dahilan: ${esc(c.note)}</small>` : ''}<button type="button" class="chip" data-cx="${c.id}">Alisin</button></span>`)).join('')}</div>` : `<p class="mute" style="font-size:13px;margin:0 0 6px">Wala ka pang certificate na nakalagay.</p>`}
  ${sig && !full ? `<button class="btn alt" id="csig" type="button">Ipakita ang ${sk == 'tr' ? 'training certificate' : 'NC II'} na na-upload ko sa sign-up</button>` : ''}
  ${full ? `<p class="mute" style="font-size:13px">Hanggang 8 na certificate lang. Alisin muna ang isa para magdagdag.</p>` : `<details class="cadd" id="cadd"${CFILE || CFM.t ? ' open' : ''}><summary>+ Magdagdag ng certificate</summary>
  <label>Uri<select id="cf_k">${PUBK.map(k => `<option value="${k}" ${CFM.kind == k ? 'selected' : ''}>${CKIND[k]}</option>`).join('')}</select></label>
  <label>Pangalan ng certificate<input id="cf_t" maxlength="80" value="${esc(CFM.t)}" placeholder="hal. RAC Servicing (DomRAC) NC II"></label>
  <label>Nagbigay (school, TESDA, brand)<input id="cf_i" maxlength="80" value="${esc(CFM.i)}" placeholder="hal. TESDA, Carrier Philippines"></label>
  <label>Taon<input id="cf_y" type="number" min="1970" max="2100" inputmode="numeric" value="${esc(CFM.y)}" placeholder="hal. 2021"></label>
  <label class="fl">Litrato o PDF ng certificate<input type="file" id="cf_f" accept="image/*,application/pdf"></label>${CFILE ? `<p class="mute" style="font-size:13px;margin:4px 0">📎 ${esc(CFILE.name)}</p>` : ''}
  <p class="mute" style="font-size:12px;margin:4px 0">Siguraduhing malinaw at buo ang litrato. Huwag isama ang valid ID o ibang pribadong dokumento.</p>
  <button class="btn" id="cf_s" type="button">I-submit para masuri</button></details>`}
  <p class="gh" style="margin-top:16px">Iba pang dokumento</p><p class="mute" style="margin:0 0 6px;font-size:13px">Pribado ito: ikaw at ang CoolFix admin lang ang makakakita. Hindi ito kailangan para makapag-online, pero nakakatulong ito sa pagsusuri ng admin.</p>
  <div class="xdocs">${Object.entries(XDOC).map(([k, [n, h]]) => { const d = xdocOf(u.id, k); return `<div class="xdoc"><div class="xdt"><b>${n}</b><small class="mute">${d ? 'Na-upload ' + dstr(d.created_at) : h}</small>${d && d.status == 'tinanggihan' && d.note ? `<small class="err">Dahilan: ${esc(d.note)}</small>` : ''}</div>${d ? certPill(d) : ''}<label class="chip">${d ? 'Palitan' : 'I-upload'}<input type="file" data-xd="${k}" accept="image/*,application/pdf" hidden></label></div>` }).join('')}</div>
  <p class="err" id="cfe" role="alert"></p></div>`;
}
async function addCert(kind, title, issuer, year, blob, mime) {
  const ext = mime == 'application/pdf' ? 'pdf' : mime == 'image/png' ? 'png' : mime == 'image/webp' ? 'webp' : 'jpg';
  const path = `${USER.id}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const up = await sb.storage.from(CRB).upload(path, blob, { contentType: mime });
  if (up.error) return 'Hindi na-upload: ' + up.error.message;
  const { data, error } = await sb.from('tech_certs').insert({ tech_id: USER.id, kind, title, issuer, issued_year: year, path, mime, sha: await sha256(blob) }).select('*').single();
  if (error) return 'Hindi na-save: ' + error.message;
  CERTS.push(data); return '';
}
function bindCertBox() {
  const box = $('cbox'); if (!box) return;
  const rer = () => { box.outerHTML = certBox(); bindCertBox(); fillCerts() }, er = m => { $('cfe').textContent = m };
  const keep = () => { if ($('cf_k')) CFM = { kind: $('cf_k').value, t: $('cf_t').value, i: $('cf_i').value, y: $('cf_y').value } };
  if ($('cf_f')) $('cf_f').onchange = () => { keep(); const f = $('cf_f').files[0]; if (!f) return; if (!/^image\//.test(f.type) && f.type != 'application/pdf') { er('Litrato o PDF lang ang pwede.'); return } if (f.type == 'application/pdf' && f.size > 5e6) { er('Masyadong malaki ang PDF (max 5 MB).'); return } CFILE = f; rer() };
  if ($('cf_s')) $('cf_s').onclick = async () => {
    keep(); const t = CFM.t.trim(), y = CFM.y.trim() === '' ? null : Math.round(Number(CFM.y));
    if (t.length < 2) return er('Ilagay ang pangalan ng certificate.');
    if (y != null && !(y >= 1970 && y <= new Date().getFullYear())) return er('Ilagay ang tamang taon.');
    if (!CFILE) return er('Pumili ng litrato o PDF ng certificate.');
    busy('cf_s', true); $('cf_s').textContent = 'Ina-upload…';
    let blob = CFILE, mime = CFILE.type;
    if (mime != 'application/pdf') { try { blob = await shrink(CFILE, 1800, false); mime = 'image/jpeg' } catch (e) { busy('cf_s', false); $('cf_s').textContent = 'I-submit para masuri'; return er(e.message) } }
    const e = await addCert(CFM.kind, t, CFM.i.trim(), y, blob, mime);
    if (e) { busy('cf_s', false); $('cf_s').textContent = 'I-submit para masuri'; return er(e) }
    CFM = { kind: 'training', t: '', i: '', y: '' }; CFILE = null; rer();
  };
  if ($('csig')) $('csig').onclick = async () => {
    const tr = USER.cert_type == 'training', d = USER.docs[tr ? 'tr' : 'nc2'], lbl = $('csig').textContent; busy('csig', true); $('csig').textContent = 'Kinokopya…';
    const { data, error } = await sb.storage.from('tech-docs').download(d.path);
    const e = error || !data ? 'Hindi makuha ang file mo: ' + (error ? error.message : 'walang file') : await addCert(tr ? 'training' : 'nc2', tr ? 'Training Certificate' : 'NC II Certificate', tr ? '' : 'TESDA', null, data, d.type || data.type || 'image/jpeg');
    if (e) { busy('csig', false); $('csig').textContent = lbl; return er(e) }
    rer();
  };
  box.querySelectorAll('[data-xd]').forEach(i => i.onchange = async () => {
    const f = i.files[0], k = i.dataset.xd; if (!f) return; er('');
    if (!/^image\//.test(f.type) && f.type != 'application/pdf') return er('Litrato o PDF lang ang pwede.');
    if (f.type == 'application/pdf' && f.size > 5e6) return er('Masyadong malaki ang PDF (max 5 MB).');
    const lb = i.parentElement; lb.firstChild.textContent = 'Ina-upload…'; const old = xdocOf(USER.id, k);
    let blob = f, mime = f.type; if (mime != 'application/pdf') { try { blob = await shrink(f, 1800, false); mime = 'image/jpeg' } catch (e) { rer(); return er(e.message) } }
    const e = await addCert(k, CKIND[k], '', null, blob, mime); if (e) { rer(); return er(e) }
    if (old) { await sb.from('tech_certs').delete().eq('id', old.id); CERTS = CERTS.filter(c => c.id != old.id) }
    rer();
  });
  box.querySelectorAll('[data-cx]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    const { error } = await sb.from('tech_certs').delete().eq('id', +b.dataset.cx);
    if (error) { b.disabled = false; return er('Hindi natanggal: ' + error.message) }
    CERTS = CERTS.filter(c => c.id != +b.dataset.cx); rer();
  });
  fillCerts();
  // Kunin ulit kada minuto para makita agad kung naaprubahan na.
  if (Date.now() - CERT_AT > 6e4) { const was = JSON.stringify(certsOf(USER.id, true)); loadCerts().then(() => { if ($('cbox') && JSON.stringify(certsOf(USER.id, true)) != was) rer() }) }
}
// Admin: pag-apruba ng certificate. rer() = i-render ulit ang screen.
function certAdmH(L, who) {
  return L.length ? `<div class="tcrts">${L.map(c => { const u = who && PROFILES.find(p => p.id == c.tech_id); return certTile(c, `<span class="tcs">${u ? `<small>${esc(u.name)}</small>` : ''}${PUBK.includes(c.kind) ? '' : `<span class="pill">Pribado</span>`}${certPill(c)}${c.note ? `<small>Dahilan: ${esc(c.note)}</small>` : ''}${c.status != 'tinanggihan' ? `<input data-cn="${c.id}" maxlength="300" placeholder="Dahilan kung tatanggihan">` : ''}<span class="row2 cra"><button type="button" class="chip" data-ca="${c.id}" ${c.status == 'aprubado' ? 'disabled' : ''}>Aprubahan</button><button type="button" class="chip" data-cr="${c.id}" ${c.status == 'tinanggihan' ? 'disabled' : ''}>Tanggihan</button></span></span>`) }).join('')}</div><p class="err" id="cae" role="alert"></p>` : `<p class="mute">Walang certificate.</p>`;
}
function bindCertAdm(rer) {
  const set = async (b, st) => {
    const id = +(b.dataset.ca || b.dataset.cr); let note = '';
    if (st == 'tinanggihan') { const n = A.querySelector(`[data-cn="${id}"]`); note = n ? n.value.trim() : ''; if (!note) { if ($('cae')) $('cae').textContent = 'Ilagay kung bakit tinanggihan, para alam ng technician ang aayusin.'; if (n) n.focus(); return } }
    b.disabled = true;
    const { data, error } = await sb.from('tech_certs').update({ status: st, note }).eq('id', id).select('*').single();
    if (error) { b.disabled = false; if ($('cae')) $('cae').textContent = 'Hindi na-save: ' + error.message; return }
    const i = CERTS.findIndex(c => c.id == id); if (i >= 0) CERTS[i] = data; rer();
  };
  A.querySelectorAll('[data-ca]').forEach(b => b.onclick = () => set(b, 'aprubado'));
  A.querySelectorAll('[data-cr]').forEach(b => b.onclick = () => set(b, 'tinanggihan'));
  fillCerts();
}
// Gaano kakumpleto ang profile ng technician
const profParts = u => [['Profile pic', !!u.avatar], ['Tungkol sa iyo', (u.bio || '').trim().length >= 20], ['Taon ng karanasan', u.years_exp != null], ['Brand na kabisado', (u.brands || []).length > 0], ['Litrato ng trabaho', (u.gallery || []).length > 0]];
function profMini() {
  const u = USER, P = profParts(u), n = P.filter(x => x[1]).length, pct = Math.round(n / P.length * 100);
  return `<div class="jb pmini"><div class="pmt">${avH(u.name, u.avatar, 'big')}<div style="flex:1;min-width:0"><b>Profile mo para sa customer</b><div class="pbar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Kumpleto ang profile"><i style="width:${pct}%"></i></div></div><button class="chip" id="gopf">${n == P.length ? 'Tingnan' : 'Kumpletuhin'}</button></div><small class="mute">${n == P.length ? 'Kumpleto! Ito ang nakikita ng customer kapag pumipili ng technician.' : `${pct}% kumpleto. Kulang pa: ${P.filter(x => !x[1]).map(x => x[0].toLowerCase()).join(', ')}. Mas madalas i-book ang technician na may litrato at kumpletong profile.`}</small></div>`;
}
let PSV = '';
function techProfForm() {
  const u = USER, br = new Set(u.brands || []), other = (u.brands || []).filter(b => !BRANDS.includes(b)), gl = u.gallery || [], sv = new Set(u.services || []);
  return `<h2 style="margin-top:18px">Profile mo para sa customer</h2><p class="mute" style="margin:0 0 8px;font-size:14px">Ito ang makikita ng customer kapag pinindot ka sa listahan. Ipakilala ang sarili mo at ipakita ang mga natapos mong trabaho.</p>
  <div class="pform"><label>Tungkol sa iyo<textarea id="pf_b" maxlength="600" rows="4" placeholder="hal. 8 taon na akong aircon technician. Dati akong nagtrabaho sa isang service center. Maingat at malinis magtrabaho, on time.">${esc(u.bio || '')}</textarea><small class="mute" id="pf_bc">${(u.bio || '').length}/600</small></label>
  <label>Ilang taon ka nang technician?<input id="pf_y" type="number" min="0" max="60" inputmode="numeric" value="${u.years_exp ?? ''}" placeholder="hal. 5"></label>
  <p class="gh">Serbisyong kaya mo</p><div class="chips">${(provOf(u) ? [PROV[provOf(u)].s] : SERVICES.slice(1)).map(s => `<button type="button" class="chip" data-pv="${esc(s)}" aria-pressed="${sv.has(s)}">${esc(svl(s))}</button>`).join('')}</div>
  <p class="gh">Brand na kabisado mo</p><div class="chips">${BRANDS.map(b => `<button type="button" class="chip" data-pb="${esc(b)}" aria-pressed="${br.has(b)}">${esc(b)}</button>`).join('')}</div>
  <label>Iba pang brand<input id="pf_o" maxlength="120" value="${esc(other.join(', '))}" placeholder="hal. Gree, Sanyo (ihiwalay sa kuwit)"></label>
  <label>Lugar na sakop<input id="pf_a" maxlength="160" value="${esc(u.addr || '')}" placeholder="hal. Quezon City, Marikina, San Mateo"></label>
  <p class="err" id="pfe" role="alert"></p><p class="okt" id="pfk" role="status">${esc(PSV)}</p><button class="btn" id="pfs" type="button">I-save ang profile</button>
  <p class="gh">Litrato ng mga natapos mong trabaho (hanggang 6)</p><p class="mute" style="margin:0 0 6px;font-size:13px">Hal. bago at pagkatapos linisin, maayos na installation. Huwag isama ang mukha o address ng customer.</p>
  <div class="tgal ed">${gl.map((g, i) => `<div class="gi"><img src="${esc(purl(g))}" alt="Litrato ng trabaho ${i + 1}" loading="lazy"><button type="button" class="gx" data-gx="${i}" aria-label="Alisin ang litrato ${i + 1}">×</button></div>`).join('')}${gl.length < 6 ? `<label class="gadd"><input type="file" id="pgf" accept="image/*" multiple hidden><span>+</span><small>Magdagdag</small></label>` : ''}</div><p class="err" id="pge" role="alert"></p></div>
  <h3 style="margin:18px 0 4px">Ganito ka makikita ng customer</h3><div class="jb ppv"><div class="tph">${avH(u.name, u.avatar, 'big')}<div><h2 style="margin:0">${esc(u.name)}</h2>${verified(toTech(u)) ? CERT : ''}${stars(u.id)}<p class="mute" style="margin:0">${esc((u.services || []).map(svl).join(', '))}</p></div></div>${techAbout(toTech(u), true)}</div>`;
}
function bindTechProf() {
  if (!$('pfs')) return;
  const rer = () => { const y = scrollY; profile(); scrollTo(0, y) };
  $('pf_b').oninput = () => { $('pf_bc').textContent = $('pf_b').value.length + '/600' };
  A.querySelectorAll('[data-pv],[data-pb]').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') != 'true'));
  $('pfs').onclick = async () => {
    const bio = $('pf_b').value.trim(), yv = $('pf_y').value.trim(), y = yv === '' ? null : Math.round(Number(yv));
    const services = [...A.querySelectorAll('[data-pv][aria-pressed=true]')].map(b => b.dataset.pv);
    const brands = [...new Set([...A.querySelectorAll('[data-pb][aria-pressed=true]')].map(b => b.dataset.pb).concat($('pf_o').value.split(',').map(x => x.trim().slice(0, 30)).filter(Boolean)))].slice(0, 15);
    if (y != null && !(y >= 0 && y <= 60)) { $('pfe').textContent = 'Ilagay ang taon ng karanasan (0 hanggang 60).'; return }
    if (!services.length) { $('pfe').textContent = 'Pumili ng kahit isang serbisyo.'; return }
    busy('pfs', true); const e = await saveProf({ bio, years_exp: y, services, brands, addr: $('pf_a').value.trim() }); busy('pfs', false);
    if (e) { $('pfe').textContent = 'Hindi na-save: ' + e; return }
    PSV = 'Na-save! Makikita na ito ng mga customer.'; rer(); setTimeout(() => { PSV = '' }, 0);
  };
  const gf = $('pgf');
  if (gf) gf.onchange = async () => {
    const fs = [...gf.files].slice(0, 6 - (USER.gallery || []).length); if (!fs.length) return;
    $('pge').innerHTML = '<span class="mute">Ina-upload…</span>'; const add = [];
    for (const f of fs) { const r = await upPic(f, 1280, false); if (r.e) { $('pge').textContent = r.e; break } add.push(r.path) }
    if (!add.length) return;
    const e = await saveProf({ gallery: [...(USER.gallery || []), ...add].slice(0, 6) }); if (e) { rmPics(add); $('pge').textContent = 'Hindi na-save: ' + e; return }
    rer();
  };
  A.querySelectorAll('[data-gx]').forEach(b => b.onclick = async () => {
    const g = [...(USER.gallery || [])], [old] = g.splice(+b.dataset.gx, 1); b.disabled = true;
    const e = await saveProf({ gallery: g }); if (e) { b.disabled = false; $('pge').textContent = 'Hindi natanggal: ' + e; return } rmPics([old]); rer();
  });
}
// ---------- Customer service report ----------
let REPS = [], RF = { cat: '', b: '', t: '' }, RFILE = null;
const RCAT = { technician: 'Problema sa technician', bayad: 'Bayad o singil', app: 'Problema sa app', kaligtasan: 'Kaligtasan', iba: 'Iba pa' };
const RPS = { bago: 'Natanggap', inaasikaso: 'Inaasikaso', naresolba: 'Naresolba' };
const rpill = st => `<span class="pill ${st == 'naresolba' ? 'ok' : st == 'bago' ? 'wt' : ''}">${RPS[st] || st}</span>`;
async function loadReports() { const { data } = await sb.from("reports").select("*").order("created_at", { ascending: false }).limit(200); REPS = data || [] }
function reportView() {
  VIEW = 'cs'; const mine = REPS.filter(x => x.reporter_id == USER.id), B = myBookings().slice(0, 20);
  A.innerHTML = `<div class="panel au"><h2>Customer service</h2><p class="mute" style="margin:0">May problema sa technician, sa bayad o sa app? Sabihin mo sa amin. Ang CoolFix team lang ang makakabasa nito.</p>
  <label>Tungkol saan?<select id="rc"><option value="">Pumili…</option>${Object.entries(RCAT).map(([k, v]) => `<option value="${k}" ${RF.cat == k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
  <label>Booking (kung may kinalaman)<select id="rb"><option value="">Wala / hindi tungkol sa booking</option>${B.map(b => `<option value="${b.id}" ${RF.b == String(b.id) ? 'selected' : ''}>${esc(b.code || '')} · ${esc(b.tech_name)} · ${dstr(b.ts)}</option>`).join('')}</select></label>
  <label>Ano ang nangyari?<textarea id="rt" rows="5" maxlength="1000" placeholder="Ikuwento kung ano ang nangyari, kailan, at ano ang gusto mong mangyari.">${esc(RF.t)}</textarea></label>
  <label class="fl">Larawan o file (hindi kailangan)<input type="file" id="rfi" accept="image/*,application/pdf,video/mp4,video/quicktime"></label>${RFILE ? `<p class="mute" style="font-size:13px;margin:4px 0">📎 ${esc(RFILE.name)} · ${fsize(RFILE.size)}</p>` : ''}
  <p class="err" id="re" role="alert"></p><button class="btn" id="rs">Ipadala ang report</button>
  <h2 style="margin-top:20px">Mga report mo</h2>${mine.length ? mine.map(x => `<div class="jb rpt"><div class="rph"><b>${esc(RCAT[x.cat] || x.cat)}</b>${rpill(x.status)}</div><small class="mute">${esc(x.code)} · ${dstr(tms(x.created_at))}${x.booking_id ? ' · booking ' + esc((TX.find(b => b.id == x.booking_id) || {}).code || '') : ''}</small><p style="margin:6px 0">${uTxt(x.body)}</p>${rfilesH(x)}${x.admin_note ? `<div class="note"><b>Sagot ng CoolFix:</b> ${uTxt(x.admin_note)}</div>` : `<p class="mute" style="font-size:13px;margin:0">Sasagutin ka namin dito at sa notification.</p>`}</div>`).join('') : '<p class="mute">Wala ka pang report.</p>'}</div>`;
  const keep = () => { RF = { cat: $("rc").value, b: $("rb").value, t: $("rt").value } };
  ["rc", "rb", "rt"].forEach(i => $(i).oninput = keep);
  $("rfi").onchange = e => { const f = e.target.files[0]; if (f && f.size > FMAX) { $("re").textContent = `Masyadong malaki ang file (hanggang ${FMAX / 1048576} MB).`; e.target.value = ''; return } RFILE = f || null; keep(); reportView() };
  $("rs").onclick = async () => {
    keep(); const t = RF.t.trim();
    if (!RF.cat) { $("re").textContent = "Pumili kung tungkol saan ang report."; return }
    if (t.length < 10) { $("re").textContent = "Ikuwento nang mas detalyado (hindi bababa sa 10 letra)."; return }
    busy("rs", true); $("rs").textContent = "Ipinapadala…";
    let file = null;
    if (RFILE) { const ext = (RFILE.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin', path = `${USER.id}/${Date.now()}.${ext}`; const up = await sb.storage.from('reports').upload(path, RFILE, { contentType: RFILE.type || 'application/octet-stream' }); if (up.error) { busy("rs", false); $("rs").textContent = "Ipadala ang report"; $("re").textContent = "Hindi na-upload ang file: " + up.error.message; return } file = { path, name: RFILE.name.slice(0, 120), type: RFILE.type || '', size: RFILE.size } }
    const { data, error } = await sb.from("reports").insert({ reporter_id: USER.id, cat: RF.cat, booking_id: RF.b ? +RF.b : null, body: t, file }).select().single();
    busy("rs", false); $("rs").textContent = "Ipadala ang report";
    if (error) { $("re").textContent = "Hindi naipadala: " + error.message; return }
    if (!REPS.some(x => x.id == data.id)) REPS.unshift(data); RF = { cat: '', b: '', t: '' }; RFILE = null; reportView();
    A.firstElementChild.insertAdjacentHTML("afterbegin", `<p class="note okt" role="status">Natanggap namin ang report mo (${esc(data.code)}). Sasagutin ka ng CoolFix team sa lalong madaling panahon.</p>`);
  };
  signFiles('reports', '[data-rf]', 'rf');
}
async function signFiles(bucket, sel, key) { for (const a of A.querySelectorAll(sel)) { const { data } = await sb.storage.from(bucket).createSignedUrl(a.dataset[key], 3600); if (data && a.isConnected) a.href = data.signedUrl } }
// ---------- Admin: mga nag-register na customer ----------
let CUF = { q: '', s: 'bago' }, TCF = { q: '', f: 'lahat', g: '', c: '', s: 'lugar', t: '', p: 'lahat', v: '' }, TCTP = null, TCTPL = 0;
// Paghahanap ng admin: tugma kahit anong ayos ng cellphone (0917…, +63917…, may space o gitling).
const phn = v => { const d = String(v || '').replace(/\D/g, ''); return d.startsWith('63') ? '0' + d.slice(2) : d };
const qhit = (q, txt, phones = []) => { q = String(q || '').toLowerCase().trim(); if (!q) return true; const T = txt.filter(Boolean).join(' ').toLowerCase(); if (q.split(/\s+/).every(w => T.includes(w))) return true; const d = phn(q); return d.length >= 3 && /^[\d\s+()-]+$/.test(q) && phones.some(x => phn(x).includes(d)) };
const dfull = t => new Date(t).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
function custRows() {
  const RT = RTX(); return PROFILES.filter(u => u.role == 'customer').map(u => { const B = RT.filter(x => x.customer_id == u.id), D = B.filter(x => x.st == 'Natapos'); return { u, n: B.length, d: D.length, g: D.reduce((n, x) => n + total(x), 0), last: B.length ? Math.max(...B.map(x => x.ts)) : 0, act: TX.some(x => x.customer_id == u.id && ACTIVE.includes(x.st)) } });
}
function admCu() {
  const all = custRows(), q = CUF.q.toLowerCase().trim(), wk = Date.now() - 7 * 864e5;
  const L = all.filter(o => qhit(q, [o.u.name, o.u.email, o.u.phone, o.u.addr], [o.u.phone]))
    .sort((a, b) => CUF.s == 'booking' ? b.n - a.n || b.last - a.last : CUF.s == 'gastos' ? b.g - a.g : CUF.s == 'pangalan' ? String(a.u.name).localeCompare(b.u.name) : tms(b.u.created_at) - tms(a.u.created_at));
  const nw = all.filter(o => tms(o.u.created_at) >= wk).length, wb = all.filter(o => o.n).length;
  A.innerHTML = `<div class='panel au wide'><h2>Mga customer</h2><div id='cumsg'></div><div id='cubox' class='jb' hidden></div><div class='stats s4'><div><b>${all.length}</b><small>Nag-register</small></div><div><b>${nw}</b><small>Bago (7 araw)</small></div><div><b>${wb}</b><small>Nakapag-book na</small></div><div><b>${all.filter(o => o.act).length}</b><small>May aktibong booking</small></div></div>
  <div class='irow'><input id='cuq' type='search' placeholder='Hanapin: pangalan, email, cellphone, address' value='${esc(CUF.q)}' aria-label='Hanapin ang customer'><select id='cus' aria-label='Ayusin ayon sa'>${[['bago', 'Pinakabagong nag-register'], ['booking', 'Pinakamaraming booking'], ['gastos', 'Pinakamalaking nagastos'], ['pangalan', 'Pangalan (A-Z)']].map(([k, l]) => `<option value='${k}' ${CUF.s == k ? 'selected' : ''}>${l}</option>`).join('')}</select><button class='chip' id='cucsv'>I-download (CSV)</button></div>${q ? `${L.length ? `<p class='mute' style='margin:0 0 4px;font-size:13px' role='status'>${L.length} sa ${all.length} customer ang tugma <button class='chip' data-call>Ipakita lahat</button></p>` : `<p class='note' role='status'>Walang customer na tugma sa <b>"${esc(CUF.q.trim())}"</b>. Hindi nawala ang mga account, <b>${all.length}</b> customer pa rin lahat. <button class='chip' data-call>Ipakita lahat</button></p>`}` : ''}
  <div class='tw'><table><thead><tr><th>Pangalan</th><th>Cellphone</th><th>Email</th><th>Address</th><th>Nag-register</th><th>Booking</th><th>Natapos</th><th>Kabuuang bayad</th><th>Huling booking</th></tr></thead><tbody>${L.map(o => `<tr><td><b>${esc(o.u.name || '—')}</b>${o.u.google ? ` <small class='mute'>Google</small>` : ''}${o.act ? ` <span class='pill'>aktibo</span>` : ''}<div style='margin-top:6px'>${apill(o.u.acct_status)}${o.u.acct_note ? `<small class='mute' style='display:block'>${uTxt(o.u.acct_note)}</small>` : ''}<div class='acb'>${o.u.acct_status == 'banned' ? `<button class='chip' data-cas='${esc(o.u.id)}:active'>Ibalik</button>` : `<button class='chip' data-cas='${esc(o.u.id)}:banned'>Ban</button>`}<button class='chip dgr' data-cdel='${esc(o.u.id)}'>Delete</button></div></div></td><td>${o.u.phone ? `<a href='tel:${esc(o.u.phone)}'>${esc(o.u.phone)}</a>` : '—'}</td><td>${o.u.email ? `<a href='mailto:${esc(o.u.email)}'>${esc(o.u.email)}</a>` : '—'}</td><td style='white-space:normal;min-width:160px'>${esc(o.u.addr || '—')}</td><td>${o.u.created_at ? dfull(o.u.created_at) : '—'}</td><td>${o.n}</td><td>${o.d}</td><td>${fmt(o.g)}</td><td>${o.last ? dfull(o.last) : '—'}</td></tr>`).join('') || `<tr><td colspan='9' class='mute'>${all.length ? 'Walang tugma.' : 'Wala pang nag-register na customer.'}</td></tr>`}</tbody></table></div>
  <p class='mute' style='font-size:13px'>Ang kabuuang bayad ay mula sa mga natapos na booking (kasama ang booking fee). Admin lang ang nakakakita ng contact details.</p></div>`;
  A.querySelectorAll('[data-call]').forEach(b => b.onclick = () => { CUF.q = ''; admCu() });
  $('cuq').oninput = e => { CUF.q = e.target.value; admCu(); const i = $('cuq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length) };
  $('cus').onchange = e => { CUF.s = e.target.value; admCu() };
  A.querySelectorAll('[data-cas]').forEach(b => b.onclick = () => { const [id, st] = b.dataset.cas.split(':'); custAcct(id, st) });
  A.querySelectorAll('[data-cdel]').forEach(b => b.onclick = () => custDel(b.dataset.cdel));
  $('cucsv').onclick = () => {
    const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"', rows = [['Pangalan', 'Cellphone', 'Email', 'Address', 'Nag-register', 'Booking', 'Natapos', 'Kabuuang bayad', 'Huling booking'].map(window.T.exact), ...L.map(o => [o.u.name, o.u.phone, o.u.email, o.u.addr, o.u.created_at ? new Date(o.u.created_at).toISOString().slice(0, 10) : '', o.n, o.d, o.g, o.last ? new Date(o.last).toISOString().slice(0, 10) : ''])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = `CoolFix-Customers-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}
let RPF = 'bago';
function admRp() {
  const who = id => (PROFILES.find(u => u.id == id) || {}), L = REPS.filter(x => RPF == 'lahat' || (RPF == 'incident' ? x.kind == 'incident' : x.status == RPF));
  A.innerHTML = `<div class="panel au wide"><h2>Mga report</h2><div class="chips">${[['bago', 'Bago'], ['inaasikaso', 'Inaasikaso'], ['naresolba', 'Naresolba'], ['incident', '🚨 Incident'], ['lahat', 'Lahat']].map(([k, l]) => `<button class="chip" data-rpf="${k}" aria-pressed="${RPF == k}">${l} (${k == 'lahat' ? REPS.length : k == 'incident' ? REPS.filter(x => x.kind == 'incident').length : REPS.filter(x => x.status == k).length})</button>`).join('')}</div>
  ${L.length ? L.map(x => { const u = who(x.reporter_id), b = TX.find(y => y.id == x.booking_id); return `<div class="jb rpt${x.kind == 'incident' ? ' inc' : ''}"><div class="rph"><b>${x.kind == 'incident' ? '🚨 Incident report · ' : ''}${esc(rcat(x))}</b>${rpill(x.status)}</div><small class="mute">${esc(x.code)} · ${dstr(tms(x.created_at))} ${tlabel(x.created_at)}${x.happened_at ? ' · nangyari ' + dstr(tms(x.happened_at)) + ' ' + tlabel(x.happened_at) : ''}${x.place ? ' · ' + esc(x.place) : ''} · ${esc(u.name || 'User')} (${u.role == 'technician' ? 'Technician' : 'Customer'})${u.phone ? ' · ' + esc(u.phone) : ''}${u.email ? ' · ' + esc(u.email) : ''}</small>
    ${b ? `<p class="mute" style="font-size:13px;margin:4px 0">Booking ${esc(b.code)}: ${esc(b.svc)} · Tech: ${esc(b.tech_name)} · ${fmt(total(b))} · ${esc(b.st)}</p>` : ''}<p style="margin:6px 0;white-space:pre-wrap">${uTxt(x.body)}</p>${rfilesH(x)}
    <label>Sagot o tala para sa nag-report<textarea rows="2" maxlength="1000" id="an-${x.id}" placeholder="Makikita ito ng nag-report">${esc(x.admin_note)}</textarea></label>
    <div class="row2">${x.status != 'inaasikaso' ? `<button class="btn alt" data-rpu="${x.id}" data-st="inaasikaso">Inaasikaso</button>` : `<button class="btn alt" data-rpu="${x.id}" data-st="inaasikaso">I-save ang sagot</button>`}${x.status != 'naresolba' ? `<button class="btn" data-rpu="${x.id}" data-st="naresolba">Naresolba na</button>` : `<button class="btn alt" data-rpu="${x.id}" data-st="inaasikaso">Buksan ulit</button>`}</div></div>` }).join('') : '<p class="mute">Walang report dito.</p>'}<p class="err" id="rpe" role="alert"></p></div>`;
  A.querySelectorAll("[data-rpf]").forEach(b => b.onclick = () => { RPF = b.dataset.rpf; admRp() });
  A.querySelectorAll("[data-rpu]").forEach(b => b.onclick = async () => {
    const id = +b.dataset.rpu; b.disabled = true;
    const { data, error } = await sb.from("reports").update({ status: b.dataset.st, admin_note: $("an-" + id).value.trim() }).eq("id", id).select().single();
    if (error) { b.disabled = false; $("rpe").textContent = "Hindi na-save: " + error.message; return }
    const i = REPS.findIndex(x => x.id == id); if (i >= 0) REPS[i] = data; tabsBar(); admRp();
  });
  signFiles('reports', '[data-rf]', 'rf');
}
async function loadSettings() {
  const { data } = await sb.from("settings").select("key,value");
  const m = Object.fromEntries((data || []).map(r => [r.key, r.value]));
  if (Array.isArray(m.catalog) && m.catalog.length) CAT = m.catalog;
  if (Array.isArray(m.other_charges) && m.other_charges.length) OC = m.other_charges;
  if (m.prices && typeof m.prices == "object") PRICES = { ...DEF, ...m.prices };
  REQ = m.require_doc_approval !== false;
  if (typeof m.booking_fee == "number" && m.booking_fee >= 0) FEE = Math.round(m.booking_fee);
  if (typeof m.commission_pct == "number" && m.commission_pct >= 0 && m.commission_pct <= 100) setRate(m.commission_pct);
  if (typeof m.wallet_min == "number") WMIN = Math.max(0, Math.round(m.wallet_min));
  WREQ = m.wallet_required === true;
  if (typeof m.topup_min == "number") TMIN = Math.max(1, Math.round(m.topup_min));
  PMON = m.paymongo_on === true;
  PMT = Array.isArray(m.paymongo_testers) ? m.paymongo_testers : [];
  if (m.online_provider == 'paymongo' || m.online_provider == 'xendit') OPROV = m.online_provider;
  if (typeof m.warranty_days == "number") WDAYS = m.warranty_days;
  if (typeof m.warranty_clean_days == "number") WCLEAN = m.warranty_clean_days;
  if (typeof m.warranty_repair_days == "number") WREPAIR = m.warranty_repair_days;
  if (typeof m.pmo_fee == "number" && m.pmo_fee >= 0) PMOFEE = Math.round(m.pmo_fee);
  if (typeof m.push_public == "string") PUSHK = m.push_public;
  if (typeof m.ref_new == "number") REFN = m.ref_new;
  if (typeof m.ref_inv == "number") REFI = m.ref_inv;
  if (typeof m.loyalty_clean_max == "number" && m.loyalty_clean_max > 0) LYCMAX = Math.round(m.loyalty_clean_max);
  if (typeof m.loyalty_repair_max == "number" && m.loyalty_repair_max > 0) LYRMAX = Math.round(m.loyalty_repair_max);
  if (typeof m.loyalty_heavy_pct == "number" && m.loyalty_heavy_pct >= 0 && m.loyalty_heavy_pct <= 100) LYPCT = m.loyalty_heavy_pct;
  if (Array.isArray(m.loyalty_heavy_words)) LYWORDS = m.loyalty_heavy_words.map(String);
  if (typeof m.fb_gc == "string") GC_LINK = m.fb_gc;
  if (typeof m.support_fb == "string") FBPAGE = m.support_fb; if (typeof m.support_email == "string") SUPMAIL = m.support_email;
  if (typeof m.community_link == "string") COMM_LINK = m.community_link;
  CATM = Array.isArray(m.catalog) && m.catalog.length ? m.catalog : (CATM || CAT); CATP = Array.isArray(m.catalog_prov) && m.catalog_prov.length ? m.catalog_prov : null; CBON = m.cashbond_on === true; if (typeof m.cashbond_min == 'number' && m.cashbond_min >= 0) CBMIN = Math.round(m.cashbond_min); useRegion();
  TOPON = m.topup_on !== false;
  RMDAY = m.remit_daily !== false;
  TXR = typeof m.tx_reset_at == 'number' && m.tx_reset_at > 0 ? m.tx_reset_at : 0;
  TXK = TXR && Array.isArray(m.tx_reset_keep) ? m.tx_reset_keep.map(String) : [];
  if (typeof m.support_email == 'string') SUPEM = m.support_email; if (typeof m.support_fb == 'string') SUPFB = m.support_fb;
  if (m.topup_info && typeof m.topup_info == "object") TOPUP = { gcash: { name: '', number: '' }, maya: { name: '', number: '' }, bdo: { name: '', number: '' }, gotyme: { name: '', number: '' }, ...m.topup_info };
  if (typeof m.cancel_fee == "number" && m.cancel_fee >= 0) CXFEE = Math.round(m.cancel_fee);
  PBAN = m.promo_banner && typeof m.promo_banner == 'object' ? m.promo_banner : null;
}
// Wallet ng technician: balance, mga galaw, at mga top-up request.
async function loadWallet() {
  const id = USER.id;
  const [w, t, p, k] = await Promise.all([sb.from("wallets").select("*").eq("tech_id", id), sb.from("wallet_tx").select("*").eq("tech_id", id).order("created_at", { ascending: false }).limit(50), sb.from("topups").select("*").eq("tech_id", id).order("created_at", { ascending: false }).limit(20), sb.from("topups").select("id,amt,method,created_at").eq("tech_id", id).eq("status", "aprubado").order("created_at", { ascending: false }).limit(1000)]);
  WAL = (w.data && w.data[0]) || { tech_id: id, balance: 0 }; WTX = t.data || []; TOPS = p.data || []; TOPOK = k.data || [];
}
// Rating at bilang ng natapos na job ng mga technician.
async function loadStats() {
  if (!sb.rpc) return; const { data } = await sb.rpc("tech_stats");
  STATS = Object.fromEntries((data || []).map(r => [r.tech_id, r]));
}
const stars = id => { const s = STATS[id]; return s && s.reviews ? `<span class="star" title="${s.reviews} rating">★ ${Number(s.rating).toFixed(1)} <small>(${s.reviews})</small></span>` : '' };
async function saveSetting(key, value) {
  const { error } = await sb.from("settings").upsert({ key, value, updated_at: new Date().toISOString() });
  return error;
}
async function loadTechs() {
  const cols = "id,name,services,online,lat,lng,addr,cert_type,doc_status,avatar,bio,years_exp,brands,gallery";
  // avail at radius_km (052): kung wala pa sa database, ang lumang listahan ang gagamitin.
  let { data, error } = await sb.from("profiles").select(cols + ",avail,radius_km").eq("role", "technician");
  if (error) ({ data } = await sb.from("profiles").select(cols).eq("role", "technician"));
  const all = data || [];
  TECHS = all.filter(p => p.online && p.id != USER?.id).map(toTech);
  ALLT = all.filter(p => p.id != USER?.id).map(toTech);
  return all;
}
async function loadTX() {
  const { data } = await sb.from("bookings").select("*").order("created_at", { ascending: false }).limit(500);
  TX = (data || []).map(normTx);
}
const normTx = b => ({ ...b, ts: new Date(b.created_at).getTime(), cust: b.cust_name, tech: b.tech_name, st: b.status });
function upsertTx(b) { const n = normTx(b), i = TX.findIndex(x => x.id == n.id); if (i >= 0) TX[i] = n; else TX.unshift(n); return n }
async function loadConvs() {
  const { data: cs } = await sb.from("conversations").select("*");
  const ids = (cs || []).map(c => c.id);
  let ms = [];
  if (ids.length) { const r = await sb.from("messages").select("*").in("conv_id", ids).order("created_at"); ms = r.data || [] }
  CONVS = (cs || []).map(c => ({ ...c, m: ms.filter(m => m.conv_id == c.id).map(m => ({ id: m.id, f: m.sender, t: m.body, file: m.file || null, ts: new Date(m.created_at).getTime() })) }));
}
async function loadProfiles() { const { data } = await sb.rpc("admin_profiles"); PROFILES = data || [] }
let INST = [];
async function loadInstalls() { const { data } = await sb.from("app_installs").select("device,platform,via,created_at").order("created_at", { ascending: true }).limit(10000); INST = data || [] }

// Bantay kung sakaling hindi dumating ang realtime: i-reload ang mga online na technician kada 60 segundo at pagbalik sa app.
let pollT = null;
async function reTechs() {
  if (!USER || USER.role != 'customer' || document.hidden) return;
  const before = TECHS.map(t => t.id + (t.online ? 1 : 0) + ':' + t.lat).sort().join();
  const keep = TECHS; await Promise.all([loadTechs(), loadTCO()]);
  TECHS = TECHS.map(t => { const o = keep.find(x => x.id == t.id); return o && o.lat == t.lat && o.lng == t.lng ? Object.assign(o, t, { x: o.x, y: o.y }) : t });
  if (TRACK) { const tt = keep.find(x => x.id == TRACK.tech_id); if (tt && !TECHS.includes(tt)) TECHS.push(tt) }
  nearCheck();
  if (TECHS.map(t => t.id + (t.online ? 1 : 0) + ':' + t.lat).sort().join() != before && VIEW == "home") home();
}
function techPoll() { clearInterval(pollT); if (USER.role == 'customer') pollT = setInterval(reTechs, 60000) }
document.addEventListener("visibilitychange", () => { if (!document.hidden) reTechs() });
function subscribe() {
  if (channel) sb.removeChannel(channel);
  loadQ().then(() => refresh('quote'));
  channel = sb.channel("coolfix-" + USER.id)
    .on("postgres_changes", { event: "*", schema: "public", table: "quote_requests" }, p => { const r = p.new; if (!r || !r.id || !USER) return; const i = QREQ.findIndex(x => x.id == r.id), o = i >= 0 ? QREQ[i] : null; if (i >= 0) QREQ[i] = r; else QREQ.unshift(r);
      if (USER.role == 'technician' && r.tech_id == USER.id && !o && r.status == 'hinihintay') { toast({ t: 'Request ng quotation mula kay ' + first(r.cust_name), s: r.svc, qr: r.id }); nag('job') }
      else if (USER.role == 'customer' && r.customer_id == USER.id && r.status == 'may_presyo' && (!o || o.status != 'may_presyo' || o.price != r.price)) toast({ t: `May presyo na si ${first(r.tech_name)}: ${fmt(r.price)}`, s: r.svc + ' · I-tap para i-book', qr: r.id });
      refresh('quote') })
    .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, p => { if (p.new && p.new.id) { const pr = TX.find(x => x.id == p.new.id), was = pr && pr.st, wq = pr && pr.q_status, b = upsertTx(p.new); liveNote(b, pr ? was : null, wq); onBooking(b) } })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, async p => {
      const m = p.new, c = CONVS.find(x => x.id == m.conv_id);
      if (!c) { await loadConvs() } else if (!c.m.some(x => x.id == m.id)) c.m.push({ id: m.id, f: m.sender, t: m.body, file: m.file || null, ts: new Date(m.created_at).getTime() });
      refresh("msg");
      if (USER.role == 'technician' && m.sender != 't' && !(VIEW == 'chat' && CUR == m.conv_id && !document.hidden)) nag(techPending() || 'msg');
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, p => {
      const r = p.new; if (!r) return;
      if (USER.role == "admin") { const k = PROFILES.findIndex(x => x.id == r.id); if (k >= 0) PROFILES[k] = { ...PROFILES[k], ...r }; else PROFILES.push(r); if ((VIEW == "admin" && ["ov", "tt", "cu"].includes(TAB)) || VIEW == "rq") adminView() }
      if (r.id == USER.id) { const was = USER.doc_status; USER = { ...USER, ...r }; if (VIEW == "dash" && was != r.doc_status) techDash(); return }
      if (r.role != "technician") return;
      const i = TECHS.findIndex(t => t.id == r.id);
      if (r.online) { const t = toTech(r); if (i >= 0) TECHS[i] = t; else TECHS.push(t) } else if (i >= 0 && !(TRACK && TRACK.tech_id == r.id)) TECHS.splice(i, 1);
      if (TRACK && TRACK.tech_id == r.id) { const t = i >= 0 ? TECHS[i] : toTech(r); Object.assign(t, toTech(r)) }
      nearCheck(); refresh("tech");
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "credits" }, p => { const r = p.new; if (r && USER.role == "customer" && r.user_id == USER.id) loadMine().then(() => { if (VIEW == "me") profile(); else if (VIEW == "pick" && $("sum")) $("sum").dispatchEvent(new Event("cf")) }) })
    .on("postgres_changes", { event: "*", schema: "public", table: "wallets" }, p => { const r = p.new; if (r && (USER.role == "technician" || USER.role == "company") && r.tech_id == USER.id) { WAL = r; loadWallet().then(() => refresh("wallet")) } })
    .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, p => { const r = p.new; if (!r || !r.id) return; const i = REPS.findIndex(x => x.id == r.id), o = i >= 0 ? REPS[i] : null; if (i >= 0) REPS[i] = r; else REPS.unshift(r);
      if (USER.role != 'admin' && r.reporter_id == USER.id && o && (o.status != r.status || o.admin_note != r.admin_note)) { toast({ t: 'May update sa report mo ' + r.code, s: RPS[r.status] + (r.admin_note ? ' · ' + r.admin_note : ''), rep: r.id }); bell() }
      tabsBar(); if (VIEW == 'cs') USER.role == 'technician' ? incidentView() : reportView(); else if (VIEW == 'admin' && TAB == 'rp') admRp() })
    .on("postgres_changes", { event: "*", schema: "public", table: "service_reports" }, p => { const r = p.new; if (!r || !r.booking_id) return; const had = !!SRS[r.booking_id]; SRS[r.booking_id] = r; const b = TX.find(x => x.id == r.booking_id);
      if (USER.role == 'customer' && b && b.customer_id == USER.id) { if (!had) { toast({ t: 'May service report na ang ' + (b.code || 'booking mo'), s: 'Mula kay ' + first(b.tech_name) + '. I-tap para makita.', id: b.id }); bell() } if (VIEW == 'track' && TRACK && TRACK.id == b.id) trackView() }
      else if (VIEW == 'admin' && TAB == 'tx') admTx(); else if (VIEW == 'co') coDash() })
    .on("postgres_changes", { event: "*", schema: "public", table: "loyalty_stamps" }, p => onLoy(p.new, "s"))
    .on("postgres_changes", { event: "*", schema: "public", table: "loyalty_rewards" }, p => onLoy(p.new, "r"))
    .on("postgres_changes", { event: "*", schema: "public", table: "booking_edits" }, p => onEdit(p.new))
    .on("postgres_changes", { event: "*", schema: "public", table: "endorsements" }, p => onEn(p.new))
    .on("postgres_changes", { event: "*", schema: "public", table: "topups" }, p => { const r = p.new; if (!r) return; if (USER.role == "admin") { const i = TOPS.findIndex(x => x.id == r.id); if (i >= 0) TOPS[i] = r; else TOPS.unshift(r); if (TCTP) { const j = TCTP.findIndex(x => x.id == r.id); if (j >= 0) TCTP[j] = r; else TCTP.push(r) } tabsBar(); if (VIEW == "admin" && TAB == "wl") admWl(); if (VIEW == "admin" && TAB == "tt" && TCTP) admTc() } else if (r.tech_id == USER.id) loadWallet().then(() => refresh("wallet")) })
    .on("postgres_changes", { event: "*", schema: "public", table: "rfq" }, p => { const r = p.new; if (!r || !r.id) return; const i = RFQ.findIndex(x => x.id == r.id), o = i >= 0 ? RFQ[i] : null; if (i >= 0) RFQ[i] = r; else RFQ.unshift(r);
      if (USER.role == 'admin') { if (!o && r.status == 'bago') { toast({ t: 'Bagong VRV/VRF quotation request', s: (r.cust_name || 'Customer') + ' · ' + String(r.details || '').slice(0, 80) }); bell() } tabsBar(); if (VIEW == 'admin' && ['vq', 'ov'].includes(TAB)) adminView() }
      else if (r.customer_id == USER.id && o && (o.status != r.status || o.admin_note != r.admin_note || o.quote_amt != r.quote_amt)) { toast({ t: 'May sagot ang CoolFix sa quotation request mo', s: (r.quote_amt != null ? 'Quotation ' + fmt(r.quote_amt) + '. ' : '') + (r.admin_note || '') }); if (VIEW == 'rfq') rfqView() } })
    .subscribe();
}
function onBooking(b) {
  if (USER.role == "technician") syncWatch();
  if (TRACK && TRACK.id == b.id) TRACK = b;
  refresh("booking");
}
// Re-render only views that show live data, so typing elsewhere is not interrupted.
function refresh(kind) {
  if (!USER) return;
  tabsBar();
  if (VIEW == "chat" && kind == "msg") chatView();
  else if (VIEW == "inbox" && kind == "msg") inbox();
  else if (VIEW == "dash" && kind != "tech") techDash();
  else if (VIEW == "wallet" && kind == "wallet") walletView();
  else if (VIEW == "track" && kind != "msg") trackView();
  else if (VIEW == "home" && (kind == "tech" || kind == "quote")) home();
  else if (VIEW == "chat" && kind == "quote") chatView();
  else if (VIEW == "home") homeStats();
  else if (USER.role == "admin" && kind == "booking" && VIEW == "admin" && ["ov", "bk", "tx", "tt"].includes(TAB)) adminView();
}

// ---------- Auth ----------
function authView(notice) {
  VIEW = "auth"; A.hidden = false; $("app").hidden = true; $("lo").hidden = true; $("tabs").hidden = true; $("who").textContent = ""; if ($("bell")) $("bell").hidden = true; npop([]); closeTM(); const ts = $("toast"); if (ts) ts.remove();
  if (role == "company" && !CO_OPEN) role = "customer"; // #1: Soon to open ang Company sign-up
  const su = mode == "signup", tc = role == "technician", co = role == "company", cu = su && !tc && !co;
  if (su && tc && !COLD) { COLD = true; sb.rpc("company_list").then(({ data }) => { COS = data || []; coOpts() }) }
  A.innerHTML = `<div class="panel au">${su ? `<img class="suart" src="img/signup-tech.svg" alt="Filipinong technician na nag-aayos ng aircon">` : `<img class="logo big" src="img/logo.png" alt="CoolFix">`}${notice ? `<p class="note">${notice}</p>` : ""}${su && tc && JOIN ? joinBanner() : ""}<div class="chips"><button class="chip" aria-pressed="${!su}" data-m="login">Mag-log in</button><button class="chip" aria-pressed="${su}" data-m="signup">Gumawa ng account</button></div>
 ${su ? `<p class="mute" style="margin:0 0 6px">Mag-sign up bilang</p><div class="chips"><button class="chip" aria-pressed="${!tc && !co}" data-r="customer">Customer</button><button class="chip" aria-pressed="${tc && !PK}" data-r="technician">Technician</button><span id="pvc" style="display:contents">${provChips()}</span>${CO_OPEN ? `<button class="chip" aria-pressed="${co}" data-r="company">Company / Business owner</button>` : `<button class="chip soon" type="button" disabled aria-disabled="true" title="Soon to open">Company / Business owner <span class="sbadge">Soon to open</span></button>`}</div>${co ? `<p class="mute" style="font-size:13px;margin:6px 0 0">Para sa may-ari ng aircon service business. Makikita mo sa sariling dashboard ang mga technician mo at ang mga natapos nilang trabaho.</p><label>Pangalan ng company o negosyo<input id="f_co" maxlength="80" autocomplete="organization"></label><label>DTI o SEC registration no.<input id="f_rg" maxlength="40" placeholder="hal. DTI 1234567"></label>` : ''}<label>${co ? 'Pangalan ng may-ari' : tc ? 'Buong pangalan (katulad ng nasa valid ID mo)' : 'Buong pangalan'}<input id="f_n" autocomplete="name"></label><label for="f_p">Mobile number${cu ? ' <b>(kailangan)</b>' : ''}</label><div class="ph"><span class="cc"><svg viewBox="0 0 30 15" width="24" height="12" aria-hidden="true"><path fill="#0038A8" d="M0 0h30v7.5H0z"/><path fill="#CE1126" d="M0 7.5h30V15H0z"/><path fill="#fff" d="M0 0l13 7.5L0 15z"/><circle cx="4.6" cy="7.5" r="1.8" fill="#FCD116"/></svg>+63</span><input id="f_p" type="tel" inputmode="numeric" placeholder="9XX XXX XXXX" autocomplete="tel-national" maxlength="13"></div>` : ""}
 <label>Email<input id="f_e" type="email" autocomplete="email"></label>
 <label>Password${su ? " (hindi bababa sa 8 character)" : ""}<input id="f_w" type="password" autocomplete="${su ? "new-password" : "current-password"}"></label>
 ${su && co ? `<label>Address ng negosyo <b>(kailangan)</b><input id="f_a" maxlength="200" autocomplete="street-address" value="${esc(SUF.ad)}" placeholder="Bldg/Street, Barangay, Lungsod, Probinsya"></label>${pinField(true)}` : ""}
 ${cu ? `<label class="fl">Valid ID (hindi kailangan)<small class="mute">Para mas madali kang ma-verify. Admin lang ng CoolFix ang makakakita nito.</small><input type="file" id="f_cid" accept="image/jpeg,image/png,application/pdf"></label>` : ""}
 ${su && !tc && !co ? `<label>Address<input id="f_a" maxlength="300" autocomplete="street-address" value="${esc(SUF.ad)}" placeholder="Bahay/Street, Barangay, Lungsod, Probinsya"></label>${pinField(false)}<label>Referral code ng kaibigan (kung meron)<input id="f_r" maxlength="12" autocapitalize="characters" value="${esc(localStorage.getItem('cf_ref') || '')}" placeholder="hal. MARIA482"></label>` : ""}
 ${su && tc ? `${PK ? provGuide(PK) : `<p class="mute" style="margin:12px 0 6px">Anong serbisyo ang kaya mo?</p><div class="chips">${SERVICES.slice(1).map(s => `<button class="chip" data-v="${s}" aria-pressed="${sset.has(s)}">${svl(s)}</button>`).join("")}</div>`}<label>Lugar na sakop<input id="f_a" placeholder="hal. Quezon City, Marikina"></label><label>Address mo (tirahan) <b>(kailangan)</b><input id="f_ha" maxlength="300" autocomplete="street-address" value="${esc(SUF.ha)}" placeholder="Bahay/Street, Barangay, Lungsod, Probinsya"></label>${pinField(true)}<small class="mute">Admin lang ng CoolFix ang makakakita ng address mo. Puwede mo itong palitan sa Account.</small>
 <label>Uri ng valid ID <b>(kailangan)</b><select id="f_it"><option value="">Piliin ang ID</option>${IDT.map(x => `<option ${SUF.it == x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>${vidField()}<small class="mute">Dapat totoo at kapareho ng nasa ID ang pangalan mo. Sinusuri ito ng CoolFix, at bawal ang iisang ID sa dalawang account. Hindi maaaprubahan ang account na peke ang pangalan o ID.${REQ ? ' Susuriin ng admin ang litrato ng ID mo bago ka makapag-online.' : ''}</small>
 <p class="mute" style="margin:12px 0 6px">Under ka ba ng isang company?</p><div class="chips"><button class="chip" data-un="0" aria-pressed="${!UNDER}">Hindi, solo ako</button><button class="chip" data-un="1" aria-pressed="${UNDER}">Oo, under ng company</button></div>
 <div id="cob" ${UNDER ? '' : 'hidden'}><label>Company<select id="f_ci"></select></label><div id="cnb" ${COID == 'other' ? '' : 'hidden'}><label>Pangalan ng company<input id="f_cn" maxlength="80"></label><small class="mute">Hindi pa naka-register sa CoolFix ang company na ito. Sabihan ang may-ari na mag-sign up bilang Company para makita ka nila sa dashboard nila.</small></div><small class="mute" id="cnk" ${COID == 'other' ? 'hidden' : ''}>Kukumpirmahin ka ng company bago ka nila makita sa dashboard nila.</small></div><div id="dz"></div>` : ""}
 <p class="err" id="er" role="alert">${esc(err)}</p>
 <button class="btn" id="go">${su ? "Gumawa ng account" : "Mag-log in"}</button>
 ${su ? "" : `<div class="fgt"><button class="chip" id="fp" style="border:0">Nakalimutan ang password?</button><button class="chip" id="fem" style="border:0">Nakalimutan ang email?</button></div>`}
 ${CFG.googleLogin && !(su && (co || tc)) ? `<p class="or">o</p><button class="gbtn" id="gg"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>${su ? "Mag-sign up gamit ang Google" : "Mag-log in gamit ang Google"}</button>` : ""}</div>`;
  A.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { mode = b.dataset.m; err = ""; authView() });
  const rb = b => b.onclick = () => { if (role != b.dataset.r) { SUF.pin = null; SUF.ad = '' } role = b.dataset.r; const pk = b.dataset.pk || ''; if (pk != PK) sset = pk ? new Set([PROV[pk].s]) : new Set(); PK = pk; err = ""; authView() };
  A.querySelectorAll("[data-r]").forEach(rb);
  // Kunin ang bagong listahan ng serbisyo para tama ang on/off sa sign-up (chips lang ang pinapalitan, hindi mawawala ang na-type).
  if (su && !PVTRY) { PVTRY = true; loadFbPage().then(() => { const x = $("pvc"); if (x && !USER) { x.innerHTML = provChips(); x.querySelectorAll("[data-r]").forEach(rb) } }) }
  A.querySelectorAll("[data-un]").forEach(b => b.onclick = () => { UNDER = b.dataset.un == "1"; A.querySelectorAll("[data-un]").forEach(x => x.setAttribute("aria-pressed", x == b)); $("cob").hidden = !UNDER });
  if ($("f_ci")) { coOpts(); $("f_ci").onchange = e => { COID = e.target.value; $("cnb").hidden = COID != "other"; $("cnk").hidden = COID == "other" } }
  A.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { const v = b.dataset.v; sset.has(v) ? sset.delete(v) : sset.add(v); b.setAttribute("aria-pressed", sset.has(v)) });
  $("go").onclick = su ? doSignup : doLogin;
  $("f_w").onkeydown = e => { if (e.key == "Enter") $("go").click() };
  if ($("fp")) $("fp").onclick = doForgot;
  if ($("fem")) $("fem").onclick = forgotEmailView;
  if ($("gg")) $("gg").onclick = doGoogle;
  if ($("dz")) mountDocs($("dz"), true);
  if ($("vz")) bindFk($("vz"));
  if ($("f_it")) { $("f_it").onchange = e => { SUF.it = e.target.value } }
  if ($("f_ha")) $("f_ha").oninput = e => { SUF.ha = e.target.value };
  if (su && !tc && $("f_a")) $("f_a").oninput = e => { SUF.ad = e.target.value };
  bindPinField(tc ? "f_ha" : "f_a");
  if (su && tc && !FBTRY) { FBTRY = true; loadFbPage() }
}
// Listahan ng company sa sign-up ng technician
function coOpts() { const el = $("f_ci"); if (!el) return; el.innerHTML = `<option value="">${COS && COS.length ? 'Piliin ang company' : COS ? 'Wala pang naka-register na company' : 'Naglo-load…'}</option>${(COS || []).map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}<option value="other">Wala sa listahan</option>`; el.value = COID && (COID == 'other' || (COS || []).some(c => c.id == COID)) ? COID : '' }
// Tinatanggap ang 9171234567, 09171234567 o +639171234567; ini-save bilang 09XXXXXXXXX.
const normPhone = x => { let d = String(x || "").replace(/\D/g, ""); if (d.startsWith("63")) d = d.slice(2); if (d.startsWith("0")) d = d.slice(1); return d ? "0" + d : "" };
const busy = (id, on) => { const b = $(id); if (b) b.disabled = on };
const redirect = () => location.origin + location.pathname;
function authErr(e) {
  const m = String(e?.message || e || "");
  if (/invalid login/i.test(m)) return "Mali ang email o password.";
  if (/not confirmed/i.test(m)) return "Hindi pa na-confirm ang email mo. Tingnan ang inbox mo para sa confirmation link.";
  if (/already registered|already exists/i.test(m)) return "May account na gamit ang email na ito. Subukang mag-log in.";
  if (/rate limit|too many/i.test(m)) return "Masyadong maraming subok. Maghintay ng ilang minuto.";
  if (/captcha cancelled/i.test(m)) return "Kinansela ang security check (CAPTCHA). Pindutin ulit ang button para tumuloy.";
  if (/captcha/i.test(m)) return TSERR
    ? `Hindi natapos ang security check (CAPTCHA${TSERR == 'load' ? ', hindi ma-load' : ', code ' + TSERR}). I-refresh ang page at subukan ulit. Kung ayaw pa rin: i-update ang Chrome, i-off ang ad blocker o "Private DNS", o buksan sa ibang browser.`
    : "Hindi natapos ang security check (CAPTCHA). I-refresh ang page at subukan ulit, at siguraduhing may internet.";
  if (/banned/i.test(m)) return "Naka-ban ang account mo. Para sa reactivation, mag-message sa Facebook page ng CoolFix.";
  return "May problema: " + m;
}
// CAPTCHA (Cloudflare Turnstile) laban sa bot at spam. Naka-off ito hangga't walang captchaKey sa config.js.
// Kapag naka-on, kailangan ng bagong token sa bawat sign-up, log-in, reset at resend ng email.
// Kapag pumalya ang widget (mahinang internet, lumang browser, atbp.), inuulit ito hanggang 3 beses bago sumuko.
// Ang huling error code ay nasa TSERR para maipakita sa mensahe (hal. "code 600010").
let TSP = null, TSERR = '';
const TS_TRIES = 3, TS_WAIT = 1500;
function loadTS() { return TSP || (TSP = new Promise((ok, no) => { if (window.turnstile) return ok(); window.__ts = () => ok(); const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__ts'; s.async = true; s.onerror = () => { TSP = null; s.remove(); no(new Error('captcha')) }; document.head.appendChild(s) })) }
async function captcha() {
  TSERR = '';
  if (!CFG.captchaKey) return undefined;
  // Kapag hindi ma-load ang Turnstile, tuloy pa rin (walang token). Ang Supabase pa rin ang magpapasya kung tatanggapin.
  try { await loadTS() } catch (e) { TSERR = 'load'; return undefined }
  return new Promise((ok, no) => {
    const box = document.createElement('div'); box.className = 'tsbox notranslate'; box.setAttribute('translate', 'no'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Security check');
    box.innerHTML = '<div class="tsin"><b>Sinisigurado lang na hindi ka robot…</b><div class="tsw"></div><small class="tsm"></small><button type="button" class="chip tsx">Kanselahin</button></div>';
    document.body.appendChild(box);
    let id = null, fails = 0, over = false, tmr = null;
    const done = (fn, v) => { if (over) return; over = true; clearTimeout(tmr); try { if (id !== null) window.turnstile.remove(id) } catch (e) {} box.remove(); fn(v) };
    box.querySelector('.tsx').onclick = () => done(no, new Error('captcha cancelled'));
    id = window.turnstile.render(box.querySelector('.tsw'), { sitekey: CFG.captchaKey, language: 'auto', appearance: 'interaction-only', retry: 'never',
      callback: t => { TSERR = ''; done(ok, t) },
      'error-callback': code => {
        TSERR = String(code || 'error'); fails++;
        if (fails >= TS_TRIES) { done(ok, undefined); return true }
        box.querySelector('.tsm').textContent = `Inuulit ang security check… (${fails + 1}/${TS_TRIES})`;
        tmr = setTimeout(() => { try { window.turnstile.reset(id) } catch (e) { done(ok, undefined) } }, TS_WAIT);
        return true;
      },
      'expired-callback': () => done(no, new Error('captcha expired')) });
  });
}
// Sinusubukan muna nang walang CAPTCHA. Lalabas lang ang security check kapag hiningi ito ng Supabase
// (naka-on ang Captcha sa Authentication → Attack Protection). Kapag naka-off doon, walang CAPTCHA na makikita.
async function withCaptcha(fn) {
  TSERR = '';
  const r = await fn(undefined);
  if (!CFG.captchaKey || !/captcha/i.test(String(r?.error?.message || ''))) return r;
  let t; try { t = await captcha() } catch (e) { return { data: {}, error: { message: 'captcha: ' + e.message } } }
  return fn(t);
}
async function doSignup() {
  const v = i => ($(i)?.value || "").trim(), n = v("f_n"), p = normPhone(v("f_p")), e = v("f_e").toLowerCase(), w = $("f_w").value, a = v("f_a");
  const bad = !n ? "Ilagay ang buong pangalan mo." : !/^09\d{9}$/.test(p) ? "Mali ang mobile number. 10 digit ito na nagsisimula sa 9, hal. 917 123 4567." : !/^\S+@\S+\.\S+$/.test(e) ? "Mali ang email address." : w.length < 8 ? "Masyadong maikli ang password. Gamitin ang hindi bababa sa 8 character." : role == "technician" && !sset.size ? "Pumili ng kahit isang serbisyo." : role == "technician" && UNDER && !COID ? "Piliin ang company mo, o piliin ang Wala sa listahan." : role == "technician" && UNDER && COID == "other" && v("f_cn").length < 2 ? "Ilagay ang pangalan ng company mo." : role == "technician" && nameBad(n) ? "Ilagay ang buo at totoong pangalan mo (pangalan at apelyido), katulad ng nasa valid ID mo." : role == "technician" && !v("f_it") ? "Piliin ang uri ng valid ID mo." : role == "technician" && !FILES.vid ? "I-upload ang litrato ng valid ID mo." : role == "technician" && haBad(v("f_ha")) ? "Ilagay ang buong address mo: Bahay/Street, Barangay, Lungsod at Probinsya." : role == "technician" && pinMissing() ? PIN_REQ : role == "technician" ? docErr() : role == "company" && v("f_co").length < 2 ? "Ilagay ang pangalan ng company mo." : role == "company" && a.length < 3 ? "Ilagay ang address ng negosyo mo." : role == "company" && pinMissing() ? PIN_REQ : role == "customer" ? custSignupErr() : "";
  if (bad) { $("er").textContent = err = bad; return }
  const rc = v("f_r").toUpperCase(); if (rc && /^[A-Z0-9]{4,12}$/.test(rc)) localStorage.setItem("cf_ref", rc); else if ($("f_r")) localStorage.removeItem("cf_ref");
  busy("go", true);
  const pin = supPin(); // pin sa mapa (kailangan sa technician at company; opsyonal sa customer)
  // Technician: tingnan muna kung tugma sa naka-ban o naka-pause na account, o kung may account na ang ID.
  let tid = {};
  if (role == "technician") {
    const shas = (await Promise.all(docKeys(CT).filter(k => FILES[k]).map(k => sha256(FILES[k])))).filter(Boolean);
    tid = { id_type: v("f_it"), id_no: '', home_addr: v("f_ha").replace(/\s+/g, ' '), cert_no: CT == 'nc2' ? SUF.cn.trim().toUpperCase() : '', shas };
    const { data: ck, error: ce } = await sb.rpc("signup_check", { p_name: n, p_email: e, p_phone: p, p_id_no: tid.id_no, p_cert_no: tid.cert_no, p_shas: shas });
    const c = ce ? '' : String(ck || '');
    if (c == 'banned' || c == 'paused') { busy("go", false); err = ''; $("er").innerHTML = BLK(c); return }
    if (c == 'dup_id') { busy("go", false); err = ''; $("er").innerHTML = `May technician account na gamit ang ID na ito. Kung sa iyo ito, mag-log in na lang, o ${contactH()}.`; return }
    if (c == 'bad_name') { busy("go", false); $("er").textContent = err = "Ilagay ang buo at totoong pangalan mo (pangalan at apelyido), katulad ng nasa valid ID mo."; return }
  }
  // Customer: hindi pwedeng gumawa ng bagong account ang naka-ban (parehong email o cellphone).
  if (role == "customer") { const { data: cb } = await sb.rpc("cust_signup_check", { p_email: e, p_phone: p }); if (cb == 'banned') { busy("go", false); err = ''; $("er").innerHTML = `Naka-ban ang customer account na gamit ang email o cellphone na ito, kaya hindi ka makakagawa ng bagong account. Para sa reactivation, ${contactH()}.`; return } }
  const { data, error } = await withCaptcha(captchaToken => sb.auth.signUp({ email: e, password: w, options: { captchaToken, emailRedirectTo: redirect(), data: { ...tid, role, name: n, phone: p, addr: a, ...(pin ? { pin_lat: pin.lat, pin_lng: pin.lng } : {}), terms_v: localStorage.getItem("cf_terms") || TERMS_V, services: role == "technician" ? [...sset] : [], cert_type: role == "technician" ? CT : null, ...(role == "technician" && UNDER ? (COID == "other" ? { company_name: v("f_cn") } : { company_id: COID }) : {}), ...(role == "company" ? { company: v("f_co"), reg_no: v("f_rg") } : {}) } } }));
  busy("go", false);
  if (error && role == "technician" && /COOLFIX_DUPID/.test(error.message || '')) { err = ''; $("er").innerHTML = `May technician account na gamit ang ID na ito. Kung sa iyo ito, mag-log in na lang, o ${contactH()}.`; return }
  if (error && role == "technician" && /COOLFIX_ADDR/.test(error.message || '')) { $("er").textContent = err = "Ilagay ang buong address mo: Bahay/Street, Barangay, Lungsod at Probinsya."; return }
  if (error && role == "technician" && /database error|COOLFIX_/i.test(error.message || '')) { err = ''; $("er").innerHTML = BLK(''); return }
  if (error) { $("er").textContent = err = authErr(error); return }
  if (role == "technician") { const fs = {}; docKeys(CT).forEach(k => { if (FILES[k]) fs[k] = FILES[k] }); await stashDocs(e, { ct: CT, files: fs }) }
  if (role == "customer" && $("f_cid") && $("f_cid").files[0]) await stashDocs("cid:" + e, { file: $("f_cid").files[0] });
  sset = new Set(); PK = ''; CT = null; FILES = {}; UNDER = false; COID = ''; JOIN = null; localStorage.removeItem('cf_join'); SUF = { it: '', in: '', cn: '', ha: '', ad: '', pin: null };
  if (data.session) return start(data.session);
  mode = "login"; err = "";
  authView(`Halos tapos na! Nagpadala kami ng confirmation link sa <b>${esc(e)}</b>. I-click ito, tapos bumalik dito para mag-log in.`);
}
async function doLogin() {
  const e = $("f_e").value.trim().toLowerCase(), w = $("f_w").value;
  if (!e || !w) { $("er").textContent = err = "Ilagay ang email at password."; return }
  busy("go", true);
  const { data, error } = await withCaptcha(captchaToken => sb.auth.signInWithPassword({ email: e, password: w, options: { captchaToken } }));
  busy("go", false);
  if (error) {
    $("er").textContent = err = authErr(error);
    // Hindi pa confirmed: pwedeng ipadala ulit ang confirmation email
    if (/not confirmed/i.test(error.message || '') && sb.auth.resend) {
      $("er").insertAdjacentHTML("beforeend", ` <button type="button" class="chip" id="rsnd">Ipadala ulit ang confirmation</button>`);
      $("rsnd").onclick = async () => { const x = $("rsnd"); x.disabled = true; x.textContent = "Ipinapadala…"; const r = await withCaptcha(captchaToken => sb.auth.resend({ type: "signup", email: e, options: { captchaToken, emailRedirectTo: location.origin + location.pathname } })); x.remove(); $("er").textContent = err = r.error ? authErr(r.error) : `Naipadala ulit sa ${e}. Tingnan ang inbox at ang Spam o Promotions folder.` };
    }
    return
  }
  start(data.session);
}
async function doForgot() {
  const e = $("f_e").value.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(e)) { $("er").textContent = "Ilagay muna ang email mo sa itaas."; return }
  const { error } = await withCaptcha(captchaToken => sb.auth.resetPasswordForEmail(e, { captchaToken, redirectTo: redirect() }));
  if (error) { $("er").textContent = authErr(error); return }
  authView(`Nagpadala kami ng link sa <b>${esc(e)}</b> para makagawa ng bagong password.`);
}
function newPasswordView() {
  VIEW = "auth"; A.hidden = false; $("app").hidden = true; $("tabs").hidden = true;
  A.innerHTML = `<div class="panel au"><h2>Gumawa ng bagong password</h2><label>Bagong password (hindi bababa sa 8 character)<input id="np" type="password" autocomplete="new-password"></label><p class="err" id="er" role="alert"></p><button class="btn" id="ns">I-save ang password</button></div>`;
  $("ns").onclick = async () => {
    const w = $("np").value; if (w.length < 8) { $("er").textContent = "Masyadong maikli ang password."; return }
    const { error } = await sb.auth.updateUser({ password: w });
    if (error) { $("er").textContent = authErr(error); return }
    RECOVERY = false; history.replaceState(null, '', redirect());
    const { data } = await sb.auth.getSession(); start(data.session);
  };
}
async function doGoogle() {
  if (mode == "signup") localStorage.setItem("coolfix_pending", JSON.stringify({ role, services: [...sset], addr: ($("f_a")?.value || "").trim(), at: Date.now() }));
  else localStorage.removeItem("coolfix_pending");
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirect() } });
  if (error) $("er").textContent = authErr(error);
}
async function applyPending(p) {
  let pend = null; try { pend = JSON.parse(localStorage.getItem("coolfix_pending")) } catch (e) { }
  localStorage.removeItem("coolfix_pending");
  if (!pend || Date.now() - pend.at > 15 * 60e3 || Date.now() - new Date(p.created_at).getTime() > 15 * 60e3) return p;
  const upd = { addr: pend.addr || p.addr };
  if (pend.role == "technician" && p.role == "customer") { upd.role = "technician"; upd.services = pend.services }
  const { data } = await sb.from("profiles").update(upd).eq("id", p.id).select(PUB).single();
  return data ? { ...p, ...data } : p;
}

// ---------- Two-step login ng admin (124) ----------
// Password + 6-digit code mula sa Google Authenticator (Supabase MFA, TOTP). Sa admin lang ito; walang nagbabago sa customer, technician at company.
// Ang totoong bantay ay nasa server: hindi "admin" ang is_admin() hangga't walang code kapag may naka-set up na phone (supabase/124_admin_two_step.sql).
// MFAW: may nakabukas na setup o code screen bago makapasok. Hindi ito dapat ma-reset kapag lumipat ang admin sa Authenticator app at bumalik (nagpapadala ulit ng SIGNED_IN ang Supabase).
let MFAW = false;
const MFA_LATER = 864e5; // "Mamaya na": ipapaalala ulit pagkalipas ng 1 araw
const mfaErr = e => { const m = String(e?.message || e || ''); return /invalid totp|invalid.*code|code.*(expired|invalid)/i.test(m) ? 'Mali o luma na ang code. Ilagay ang bagong 6-digit code na nasa app ngayon. Kung ayaw pa rin, siguraduhing naka-automatic ang oras ng phone.' : authErr(e) };
async function mfaFactors() { const { data, error } = await sb.auth.mfa.listFactors(); if (error) throw error; const all = (data.all || []).filter(f => f.factor_type == 'totp'); return { ok: all.filter(f => f.status == 'verified'), un: all.filter(f => f.status != 'verified') } }
async function mfaLevel() { const { data, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); if (error) throw error; return data }
// true = may ipinakitang screen, kaya huwag munang ituloy ang pagpasok
async function mfaGate() {
  if ((await mfaLevel()).currentLevel == 'aal2') return false;
  const f = await mfaFactors();
  if (!f.ok.length && Date.now() - (+localStorage.getItem('cf_mfa_x') || 0) < MFA_LATER) return false;
  MFAW = true;
  if (f.ok.length) mfaCodeView(f.ok, mfaIn); else mfaIntro();
  return true;
}
async function mfaIn() { MFAW = false; const { data } = await sb.auth.getSession(); if (data.session) return start(data.session); mode = 'login'; err = ''; authView() }
async function mfaOut() { await sb.auth.signOut({ scope: 'local' }).catch(() => { }); MFAW = false; RECOVERY = false; mode = 'login'; err = ''; authView() }
function mfaShell(html) { VIEW = 'mfa'; A.hidden = false; $('app').hidden = true; if (!USER) $('tabs').hidden = true; A.innerHTML = `<div class='panel au' id='mfa'>${html}</div>`; scrollTo(0, 0) }
const mfaInput = `<label>6-digit code<input id='mfc' inputmode='numeric' autocomplete='one-time-code' maxlength='7' placeholder='123 456' style='font-size:24px;letter-spacing:4px;text-align:center'></label><p class='err' id='er' role='alert'></p>`;
// Ikinakabit ang code input: kusang nagpapadala kapag kumpleto na ang 6 na numero. check(code) ay nagbabalik ng error o null.
function mfaBind(check, done) {
  let on = false; const i = $('mfc'), b = $('mfgo');
  const go = async () => {
    const c = i.value.replace(/\D/g, ''); if (on) return;
    if (c.length != 6) { $('er').textContent = 'Ilagay ang 6 na numero mula sa Google Authenticator.'; return }
    on = true; b.disabled = true; $('er').textContent = ''; let e; try { e = await check(c) } catch (x) { e = x }
    on = false; if (!i.isConnected) return; b.disabled = false;
    if (e) { $('er').textContent = mfaErr(e); i.value = ''; i.focus(); return }
    done();
  };
  b.onclick = go; i.onkeydown = e => { if (e.key == 'Enter') go() }; i.oninput = () => { if (i.value.replace(/\D/g, '').length == 6) go() };
}
function mfaCodeView(fs, done) {
  mfaShell(`<h2>Two-step login</h2><p class='mute'>Buksan ang <b>Google Authenticator</b> sa phone mo at ilagay ang code ng <b>CoolFix Admin</b>.</p>${mfaInput}<button class='btn' id='mfgo'>Pumasok</button><button class='btn alt' id='mfno'>Bumalik sa log in</button><p class='mute' style='font-size:13px;margin-top:12px'>Nawala ang phone? Gamitin ang backup na phone kung meron. Kung wala, ang may-ari ng Supabase ang makakapag-reset nito.</p>`);
  // Puwedeng galing ang code sa alinman sa mga naka-set up na phone.
  mfaBind(async code => { let e = null; for (const f of fs) { ({ error: e } = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code })); if (!e || !/invalid/i.test(e.message || '')) break } return e }, done);
  $('mfno').onclick = mfaOut; $('mfc').focus();
}
function mfaIntro() {
  mfaShell(`<h2>I-on ang two-step login</h2><p>Para mas ligtas ang admin: bukod sa password, hihingi ng 6-digit code mula sa phone mo. Kahit may makaalam ng password mo, hindi sila makakapasok.</p><p class='mute'>Mga 2 minuto lang ito. Ihanda ang phone mo.</p><button class='btn' id='mfst'>I-set up ngayon</button><button class='btn alt' id='mflt'>Mamaya na</button>`);
  $('mfst').onclick = () => mfaSetup(mfaIn, mfaIntro);
  $('mflt').onclick = () => { localStorage.setItem('cf_mfa_x', Date.now()); mfaIn() };
}
// Bagong phone: QR (o setup key kung iisa ang phone at browser), tapos kumpirmahin gamit ang unang code.
async function mfaSetup(done, back) {
  mfaShell(`<p class='mute'>Inihahanda ang QR code…</p>`);
  let d;
  try {
    const f = await mfaFactors();
    for (const u of f.un) await sb.auth.mfa.unenroll({ factorId: u.id }); // mga setup na hindi natapos
    let n = 1; while (f.ok.some(x => x.friendly_name == 'Phone ' + n)) n++;
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Phone ' + n, issuer: 'CoolFix Admin' });
    if (error) throw error; d = data;
  } catch (e) {
    mfaShell(`<h2>Hindi na-set up</h2><p class='err' role='alert'>${esc(mfaErr(e))}</p><button class='btn' id='mfbk'>Bumalik</button>`); $('mfbk').onclick = back; return;
  }
  mfaShell(`<h2>I-set up ang Google Authenticator</h2><ol style='padding-left:20px;margin:8px 0'><li>I-install ang <b>Google Authenticator</b> sa phone mo: <a href='https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2' target='_blank' rel='noopener'>Android</a> o <a href='https://apps.apple.com/app/google-authenticator/id388497605' target='_blank' rel='noopener'>iPhone</a>.</li><li>Sa app, pindutin ang <b>+</b>, tapos <b>Scan a QR code</b>. I-scan ito:</li></ol>
  <div style='text-align:center'><img id='mfqr' alt='QR code para sa Google Authenticator' style='width:210px;height:210px;background:#fff;padding:10px;border-radius:12px'></div>
  <p class='mute' style='font-size:14px'>Nasa phone mo rin ba binuksan ang CoolFix? Hindi mo ma-scan ang sariling screen. Sa Google Authenticator, piliin ang <b>Enter a setup key</b> at i-paste ito (uri ng key: Time based):</p>
  <p style='display:flex;gap:8px;align-items:center;flex-wrap:wrap'><code id='mfky' class='notranslate' translate='no' style='overflow-wrap:anywhere;flex:1;min-width:0'></code><button class='chip' id='mfcp' type='button'>Kopyahin</button></p>
  <p class='note'>Isulat at itago ang setup key sa ligtas na lugar. Magagamit mo ito para ibalik ang code sa bagong phone kung mawala ang luma. Huwag itong ibigay kahit kanino.</p>
  <p style='margin:12px 0 0'><b>3.</b> Ilagay ang code na lumabas sa app:</p>${mfaInput}<button class='btn' id='mfgo'>I-on ang two-step login</button><button class='btn alt' id='mfbk'>Bumalik</button>`);
  const q = String(d.totp.qr_code || ''), i = q.indexOf(','); // raw SVG ang galing sa Supabase; i-encode para hindi maputol sa '#'
  $('mfqr').src = /^data:image\/svg\+xml;utf-8,/.test(q) ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(q.slice(i + 1)) : q;
  $('mfky').textContent = d.totp.secret;
  $('mfcp').onclick = async () => { try { await navigator.clipboard.writeText(d.totp.secret); $('mfcp').textContent = 'Nakopya' } catch (e) { getSelection().selectAllChildren($('mfky')) } };
  $('mfbk').onclick = back;
  mfaBind(async code => (await sb.auth.mfa.challengeAndVerify({ factorId: d.id, code })).error, done);
}
// Admin → Two-step login: tingnan, magdagdag ng backup na phone, o tanggalin.
async function mfaView() {
  mfaShell(`<p class='mute'>Naglo-load…</p>`);
  const out = () => { TAB = 'ov'; show() }; let f;
  try { f = await mfaFactors() } catch (e) { mfaShell(`<p class='err' role='alert'>${esc(mfaErr(e))}</p><button class='btn' id='mfbk'>Bumalik</button>`); $('mfbk').onclick = out; return }
  const L = f.ok;
  mfaShell(`<h2>Two-step login</h2>${L.length ? `<p class='note'><b>Naka-ON.</b> Hihingi ng code sa tuwing magla-log in ang admin.</p>${L.map(x => `<div class='rtr'><span><b>${esc(x.friendly_name || 'Phone')}</b><small class='mute'>Idinagdag noong ${dstr(x.created_at)}</small></span><button class='chip' type='button' data-mfx='${esc(x.id)}'>Tanggalin</button></div>`).join('')}${L.length < 2 ? `<p class='mute' style='margin-top:12px'>Magdagdag ng pangalawang phone bilang backup, para makapasok ka pa rin kung mawala ang una.</p>` : ''}` : `<p class='mute'>Naka-OFF. Password lang ang kailangan para makapasok sa admin.</p>`}
  <p class='err' id='er' role='alert'></p><button class='btn' id='mfad'>${L.length ? 'Magdagdag ng backup na phone' : 'I-set up ngayon'}</button><button class='btn alt' id='mfbk'>Bumalik sa Overview</button>`);
  $('mfbk').onclick = out; $('mfad').onclick = () => mfaSetup(mfaView, mfaView);
  A.querySelectorAll('[data-mfx]').forEach(b => b.onclick = async () => {
    if (!confirm(L.length > 1 ? 'Tanggalin ang phone na ito? Hindi na gagana ang mga code nito.' : 'Ito lang ang phone mo. Kapag tinanggal, mag-o-OFF ang two-step login at password na lang ang kailangan. Ituloy?')) return;
    b.disabled = true; const { error } = await sb.auth.mfa.unenroll({ factorId: b.dataset.mfx });
    if (error) { b.disabled = false; $('er').textContent = mfaErr(error); return }
    mfaView();
  });
}
// Reset ng password mula sa email: ayaw ng Supabase na palitan ang password ng may two-step login nang walang code, kaya code muna.
async function recoverView() {
  try { const l = await mfaLevel(); if (l.nextLevel == 'aal2' && l.currentLevel != 'aal2') { const f = await mfaFactors(); if (f.ok.length) return mfaCodeView(f.ok, newPasswordView) } } catch (e) { console.error(e) }
  newPasswordView();
}

// Wika: naka-save sa account (user_metadata.lang) para pareho sa lahat ng device. Kung pinili bago mag-log in, iyon ang masusunod.
const saveLang = l => { try { sb.auth.updateUser({ data: { lang: l } }).catch(() => { }) } catch (e) { } };
CFLang.onPick(l => { if (USER) saveLang(l); else sessionStorage.setItem('cf_lang_new', l) });
function langSync(u) {
  const nw = sessionStorage.getItem('cf_lang_new'), l = u && u.user_metadata && u.user_metadata.lang;
  if (nw) { sessionStorage.removeItem('cf_lang_new'); if (nw != l) saveLang(nw) } else if (l) CFLang.set(l);
}
let starting = false;
async function start(session) {
  if (!session || starting || MFAW || (USER && USER.id == session.user.id)) return;
  starting = true;
  try {
    A.innerHTML = `<div class="panel au"><p class="mute">Naglo-load…</p></div>`;
    wd = setTimeout(stuckView, 15000);
    let { data: p, error } = await sb.rpc("my_profile"); if (Array.isArray(p)) p = p[0];
    if (error || !p) { console.error("profile load", error); await sb.auth.signOut(); err = "Hindi ma-load ang account mo" + (error ? " (" + (error.code || "") + " " + error.message + ")" : " (walang profile)") + ". Subukan ulit o sabihan ang admin."; return authView() }
    if (p.role == "admin" && await mfaGate()) return;
    if (p.google) p = await applyPending(p);
    USER = p; langSync(session.user);
    if (p.role == "technician" && (p.doc_status || "kulang") == "kulang" && p.email) {
      const st = await takeDocs(p.email);
      if (st && st.files && (st.ct || st.files.vid)) { const e = await uploadDocs(st.ct, st.files); if (e) console.error(e); else dropDocs(p.email) }
    }
    if (p.role == "customer" && p.email && !(p.docs && p.docs.cid)) { const st = await takeDocs("cid:" + p.email); if (st && st.file) { const e = await uploadCustId(st.file); if (e) console.error(e); else dropDocs("cid:" + p.email) } }
    await Promise.all([loadSettings(), loadTX(), loadConvs()]);
    await loadAvs().catch(() => {});
    await enter();
  } catch (e) {
    console.error(e); USER = null; err = "May error habang naglo-load: " + (e.message || e); authView();
  } finally { starting = false; clearTimeout(wd) }
}
// Kapag natagalan ang pag-load (hal. lumang login link o mahinang internet): may paraan para makaalis.
let wd = null;
const clearAuthHash = () => { if (/access_token=|refresh_token=|error_description=/.test(location.hash) && !RECOVERY) history.replaceState(null, '', location.pathname + location.search) };
function stuckView() {
  if (!starting || USER) return;
  A.hidden = false; $("app").hidden = true;
  A.innerHTML = `<div class="panel au"><h2>Natatagalan ang pag-load</h2><p class="mute">Baka mahina ang internet, o luma na ang login link na binuksan mo.</p><button class="btn" id="sk1">Subukan ulit</button><button class="btn alt" id="sk2">Mag-log out at mag-log in ulit</button></div>`;
  $("sk1").onclick = () => location.replace(location.pathname);
  $("sk2").onclick = () => { try { Object.keys(localStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => localStorage.removeItem(k)) } catch (e) { } location.replace(location.pathname) };
}
// Pagbalik mula sa PayMongo checkout (?topup=ok o ?topup=cancel)
{ const q = new URLSearchParams(location.search).get('topup'); if (q == 'ok' || q == 'cancel') { PMRET = q; history.replaceState(null, '', location.pathname) } }
async function enter() {
  const u = USER; err = "";
  $("who").textContent = first(u.name) + " · " + roleName(u); $("lo").hidden = false;
  subscribe(); techPoll(); { const dk = u.role == 'admin' || u.role == 'company'; document.body.classList.toggle('adm', dk); document.documentElement.style.background = dk ? '#091233' : '' }
  TAB = u.role == "customer" ? "find" : u.role == "admin" ? "ov" : u.role == "company" ? "co" : "dash"; CUR = null;
  if (u.role == "customer") {
    await Promise.all([loadTechs(), loadStats(), loadReports(), loadMine(), loadSR(), loadCerts(), loadSaved(), loadEdits(), loadTCO(), loadLoy()]); const rn = await autoRef(), pn = await initPromo(); show(); initGM(); addrPin(); if (rn) alertNote2(rn); if (pn) alertNote2(pn);
    useRegion(); getLoc().then(p => { if (p) { C = p; CK = true; useRegion(); custPing(); TECHS.forEach(place); if (VIEW == "home") home(); if (GL) mapMe() } });
  } else if (u.role == "admin") { await Promise.all([loadProfiles(), loadTechs(), loadTopups(), loadReports(), loadInstalls(), loadPromo(), loadComps(), loadSR(), loadCerts(), loadRFQ(), loadCB(), loadARemit()]); ARFAT = Date.now(); show(); admPins(); admAuto() }
  else if (u.role == "company") { REMIT = null; await Promise.all([loadCo(), loadSR(), loadWallet(), loadRemit(), loadTP(), loadEn(), loadNotes()]); show() }
  else { REMIT = null; REMIT_AT = Date.now(); await loadPayer(); await Promise.all([loadWallet(), loadSR(), loadCerts(), loadReports(), loadEdits(), loadRemit(), loadTP(), loadEn(), loadNotes()]); syncWatch(); { const k = techPending(); if (k) nag(k) } if (PMRET) TAB = 'wl'; show(); if (PMRET) { const r = PMRET; PMRET = ''; A.firstElementChild.insertAdjacentHTML('afterbegin', r == 'ok' ? `<p class="note">Salamat! Papasok ang credits sa wallet mo sa loob ng ilang segundo, kapag nakumpirma na ng PayMongo ang bayad.</p>` : `<p class="note">Hindi natuloy ang bayad. Walang nabawas sa iyo. Pwede mong subukan ulit.</p>`) } }
  deepLink();
  if (u.role != 'admin') pushSub(false).then(r => { if (r == 'on' && (VIEW == 'dash' || VIEW == 'me' || VIEW == 'track')) document.querySelectorAll('.pushb').forEach(x => x.remove()) });
}
// Paalala sa itaas ng kasalukuyang view (berde)
function alertNote2(h) { const p = $("app").hidden ? (A.firstElementChild || A) : $("panel"); p.insertAdjacentHTML("afterbegin", `<p class="note wty">${h}</p>`) }
$("lo").onclick = async () => { stopWatch(); DDO = false; FOLD = {}; NOTES = []; NTE = null; NTSEEN = {}; if (NTT) { clearInterval(NTT); NTT = null } stopNag(); JOBS = null; TCTP = null; ENS = []; ENF = null; ENPIN = null; ENPRE = null; JOBK = ''; JOF.tech = ''; COR = {}; SAVED = []; WANT = null; BCO = null; TSQ = ''; TSR = null; TSC = null; TSE = ''; TCO = null; TCO_AT = 0; EDITS = []; EDT = null; ncKill(); cmKill(); NC.pts = []; NC.at = 0; IFILES = []; PINGAT = 0; ALLT = []; if (channel) sb.removeChannel(channel); channel = null; await pushOff(); await sb.auth.signOut(); CREDITS = []; REFS = []; MYREF = null; PPROMO = null; TPROMOS = []; PAYER = null; CO = null; COMPS = []; COLD = false; COS = null; REFC = ''; PLANS = []; USER = null; TRACK = null; document.body.classList.remove("adm"); document.documentElement.style.background = ""; mode = "login"; role = "customer"; cat = null; CART = []; CT = null; FILES = {}; RE = false; authView() };

// ---------- Navigation ----------
// Panig ko sa usapan: 't' kapag ako ang tech_id (technician, o company na kinausap ng customer, 113), 'c' kapag customer_id.
const rk = c => c && c.tech_id == USER.id ? 't' : c && c.customer_id == USER.id ? 'c' : USER.role == 'customer' || USER.role == 'company' ? 'c' : 't';
const myRead = c => new Date(rk(c) == 'c' ? c.read_c : c.read_t).getTime();
const unreadOf = c => c.m.filter(m => m.f != rk(c) && m.ts > myRead(c)).length;
const unreadN = () => USER && USER.role != 'admin' ? CONVS.reduce((n, c) => n + unreadOf(c), 0) : 0;
// ---------- Notifications ----------
// Galing sa mga booking mismo ang listahan (walang hiwalay na table). Naka-save sa device kung hanggang kailan nabasa.
const NMSG = { Tinanggap: b => `Tinanggap ni ${first(b.tech_name)} ang booking mo`, 'Papunta na': b => `Papunta na si ${first(b.tech_name)}`, 'Dumating na': b => `Dumating na si ${first(b.tech_name)}`, Natapos: b => `Tapos na ang trabaho ni ${first(b.tech_name)}`, Tinanggihan: b => 'Hindi available ang technician. I-book ulit at hahanap ang app ng iba.' };
const NKEY = () => 'cf_nread_' + USER.id, tms = x => new Date(x).getTime();
function notifs() {
  if (!USER || USER.role == 'admin') return [];
  const c = USER.role == 'customer', L = [];
  TX.filter(b => c ? b.customer_id == USER.id : b.tech_id == USER.id).forEach(b => {
    if (c) { if (NMSG[b.st]) L.push({ id: b.id, ts: tms(b.updated_at), k: b.st, t: NMSG[b.st](b), s: b.svc + (b.st == 'Tinanggap' && bWhen(b) ? ' · ' + bWhen(b) : '') }) }
    else {
      L.push({ id: b.id, ts: b.ts, k: 'Bago', t: `Bagong booking mula kay ${first(b.cust_name)}`, s: b.svc + ' · ' + (b.sched_at ? bWhen(b) : 'Ngayon na') });
      if (b.st == 'Kinansela') L.push({ id: b.id, ts: tms(b.updated_at), k: 'Kinansela', t: `Kinansela ni ${first(b.cust_name)} ang booking`, s: b.svc });
    }
  });
  enNotifs().forEach(n => L.push(n));
  ntNotifs().forEach(n => L.push(n));
  REPS.filter(x => x.reporter_id == USER.id && x.status != 'bago').forEach(x => L.push({ rep: x.id, ts: tms(x.updated_at), k: x.status == 'naresolba' ? 'Natapos' : 'Tinanggap', t: `Report ${x.code}: ${RPS[x.status]}`, s: x.admin_note || RCAT[x.cat] }));
  return L.sort((a, b) => b.ts - a.ts).slice(0, 30);
}
const nRead = () => { let v = +localStorage.getItem(NKEY()); if (!v) { v = Date.now(); localStorage.setItem(NKEY(), v) } return v };
const nUnread = () => { const r = nRead(); return notifs().filter(n => n.ts > r).length };
const BELL = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
function bell() {
  const b = $("bell"); if (!b) return;
  if (!USER || USER.role == 'admin') { b.hidden = true; npop([]); return }
  const r = nRead(), U = notifs().filter(x => x.ts > r), n = U.length; b.hidden = false; b.innerHTML = BELL + (n ? `<i>${n > 9 ? '9+' : n}</i>` : '');
  b.classList.toggle('ring', n > 0); npop(U); // gumagalaw ang bell at nakalabas ang pop-up hangga't may hindi pa nababasa
  b.setAttribute('aria-label', n ? `Notification, ${n} bago` : 'Notification'); b.onclick = notifPanel;
}
function openNotif(n) {
  if (n.rep) { TAB = 'cs'; CUR = null; show(); return }
  if (n.ly) { TAB = 'ly'; CUR = null; show(); return }
  if (n.nt) { TAB = 'nt'; CUR = null; show(); setTimeout(() => ntGo(n.nt), 50); return }
  if (n.en) { TAB = 'en'; CUR = null; show(); setTimeout(() => enGo(n.en), USER.role == 'company' ? 400 : 50); return }
  if (n.qr) { TAB = USER.role == 'customer' ? 'find' : 'dash'; CUR = null; TRACK = null; show(); return }
  const b = TX.find(x => x.id == n.id); if (!b) return;
  if (USER.role == 'customer') { TAB = 'find'; TRACK = b; show() }
  else { TAB = 'dash'; CUR = null; show(); const c = $("job-" + b.id); if (c) { c.scrollIntoView({ behavior: "smooth", block: "center" }); c.classList.add("flash"); setTimeout(() => c.classList.remove("flash"), 1500) } }
}
function notifPanel() {
  const r = nRead(), L = notifs(), d = document.createElement("div"); d.className = "sheet-bg"; d.id = "nsh";
  const ask = pushBox();
  d.innerHTML = `<div class="sheet nsheet" role="dialog" aria-modal="true" aria-labelledby="nst"><div class="nhd"><h2 id="nst">Notification</h2><button class="chip" id="nx">Isara</button></div>
  ${ask}
  ${L.length ? L.map((n, i) => `<button class="nrow${n.ts > r ? ' new' : ''}" data-n="${i}"><span class="nic ${n.k == 'Tinanggihan' || n.k == 'Kinansela' ? 'no' : n.k == 'Natapos' ? 'ok' : ''}">${BELL}</span><span class="nt"><b>${esc(n.t)}</b><small>${esc(n.s)}</small><small>${dstr(n.ts)} · ${tlabel(n.ts)}</small></span></button>`).join('') : `<p class="mute">${USER.role == 'customer' ? 'Lalabas dito kapag tinanggap o may update ang technician sa booking mo.' : 'Lalabas dito ang mga bagong booking ng customer.'}</p>`}</div>`;
  document.body.appendChild(d);
  localStorage.setItem(NKEY(), Date.now()); bell();
  const close = () => d.remove();
  d.onclick = e => { if (e.target == d) close() };
  $("nx").onclick = close;
  bindPush();
  d.querySelectorAll("[data-n]").forEach(b => b.onclick = () => { close(); openNotif(L[b.dataset.n]) });
}
// Alerto habang bukas ang app: banner sa itaas, tunog, vibrate, at notification ng device kung pinayagan.
function liveNote(b, was, wq) {
  if (!USER || USER.role == 'admin') return;
  let n = null; const qch = wq != null && wq != b.q_status;
  if (USER.role == 'technician' && b.tech_id == USER.id) {
    if (was == null && b.st == 'Bago') n = { t: `Bagong booking mula kay ${first(b.cust_name)}`, s: b.svc + ' · ' + (b.sched_at ? bWhen(b) : 'Ngayon na') };
    else if (b.st == 'Kinansela' && was != 'Kinansela') n = { t: `Kinansela ni ${first(b.cust_name)} ang booking`, s: b.svc };
    else if (qch && b.q_status == 'aprubado') n = { t: `Inaprubahan ni ${first(b.cust_name)} ang quote mo`, s: `Bagong total: ${fmt(total(b))}` };
    else if (qch && b.q_status == 'tinanggihan') n = { t: `Hindi inaprubahan ni ${first(b.cust_name)} ang quote`, s: `${qsg(b.q_amt)} · ${b.q_note}` };
  } else if (USER.role == 'customer' && b.customer_id == USER.id && qch && b.q_status == 'hinihintay') n = { t: `May quote si ${first(b.tech_name)}: ${qsg(b.q_amt)}`, s: b.q_note + ' · Buksan para aprubahan o tanggihan' };
  else if (USER.role == 'customer' && b.customer_id == USER.id && was != b.st && NMSG[b.st]) n = { t: NMSG[b.st](b), s: b.svc };
  if (!n) return;
  n.id = b.id; toast(n); bell();
  if (USER.role == 'technician' && was == null && b.st == 'Bago') nag('job');
  else if (USER.role == 'customer' && was != b.st) { if (b.st == 'Tinanggap' || (b.st == 'Papunta na' && was == 'Bago')) say(VC.acc); else if (b.st == 'Dumating na') say(VC.arr) }
  try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(.15, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + .4); o.start(); o.stop(a.currentTime + .4) } catch (e) { }
  try { navigator.vibrate && navigator.vibrate([150, 80, 150]) } catch (e) { }
  try { if (!PUSHED && "Notification" in window && Notification.permission == "granted" && document.hidden) new Notification(cfT(n.t), { body: cfT(n.s), icon: "img/logo.png", tag: "cf-" + b.id }) } catch (e) { }
}
function toast(n) {
  const old = $("toast"); if (old) old.remove();
  const d = document.createElement("div"); d.id = "toast"; d.className = "toast"; d.setAttribute("role", "alert");
  d.innerHTML = `<button class="tgo" type="button"><span class="nic">${BELL}</span><span class="nt"><b>${esc(n.t)}</b><small>${esc(n.s)}</small></span></button><button class="tx" type="button" aria-label="Isara">×</button>`;
  d.querySelector(".tgo").onclick = () => { d.remove(); if (USER) { localStorage.setItem(NKEY(), Date.now()); bell() } openNotif(n) };
  d.querySelector(".tx").onclick = () => d.remove();
  document.body.appendChild(d); setTimeout(() => d.remove(), 10000);
}
// Pop-up sa itaas ng dashboard (customer at technician): nananatili hangga't may hindi pa nababasang notification.
// Nasa loob ng page (hindi nakapatong), kaya hindi nito natatakpan ang mga button.
function npop(L) {
  let d = $("npop"); const t = $("tabs");
  if (!USER || USER.role == 'admin' || !L.length || !t || t.hidden) { if (d) d.remove(); return }
  if (!d) { d = document.createElement("button"); d.id = "npop"; d.type = "button"; d.className = "npop"; t.after(d) }
  const h = `<span class="nic">${BELL}</span><span class="nt"><b>${L.length == 1 ? 'May bagong notification ka' : `May ${L.length} bagong notification ka`}</b><small>${esc(L[0].t)}</small></span><span class="ngo">Tingnan</span>`;
  if (d.dataset.h != h) { d.dataset.h = h; d.innerHTML = h; d.classList.remove("pop"); void d.offsetWidth; d.classList.add("pop") }
  d.onclick = () => L.length == 1 ? (localStorage.setItem(NKEY(), Date.now()), bell(), openNotif(L[0])) : notifPanel();
}
function tabList() {
  const c = USER.role == 'customer', ad = USER.role == 'admin';
  if (USER.role == 'company') return [['co', 'Dashboard'], ['en', 'Endorse'], ['nt', 'Notes'], ['chat', 'Mensahe'], ['jo', 'Job orders'], ['tr', 'Report'], ['wl', 'Wallet'], ['pm', 'Promo'], ['rt', 'Presyo'], ['me', 'Account']];
  return ad ? [['ov', 'Overview'], ['bk', 'Bookings'], ['vq', 'VRV/VRF'], ['rq', 'Requirements'], ['cp', 'Company'], ['wl', 'Wallet'], ['tx', 'Transaction'], ['tt', 'Technician'], ['cu', 'Customers'], ['rp', 'Reports'], ['pm', 'Promo'], ['sv', 'Serbisyo'], ['pr', 'Base price'], ['rg', 'Rate guide']] : c ? [['find', 'Hanapin'], ['rg', 'Rate guide'], ['chat', 'Mensahe'], ['cs', 'Report'], ['ly', 'Loyalty card'], ['me', 'Account']] : [['dash', 'Dashboard'], ...(enMine() ? [['en', 'Endorsement']] : []), ['nt', 'Notes'], ['wl', 'Wallet'], ['rg', 'Rate guide'], ['chat', 'Mensahe'], ['cs', 'Incident'], ['me', 'Account']];
}
const ICON = { bk: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M8 14l2 2 4-4"/>', vq: '<rect x="3" y="5" width="18" height="8" rx="2"/><path d="M7 17v3M12 17v3M17 17v3M7 9h10"/>', co: '<path d="M3 21V7l6-4v18M9 21h12V10l-6-3M13 12h4M13 16h4M5 9h2M5 13h2M5 17h2"/>', cp: '<path d="M3 21V7l6-4v18M9 21h12V10l-6-3M13 12h4M13 16h4M5 9h2M5 13h2M5 17h2"/>', pm: '<path d="M20 12l-8 8-9-9V3h8zM7.5 7.5h.01M15 9l-6 6M9.5 9.5h.01M14.5 14.5h.01"/>', cu: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>', cs: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v6M12 16.5v.01"/>', rp: '<path d="M5 21V4h11l-1.5 4L16 12H5"/>', ov: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>', rq: '<path d="M14 3H6v18h12V7zM14 3v4h4M9 13l2 2 4-4"/>', tx: '<path d="M4 6h16M4 12h16M4 18h10"/>', tt: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11l2 2 4-4"/>', sv: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>', pr: '<path d="M20 12l-8 8-9-9V3h8zM7.5 7.5h.01"/>', rg: '<path d="M4 4h12l4 4v12H4zM8 12h8M8 16h5"/>', wl: '<path d="M3 7h16v12H3zM3 7l12-4v4M15 13h2"/>' };
// Sidebar icons ng company (iba ang 'me' ng customer/technician na walang icon).
ICON.en = '<path d="M4 12h12M12 6l6 6-6 6"/><circle cx="20" cy="5" r="2"/>';
ICON.ly = '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M12 8.5l1.1 2.2 2.4.3-1.8 1.7.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.7 2.4-.3z"/>';
ICON.nt = '<path d="M6 3h9l4 4v14H6zM15 3v4h4M9 11h7M9 15h7M9 19h4"/>';
const COIC = { en: '<path d="M4 12h12M12 6l6 6-6 6"/><circle cx="20" cy="5" r="2"/>', jo: '<path d="M9 3h6v3H9zM6 5H4v16h16V5h-2M8 11h8M8 15h6"/>', tr: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', rt: ICON.pr, me: ICON.cu, chat: '<path d="M4 5h16v11H8l-4 4z"/>' };
const tic = k => (USER.role == 'company' && COIC[k]) || ICON[k];
function tabsBar() {
  bell(); const nb = $('tabs'), ad = USER.role == 'admin'; nb.hidden = false;
  nb.innerHTML = tabList().map(([k, l]) => `<button class='tab' aria-pressed='${TAB == k}' data-t='${k}'>${tic(k) ? `<svg class="ti" viewBox="0 0 24 24" aria-hidden="true">${tic(k)}</svg>` : ''}<span>${l}</span>${k == 'chat' && unreadN() ? ' <i class="dot"></i>' : ''}${k == 'ly' && lyReady().length ? ' <i class="dot"></i>' : ''}${k == 'rq' && (PROFILES.some(u => u.role == 'technician' && u.doc_status == 'sinusuri') || CERTS.some(c => c.status == 'sinusuri')) ? ' <i class="dot"></i>' : ''}${k == 'rp' && REPS.some(x => x.status == 'bago') ? ' <i class="dot"></i>' : ''}${k == 'vq' && rfqNew() ? ` <i class="badge">${rfqNew()}</i>` : ''}${k == 'cp' && COMPS.some(x => x.status == 'sinusuri') ? ' <i class="dot"></i>' : ''}${k == 'co' && CO && CO.techs.some(t => !t.ok) ? ' <i class="dot"></i>' : ''}${k == 'cs' && REPS.some(x => x.status != 'bago' && x.admin_note && tms(x.updated_at) > nRead()) ? ' <i class="dot"></i>' : ''}${k == 'wl' && (ad ? TOPS.some(x => x.status == 'sinusuri') : wLow()) ? ' <i class="dot"></i>' : ''}${k == 'en' && USER.role == 'technician' && enNew() ? ` <i class="badge">${enNew()}</i>` : ''}</button>`).join('');
  nb.querySelectorAll('button').forEach(b => b.onclick = () => { TAB = b.dataset.t; CUR = null; if (TAB == 'find') TRACK = null; show() });
}
function show() {
  ncPark();
  const c = USER.role == 'customer', ad = USER.role == 'admin';
  tabsBar();
  const mapTab = c && TAB == 'find';
  $('app').hidden = !mapTab; A.hidden = mapTab;
  if (mapTab) return TRACK ? trackView() : home();
  if (TAB == 'rg') { VIEW = "rg"; rateGuide() }
  else if (USER.role == 'company') TAB == 'me' ? coAccount() : TAB == 'rt' ? coRates() : TAB == 'jo' ? coJobs() : TAB == 'tr' ? coReport() : TAB == 'en' ? coEndorse() : TAB == 'nt' ? notesView() : TAB == 'wl' ? walletView() : TAB == 'pm' ? techPromo() : TAB == 'chat' ? (CUR ? chatView() : inbox()) : coDash();
  else if (ad) adminView();
  else if (TAB == 'chat') CUR ? chatView(1) : inbox();
  else if (TAB == 'me') profile();
  else if (TAB == 'cs') USER.role == 'technician' ? incidentView() : reportView();
  else if (TAB == 'ly' && USER.role == 'customer') loyaltyView();
  else if (TAB == 'wl') walletView();
  else if (TAB == 'en' && enMine()) techEn();
  else if (TAB == 'nt') notesView();
  else techDash();
}

// ---------- Customer: find & book (cart) ----------
// CART: mga napiling serbisyo { c: kategorya, t: pangalan ng kategorya, m: uri ng technician, n: serbisyo, p: presyo, q: dami }
let CART = [];
// Serbisyong may sukat (sqm, araw, point, piraso, tangke): ita-type ang dami.
const unitOf = n => (String(n || '').match(/\(kada (sqm|araw|point|piraso|tangke|metro|butas|set|ft|camera|drop|unit)\)$/) || [])[1] || '';
const cartN = () => CART.reduce((n, x) => n + (unitOf(x.n) ? 1 : x.q), 0), cartSum = () => CART.reduce((n, x) => n + cpOf(x) * x.q, 0);
const needTags = () => [...new Set(CART.length ? CART.map(x => x.m) : cat ? [cat.m || cat.k] : [])];
// Kapag walang napiling serbisyo ang technician (hal. nag-sign up gamit ang Google), ituring na kaya niya lahat.
const canDo = (t, tag) => { const have = t.s.map(x => String(x).toLowerCase().trim()); return !have.length || (SVM[tag] || [tag]).some(x => have.includes(x.toLowerCase())) };
const hasLoc = t => t.lat != null && t.lng != null;
const kmTxt = t => hasLoc(t) ? `${dist(t).toFixed(1)} km<small>~${eta(t)} min</small>` : `<small>Hindi pa alam<br>ang lokasyon</small>`;
// #10/#14: nasa oras ng iskedyul niya ang technician, at pasok ang customer sa radius niya.
const techOk = t => availOk(t.avl) && (!t.rad || !CK || !hasLoc(t) || dist(t) <= t.rad);
function list() { const tags = needTags(); return TECHS.filter(t => t.online && techOk(t) && tags.every(g => canDo(t, g))).sort((a, b) => (hasLoc(a) ? 0 : 1) - (hasLoc(b) ? 0 : 1) || dist(a) - dist(b)) }
function cartAdd(c, x) { if (isSoon(c)) return; const i = CART.findIndex(y => y.c == c.k && y.n == x[0]); if (i >= 0) CART[i].q++; else CART.push({ c: c.k, t: c.t, m: c.m || c.k, n: x[0], p: x[1], q: 1 }) }
const cartLine = x => `${x.t}: ${x.n}${x.q > 1 ? ' ×' + x.q : ''}`;
function cartBox(editable) {
  if (!CART.length) return '';
  return `<div class="cart" id="cart"><div class="cart-h"><b><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 4h2l2.4 11h11l2-8H6.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="19" r="1.6" fill="currentColor"/><circle cx="17" cy="19" r="1.6" fill="currentColor"/></svg> Cart mo</b><span class="mute">${cartN()} serbisyo</span></div>
  ${CART.map((x, i) => `<div class="ci"><div><b>${esc(x.n)}</b><small>${esc(x.t)} · ${fmt(cpOf(x))} ${unitOf(x.n) ? 'kada ' + unitOf(x.n) : 'bawat isa'}</small></div>${editable && unitOf(x.n) ? `<div class="qty"><input type="number" class="qn" data-qn="${i}" min="1" max="200" step="1" inputmode="numeric" value="${x.q}" aria-label="Ilang ${unitOf(x.n)} ang ${esc(x.n)}"><small>${unitOf(x.n)}</small><button class="chip" data-cq="${i}" data-d="-${x.q}" aria-label="Alisin ang ${esc(x.n)}">×</button></div>` : editable ? `<div class="qty"><button class="chip" data-cq="${i}" data-d="-1" aria-label="Bawasan ang ${esc(x.n)}">−</button><span>${x.q}</span><button class="chip" data-cq="${i}" data-d="1" aria-label="Dagdagan ang ${esc(x.n)}">+</button></div>` : `<span class="mute">×${x.q}</span>`}<b class="ca">${fmt(x.p * x.q)}</b></div>`).join('')}
  <div class="ci tot"><span>Subtotal ng serbisyo</span><b>${fmt(cartSum())}</b></div>${FEE ? `<div class="ci tot"><span>Booking fee <small class="mute">(para sa CoolFix app)</small></span><b>${fmt(FEE)}</b></div>` : ''}
  <div class="ci tot big"><span>Tinatayang total</span><b>${fmt(cartSum() + FEE)}</b></div>${editable ? `<p class="mute" style="font-size:12px;margin:4px 0 0">Idadagdag ang Home Service fee at iba pang singil sa susunod na hakbang.</p>` : ''}</div>`;
}
function pins() {
  $("pins").innerHTML = list().map((t, i) => `<g class="pin" tabindex="0" data-i="${esc(t.id)}"><circle cx="${t.x}" cy="${t.y}" r="${sel === t ? 4.4 : 3.4}" fill="var(--orange)" stroke="#fff" stroke-width="1"/>${USER && USER.role == 'customer' ? '' : `<text x="${t.x}" y="${t.y + 1.2}" text-anchor="middle" font-size="3" font-weight="700" fill="#fff">${esc(ini(t.n)[0])}</text>`}</g>`).join("");
  if (!USER || USER.role != 'customer') document.querySelectorAll(".pin").forEach(p => { p.onclick = () => pick(TECHS.find(t => t.id == p.dataset.i)); p.onkeydown = e => { if (e.key == "Enter") p.onclick() } }); if (GL) gpins();
}
const myBookings = () => TX.filter(x => x.customer_id == USER.id);
// #13 (068): kapag may technician nang tumanggap ng booking mo, hindi ka muna makakapag-book ulit,
// hangga't hindi natatapos o nakakansela (ikaw man o ang technician ang nagkansela).
const LOCKST = ["Tinanggap", "Papunta na", "Dumating na"];
const bookLock = () => USER && USER.role == 'customer' ? myBookings().find(x => LOCKST.includes(x.st) && !x.warranty_of) || null : null;
const lockNote = b => `<div class="note bkl" role="status"><b>May tinanggap ka nang booking kay ${esc(first(b.tech_name))}.</b><br>Hindi ka muna makakapag-book ulit hangga't hindi ito natatapos. Kung kailangan mong magpalit, i-cancel muna ang booking na ito. <button class="chip" data-bkl="${esc(b.id)}">Tingnan ang booking</button></div>`;
const bindLock = (el, b) => el.querySelectorAll("[data-bkl]").forEach(x => x.onclick = () => { TRACK = b; trackView() });
function homeStats() { const s = $("hstats"); if (s) s.innerHTML = statsHtml() }
const statsHtml = () => `<div><b>${myBookings().length}</b><small>Booking mo</small></div><div><b>${TECHS.filter(t => t.online).length}</b><small>Online na technician</small></div><div><b>${unreadN()}</b><small>Bagong mensahe</small></div>`;
// ---------- Larawan ng aircon, ref at washing machine (sariling drawing, walang brand) ----------
const IMS = 'fill="#fff" stroke="#0C2370" stroke-width="2.5" stroke-linejoin="round"', IML = 'stroke="#0C2370" stroke-width="2" stroke-linecap="round"', IMB = 'fill="#CFE0F7"';
const APPL = {
  win: `<rect x="18" y="16" width="84" height="58" rx="5" ${IMS}/><rect x="24" y="22" width="22" height="46" rx="3" ${IMB}/><circle cx="35" cy="32" r="4" fill="#2F7FE0"/><rect x="29" y="42" width="12" height="4" rx="2" fill="#0C2370"/><rect x="29" y="50" width="12" height="4" rx="2" fill="#0C2370"/>${[28, 36, 44, 52, 60].map(y => `<line x1="54" y1="${y}" x2="96" y2="${y}" ${IML}/>`).join('')}`,
  split: `<rect x="8" y="22" width="104" height="34" rx="12" ${IMS}/><line x1="18" y1="47" x2="102" y2="47" ${IML}/><circle cx="98" cy="32" r="2.5" fill="#2F7FE0"/>${[30, 52, 74, 96].map(x => `<path d="M${x - 6} 64 q4 6 0 12 q-4 6 0 12" fill="none" stroke="#2F7FE0" stroke-width="2" stroke-linecap="round"/>`).join('')}`,
  floor: `<rect x="40" y="6" width="40" height="80" rx="7" ${IMS}/>${[16, 22, 28, 34].map(y => `<line x1="47" y1="${y}" x2="73" y2="${y}" ${IML}/>`).join('')}<rect x="50" y="44" width="20" height="8" rx="2" ${IMB}/><circle cx="60" cy="64" r="2.5" fill="#2F7FE0"/>`,
  cassette: `<line x1="6" y1="10" x2="114" y2="10" stroke="#9BB3DB" stroke-width="3"/><rect x="28" y="14" width="64" height="64" rx="6" ${IMS}/><rect x="44" y="30" width="32" height="32" rx="3" ${IMB}/><rect x="34" y="20" width="52" height="5" rx="2" fill="#0C2370"/><rect x="34" y="67" width="52" height="5" rx="2" fill="#0C2370"/><rect x="34" y="28" width="5" height="36" rx="2" fill="#0C2370"/><rect x="81" y="28" width="5" height="36" rx="2" fill="#0C2370"/>`,
  ref1: `<rect x="38" y="4" width="44" height="82" rx="6" ${IMS}/><line x1="38" y1="26" x2="82" y2="26" ${IML}/><line x1="74" y1="12" x2="74" y2="20" ${IML} stroke-width="3"/><line x1="74" y1="34" x2="74" y2="52" ${IML} stroke-width="3"/>`,
  ref2: `<rect x="36" y="4" width="48" height="82" rx="6" ${IMS}/><line x1="36" y1="32" x2="84" y2="32" ${IML}/><line x1="76" y1="14" x2="76" y2="26" ${IML} stroke-width="3"/><line x1="76" y1="40" x2="76" y2="60" ${IML} stroke-width="3"/>`,
  sbs: `<rect x="24" y="4" width="72" height="82" rx="6" ${IMS}/><line x1="60" y1="4" x2="60" y2="86" ${IML}/><rect x="32" y="18" width="18" height="16" rx="2" ${IMB}/><line x1="54" y1="36" x2="54" y2="56" ${IML} stroke-width="3"/><line x1="66" y1="36" x2="66" y2="56" ${IML} stroke-width="3"/>`,
  french: `<rect x="24" y="4" width="72" height="82" rx="6" ${IMS}/><line x1="60" y1="4" x2="60" y2="54" ${IML}/><line x1="24" y1="54" x2="96" y2="54" ${IML}/><line x1="54" y1="22" x2="54" y2="42" ${IML} stroke-width="3"/><line x1="66" y1="22" x2="66" y2="42" ${IML} stroke-width="3"/><line x1="48" y1="62" x2="72" y2="62" ${IML} stroke-width="3"/>`,
  chest: `<rect x="14" y="34" width="92" height="50" rx="6" ${IMS}/><line x1="14" y1="46" x2="106" y2="46" ${IML}/><line x1="50" y1="40" x2="70" y2="40" ${IML} stroke-width="3"/><path d="M60 56v18M52 60l16 10M68 60l-16 10" stroke="#2F7FE0" stroke-width="2" stroke-linecap="round"/>`,
  upright: `<rect x="38" y="4" width="44" height="82" rx="6" ${IMS}/><line x1="74" y1="16" x2="74" y2="40" ${IML} stroke-width="3"/><path d="M56 40v20M47 45l18 10M65 45l-18 10" stroke="#2F7FE0" stroke-width="2" stroke-linecap="round"/>`,
  comm: `<rect x="30" y="4" width="60" height="82" rx="5" ${IMS}/><rect x="30" y="4" width="60" height="12" rx="5" fill="#2F7FE0"/><rect x="36" y="20" width="48" height="60" rx="2" ${IMB}/>${[36, 52, 66].map(y => `<line x1="36" y1="${y}" x2="84" y2="${y}" ${IML}/>`).join('')}<line x1="80" y1="40" x2="80" y2="60" ${IML} stroke-width="3"/>`,
  top: `<rect x="28" y="18" width="64" height="68" rx="6" ${IMS}/><rect x="28" y="18" width="64" height="14" rx="6" ${IMB}/><circle cx="38" cy="25" r="3" fill="#0C2370"/><rect x="58" y="22" width="26" height="6" rx="2" fill="#2F7FE0"/><path d="M34 12 h52" stroke="#0C2370" stroke-width="2.5" stroke-linecap="round"/><ellipse cx="60" cy="56" rx="20" ry="6" fill="none" stroke="#9BB3DB" stroke-width="2" stroke-dasharray="4 3"/>`,
  front: `<rect x="28" y="6" width="64" height="80" rx="6" ${IMS}/><line x1="28" y1="20" x2="92" y2="20" ${IML}/><circle cx="38" cy="13" r="3" fill="#0C2370"/><rect x="58" y="10" width="26" height="6" rx="2" fill="#2F7FE0"/><circle cx="60" cy="52" r="22" fill="#fff" stroke="#0C2370" stroke-width="2.5"/><circle cx="60" cy="52" r="15" ${IMB}/><path d="M48 56q12 6 24 0" fill="none" stroke="#2F7FE0" stroke-width="2"/>`,
  house: `<path d="M16 44 L60 10 L104 44" fill="none" stroke="#0C2370" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="26" y="40" width="68" height="44" rx="3" ${IMS}/><rect x="52" y="58" width="16" height="26" rx="2" ${IMB}/><rect x="34" y="50" width="12" height="12" rx="2" ${IMB}/><path d="M86 30 l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#2F7FE0"/><path d="M98 60 l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#2F7FE0"/><path d="M78 84 L92 54" stroke="#0C2370" stroke-width="3" stroke-linecap="round"/><path d="M86 84 h14 l-6-14 h-6z" fill="#2F7FE0"/>`,
  sofa: `<rect x="22" y="22" width="76" height="34" rx="9" ${IMS}/><rect x="10" y="40" width="20" height="32" rx="7" ${IMS}/><rect x="90" y="40" width="20" height="32" rx="7" ${IMS}/><rect x="28" y="50" width="64" height="20" rx="5" ${IMB} stroke="#0C2370" stroke-width="2.5"/><line x1="60" y1="50" x2="60" y2="70" ${IML}/><line x1="20" y1="72" x2="20" y2="82" ${IML} stroke-width="3"/><line x1="100" y1="72" x2="100" y2="82" ${IML} stroke-width="3"/>${[[40, 14], [56, 8], [72, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="#2F7FE0" stroke-width="2"/>`).join('')}`,
  spray: `<rect x="40" y="34" width="34" height="50" rx="7" ${IMS}/><path d="M48 34 v-10 h18 v10" ${IMS}/><path d="M50 24 v-8 h22 l8 6" fill="none" stroke="#0C2370" stroke-width="2.5" stroke-linejoin="round"/><rect x="46" y="48" width="22" height="20" rx="3" ${IMB}/>${[[88, 16], [96, 24], [90, 32], [100, 12]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.5" fill="#2F7FE0"/>`).join('')}<path d="M86 60 l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#2F7FE0"/>`,
  dog: `<ellipse cx="62" cy="62" rx="30" ry="18" ${IMS}/><circle cx="34" cy="40" r="15" ${IMS}/><path d="M22 32 q-8 14 2 22" fill="#CFE0F7" stroke="#0C2370" stroke-width="2.5"/><circle cx="31" cy="38" r="2.5" fill="#0C2370"/><circle cx="21" cy="45" r="3" fill="#0C2370"/>${[42, 56, 70, 84].map(x => `<line x1="${x}" y1="74" x2="${x}" y2="86" ${IML} stroke-width="5"/>`).join('')}<path d="M90 54 q12-8 8-20" fill="none" stroke="#0C2370" stroke-width="3" stroke-linecap="round"/>${[[62, 22, 7], [78, 14, 5], [92, 26, 4], [52, 10, 4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="#2F7FE0" stroke-width="2"/>`).join('')}`,
  cat: `<ellipse cx="66" cy="64" rx="26" ry="18" ${IMS}/><circle cx="42" cy="42" r="15" ${IMS}/><path d="M30 34 l-2-16 12 8z M46 26 l8-12 2 16z" fill="#fff" stroke="#0C2370" stroke-width="2.5" stroke-linejoin="round"/><circle cx="37" cy="41" r="2.5" fill="#0C2370"/><circle cx="47" cy="41" r="2.5" fill="#0C2370"/><path d="M40 48 l2 2 2-2" fill="none" stroke="#0C2370" stroke-width="2" stroke-linecap="round"/><path d="M92 66 q16-4 10-26" fill="none" stroke="#0C2370" stroke-width="3" stroke-linecap="round"/>${[[74, 30, 6], [88, 22, 4], [62, 18, 4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="#2F7FE0" stroke-width="2"/>`).join('')}`,
  groom: `<circle cx="34" cy="66" r="10" fill="#fff" stroke="#0C2370" stroke-width="3"/><circle cx="58" cy="70" r="10" fill="#fff" stroke="#0C2370" stroke-width="3"/><path d="M40 58 L74 16 M52 60 L66 26" stroke="#0C2370" stroke-width="4" stroke-linecap="round"/><rect x="78" y="18" width="12" height="62" rx="4" fill="#2F7FE0"/>${[26, 34, 42, 50, 58, 66, 74].map(y => `<line x1="90" y1="${y}" x2="102" y2="${y}" stroke="#0C2370" stroke-width="2.5" stroke-linecap="round"/>`).join('')}`,
  car: `<path d="M12 62 V46 q0-6 8-7 l12-2 12-15 q3-4 9-4 h18 q6 0 9 4 l12 15 8 2 q8 2 8 8 v15 z" ${IMS}/><path d="M40 37 l9-11 q1-2 5-2 h4 v13 z M64 24 h7 q4 0 6 3 l8 10 H64 z" ${IMB} stroke="#0C2370" stroke-width="2"/>${[34, 86].map(x => `<circle cx="${x}" cy="64" r="11" fill="#0C2370"/><circle cx="${x}" cy="64" r="5" fill="#CFE0F7"/>`).join('')}<line x1="62" y1="44" x2="68" y2="44" ${IML}/><rect x="101" y="46" width="6" height="6" rx="2" fill="#2F7FE0"/>`,
  moto: `${[28, 92].map(x => `<circle cx="${x}" cy="64" r="15" fill="#fff" stroke="#0C2370" stroke-width="5"/><circle cx="${x}" cy="64" r="4" fill="#2F7FE0"/>`).join('')}<path d="M28 64 L44 42 H74 L66 64 Z" ${IMB} stroke="#0C2370" stroke-width="2.5" stroke-linejoin="round"/><path d="M92 64 L78 24 H68" fill="none" stroke="#0C2370" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 38 q14-6 28 2 l-4 6 H30 z" fill="#0C2370"/><path d="M54 42 q8-10 24-6 l2 8 H56 z" ${IMS}/><circle cx="84" cy="32" r="5" fill="#2F7FE0"/>`,
  tool: `<path d="M38 74 L70 42" stroke="#0C2370" stroke-width="9" stroke-linecap="round"/><circle cx="76" cy="36" r="13" fill="#fff" stroke="#0C2370" stroke-width="2.5"/><path d="M76 23v13h13" fill="#CFE0F7" stroke="#0C2370" stroke-width="2.5"/><path d="M84 74 L52 42" stroke="#2F7FE0" stroke-width="6" stroke-linecap="round"/><rect x="40" y="30" width="14" height="14" rx="3" transform="rotate(45 47 37)" fill="#2F7FE0"/>`
};
// Aling larawan: ayon sa kategorya (k), pangalan ng serbisyo (n) at group (g).
function applKey(k, n, g) {
  const s = (n + ' ' + (g || '')).toLowerCase();
  if (/^aircon/i.test(k)) return /cassette/.test(s) ? 'cassette' : /floor|standing|\btr\b/.test(s) ? 'floor' : /window/.test(s) ? 'win' : /bracket|add-on|excess pipe/.test(s) ? 'tool' : 'split';
  if (/^ref/i.test(k)) return /side-by-side/.test(s) ? 'sbs' : /french/.test(s) ? 'french' : /chest/.test(s) ? 'chest' : /upright/.test(s) ? 'upright' : /commercial/.test(s) ? 'comm' : /single/.test(s) ? 'ref1' : 'ref2';
  if (/washing/i.test(k)) return /top/.test(s) ? 'top' : 'front';
  if (/^housekeep/i.test(k)) return /sofa|kutson|mattress|carpet|kurtina/.test(s) ? 'sofa' : /kitchen|banyo|ref at oven|bintana/.test(s) ? 'spray' : 'house';
  if (/^mechanic/i.test(k)) return /motor:|^motor/i.test(n) || /^motor/i.test(g || '') ? 'moto' : 'car';
  if (/^pet/i.test(k)) return /pusa/.test(s) ? 'cat' : /^(full grooming|ligo)/i.test(n) ? 'dog' : /add-on|nail|ear|tooth|dematt|cut|tick/.test(s) ? 'groom' : 'dog';
  return '';
}
const applSvg = key => key && APPL[key] ? `<svg viewBox="0 0 120 90" aria-hidden="true">${APPL[key]}</svg>` : '';
const hasImg = c => !!applKey(c.k, '', '');
// Naka-off muna ang kategorya ("Soon to open") hangga't wala pang technician.
const isSoon = c => !!(c && c.off);
// Listahan ng presyo (nasa Rate guide ng customer), na may paalala na hindi kasama ang materyales.
const MATNOTE = `<p class="note mat"><b>Paalala:</b> Labor lang ang presyo ng mga repair. Hindi kasama ang parts o materials na bibilhin. Kung may kailangang bilhin, magpapadala muna ang technician ng quote at ikaw ang mag-aapruba.</p>`;
function priceList() {
  const lo = c => { const a = c.g.flatMap(g => g[1].map(x => +x[1])).filter(n => n > 0); return a.length ? `<small>mula ${fmt(Math.min(...a))}</small>` : '' };
  return `<p class="mute" style="margin:10px 0 6px;font-size:13px">I-tap ang serbisyo para makita ang presyo.</p><div class="plist">${CAT.map(c => isSoon(c) ? `<details class="pl soon"><summary><b>${esc(c.t)}</b><span class="sbadge">Soon to open</span></summary><p class="mute" style="margin:0 0 4px;font-size:13px">Wala pang technician para sa serbisyong ito. Bubuksan namin ito sa lalong madaling panahon.</p></details>` : `<details class="pl"><summary><b>${esc(c.t)}</b>${lo(c)}</summary>${c.n ? `<p class="mute" style="margin:2px 0 4px;font-size:12px">${esc(c.n)}</p>` : ''}${c.g.map(g => `<p class="gh">${esc(g[0])}</p>${g[1].map(x => `<div class="plr"><span>${esc(x[0])}</span><b>${fmt(x[1])}</b></div>`).join('')}`).join('')}</details>`).join('')}</div>`;
}
async function loadQ() { if (!USER || USER.role == 'admin') return; const { data } = await sb.from('quote_requests').select('*').order('created_at', { ascending: false }).limit(50); QREQ = data || [] }
const qOpen = q => ['hinihintay', 'may_presyo'].includes(q.status);
const cartFrom = it => ((it && it.cart) || []).map(x => { const c = CAT.find(k => k.k == x.c) || { k: x.c, t: x.c }; const v = (c.g || []).flatMap(g => g[1]).find(y => y[0] == x.n); return { c: c.k, t: c.t, m: c.m || c.k, n: x.n, p: v ? v[1] : 0, q: x.q || 1 } });
const techOf = (id, n) => { let t = TECHS.find(x => x.id == id); if (!t) { t = place({ id, n, s: [] }); TECHS.push(t) } return t };
// Itemized na listahan ng quotation: n = serbisyo, o = presyo ayon sa rate guide, p = presyo ng technician, x = inalis.
const qLinesHtml = (L, priced) => `<div class="qlines">${L.map(l => `<div class="qln${l.x ? ' off' : ''}"><span>${esc(l.n)}${l.x ? ' <small>(inalis)</small>' : ''}</span><b>${priced && !l.x && l.p != l.o ? `<s>${fmt(l.o)}</s> ` : ''}${l.x ? `<s>${fmt(l.o)}</s>` : fmt(priced ? l.p : l.o)}</b></div>`).join('')}</div>`;
// Customer: mga bukas na quotation sa home.
function qBoxC() {
  const L = QREQ.filter(q => q.customer_id == USER.id && qOpen(q)); if (!L.length) return '';
  return `<div class="qreq"><b>Mga quotation mo</b>${L.map(q => `<div class="qr" id="qc-${q.id}">${q.status == 'may_presyo' ? '<p class="qtt">Quotation para i-approve</p>' : ''}<p style="margin:6px 0 2px"><b>${esc(first(q.tech_name))}</b>${q.lines && q.lines.length ? '' : ` · <span class="mute">${esc(q.svc)}</span>`}</p>${q.lines && q.lines.length ? qLinesHtml(q.lines, q.status == 'may_presyo') : ''}${q.status == 'hinihintay'
    ? `<p class="mute" style="margin:2px 0 6px;font-size:13px">Hinihintay ang presyo mula kay ${esc(first(q.tech_name))}. Pwede kayong mag-usap sa chat.</p><div class="row2"><button class="btn alt" data-qmsg="${q.id}">Mag-message</button><button class="btn alt" data-qno="${q.id}">Kanselahin</button></div>`
    : `<div class="ci tot big"><span>${q.lines && q.lines.length ? 'Bagong total' : 'Presyo ni ' + esc(first(q.tech_name))}</span><b>${fmt(q.price)}</b></div>${q.tech_note ? `<p class="mute" style="margin:2px 0 6px;font-size:13px">${uTxt(q.tech_note)}</p>` : ''}<p class="mute" style="font-size:12px;margin:0 0 6px">Ito ang magiging opisyal na presyo ng serbisyo sa booking. Hiwalay ang booking fee.</p><button class="btn" data-qbk="${q.id}">I-approve · I-book sa ${fmt(q.price)}</button><div class="row2"><button class="btn alt" data-qmsg="${q.id}">Makipag-usap pa</button><button class="btn alt" data-qno="${q.id}">Tanggihan</button></div>`}</div>`).join('')}</div>`;
}
function bindQC() {
  $("panel").querySelectorAll('[data-qmsg]').forEach(b => b.onclick = () => { const q = QREQ.find(x => x.id == b.dataset.qmsg); if (q) openChat(techOf(q.tech_id, q.tech_name)) });
  $("panel").querySelectorAll('[data-qno]').forEach(b => b.onclick = async () => { b.disabled = true; const { error } = await sb.rpc('quote_answer', { qid: +b.dataset.qno, ok: false }); if (error) { b.disabled = false; return alertNote('Hindi na-save: ' + error.message) } await loadQ(); home() });
  $("panel").querySelectorAll('[data-qbk]').forEach(b => b.onclick = () => { const q = QREQ.find(x => x.id == b.dataset.qbk); if (!q) return; QBK = q; CART = cartFrom(q.items); cat = null; pick(techOf(q.tech_id, q.tech_name)) });
}
// Dropdown ng serbisyo sa home: nakasara muna, may kamay na "tumatapik" para ituro kung saan pipindot.
// Nakatago ang kamay kapag bukas na ang listahan o may laman na ang cart.
let DDO = false;
const HAND = '<span class="ddh" aria-hidden="true"><i></i><svg viewBox="0 0 24 24"><path d="M9 14V4.5a1.5 1.5 0 0 1 3 0V10.4l5.2 1.1A2.2 2.2 0 0 1 19 14l-.8 4.6a2.6 2.6 0 0 1-2.5 2.1H11a3 3 0 0 1-2.3-1.1L4.6 14.7a1.4 1.4 0 0 1 2-1.9z"/></svg></span>';
function catDrop() {
  const row = (c, i) => isSoon(c)
    ? `<button class="cat soon" type="button" disabled aria-disabled="true"><span class="ct"><b>${esc(c.t)}</b><small>${esc(c.d)}</small></span><span class="sbadge">Soon to open</span></button>`
    : `<button class="cat${hasImg(c) ? ' wimg' : ''}" type="button" data-c="${i}">${hasImg(c) ? `<span class="cim">${applSvg(applKey(c.k, c.t, ''))}</span>` : ''}<span class="ct"><b>${esc(c.t)}</b><small>${esc(c.d)}</small></span></button>`;
  return `<div class="dd${DDO ? ' open' : ''}${CART.length ? '' : ' hint'}" id="svdd"><button class="ddb" id="ddb" type="button" aria-expanded="${DDO}" aria-controls="ddl"><span class="ct"><b>Pumili ng serbisyo</b><small>I-tap para makita ang listahan</small></span><span class="ddc" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></span>${HAND}</button><div class="cats" id="ddl"${DDO ? '' : ' hidden'}>${CAT.map(row).join('')}<button class="cat rfqc" type="button" id="rfqb"><span class="ct"><b>VRV/VRF at commercial aircon</b><small>Request for quotation · CoolFix ang sasagot</small></span></button></div></div>`;
}
function bindDrop() {
  const d = $("svdd"); if (!d) return;
  $("ddb").onclick = () => {
    DDO = !DDO; d.classList.toggle("open", DDO); $("ddl").hidden = !DDO; $("ddb").setAttribute("aria-expanded", DDO);
    if (DDO) d.scrollIntoView({ behavior: "smooth", block: "start" });
  };
}
// Mga dropdown na listahan sa dashboard ng customer (resibo, naka-save na technician): nakasara muna.
let FOLD = {};
const foldBox = (k, t, s, body) => `<div class="dd fold${FOLD[k] ? ' open' : ''}"><button class="ddb" type="button" data-fold="${k}" aria-expanded="${!!FOLD[k]}"><span class="ct"><b>${t}</b><small>${s}</small></span><span class="ddc" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></span></button><div class="ddp"${FOLD[k] ? '' : ' hidden'}>${body}</div></div>`;
document.addEventListener("click", e => {
  const b = e.target.closest("[data-fold]"); if (!b) return;
  const on = FOLD[b.dataset.fold] = b.getAttribute("aria-expanded") != "true";
  b.setAttribute("aria-expanded", on); b.parentNode.classList.toggle("open", on); b.nextElementSibling.hidden = !on;
});
function home() {
  VIEW = "home"; $("app").hidden = false; A.hidden = true;
  if (GL) gClear(); $("route").innerHTML = ""; sel = null;
  pins();
  const L = list(), act = myBookings().filter(x => ACTIVE.includes(x.st)), unr = myBookings().find(x => x.st == 'Natapos' && !x.rating && Date.now() - tms(x.done_at || x.updated_at) < 7 * 864e5), inCart = (c, x) => CART.find(y => y.c == c.k && y.n == x[0]);
  QBK = null; if (isSoon(cat)) cat = null;
  const hd = `${pinBanner(act)}${promoBanner('customer')}${promoNote()}<div class='hrow'><button class='hav' id='hav' type='button' aria-label='${USER.avatar ? 'Account mo' : 'Maglagay ng profile pic'}'>${avH(USER.name, USER.avatar, 'big')}${USER.avatar ? '' : '<i aria-hidden="true">+</i>'}</button><div class='hello'><b>Kumusta, ${esc(first(USER.name))}!</b><span>${TECHS.filter(t => t.online).length} technician ang online ngayon</span></div></div><div class='stats' id='hstats'>${statsHtml()}</div>${cleanBox()}${qBoxC()}${siteBox(true)}${act.length ? `<p class="note">May aktibo kang booking. <button class="chip" id="ab">Tingnan</button></p>` : unr ? `<p class="note">Paano ang serbisyo ni ${esc(first(unr.tech_name))}? <button class="chip" id="rtb">I-rate</button></p>` : ""}${rcptBox()}${WANT ? `<div class="note want" role="status">${coBk(WANT) ? (coBk(WANT).logo ? `<img class="av" src="${esc(purl(coBk(WANT).logo))}" alt="">` : '<div class="av">🏢</div>') : avH(WANT.n, WANT.av)}<span><b>Ibu-book mo ${coBk(WANT) ? 'ang ' + esc(coBk(WANT).name) : 'si ' + esc(WANT.n)}.</b> ${CART.length ? 'Pindutin ang I-book kapag kumpleto na ang cart.' : 'Pumili muna ng serbisyo sa ibaba.'}</span><button class="chip" id="wantx" type="button">Huwag na</button></div>` : ''}${!cat ? savedBox() + findBox() : ''}${CART.length ? radBox() : ''}`;
  let body;
  if (!cat) body = `<h2>${CART.length ? 'Magdagdag pa ng serbisyo' : 'Anong serbisyo ang kailangan mo?'}</h2>${catDrop()}${rgLine()}<p class="mute" style="font-size:13px">Pwedeng magdagdag ng ilang serbisyo sa iisang booking.</p><button type="button" class="chip gorg" data-gorg>📋 Tingnan ang presyo ng lahat ng serbisyo sa Rate guide</button>`;
  else body = `<button class="selsvc" id="cb"><span class="hand" aria-hidden="true">👉</span>Select service</button><h2 style="margin:10px 0 2px">${esc(cat.t)}</h2><p class="mute" style="margin:0 0 4px;font-size:13px">${esc(cat.n)} I-tap ang Add to cart.</p>
 ${cat.g.map((g, gi) => `<p class="gh">${esc(g[0])}</p>${hasImg(cat) ? `<div class="svgrid">${g[1].map((x, xi) => { const c = inCart(cat, x); return `<button class="sv svc" aria-pressed="${!!c}" data-g="${gi}" data-x="${xi}"><span class="sim">${applSvg(applKey(cat.k, x[0], g[0]))}</span><span class="sn">${esc(x[0])}</span><small class="sd">${esc(g[0])}</small><b class="sp">${fmt(x[1])}</b><i>${c ? '✓ ' + c.q + ' sa cart' : '+ Add to cart'}</i></button>` }).join("")}</div>` : g[1].map((x, xi) => { const c = inCart(cat, x); return `<button class="sv" aria-pressed="${!!c}" data-g="${gi}" data-x="${xi}"><span>${esc(x[0])}</span><span class="sva"><b>${fmt(x[1])}</b><i>${c ? '✓ ' + c.q : '+ Add to cart'}</i></span></button>` }).join("")}`).join("")}${MATNOTE.replace('class="note mat"', 'class="note mat attn"')}`;
  // Wala nang listahan ng technician: ang app mismo ang pipili ng pinakamalapit.
  const AL = autoList(), tech = CART.length ? `${AL.length ? `<p class="mute" style="font-size:13px;margin:6px 0 0">📍 Ang app ang pipili ng <b>pinakamalapit na technician</b> sa lugar mo na kaya ang lahat ng nasa cart.</p>` : ''}`
    : cat ? `<h3 style="margin:16px 0 4px">Pumili muna ng serbisyo sa itaas</h3>` : '';
  const bar = cat && CART.length && !bookLock() ? `<div class="cartbar" role="status"><span>${cartN()} sa cart · ${fmt(cartSum() + FEE)}</span><button id="gocart">${WANT ? (coBk(WANT) ? 'I-book sa ' + esc(coBk(WANT).name) : 'I-book kay ' + esc(first(WANT.n))) : AL.length ? 'I-book' : 'Tingnan ang cart'}</button></div>` : '';
  const LK = bookLock();
  const bkb = CART.length && LK ? lockNote(LK) : CART.length ? (WANT ? `<button class="btn" id="bkgo">${coBk(WANT) ? 'I-book sa ' + esc(coBk(WANT).name) : 'I-book kay ' + esc(first(WANT.n))}</button>` : AL.length ? `<button class="btn" id="bkgo">I-book ngayon</button>` : `<button class="btn" disabled>Walang available na technician ngayon</button><p class="mute" style="font-size:13px;margin:6px 0 0">Nasa cart pa rin ang mga serbisyo mo. Subukan ulit mamaya kapag may naka-online na technician.</p>`) : '';
  $("panel").innerHTML = hd + body + bar + cartBox(true) + bkb + (LK ? '' : tech);
  const goT = () => { if (WANT) return rebook(WANT); const t = AL[0]; if (t) pick(t, true) };
  if ($("bkgo")) $("bkgo").onclick = goT;
  if ($("gocart")) $("gocart").onclick = () => WANT || AL.length ? goT() : $("cart").scrollIntoView({ behavior: "smooth", block: "start" });
  if ($("wantx")) $("wantx").onclick = () => { WANT = null; BCO = null; home() };
  if ($("rfqb")) $("rfqb").onclick = () => rfqView();
  if ($("ab")) $("ab").onclick = () => { TRACK = act[0]; trackView() };
  $("hav").onclick = () => { TAB = 'me'; show() };
  if ($("rtb")) $("rtb").onclick = () => { TRACK = unr; trackView() };
  if (LK) bindLock($("panel"), LK);
  bindRcp($("panel")); bindClean($("panel")); bindSaved($("panel")); bindFind($("panel")); bindRad(); bindPromoC(home);
  $("pinb").onclick = () => { const x = $("sitebx"); if (x) { x.scrollIntoView({ behavior: "smooth", block: "center" }); x.classList.remove("flash"); void x.offsetWidth; x.classList.add("flash") } };
  document.querySelectorAll(".cat[data-c]").forEach(b => b.onclick = () => { cat = CAT[b.dataset.c]; DDO = false; home(); const c = $("cb"); if (c && c.getBoundingClientRect().top < 80) c.scrollIntoView({ block: "start" }) });
  bindDrop();
  document.querySelectorAll("[data-gorg]").forEach(b => b.onclick = () => { TAB = 'rg'; show(); scrollTo(0, 0) });
  if (cat) {
    $("cb").onclick = () => { cat = null; DDO = true; home() };
    document.querySelectorAll(".sv").forEach(b => b.onclick = () => { cartAdd(cat, cat.g[b.dataset.g][1][b.dataset.x]); home() })
  }
  document.querySelectorAll("[data-qn]").forEach(b => b.onchange = () => { const x = CART[b.dataset.qn]; x.q = Math.min(200, Math.max(1, Math.round(+b.value) || 1)); home(); const c = $("cart"); if (c) c.scrollIntoView({ block: "center" }) });
  document.querySelectorAll("[data-cq]").forEach(b => b.onclick = () => { const x = CART[b.dataset.cq]; x.q += +b.dataset.d; if (x.q < 1) CART.splice(b.dataset.cq, 1); home(); const c = $("cart"); if (c) c.scrollIntoView({ block: "nearest" }) });
  bindQC();
}
// ---------- Naka-save na technician (para ma-book ulit) ----------
let SAVED = [], ALLT = [], AUTO = null, WANT = null, BCO = null;
// Company na pinili ng customer sa search: company ang ipinapakita sa booking, hindi ang technician na ibu-book nito.
const coBk = t => t && BCO && TCI[t.id] == BCO.id ? BCO : null;
const coHead = (c, sub) => `<div class="tph">${c.logo ? `<img class="av big" src="${esc(purl(c.logo))}" alt="Logo ng ${esc(c.name)}">` : '<div class="av big">🏢</div>'}<div><h2 style="margin:0">${esc(c.name)}</h2><span class="pill ok" style="display:inline-block;white-space:nowrap;margin:2px 0">✓ Verified ng CoolFix</span><p class="mute" style="margin:0">${sub}</p></div></div>`;
// Pinakamalapit muna (sa loob ng 10 km). Hindi na isasama ang technician na tumanggi sa customer sa nakaraang 3 oras.
function autoList() {
  const no = new Set(myBookings().filter(b => b.st == 'Tinanggihan' && Date.now() - tms(b.updated_at) < 3 * 3600e3).map(b => b.tech_id));
  const L = list().filter(t => !no.has(t.id)), near = L.filter(t => hasLoc(t) && dist(t) <= custKm());
  return near.length ? near : L;
}
const NEARKM = 10, NEARN = 5;
// #14: hanggang ilang km ang hahanapin para sa customer (napapalitan sa home).
const custKm = () => (USER && USER.role == 'customer' && USER.radius_km) || NEARKM;
const radBox = () => `<label class="radr"><span>📍 Hanapin ang technician hanggang</span><select id="crad">${[3, 5, 10, 15, 20, 30, 50, 100].map(k => `<option value="${k}" ${custKm() == k ? 'selected' : ''}>${k} km</option>`).join('')}</select></label>`;
function bindRad() { const s = $("crad"); if (!s) return; s.onchange = async () => { const k = +s.value; USER.radius_km = k; home(); const { error } = await sb.from('profiles').update({ radius_km: k }).eq('id', USER.id).select('id').single(); if (error) console.error(error) } }
async function loadSaved() { if (!USER || USER.role != 'customer') return; const { data } = await sb.from('saved_techs').select('tech_id').eq('customer_id', USER.id); SAVED = (data || []).map(r => r.tech_id) }
const isSaved = id => SAVED.includes(id);
const heartBtn = t => USER && USER.role == 'customer' ? `<button type="button" class="chip savb" data-sv="${esc(t.id)}" aria-pressed="${isSaved(t.id)}">${isSaved(t.id) ? '❤️ Naka-save' : '🤍 I-save ang technician'}</button>` : '';
const savedList = () => SAVED.map(id => TECHS.find(t => t.id == id) || ALLT.find(t => t.id == id)).filter(Boolean);
const lastWith = id => myBookings().filter(b => b.tech_id == id && b.items && b.items.cart && !b.warranty_of).sort((a, b) => (a.st == 'Natapos' ? 0 : 1) - (b.st == 'Natapos' ? 0 : 1) || b.ts - a.ts)[0] || null;
// Ibalik sa cart ang parehong serbisyo ng isang lumang booking (presyo ayon sa kasalukuyang listahan).
function cartOfB(b) {
  const out = []; ((b && b.items && b.items.cart) || []).forEach(x => { const c = CAT.find(k => k.k == x.c); if (!c || isSoon(c)) return; for (const g of c.g) { const it = g[1].find(y => y[0] == x.n); if (it) { out.push({ c: c.k, t: c.t, m: c.m || c.k, n: it[0], p: it[1], q: x.q || 1 }); return } } });
  return out;
}
function rebook(t, b) {
  if (!t) return;
  if (!CART.length) { const L = cartOfB(b || lastWith(t.id)); if (L.length) CART = L }
  if (!CART.length) { WANT = t; cat = null; home(); return }
  if (!TECHS.includes(t)) TECHS.push(t);
  WANT = null; pick(t);
}
// Profile ng technician sa tracking, kapag tinanggap na niya ang booking.
function profBox(b) {
  const t = ALLT.find(x => x.id == b.tech_id) || TECHS.find(x => x.id == b.tech_id && x.br); if (!t) return '';
  return `<details class="qf tprof"><summary>Tingnan ang profile ni ${esc(first(t.n))}</summary><div class="tph">${avH(t.n, t.av, 'big')}<div><h2 style="margin:0">${esc(t.n)}</h2>${verified(t) ? CERT : ''}${stars(t.id)}</div></div>${techAbout(t)}</details>`;
}
function savedBox() {
  const L = savedList(); if (!L.length) return '';
  return foldBox('savd', '❤️ Naka-save mong technician', `${L.length} technician · I-tap para makita`, `<div class="savd">${L.map(t => { const b = lastWith(t.id); return `<div class="row"><span style="display:flex;gap:10px;align-items:center">${avH(t.n, t.av)}<span><b>${esc(t.n)}</b><br><small class="mute">${t.online ? '🟢 Online ngayon' : '⚪ Offline ngayon'}${b ? ' · huli: ' + esc(b.svc.split('; ')[0].slice(0, 40)) : ''}</small></span></span><span><button class="chip bkp2" data-rb="${esc(t.id)}">I-book ulit</button></span></div>` }).join('')}</div>`);
}
function bindSaved(root) {
  root.querySelectorAll('[data-sv]').forEach(b => b.onclick = async e => {
    e.stopPropagation(); const id = b.dataset.sv, on = isSaved(id); b.disabled = true;
    const { error } = on ? await sb.from('saved_techs').delete().eq('customer_id', USER.id).eq('tech_id', id) : await sb.from('saved_techs').insert({ customer_id: USER.id, tech_id: id });
    b.disabled = false; if (error && !/duplicate/i.test(error.message)) return alertNote('Hindi na-save: ' + error.message);
    SAVED = on ? SAVED.filter(x => x != id) : [...SAVED, id];
    b.setAttribute('aria-pressed', !on); b.textContent = !on ? '❤️ Naka-save' : '🤍 I-save ang technician';
    if (VIEW == 'me') profile();
  });
  root.querySelectorAll('[data-rb]').forEach(b => b.onclick = () => { BCO = b.dataset.rbco && TCP[b.dataset.rbco] || null; const t = TECHS.find(x => x.id == b.dataset.rb) || ALLT.find(x => x.id == b.dataset.rb); TAB = 'find'; if (VIEW != 'home') { TRACK = null; show() } rebook(t) });
}

// ---------- Hanapin ang technician (pangalan, company, cellphone o email) para ma-book o ma-message ulit ----------
// Pangalan: hinahanap sa listahan ng technician sa app. Company: pangalan ng business na naka-register sa CoolFix
// (tech_companies, 099_tech_companies.sql), para lang sa technician na kumpirmado ng company nila. Cellphone at email: eksaktong tugma lang, sa server
// (find_tech, 044_find_tech.sql), para hindi makuha ng customer ang listahan ng contact ng mga technician.
let TSQ = '', TSR = null, TSC = null, TSE = '', TCO = null, TCO_AT = 0;  // TSC: mga company na tugma
const nrm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const isContactQ = q => q.includes('@') || /^[\d\s+()\-.]+$/.test(q);
// {tech id: pangalan ng company}. Kung wala pa ang 099 sa database, pangalan lang ang hahanapin.
async function loadTCO() {
  if (TCO && Date.now() - TCO_AT < 5 * 6e4) return;
  const { data, error } = await sb.rpc('tech_companies');
  if (error) { TCO = TCO || {}; return }
  TCO = Object.fromEntries((data || []).map(r => [r.tech_id, r.company])); TCO_AT = Date.now();
  TCL = Object.fromEntries((data || []).filter(r => r.logo).map(r => [r.tech_id, purl(r.logo)]));
  // Profile ng company para sa paghahanap (111): TCI = {tech id: company id}, TCP = {company id: {id, name, logo, addr}}.
  TCI = {}; TCP = {}; (data || []).forEach(r => { if (!r.co_id) return; TCI[r.tech_id] = r.co_id; TCP[r.co_id] = { id: r.co_id, name: r.company, logo: r.logo, addr: r.co_addr || '' } });
}
// Logo ng company bilang pin ng technician nila sa mapa (101_tech_company_logo.sql). Ginagawa sa canvas: bilog na logo sa loob ng pin.
// LPIN[url]: data URL, 'x' habang naglo-load, o null kapag hindi ma-load (CoolFix pin na lang).
let TCL = {}, TCI = {}, TCP = {}; const LPIN = {};
function logoPin(u) {
  if (u in LPIN) return LPIN[u];
  LPIN[u] = 'x'; const i = new Image(); i.crossOrigin = 'anonymous';
  i.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = 96; c.height = 116; const g = c.getContext('2d');
      g.fillStyle = '#14378F'; g.beginPath(); g.arc(48, 48, 46, 0, 2 * Math.PI); g.fill(); g.beginPath(); g.moveTo(28, 84); g.lineTo(48, 114); g.lineTo(68, 84); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(48, 48, 40, 0, 2 * Math.PI); g.fill(); g.clip();
      const k = Math.min(72 / i.width, 72 / i.height); g.drawImage(i, 48 - i.width * k / 2, 48 - i.height * k / 2, i.width * k, i.height * k);
      LPIN[u] = c.toDataURL();
    } catch (e) { LPIN[u] = null }
    if (GL && !TRACK) gpins();
  };
  i.onerror = () => { LPIN[u] = null }; i.src = u; return 'x';
}
const pinUrl = t => { const d = t && TCL[t.id] ? logoPin(TCL[t.id]) : null; return d && d != 'x' ? d : 'img/tech-pin.png' };
const coOfT = id => (TCO && TCO[id]) || '';
async function techSearch(q) {
  q = String(q || '').trim(); TSQ = q; TSE = ''; TSR = null; TSC = null;
  if (!q) return;
  if (isContactQ(q)) {
    if (!q.includes('@') && q.replace(/\D/g, '').length < 10) { TSE = 'I-type ang buong cellphone number (hal. 0917 123 4567).'; return }
    if (q.includes('@') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(q)) { TSE = 'I-type ang buong email (hal. juan@gmail.com).'; return }
    const { data, error } = await sb.rpc('find_tech', { q });
    if (error) { TSE = 'Hindi makahanap ngayon. Subukan ulit mamaya.'; return }
    TSR = (data || []).map(r => typeof r == 'object' ? (r.find_tech || r.id) : r);
  } else {
    const w = nrm(q); if (w.length < 2) { TSE = 'Mag-type ng hindi bababa sa 2 letra ng pangalan o company.'; return }
    await loadTCO();
    const parts = w.split(' ');
    const hit = n => parts.every(x => nrm(n).includes(x));
    TSC = Object.values(TCP).filter(c => hit(c.name)).map(c => c.id);
    // Technician: tugma ang pangalan niya, o pangalan + company (hal. "pedro malamig"). Kapag company lang ang tugma, nasa card ng company siya.
    TSR = ALLT.filter(t => hit(t.n) || (hit(t.n + ' ' + coOfT(t.id)) && !TSC.includes(TCI[t.id]))).map(t => t.id);
  }
  // Ang dating gumawa sa iyo at ang naka-save ang mauuna.
  const rank = id => (lastWith(id) || myBookings().some(b => b.tech_id == id) ? 0 : 2) + (isSaved(id) ? 0 : 1);
  TSR = [...new Set(TSR)].filter(id => ALLT.some(t => t.id == id)).sort((a, b) => rank(a) - rank(b)).slice(0, 20);
}
// Card ng company sa resulta: logo, pangalan, address, ilan ang online; I-book = pinakamalapit na online na technician nila.
function coCard(c) {
  const T = ALLT.filter(t => TCI[t.id] == c.id), on = T.filter(t => t.online), pk = [...(on.length ? on : T)].sort((a, b) => dist(a) - dist(b))[0];
  return `<div class="tsr tsc"><div class="tph">${c.logo ? `<img class="av big" src="${esc(purl(c.logo))}" alt="Logo ng ${esc(c.name)}">` : '<div class="av big">🏢</div>'}<div><b class="tsn">${esc(c.name)}</b><br><span class="pill ok" style="display:inline-block;white-space:nowrap;margin:2px 0">✓ Verified ng CoolFix</span><small class="mute" style="display:block">🏢 Company${c.addr ? ' · ' + esc(c.addr) : ''}</small><small class="mute" style="display:block">${T.length} technician · ${on.length ? '🟢 ' + on.length + ' online ngayon' : '⚪ Walang online ngayon'}</small></div></div>
  <button class="btn alt" data-cm="${esc(c.id)}" style="margin-bottom:6px">💬 Mag-message sa ${esc(c.name)}</button>
  ${pk ? `<button class="btn" data-rb="${esc(pk.id)}" data-rbco="${esc(c.id)}">I-book sa ${esc(c.name)}</button><small class="mute" style="display:block;margin:4px 0 6px">${on.length ? `Ibu-book sa pinakamalapit nilang online na technician (${esc(first(pk.n))}).` : 'Offline silang lahat ngayon: pumili ng schedule at aabisuhan sila.'}</small>` : ''}
  ${T.length ? `<details class="qf"><summary>Mga technician ng ${esc(c.name)} (${T.length})</summary>${T.map(tsrCard).join('')}</details>` : ''}</div>`;
}
const tsrCard = t => { const b = lastWith(t.id), did = b || myBookings().some(x => x.tech_id == t.id && x.st == 'Natapos'); return `<div class="tsr"><div class="tph">${avH(t.n, t.av, 'big')}<div><b class="tsn">${esc(t.n)}</b>${verified(t) ? CERT : ''}${stars(t.id)}${coOfT(t.id) ? `<small class="tsco" style="display:block">🏢 ${esc(coOfT(t.id))}</small>` : ''}<small class="mute" style="display:block">${t.online ? '🟢 Online ngayon' : '⚪ Offline ngayon'}${did ? ' · ✔ Nagawa na sa iyo' + (b ? ': ' + esc(b.svc.split('; ')[0].slice(0, 40)) : '') : ''}</small></div></div><div class="row2"><button class="btn" data-rb="${esc(t.id)}">I-book</button><button class="btn alt" data-tm="${esc(t.id)}">💬 Mag-message</button></div>${heartBtn(t)}<details class="qf"><summary>Tingnan ang profile ni ${esc(first(t.n))}</summary>${techAbout(t) || '<p class="mute" style="font-size:14px">Wala pang nakalagay na detalye sa profile.</p>'}<div id="tsrv-${esc(t.id)}"></div></details></div>` };
function findBox() {
  const L = (TSR || []).map(id => ALLT.find(t => t.id == id)).filter(Boolean), CL = (TSC || []).map(id => TCP[id]).filter(Boolean);
  const res = TSE ? `<p class="err" role="alert" style="margin:6px 0 0">${esc(TSE)}</p>` : TSR == null ? '' : !L.length && !CL.length ? `<p class="mute" role="status" style="margin:8px 0 0;font-size:14px">Walang technician na tugma sa "${esc(TSQ)}".${isContactQ(TSQ) ? ' Siguraduhing tama at buo ang cellphone o email.' : ' Subukan ang ibang spelling, ang pangalan ng company niya, o ang cellphone o email niya.'}</p>`
    : `<p class="mute" role="status" style="margin:8px 0 4px;font-size:13px">${[CL.length ? CL.length + ' company' : '', L.length ? L.length + ' technician' : ''].filter(Boolean).join(' · ')} ang nakita</p>${CL.map(coCard).join('')}${L.map(tsrCard).join('')}`;
  return `<div class="savd tsb" id="tsb"><p class="gh" style="margin-top:0">🔎 Hanapin ang dating technician mo</p><form id="tsf" class="irow" role="search"><input id="tsq" type="search" enterkeyhint="search" autocomplete="off" placeholder="Pangalan, company, cellphone o email" value="${esc(TSQ)}" aria-label="Hanapin ang technician"><button class="chip bkp2" type="submit">Hanapin</button>${TSR != null || TSE ? '<button class="chip" type="button" id="tsx">I-clear</button>' : ''}</form>${res}</div>`;
}
function bindFind(root) {
  const f = root.querySelector('#tsf'); if (!f) return;
  f.onsubmit = async e => { e.preventDefault(); const q = $('tsq').value, bt = f.querySelector('[type=submit]'); bt.disabled = true; bt.textContent = 'Hinahanap…'; await techSearch(q); if (VIEW != 'home') return; home(); const x = $('tsb'); if (x) x.scrollIntoView({ behavior: 'smooth', block: 'start' }) };
  if ($('tsx')) $('tsx').onclick = () => { TSQ = ''; TSR = null; TSC = null; TSE = ''; home(); const x = $('tsq'); if (x) x.focus() };
  root.querySelectorAll('[data-tm]').forEach(b => b.onclick = () => { const t = ALLT.find(x => x.id == b.dataset.tm); if (t) openChat(t) });
  root.querySelectorAll('[data-cm]').forEach(b => b.onclick = () => { const c = TCP[b.dataset.cm]; if (c) openChat({ id: c.id, n: c.name }) });
  root.querySelectorAll('.tsr details').forEach(d => d.addEventListener('toggle', () => { const id = d.querySelector(':scope > [id^=tsrv-]'); if (d.open && id && !id.dataset.l) { id.dataset.l = 1; reviewsInto(id, id.id.slice(5), first((ALLT.find(t => t.id == id.id.slice(5)) || {}).n)) } }));
}

// ---------- Paalala: ipalinis ulit ang aircon (tuwing 3 hanggang 6 na buwan) ----------
const ACLEAN = b => b.st == 'Natapos' && !b.warranty_of && (((b.items && b.items.cart) || []).some(x => x.c == 'Aircon cleaning') || /aircon cleaning/i.test(b.svc || ''));
const MO3 = 90 * 864e5, MO6 = 180 * 864e5;
const monthsAgo = ms => Math.max(1, Math.floor((Date.now() - ms) / (30.4 * 864e5)));
const CLK = () => 'cf_cln_' + USER.id;
function cleanDue() {
  const b = myBookings().filter(ACLEAN).sort((a, b) => doneAt(b) - doneAt(a))[0];
  if (!b || Date.now() - doneAt(b) < MO3) return null;
  if (myBookings().some(x => ACTIVE.includes(x.st) && /aircon cleaning/i.test(x.svc || ''))) return null;
  if (PLANS.some(p => p.active)) return null;
  if (+localStorage.getItem(CLK()) > Date.now()) return null;
  return b;
}
function cleanBox() {
  const b = cleanDue(); if (!b) return ''; const late = Date.now() - doneAt(b) >= MO6;
  return `<div class="clr attn${late ? ' late' : ''}"><b>🧽 ${late ? 'Lampas 6 na buwan na! ' : ''}Oras na para ipalinis ulit ang aircon mo</b><small>Huling linis: ${dabs(doneAt(b))} (${monthsAgo(doneAt(b))} buwan na) kay ${esc(first(b.tech_name))}. Inirerekomenda ang paglilinis tuwing 3 hanggang 6 na buwan para lumamig nang maayos at makatipid sa kuryente.</small><div class="row2"><button class="btn" data-clb="${b.id}">I-book ulit kay ${esc(first(b.tech_name))}</button><button class="btn alt" data-cls>Paalalahanan ako sa isang linggo</button></div></div>`;
}
function bindClean(root) {
  root.querySelectorAll('[data-clb]').forEach(x => x.onclick = () => { const b = TX.find(y => y.id == x.dataset.clb); if (!b) return; const t = TECHS.find(y => y.id == b.tech_id) || ALLT.find(y => y.id == b.tech_id) || techOf(b.tech_id, b.tech_name); CART = []; rebook(t, b) });
  root.querySelectorAll('[data-cls]').forEach(x => x.onclick = () => { localStorage.setItem(CLK(), Date.now() + 7 * 864e5); home() });
}
// Technician: mga customer na 3 buwan o higit na mula sa huling aircon cleaning na ginawa niya.
function techCleanDue() {
  const J = myJobs(), by = {};
  J.filter(ACLEAN).forEach(b => { const o = by[b.customer_id]; if (!o || doneAt(b) > doneAt(o)) by[b.customer_id] = b });
  return Object.values(by).filter(b => Date.now() - doneAt(b) >= MO3 && !J.some(x => x.customer_id == b.customer_id && ACTIVE.includes(x.st))).sort((a, b) => doneAt(a) - doneAt(b));
}
function techCleanBox() {
  const L = techCleanDue(); if (!L.length) return '';
  return `<div class="clr"><b>🧽 Paalala: kailangan na ulit ipalinis</b><small>Mga customer mo na 3 buwan o higit na mula sa huling aircon cleaning. I-message sila para mag-book ulit sa'yo.</small>${L.slice(0, 10).map(b => `<div class="row"><span>${esc(b.cust_name)}<br><small class="mute">Huling linis: ${dabs(doneAt(b))} · ${monthsAgo(doneAt(b))} buwan na${Date.now() - doneAt(b) >= MO6 ? ' · <b class="err">lampas 6 na buwan</b>' : ''}</small></span><span><button class="chip" data-clm="${b.id}">Mag-message</button></span></div>`).join('')}</div>`;
}
function bindTechClean(root) {
  root.querySelectorAll('[data-clm]').forEach(x => x.onclick = async () => { const b = TX.find(y => y.id == x.dataset.clm); if (!b) return; await openChatWithCustomer(b); const i = $('mi'); if (i && !i.value) i.value = cfT(`Hi ${first(b.cust_name)}! Paalala lang po: ${monthsAgo(doneAt(b))} buwan na mula sa huling linis ng aircon ninyo. Gusto n'yo po bang ipalinis ulit? Puwede po kayong mag-book sa akin sa CoolFix app.`) });
}

// ---------- Boses ng alerto ----------
// Gumagamit ng boses ng phone (Filipino kung mayroon). Kailangan munang may i-tap sa app bago ito makapagsalita.
const VKEY = 'cf_voice', voiceOn = () => localStorage.getItem(VKEY) != '0', canVoice = () => 'speechSynthesis' in window;
const VT = { job: 'May customer ka, kuys!', msg: 'Kuys, may customer na nag-message.' };
const VC = { acc: 'Tinanggap ni CoolGuys ang booking mo.', near: 'Malapit na ang technician sa location mo.', arr: 'Dumating na ang technician, bess. Labasin mo na.' };
const pickVoice = () => { const vs = speechSynthesis.getVoices(); return (CFLang.get() == 'tl' ? vs.find(v => /^(fil|tl)/i.test(v.lang)) : vs.find(v => /^en[-_]PH/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang))) || vs.find(v => /[-_]PH$/i.test(v.lang)) || null };
function say(text, force) {
  if ((!voiceOn() && !force) || !canVoice()) return false;
  try { const u = new SpeechSynthesisUtterance(cfT(text)), v = pickVoice(), tl = CFLang.get() == 'tl'; if (v) { u.voice = v; u.lang = v.lang } else u.lang = tl ? 'fil-PH' : 'en-PH'; u.rate = .95; speechSynthesis.cancel(); speechSynthesis.speak(u); return true } catch (e) { return false }
}
if (canVoice()) { try { speechSynthesis.getVoices() } catch (e) { } document.addEventListener('pointerdown', function un() { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u) } catch (e) { } document.removeEventListener('pointerdown', un, true) }, true) }
// Technician: uulit kada 2 minuto hangga't may bagong booking na hindi pa tinatanggap/tinatanggihan, o mensaheng hindi pa nababasa.
let NAG = null;
const techPending = () => !USER || USER.role != 'technician' ? '' : myJobs().some(b => b.st == 'Bago') || QREQ.some(q => q.tech_id == USER.id && q.status == 'hinihintay') ? 'job' : unreadN() ? 'msg' : '';
function nagTick() { const k = USER && USER.online ? techPending() : ''; if (k) say(VT[k]); else stopNag() }
function nag(k) { if (!USER || USER.role != 'technician' || !USER.online) return; say(VT[k]); clearInterval(NAG); NAG = setInterval(nagTick, 120000) }
function stopNag() { clearInterval(NAG); NAG = null }
// Customer: "Malapit na" kapag nasa loob ng 500 metro ang technician na papunta.
function nearCheck() {
  if (!USER || USER.role != 'customer') return;
  myBookings().filter(b => b.st == 'Papunta na').forEach(b => {
    const t = TECHS.find(x => x.id == b.tech_id), d = b.cust_lat != null ? { lat: b.cust_lat, lng: b.cust_lng } : CK ? C : null, k = 'cf_near_' + b.id;
    if (!t || !hasLoc(t) || !d || localStorage.getItem(k)) return;
    const m = hv(d, { lat: t.lat, lng: t.lng }); if (m > .5) return;
    localStorage.setItem(k, 1); toast({ id: b.id, t: 'Malapit na ang technician sa location mo', s: `${first(b.tech_name)} · mga ${Math.max(50, Math.round(m * 1000 / 50) * 50)} metro na lang` }); bell(); say(VC.near);
    try { navigator.vibrate && navigator.vibrate([150, 80, 150]) } catch (e) { }
  });
}
function voiceBox() {
  if (!canVoice()) return '';
  const t = USER.role == 'technician', on = voiceOn();
  return `<div class="vbox"><span><b>🔊 Boses ng alerto</b><small>${t ? 'Habang naka-Online ka, magsasalita ang app kapag may bagong customer o mensahe, at uulit kada 2 minuto hangga\'t hindi mo binubuksan.' : 'Magsasalita ang app kapag tinanggap, malapit na, o dumating na ang technician.'} Gumagana habang bukas ang app.</small></span><span class="vbtn"><button type="button" class="chip" data-vtog aria-pressed="${on}">${on ? 'ON' : 'OFF'}</button><button type="button" class="chip" data-vtest>▶ Subukan</button></span></div>`;
}
function bindVoice(root, re) {
  root.querySelectorAll('[data-vtog]').forEach(b => b.onclick = () => { localStorage.setItem(VKEY, voiceOn() ? '0' : '1'); if (!voiceOn()) { stopNag(); try { speechSynthesis.cancel() } catch (e) { } } re() });
  root.querySelectorAll('[data-vtest]').forEach(b => b.onclick = () => say(USER.role == 'technician' ? VT.job : VC.acc, true));
}
// ---------- Schedule ----------
// Pumipili ang customer ng petsa (14 na araw) at oras: 6-9 AM, 9 AM-12 PM, 12-3 PM o 3-5 PM. Ang sched_at ay ang simula ng oras na pinili.
const WD = ['Lin', 'Lun', 'Mar', 'Miy', 'Huw', 'Biy', 'Sab'], MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SLOTS = [6, 9, 12, 15], WIN = { 6: 9, 9: 12, 12: 15, 15: 17 }, SPAN = 2 * 3600e3, LEAD = 3600e3, DAYS = 14;
const d0 = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x };
const dkey = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0') };
const kdate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) };
const tlabel = d => { const x = new Date(d), h = x.getHours(); if (!x.getMinutes() && WIN[h]) return wlabel(h, WIN[h]); return `${(h + 11) % 12 + 1}:${String(x.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` };
// Oras na pinili ng customer, hal. "6–9 AM", "9 AM–12 PM", "3–5 PM".
const hh = h => (h + 11) % 12 + 1, ap = h => h < 12 ? 'AM' : 'PM', wlabel = (a, b) => ap(a) == ap(b) ? `${hh(a)}–${hh(b)} ${ap(b)}` : `${hh(a)} ${ap(a)}–${hh(b)} ${ap(b)}`;
const dabs = d => { const x = new Date(d); return `${WD[x.getDay()]}, ${MO[x.getMonth()]} ${x.getDate()}` };
const dlabel = d => { const n = Math.round((d0(d) - d0(new Date())) / 864e5); return (n == 0 ? 'Ngayon, ' : n == 1 ? 'Bukas, ' : '') + dabs(d) };
const schedLabel = d => `${dlabel(d)} · ${tlabel(d)}`;
const bWhen = b => b.sched_at ? schedLabel(b.sched_at) : (b.sched || '');
const bTime = b => b.sched_at ? new Date(b.sched_at).getTime() : b.ts;
const slotsOf = k => SLOTS.map(h => { const d = kdate(k); d.setHours(h); return d.getTime() });
const slotOk = (ms, busy) => ms >= Date.now() + LEAD && !busy.some(b => Math.abs(b - ms) < SPAN);
// Kalendaryo: 7 column (Linggo hanggang Sabado), mula ngayon hanggang 14 na araw. info(d) -> {n, off}
function calGrid(selK, info) {
  const t = d0(new Date()), end = new Date(t); end.setDate(t.getDate() + DAYS - 1);
  const s = new Date(t); s.setDate(t.getDate() - t.getDay());
  const e = new Date(end); e.setDate(end.getDate() + 6 - end.getDay());
  const ms = [...new Set([t.getMonth(), end.getMonth()])].map(m => ['Enero', 'Pebrero', 'Marso', 'Abril', 'Mayo', 'Hunyo', 'Hulyo', 'Agosto', 'Setyembre', 'Oktubre', 'Nobyembre', 'Disyembre'][m]).join(' – ');
  let h = '';
  for (const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
    const k = dkey(d), out = d < t || d > end, o = out ? { off: true } : info(d), lbl = `${dabs(d)}${o.n ? `, ${o.n} booking` : ''}${o.off && !out ? ', puno na' : ''}`;
    h += `<button type="button" class="cd${d.getTime() == t.getTime() ? ' td' : ''}${out ? ' out' : ''}" data-day="${k}" aria-pressed="${k == selK}" aria-label="${lbl}" ${o.off ? 'disabled' : ''}><span>${d.getDate()}</span>${o.n ? `<i>${o.n}</i>` : ''}</button>`;
  }
  return `<div class="cal"><div class="calm">${ms} ${end.getFullYear()}</div><div class="calg">${WD.map(w => `<b>${w}</b>`).join('')}${h}</div></div>`;
}
// Lugar ng serbisyo: parking fee (sagot ng customer) at PMO permit (customer, o technician na may dagdag na bayad).
const SITES = [['bahay', 'Bahay'], ['condo', 'Condo'], ['subdivision', 'Subdivision / village'], ['commercial', 'Commercial (opisina, mall, tindahan)']];
const siteName = k => (SITES.find(x => x[0] == k) || SITES[0])[1];
const PMON2 = { customer: 'Customer ang kukuha', tech: 'Technician ang kukuha', wala: 'Hindi kailangan' };
const parkNote = k => k == 'bahay' ? '' : `<p class="note park"><b>Sagot ng customer ang parking fee.</b> ${k == 'subdivision' ? 'Kung may bayad ang parking o gate pass sa subdivision' : 'Sa condo o establishment na may bayad na parking'}, ang customer ang magbabayad nito, direkta sa parking o ibabalik sa technician ayon sa resibo. Hindi ito kasama sa total sa app.</p>`;
const siteInfo = (b, tech) => !b.site || b.site == 'bahay' ? '' : `<div class="note park"><b>${esc(siteName(b.site))}</b> · Sagot ng customer ang parking fee.${b.pmo && b.pmo != 'wala' ? `<br>PMO permit: <b>${b.pmo == 'tech' ? (tech ? 'ikaw ang kukuha' : 'technician ang kukuha') + ` (+${fmt(b.pmo_fee || PMOFEE)}, kasama na sa presyo)` : (tech ? 'customer ang kukuha' : 'ikaw ang kukuha sa PMO')}</b>` : ''}</div>`;
// Naka-pin na gumagalaw na paalala sa itaas ng dashboard ng customer. I-tap para makita ang buong paalala.
function pinBanner(act) {
  const lad = OC.find(o => /ladder/i.test(o.n) && o.k == 'fixed'), due = typeof cleanDue == 'function' && cleanDue(), qa = QREQ.some(q => q.customer_id == USER.id && q.status == 'may_presyo');
  const M = [act && act.length ? '🔔 May aktibo kang booking. I-tap ang "Tingnan" sa ibaba para i-track ang technician.' : '',
    qa ? '💬 May quotation na naghihintay ng approval mo.' : '',
    due ? '🧽 Oras na para ipalinis ulit ang aircon mo (tuwing 3 hanggang 6 na buwan).' : '',
    '🔧 Labor lang ang presyo ng mga repair. Hindi kasama ang parts o materials na bibilhin.',
    `🏢 Nasa condo o subdivision? Sagot ng customer ang parking fee at PMO permit (dagdag na ${fmt(PMOFEE)} kung ipapakuha sa technician).`,
    `🪜 Walang hagdan (ladder) at mataas ang aircon? I-add ang ladder sa serbisyo${lad ? ` (+${fmt(lad.p)})` : ''} o sabihan si tech bago siya pumunta.`,
    '🕘 Pumili ng oras ng schedule: 6–9 AM, 9 AM–12 PM, 12–3 PM o 3–5 PM.'].filter(Boolean);
  const run = M.map(m => `<span>${esc(m)}</span>`).join('');
  return `<button type="button" class="pinb" id="pinb" aria-label="Paalala: ${esc(M.join(' '))}"><span class="pinl" aria-hidden="true">📌 PAALALA</span><span class="pint" aria-hidden="true"><span class="pinm" style="--d:${Math.max(18, M.join('').length / 7) | 0}s">${run}<span class="dup">${run}</span></span></span></button>`;
}
const siteBox = hl => `<div class="note park sitebox${hl ? ' attn' : ''}" id="${hl ? 'sitebx' : ''}"><b>${hl ? '📌 ' : ''}Nasa condo, subdivision o commercial na lugar ka ba?</b><ul><li><b>Parking fee:</b> sagot ng customer ang parking ng technician kung may bayad ang parking sa condo o establishment.</li><li><b>PMO permit:</b> may mga condo at subdivision na kailangang kumuha ng work permit sa PMO (Property Management Office) bago makapasok ang technician. Ang customer ang kukuha nito. Kung ipapakuha mo sa technician, may dagdag na <b>${fmt(PMOFEE)}</b>.</li></ul></div>`;
const ocs = o => o.k == 'pct' ? '+' + o.p + '%' : o.k == 'custom' ? 'Custom quotation' : fmt(o.p);
function pick(t, auto) {
  setTimeout(() => { if (AUTO != t.id) reviewsInto($("rvw"), t.id, coBk(t) ? first(t.n) + ' (technician ng ' + coBk(t).name + ')' : first(t.n)) }, 0);
  if (!t) return;
  if (!CART.length) { sel = t; pins(); $("panel").insertAdjacentHTML("afterbegin", `<p class="note">Magdagdag muna ng serbisyo sa cart bago mag-book kay ${esc(first(t.n))}.</p>`); return }
  { const LK = bookLock(); if (LK) { VIEW = "pick"; $("panel").innerHTML = lockNote(LK) + `<button class="btn alt" id="bc">Bumalik</button>`; bindLock($("panel"), LK); $("bc").onclick = home; return } }
  VIEW = "pick"; sel = t; pins(); loadTechRates(t);
  const QQ = QBK && QBK.tech_id == t.id ? QBK : null;
  const au = OC.filter(o => o.a), opt = OC.map((o, i) => o.a ? '' : `<label class="ck"><input type="checkbox" data-oc="${i}"> ${esc(o.n)} <small>${ocs(o)}</small></label>`).join("");
  if (auto) AUTO = t.id; else if (AUTO != t.id) AUTO = null; auto = AUTO == t.id;
  const nm = auto ? 'technician' : first(t.n), co = auto ? null : coBk(t), CT = co ? ALLT.filter(x => TCI[x.id] == co.id) : [];
  $("panel").innerHTML = (co ? coHead(co, `🏢 Company · ${CT.length} technician · ${CT.some(x => x.online) ? '🟢 ' + CT.filter(x => x.online).length + ' online ngayon' : '⚪ Walang online ngayon'}`) + `<p class="note">Ang <b>${esc(co.name)}</b> ang magpapadala ng technician. Ibu-book ito kay ${esc(first(t.n))}, ang pinakamalapit nilang ${t.online ? 'online na ' : ''}technician${hasLoc(t) ? ' (' + dist(t).toFixed(1) + ' km ang layo)' : ''}.${t.online ? '' : ' Offline sila ngayon, kaya pumili ng schedule sa ibang oras o araw at aabisuhan sila.'}</p>` : auto ? `<div class="tph"><div class="av big">🔧</div><div><h2 style="margin:0">Pinakamalapit na technician</h2>${verified(t) ? CERT : ''}${stars(t.id)}<p class="mute" style="margin:0">${hasLoc(t) ? dist(t).toFixed(1) + ' km mula sa lokasyon mo · ~' + eta(t) + ' min' : 'malapit sa lugar mo'}</p></div></div><p class="note">Ang app ang pumili ng pinakamalapit na technician na kaya ang serbisyo mo. Makikita mo ang pangalan at profile niya kapag tinanggap na niya ang booking.</p>` : `<div class="tph">${avH(t.n, t.av, 'big')}<div><h2 style="margin:0">${esc(t.n)}</h2>${verified(t) ? CERT : ''}${stars(t.id)}<p class="mute" style="margin:0">${esc(t.s.map(svl).join(', '))} · ${hasLoc(t) ? dist(t).toFixed(1) + ' km ang layo' : 'hindi pa alam ang eksaktong lokasyon'}</p>${heartBtn(t)}</div></div>${t.online ? '' : `<p class="note">Offline ngayon si ${esc(first(t.n))}. Pumili ng schedule sa ibang oras o araw, at aabisuhan siya.</p>`}${techAbout(t)}`) + `
 ${!co && !QQ && TCI[t.id] && TCP[TCI[t.id]] ? `<p class="note">🏢 ${auto ? 'Ang pinakamalapit ay technician' : 'Technician si ' + esc(first(t.n))} ng <b>${esc(TCP[TCI[t.id]].name)}</b>. Sa ${esc(TCP[TCI[t.id]].name)} muna dadaan ang booking, at sila ang magpapasa sa technician na pupunta.</p>` : ''}${QQ ? '' : cartBox(false)}${!QQ && COR[t.id] ? `<p class='note wty'>Presyo ng <b>${esc(COR[t.id].company)}</b> ang nakalagay${co ? '' : ', ang company ni ' + esc(first(t.n))}.</p>` : ''}
 ${QQ ? `<div class="note wty"><b>Inaprubahang quotation ni ${esc(first(t.n))}</b>${QQ.lines && QQ.lines.length ? qLinesHtml(QQ.lines, true) : `<p style="margin:4px 0">${esc(QQ.svc)}</p>`}<span style="font-size:13px">Ito ang opisyal na presyo ng serbisyo sa booking na ito.</span></div>` : opt ? `<p class="gh">Dagdag na singil (kung kailangan)</p>${opt}` : ''}${ladNote()}
 <label class="mute" style="display:block;margin-top:10px">Address<input id="ad" value="${esc(USER.addr || '')}" placeholder="Bahay/Unit, Kalye, Brgy., Lungsod"></label>${LF || GM ? `<button class="chip adb" id="adm" type="button"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 22c-5-6.5-8-10.5-8-14a8 8 0 0 1 16 0c0 3.5-3 7.5-8 14z" fill="currentColor"/><circle cx="12" cy="8" r="3" fill="var(--panel)"/></svg>Piliin sa mapa ang eksaktong lugar</button>` : ''}
 <p class="gh">Saan gagawin ang serbisyo?</p><div class="chips" id="site">${SITES.map(([k, l]) => `<button type="button" class="chip" data-site="${k}" aria-pressed="${k == 'bahay'}">${l}</button>`).join('')}</div><div id="sitex"></div>
 <p class="gh">Kailan mo kailangan?</p><div id="sc"></div>
 <div id="lyb"></div><div class="sum" id="sum"></div>
 <details class="qf pcode"><summary>May promo code ka?</summary><div class="row2"><input id="pc" maxlength="20" placeholder="hal. LINIS100" autocapitalize="characters"><button class="btn alt" id="pca" type="button">I-apply</button></div><p class="mute" id="pcm" role="status" style="font-size:13px;margin:4px 0 0"></p></details>
 <p class="mute" style="font-size:13px;margin:4px 0 0">Suggested starting rates ito. Kung may kailangang parts o dagdag na gawa, magpapadala ang technician ng <b>quote sa app</b>, at ikaw ang mag-aapruba bago ito ituloy.</p>
 <p class="gh">Paano ka magbabayad?</p>
 <label class="ck pay"><input type="radio" name="pm" value="cash" checked> <span><b>Cash o GCash sa technician</b><small>Babayaran mo pagkatapos ng trabaho, ayon sa halagang nakalagay sa app.</small></span></label>
 <label class="ck pay off"><input type="radio" name="pm" value="online" disabled> <span><b>Online sa app (GCash, Maya, card)</b><small>Malapit na</small></span></label>

 ${CART.some(x => /FRP/i.test(x.n)) ? `<div class="note park"><b>Proof of ownership (FRP / Google account bypass)</b><br>Gagawin lang ito kung ikaw ang may-ari ng cellphone. Ipakita sa technician ang resibo o box na tugma ang IMEI, at valid ID.<label class="ck" style="border:0"><input type="checkbox" id="own"> Ako ang may-ari ng cellphone at ipapakita ko ang proof of ownership.</label></div>` : ''}
 <p class="note wty">May warranty ang trabahong naka-book at nabayaran ayon sa app: <b>${WCLEAN} araw sa cleaning</b> at <b>${WREPAIR} araw sa repair</b>. Huwag makipag-deal sa labas ng app para protektado ka.</p>
 <p class="err" id="be" role="alert"></p>
 <button class="btn" id="bk">${QQ ? `I-book sa napagkasunduang ${fmt(QQ.price)}` : auto ? 'I-book ngayon' : co ? `I-book sa ${esc(co.name)}` : `I-book si ${esc(first(t.n))}`}</button><div id="rvw"></div>
 ${auto ? '' : `<button class="btn alt" id="mg">Mag-message ${co ? 'sa ' + esc(co.name) : 'kay ' + esc(first(t.n))}</button>`}
 <button class="btn alt" id="bc">Bumalik at baguhin ang cart</button>`;
  const on = i => OC[i].a || !!document.querySelector(`[data-oc="${i}"]:checked`);
  // Bayad sa serbisyo = subtotal ng cart + fixed na singil, tapos dagdag ang porsyento. Hiwalay ang booking fee.
  const est = () => { if (QQ) return [QQ.price, false, []]; const base = cartSum(), sel = OC.filter((o, i) => on(i)), fx = sel.filter(o => o.k == 'fixed').reduce((n, o) => n + o.p, 0), p = sel.filter(o => o.k == 'pct').reduce((n, o) => n + o.p / 100, 0), cu = sel.some(o => o.k == 'custom');
    const lines = sel.map(o => o.k == 'fixed' ? [o.n, fmt(o.p)] : o.k == 'pct' ? [o.n + ' (+' + o.p + '%)', fmt(Math.round((base + fx) * o.p / 100))] : [o.n, 'Custom quotation']); return [Math.round((base + fx) * (1 + p)), cu, lines] },
    lyq = () => !QQ && lyReady().length ? lyQuote(CART, cpOf) : { d: 0 },
    disc = v => { if (LYUSE && lyq().d > 0) { const q = lyq(); return [Math.min(q.d, v), 'Loyalty reward: ' + lyName(q.k, q.hv)] } if (PROMO) return [Math.min(PROMO.d, v), 'Promo code ' + PROMO.code]; const c = credNext(); return c ? [Math.min(c.amt, v), 'Credit mo (awtomatiko)'] : [0, ''] },
    pmoF = () => SITE != 'bahay' && PMO == 'tech' ? PMOFEE : 0,
    up = () => { lyBox(); const [v0, cu, lines] = est(), [dc, dl] = disc(v0), pf = pmoF(), v = v0 + pf, cxd = cxDue(); $("sum").innerHTML = `${QQ ? `<div class="ci tot"><span>Napagkasunduang presyo <small class="mute">(quotation)</small></span><b>${fmt(QQ.price)}</b></div>` : `<div class="ci tot"><span>Subtotal ng serbisyo</span><b>${fmt(cartSum())}</b></div>`}${lines.map(l => `<div class="ci tot"><span>${esc(l[0])}</span><b>${l[1]}</b></div>`).join('')}${pf ? `<div class="ci tot"><span>PMO permit <small class="mute">(technician ang kukuha)</small></span><b>${fmt(pf)}</b></div>` : ''}${FEE ? `<div class="ci tot"><span>Booking fee <small class="mute">(para sa CoolFix app)</small></span><b>${fmt(FEE)}</b></div>` : ''}${dc ? `<div class="ci tot disc"><span>${esc(dl)}</span><b>−${fmt(dc)}</b></div>` : ''}${cxd ? `<div class="ci tot"><span>Cancellation fee <small class="mute">(mula sa kinansela mong booking)</small></span><b>${fmt(cxd)}</b></div>` : ''}<div class="ci tot big"><span>Tinatayang total</span><b id="pr">${fmt(v + FEE - dc + cxd)}${cu ? ' + custom' : ''}</b></div>` };
  let PROMO = null, SITE = 'bahay', PMO = 'customer', LYUSE = true;
  // Loyalty reward (118): checkbox sa booking. Libre ang regular cleaning o minor repair; 50% off kapag mabigat.
  const lyBox = () => { const b = $("lyb"); if (!b) return; const q = lyq();
    if (QQ || !lyReady().length) { b.innerHTML = ''; return }
    b.innerHTML = q.d > 0 ? `<label class="ck lyck"><input type="checkbox" id="lyu" ${LYUSE ? 'checked' : ''}> <span><b>🎁 Gamitin ang loyalty reward</b><small>${lyName(q.k, q.hv)}: ${esc(q.n)} · −${fmt(q.d)}${PROMO && LYUSE ? '. Hindi gagamitin ang promo code.' : ''}</small></span></label>` : `<p class="note lyck">🎁 May loyalty reward ka. Para ito sa cleaning o repair lang, kaya hindi ito magagamit sa booking na ito. Maiiwan ito para sa susunod.</p>`;
    if ($("lyu")) $("lyu").onchange = () => { LYUSE = $("lyu").checked; up() } };
  const drawSite = () => {
    $("site").querySelectorAll("[data-site]").forEach(b => b.setAttribute("aria-pressed", b.dataset.site == SITE));
    $("sitex").innerHTML = SITE == 'bahay' ? '' : parkNote(SITE) + `<p class="gh">PMO permit</p><p class="mute" style="margin:0 0 4px;font-size:13px">May mga condo at subdivision na kailangang kumuha ng work permit sa PMO bago makapasok ang technician.</p>${[['customer', 'Ako ang kukuha sa PMO', 'Libre'], ['tech', 'Ipakuha sa technician', '+' + fmt(PMOFEE)], ['wala', 'Hindi kailangan ng permit dito', '']].map(([k, l, x]) => `<label class="ck"><input type="radio" name="pmo" value="${k}" ${PMO == k ? 'checked' : ''}> ${l} <small>${x}</small></label>`).join('')}`;
    $("sitex").querySelectorAll("[name=pmo]").forEach(r => r.onchange = () => { PMO = r.value; up() });
    up();
  };
  $("site").querySelectorAll("[data-site]").forEach(b => b.onclick = () => { SITE = b.dataset.site; drawSite() });
  const chkPromo = async () => { const c = $("pc").value.trim().toUpperCase(); if (!c) { PROMO = null; $("pcm").textContent = ''; return up() } busy("pca", true); let { data, error } = await sb.rpc("check_promo", { p_code: c, p_amt: est()[0], p_tech: t.id }); if (error && /function|schema cache/i.test(error.message || '')) ({ data, error } = await sb.rpc("check_promo", { p_code: c, p_amt: est()[0] })); busy("pca", false); if (error) { PROMO = null; $("pcm").className = 'err'; $("pcm").textContent = error.message } else { PROMO = { code: c, d: data }; LYUSE = false; $("pcm").className = 'mute'; $("pcm").textContent = `Na-apply: −${fmt(data)}.` + (credNext() ? ' Hindi muna gagamitin ang credit mo; maiiwan ito para sa susunod.' : '') } up() };
  $("pca").onclick = chkPromo; $("pc").onkeydown = e => { if (e.key == "Enter") { e.preventDefault(); chkPromo() } };
  // Promo code mula sa link o banner (075): ilagay at i-apply agad.
  if (PPROMO && !QQ && (!PPROMO.tech_id || PPROMO.tech_id == t.id)) { $("pc").value = PPROMO.code; $("pc").closest("details").open = true; chkPromo() }
  $("sum").addEventListener("cf", up);
  document.querySelectorAll("[data-oc]").forEach(i => i.onchange = () => { up(); if (PROMO) chkPromo() }); up();
  // Petsa at oras: "Ngayon na" o pumili sa kalendaryo. Tinatago ang oras na may booking na ang technician.
  let SK = dkey(new Date()), ST = 'now', BUSY = [];
  const dayOff = d => { const k = dkey(d); return !(k == dkey(new Date())) && !slotsOf(k).some(m => slotOk(m, BUSY)) };
  const drawSched = () => {
    if (VIEW != "pick" || !$("sc")) return;
    const today = SK == dkey(new Date()), sl = slotsOf(SK);
    $("sc").innerHTML = calGrid(SK, d => ({ off: dayOff(d) })) + `<p class="mute" style="margin:8px 0 4px;font-size:14px">${dlabel(kdate(SK))}</p><div class="slots">${today ? `<button type="button" class="chip" data-tm="now" aria-pressed="${ST == 'now'}">Ngayon na (~${eta(t)} min)</button>` : ''}${sl.map(m => `<button type="button" class="chip" data-tm="${m}" aria-pressed="${ST == m}" ${slotOk(m, BUSY) ? '' : 'disabled'}>${tlabel(m)}</button>`).join('')}</div>${today && !sl.some(m => slotOk(m, BUSY)) ? `<p class="mute" style="font-size:13px;margin:4px 0 0">Wala nang bakanteng oras ngayong araw. Pumili ng ibang petsa sa kalendaryo para mag-schedule.</p>` : ''}<p class="mute" style="font-size:13px;margin:6px 0 0" id="scw">${ST == 'now' ? `Pupunta agad ${auto ? 'ang technician' : 'si ' + esc(nm)} kapag tinanggap niya.` : `Naka-schedule: <b>${schedLabel(ST)}</b>`}</p>`;
    $("sc").querySelectorAll("[data-day]").forEach(b => b.onclick = () => { SK = b.dataset.day; ST = SK == dkey(new Date()) ? 'now' : (slotsOf(SK).find(m => slotOk(m, BUSY)) || null); drawSched() });
    $("sc").querySelectorAll("[data-tm]").forEach(b => b.onclick = () => { ST = b.dataset.tm == 'now' ? 'now' : +b.dataset.tm; drawSched() });
  };
  drawSched();
  if (sb.rpc) sb.rpc("tech_busy", { t: t.id }).then(({ data }) => { BUSY = (data || []).map(x => new Date(typeof x == 'object' && x ? x.tech_busy : x).getTime()).filter(x => x); if (ST != 'now' && ST && !slotOk(ST, BUSY)) ST = null; drawSched() });
  $("bc").onclick = home; if ($("mg")) $("mg").onclick = () => co ? openChat({ id: co.id, n: co.name }) : openChat(t); bindSaved($("panel"));
  let BPK = null;
  if ($("ad")) $("ad").oninput = () => { BPK = null };
  if ($("adm")) $("adm").onclick = () => addressPicker(homePin($("ad").value) || C, v => { if (!v) return; $("ad").value = v.text; C = { lat: v.lat, lng: v.lng }; CK = true; BPK = { ...C }; { const r0 = RG; useRegion(); if (r0 != RG) $("be").textContent = `Nagbago ang presyo: ${RGN[RG]} na ang lokasyon mo. Tingnan ulit ang cart.` } TECHS.forEach(place); if (GL) mapMe() });
  $("bk").onclick = async () => {
    const ad = $("ad").value.trim(); if (ad.length < 5) { $("be").textContent = "Ilagay ang buong address mo."; return }
    if (ST == null) { $("be").textContent = "Pumili ng oras sa kalendaryo."; return }
    if (bookLock()) { $("be").textContent = "May tinanggap ka nang booking. I-cancel muna ito o hintaying matapos bago mag-book ulit."; return }
    if ($("own") && !$("own").checked) { $("be").textContent = "Kumpirmahin muna na ikaw ang may-ari ng cellphone (para sa FRP bypass)."; return }
    if (ST != 'now' && !slotOk(ST, BUSY)) { $("be").textContent = "Hindi na pwede ang oras na iyon. Pumili ng ibang oras."; drawSched(); return }
    const extras = OC.filter((o, i) => !o.a && on(i)).map(o => o.n), bp = BPK || homePin(ad) || (CK ? C : null);
    const useLy = LYUSE && lyq().d > 0;
    busy("bk", true);
    // Ang server ang nagkukuwenta ng presyo mula sa items; ang amt dito ay pantantiya lang.
    const { data, error } = await sb.from("bookings").insert({ customer_id: USER.id, tech_id: t.id, cust_name: USER.name, tech_name: t.n, svc: CART.map(cartLine).join('; ') + (extras.length ? ' + ' + extras.join(', ') : ''), items: { cart: CART.map(x => ({ c: x.c, n: x.n, q: x.q })), extras }, address: ad, ...(bp ? { cust_lat: bp.lat, cust_lng: bp.lng } : {}), sched: ST == 'now' ? `Ngayon (~${eta(t)} min)` : `${dabs(ST)} · ${tlabel(ST)}`, sched_at: ST == 'now' ? null : new Date(ST).toISOString(), amt: est()[0], booking_fee: FEE, pay_method: 'cash', promo: useLy ? '' : PROMO ? PROMO.code : '', ...(useLy ? { loyalty_id: lyReady()[0].id } : {}), site: SITE, pmo: SITE == 'bahay' ? 'wala' : PMO, ...($("own") ? { own_proof: $("own").checked } : {}), ...(QQ ? { quote_id: QQ.id } : {}), ...(coBk(t) ? { co_hold: coBk(t).id } : {}), }).select().single();
    busy("bk", false);
    if (error) { $("be").textContent = "Hindi na-book: " + error.message; return }
    if (!USER.addr) saveAddr(ad, bp ? { lat: bp.lat, lng: bp.lng } : null);
    CART = []; cat = null; BCO = null; if (QQ) { QBK = null; loadQ() }
    if (data.promo == 'CREDIT') { const c = credNext(); if (c) c.booking_id = data.id } else if (data.promo == 'LOYALTY') loadLoy().then(tabsBar); else if (data.promo) promoDone(data.promo);
    TRACK = upsertTx(data); trackView(); loadMine();
  };
}
const STEPS = ["Hinihintay ang sagot ng technician", "Tinanggap ng technician", "Papunta na", "Dumating na", "Tapos na ang trabaho"];
function trackView() {
  const b = TRACK; if (!b) return home();
  VIEW = "track"; $("app").hidden = false; A.hidden = true;
  let t = TECHS.find(x => x.id == b.tech_id);
  if (!t) { t = place({ id: b.tech_id, n: b.tech_name, s: [] }); TECHS.push(t) }
  sel = t; pins();
  const p = [[t.x, t.y], [50, t.y], [50, 50]];
  $("route").innerHTML = ACTIVE.includes(b.st) ? `<polyline points="${p.map(q => q.join(",")).join(" ")}" fill="none" stroke="var(--blue)" stroke-width="1.2" stroke-dasharray="2 2"/>` : "";
  if (GL) gtrack(t, b);
  const stage = { "Bago": 0, "Tinanggap": 1, "Papunta na": 2, "Dumating na": 3, "Natapos": 4 }[b.st];
  const big = b.st == "Bago" ? "Naghihintay…" : b.st == "Tinanggap" ? "Naka-schedule" : b.st == "Papunta na" ? `~${eta(t)} min` : b.st == "Dumating na" ? "Dumating na!" : b.st == "Natapos" ? "Tapos na!" : b.st;
  const sub = b.st == "Tinanggap" ? `Darating si ${esc(first(b.tech_name))} sa ${esc(bWhen(b))}` : b.st == "Papunta na" ? `${dist(t).toFixed(1)} km ang layo` : b.st == "Tinanggihan" ? (b.tech_cancel_note ? `Kinansela ng technician: “${esc(b.tech_cancel_note)}”. I-book ulit at hahanap ang app ng ibang malapit.` : "Hindi available ang technician. I-book ulit at hahanap ang app ng ibang malapit.") : b.st == "Kinansela" ? "Kinansela ang booking na ito." : "";
  setTimeout(() => { bindSaved($("panel")); fillCerts(); fillSigs($("panel"), b) }, 0);
  // Booking sa company (114): hawak pa ng company hanggang ipasa nila sa technician.
  const hco = b.co_hold && b.st == 'Bago' ? TCP[b.co_hold] || { id: b.co_hold, name: 'ang company' } : null;
  $("panel").innerHTML = `<h2>Booking ${esc(b.code || '')} · ${hco ? esc(hco.name) : ['Bago', 'Tinanggihan'].includes(b.st) ? 'Pinakamalapit na technician' : esc(first(b.tech_name))}</h2>
 <p class="mute" style="margin:0 0 12px">${esc(b.svc)} · ${esc(b.address)}</p>${['Tinanggap', 'Papunta na', 'Dumating na', 'Natapos'].includes(b.st) ? heartBtn(t) + profBox(b) : ''}
 <div class="eta">${big}</div><div class="mute">${hco ? `Natanggap ng <b>${esc(hco.name)}</b> ang booking mo. Pipili sila ng technician at aabisuhan ka kapag naipasa na.` : sub}</div>
 ${stage != null ? `<ul class="steps">${STEPS.map((s, i) => `<li class="${i <= stage ? 'on' : ''}">${hco && !i ? 'Pumipili ng technician ang ' + esc(hco.name) : s}</li>`).join('')}</ul>` : ''}
 ${quoteCard(b)}${editBox(b)}${ACTIVE.includes(b.st) && b.st != 'Bago' && b.q_status != 'hinihintay' ? `<p class="mute" style="font-size:13px;margin:8px 0">Gusto mong tumawad o humingi muna ng quotation? <button class="chip" id="tw">I-message si ${esc(first(b.tech_name))}</button></p>` : ''}${ACTIVE.includes(b.st) ? pushBox() : ''}${b.cust_note ? `<p class="note">Problema: ${uTxt(b.cust_note)}</p>` : ''}
 ${bWhen(b) ? `<div class="row"><span class="mute">Schedule</span><b>${esc(bWhen(b))}</b></div>` : ''}${reschedBox(b)}${SRS[b.id] ? `<div class="note wty srn"><b>Service report mula kay ${esc(first(b.tech_name))}</b><span>Nakita, ginawa, parts at mga litrato ng trabaho.</span><button class="btn" id="srv">Tingnan ang service report</button></div>` : ''}${bill(b)}${siteInfo(b)}
 ${b.st == 'Natapos' ? doneBox(b) : `<p class="mute" style="font-size:13px;margin:4px 0 0">Bayad: <b>cash o GCash sa technician</b> pagkatapos ng trabaho. Ang halagang nasa app lang ang babayaran mo.</p>`}
 ${sigOpen(b) ? sigBox(b) : ''}
 <button class="btn${b.q_status == 'hinihintay' ? ' alt' : ''}" id="tc">Mag-message sa ${hco ? esc(hco.name) : 'technician'}</button>
 ${cxBox(b)}
 <button class="btn alt" id="bh">Bumalik</button><p class="err" id="te" role="alert"></p><p class="mute" style="font-size:13px;text-align:center">May problema sa booking na ito? <button class="chip" id="trp">I-report sa CoolFix</button></p>`;
  $("tc").onclick = () => hco ? openChat({ id: hco.id, n: hco.name }) : openChat(t);
  if ($("tw")) $("tw").onclick = () => openChat(t);
  $("bh").onclick = () => { TRACK = null; home() };
  if ($("trp")) $("trp").onclick = () => { RF = { ...RF, b: String(b.id) }; TAB = 'cs'; show() };
  bindCx(b); bindResched(b);
  const rpc = async (fn, a, id) => { busy(id, true); const { error } = await sb.rpc(fn, a); if (error) { busy(id, false); $("te").textContent = "Hindi na-save: " + error.message; return } const { data } = await sb.from("bookings").select("*").eq("id", b.id).single(); if (data) { TRACK = upsertTx(data); trackView() } };
  if ($("qok")) $("qok").onclick = () => rpc("answer_quote", { bid: b.id, ok: true }, "qok");
  if ($("qno")) $("qno").onclick = () => rpc("answer_quote", { bid: b.id, ok: false }, "qno");
  let RS = 0; document.querySelectorAll("[data-rs]").forEach(x => x.onclick = () => { RS = +x.dataset.rs; document.querySelectorAll("[data-rs]").forEach(y => y.setAttribute("aria-pressed", +y.dataset.rs <= RS)) });
  if ($("rsub")) $("rsub").onclick = () => { if (!RS) { $("te").textContent = "Pumili ng bilang ng star."; return } rpc("rate_booking", { bid: b.id, stars: RS, words: $("rv").value }, "rsub") };
  if ($("wclaim")) $("wclaim").onclick = () => wtyView(b);
  document.querySelectorAll("[data-wtr]").forEach(x => x.onclick = () => { TRACK = TX.find(y => y.id == x.dataset.wtr); trackView() });
  if ($("rcpt")) $("rcpt").onclick = async () => { busy("rcpt", true); const e = await receipt(b); busy("rcpt", false); $("te").textContent = e };
  if ($("srv")) $("srv").onclick = () => srOpen($("panel"), SRS[b.id], srMeta(b), () => { TRACK = TX.find(x => x.id == b.id) || b; trackView() });
  bindEdit($("panel"), trackView);
  if (['Dumating na', 'Natapos'].includes(b.st) && !SRS[b.id] && !SRCHK[b.id]) { SRCHK[b.id] = 1; fetchSR(b.id).then(r => { if (r && VIEW == 'track' && TRACK && TRACK.id == b.id) trackView() }) }
  document.querySelectorAll("[data-gome]").forEach(x => x.onclick = () => { TAB = 'me'; show() });
  document.querySelectorAll("[data-rp]").forEach(x => x.onclick = async () => { document.querySelectorAll("[data-rp]").forEach(y => y.disabled = true); const { error } = await sb.rpc("repeat_make", { bid: b.id, months: +x.dataset.rp }); if (error) { document.querySelectorAll("[data-rp]").forEach(y => y.disabled = false); $("te").textContent = "Hindi na-save: " + error.message; return } await loadMine(); trackView() });
  bindPush();
}
// Breakdown ng bayad: serbisyo, aprubadong dagdag (quote), booking fee.
const bill = b => `<div class="sum"><div class="ci tot"><span>Serbisyo${b.pmo_fee ? `<br><small class="mute">Kasama ang PMO permit (${fmt(b.pmo_fee)})</small>` : ''}</span><b>${fmt(b.amt)}</b></div>${b.extra_amt ? `<div class="ci tot"><span>${b.extra_amt < 0 ? 'Bawas o tawad na inaprubahan mo' : 'Dagdag na inaprubahan mo'}<br><small class="mute">${esc(b.extra_note)}</small></span><b>${b.extra_amt < 0 ? '−' + fmt(-b.extra_amt) : fmt(b.extra_amt)}</b></div>` : ''}${b.parts_amt ? `<div class="ci tot"><span>Parts / materyales <small class="mute">(binili ng technician)</small><br><small class="mute">${uTxt(b.parts_note)}</small></span><b>${fmt(b.parts_amt)}</b></div>` : ''}${b.booking_fee ? `<div class="ci tot"><span>Booking fee <small class="mute">(para sa CoolFix app)</small></span><b>${fmt(b.booking_fee)}</b></div>` : ''}${b.discount ? `<div class="ci tot disc"><span>${b.promo == 'CREDIT' ? 'Credit mo' : 'Promo code ' + esc(b.promo)}</span><b>−${fmt(b.discount)}</b></div>` : ''}${b.cancel_due ? `<div class="ci tot"><span>Cancellation fee <small class="mute">(mula sa kinansela mong booking)</small></span><b>${fmt(b.cancel_due)}</b></div>` : ''}${taxOf(b) ? `<div class="ci tot"><span>Tax <small class="mute">(Service Receipt)</small></span><b>${fmt(taxOf(b))}</b></div>` : b.want_receipt ? `<div class="ci tot"><span>Service Receipt <small class="mute">(hiniling mo)</small></span><b>Libre</b></div>` : ''}<div class="ci tot big"><span>${b.st == 'Natapos' ? 'Kabuuang babayaran' : 'Tinatayang total'}</span><b>${fmt(total(b))}</b></div></div>${b.warranty_of ? `<p class="note wty">Libreng balik ito sa ilalim ng warranty ng ${esc((TX.find(x => x.id == b.warranty_of) || {}).code || 'unang booking')}. Walang bayad, maliban kung may bagong parts na ikaw mismo ang mag-aapruba.</p>` : ''}`;
// Quote mula sa technician na kailangang aprubahan ng customer.
function quoteCard(b) {
  if (b.q_status == 'hinihintay') return `<div class="quote" role="alert"><b>${b.st == 'Bago' ? 'Quotation' : 'Quote'} mula kay ${esc(first(b.tech_name))}</b><p style="margin:4px 0">${uTxt(b.q_note)}</p><div class="ci tot"><span>${b.q_amt < 0 ? 'Bawas sa presyo (tawad)' : 'Dagdag na singil'}</span><b>${qsg(b.q_amt)}</b></div><div class="ci tot big"><span>Bagong total kung aaprubahan</span><b>${fmt(total(b) + b.q_amt)}</b></div><p class="mute" style="font-size:13px;margin:4px 0 8px">${b.q_amt < 0 ? 'Bababa ang babayaran mo kapag inaprubahan mo.' : b.st == 'Bago' ? 'Ito ang presyong inaalok ng technician bago niya tanggapin ang booking. Aprubahan kung payag ka.' : 'Itutuloy lang ng technician ang dagdag na gawa kapag inaprubahan mo.'}</p><div class="row2"><button class="btn" id="qok">Aprubahan</button><button class="btn alt" id="qno">Tanggihan</button></div></div>`;
  if (b.q_status == 'tinanggihan' && ACTIVE.includes(b.st)) return `<p class="note">Hindi mo inaprubahan ang quote na ${qsg(b.q_amt)} (${esc(b.q_note)}). Hindi ito isasama sa bayad mo.</p>`;
  return '';
}
// Pagkatapos ng trabaho: babayaran, warranty at rating.
function doneBox(b) {
  const w = b.warranty_until && new Date(b.warranty_until) > new Date();
  return `<p class="note"><b>Bayaran si ${esc(first(b.tech_name))} ng ${fmt(total(b))}</b> (cash o GCash). Ito lang ang tamang halaga. Kapag sobra ang hiningi, i-report sa CoolFix.</p>
  ${b.warranty_until ? (w ? (wtyActive(b) ? `<p class="note wty">May warranty request ka na: <b>${esc(wtyActive(b).code)}</b> (${esc(wtyActive(b).st)}). <button class="chip" data-wtr="${wtyActive(b).id}">I-track</button></p>` : `<div class="note wty"><b>May warranty hanggang ${dabs(b.warranty_until)}.</b> Bumalik ang sira? Babalikan ka ni ${esc(first(b.tech_name))} nang libre.<button class="btn" id="wclaim" style="margin-top:8px">Humingi ng libreng balik</button></div>`) : `<p class="note">Tapos na ang warranty noong ${dabs(b.warranty_until)}.</p>`) : ''}
  <button class="btn alt" id="rcpt">I-download ang resibo (PDF)</button>
  ${repeatBox(b)}
  ${b.rating ? `<p class="mute">Ni-rate mo ito ng <span class="star">${'★'.repeat(b.rating)}</span>${b.review ? `: “${esc(b.review)}”` : ''}</p>` : `<div class="rate"><b>Paano ang serbisyo ni ${esc(first(b.tech_name))}?</b><div class="stars" role="group" aria-label="Rating">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-rs="${i}" aria-pressed="false" aria-label="${i} star">★</button>`).join('')}</div><input id="rv" maxlength="300" placeholder="Komento (hindi kailangan)"><button class="btn" id="rsub">I-submit ang rating</button></div>`}`;
}
async function setStatus(id, st) {
  const { data, error } = await sb.from("bookings").update({ status: st }).eq("id", id).select().single();
  if (error) return "Hindi na-update: " + error.message;
  onBooking(upsertTx(data)); return "";
}

// ---------- Technician ----------
const myJobs = () => TX.filter(x => x.tech_id == USER.id);

// ---------- Kita at commission voucher ----------
const doneAt = x => new Date(x.done_at || x.updated_at || x.created_at).getTime();
const mkey = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') };
const mname = k => new Date(k + '-01T00:00:00').toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
function byMonth(J) {
  const m = {};
  J.filter(x => x.st == 'Natapos').forEach(x => { const k = mkey(doneAt(x)), o = m[k] = m[k] || { k, jobs: [], g: 0 }; o.jobs.push(x); o.g += gross(x) });
  return Object.values(m).map(o => ({ ...o, c: o.jobs.reduce((n, x) => n + comm(x), 0), n: o.g - o.jobs.reduce((n, x) => n + comm(x), 0) })).sort((a, b) => b.k.localeCompare(a.k));
}
function earnBox(J) {
  const D = J.filter(x => x.st == 'Natapos'), net = a => a.reduce((n, x) => n + gross(x) - comm(x), 0), now = Date.now(), t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const ms = byMonth(J), cur = ms.find(o => o.k == mkey(now));
  return `<section class="earn"><h3>Buod ng kita mo</h3><p class="mute" style="margin:0 0 8px;font-size:13px">Netong kita (${TPCT}), pagkatapos ng ${PCT} commission ng CoolFix. Natapos na booking lang.</p>
  <div class="stats s4"><div><b>${fmt(net(D.filter(x => doneAt(x) >= t0.getTime())))}</b><small>Ngayong araw</small></div><div><b>${fmt(net(D.filter(x => doneAt(x) >= now - 7 * 864e5)))}</b><small>Nakaraang 7 araw</small></div><div><b>${fmt(cur ? cur.n : 0)}</b><small>Ngayong buwan</small></div><div><b>${fmt(net(D))}</b><small>Kabuuan</small></div></div>
  <h3 style="margin-top:14px">Kita kada buwan</h3>${ms.length ? ms.map(o => `<div class="mrow"><div><b>${mname(o.k)}</b><small>${o.jobs.length} natapos · ${fmt(o.g)} kabuuang bayad · ${fmt(o.c)} commission</small></div><div class="km">${fmt(o.n)}<small>kita mo</small></div><button class="chip" data-pdf="${o.k}" aria-label="I-download ang commission voucher ng ${mname(o.k)}">PDF</button></div>`).join('') : '<p class="mute">Wala pang natapos na booking. Lalabas dito ang kita mo kada buwan.</p>'}</section>`;
}
// PDF (resibo, job order, voucher): isinasalin din ayon sa napiling wika
function pdfLang() {
  const P = window.jspdf && window.jspdf.jsPDF; if (!P || P.cfLang) return;
  const J = function (...a) {
    const d = new P(...a), tx = d.text, sp = d.splitTextToSize, done = new Set(); // done: mga linyang naisalin na
    d.splitTextToSize = function (t, ...b) { const o = sp.call(d, cfT(t), ...b); if (Array.isArray(o)) o.forEach(x => done.add(x)); return o };
    d.text = function (t, ...b) { return tx.call(d, typeof t == 'string' && !done.has(t) ? cfT(t) : t, ...b) };
    return d;
  };
  J.cfLang = 1; window.jspdf = { ...window.jspdf, jsPDF: J };
}
const loadPDF = () => window.jspdf ? Promise.resolve(true) : new Promise(r => { const s = document.createElement('script'); s.src = 'vendor/jspdf/jspdf.umd.min.js'; s.onload = () => { pdfLang(); r(!!window.jspdf) }; s.onerror = () => r(false); document.head.appendChild(s) });
const imgData = src => fetch(src).then(r => r.blob()).then(b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => r(null); f.readAsDataURL(b) })).catch(() => null);
// Gumagawa ng PDF na commission voucher para sa isang technician at isang buwan.
async function voucher(t, k, jobs) {
  if (!await loadPDF()) return 'Hindi ma-load ang PDF maker. Subukan ulit.';
  const { jsPDF } = window.jspdf, d = new jsPDF({ unit: 'mm', format: 'a4' }), P = n => 'PHP ' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ink = [12, 35, 112], mute = [90, 107, 154], L = 15, R = 195;
  const logo = await imgData('img/logo.png'); if (logo) d.addImage(logo, 'PNG', L, 12, 18, 18);
  d.setTextColor(...ink); d.setFont('helvetica', 'bold'); d.setFontSize(18); d.text('CoolFix', L + 22, 21);
  d.setFont('helvetica', 'normal'); d.setFontSize(9); d.setTextColor(...mute); d.text("Aircon at ref technician, malapit sa'yo · coollfix.com", L + 22, 27);
  const no = 'CV-' + k.replace('-', '') + '-' + String(t.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase();
  d.setTextColor(...ink); d.setFont('helvetica', 'bold'); d.setFontSize(14); d.text('COMMISSION VOUCHER', R, 19, { align: 'right' });
  d.setFont('helvetica', 'normal'); d.setFontSize(9); d.setTextColor(...mute); d.text('Voucher No. ' + no, R, 25, { align: 'right' }); d.text('Petsa: ' + new Date().toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }), R, 30, { align: 'right' });
  d.setDrawColor(211, 222, 242); d.setLineWidth(.4); d.line(L, 35, R, 35);
  const [yy, mm] = k.split('-').map(Number), last = new Date(yy, mm, 0).getDate();
  const info = [['Technician', t.name || '-'], ['Mobile', t.phone || '-'], ['Email', t.email || '-'], ['Dokumento', t.cert_type == 'nc2' && t.doc_status == 'aprubado' ? 'NC II Certified' : ctName(t.cert_type)], ['Panahon', `${mname(k).split(' ')[0]} 1-${last}, ${yy}`]];
  let y = 43; d.setFontSize(10);
  info.forEach(([a, b]) => { d.setTextColor(...mute); d.text(a, L, y); d.setTextColor(...ink); d.text(String(b), L + 28, y); y += 6 });
  y += 3; const X = [L + 1, L + 20, L + 40, 136, 165, R - 1], H = ['Petsa', 'Booking', 'Serbisyo', 'Bayad', `Commission ${PCT}`, `Kita ${TPCT}`];
  const head = () => { d.setFillColor(238, 244, 252); d.rect(L, y - 5, R - L, 8, 'F'); d.setFont('helvetica', 'bold'); d.setFontSize(8.5); d.setTextColor(...ink); H.forEach((h, i) => d.text(h, X[i], y, i < 3 ? {} : { align: 'right' })); d.setFont('helvetica', 'normal'); y += 8 };
  head();
  const rows = [...jobs].sort((a, b) => doneAt(a) - doneAt(b));
  rows.forEach(x => {
    if (y > 262) { d.addPage(); y = 20; head() }
    d.setFontSize(8.5); d.setTextColor(...ink);
    const sv = d.splitTextToSize(String(x.svc || ''), 66);
    d.text(new Date(doneAt(x)).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }), X[0], y); d.text(String(x.code || x.id), X[1], y); d.text(sv.slice(0, 2), X[2], y);
    d.text(P(gross(x)), X[3], y, { align: 'right' }); d.text(P(comm(x)), X[4], y, { align: 'right' }); d.text(P(gross(x) - comm(x)), X[5], y, { align: 'right' });
    y += sv.length > 1 ? 9 : 6; d.setDrawColor(230, 236, 246); d.line(L, y - 4, R, y - 4);
  });
  if (!rows.length) { d.setTextColor(...mute); d.text('Walang natapos na booking sa buwang ito.', L + 1, y); y += 6 }
  const g = rows.reduce((n, x) => n + gross(x), 0), c = rows.reduce((n, x) => n + comm(x), 0);
  if (y > 230) { d.addPage(); y = 20 }
  y += 4; d.setFontSize(10);
  [[`Bilang ng natapos na booking`, String(rows.length)], ['Kabuuang bayad sa serbisyo', P(g)], [`Commission ng CoolFix (${PCT})`, P(c)]].forEach(([a, b]) => { d.setTextColor(...mute); d.text(a, 104, y); d.setTextColor(...ink); d.text(b, R - 2, y, { align: 'right' }); y += 6 });
  d.setFillColor(12, 35, 112); d.rect(100, y - 4.5, R - 100, 9, 'F'); d.setTextColor(255, 255, 255); d.setFont('helvetica', 'bold'); d.text(`Netong kita ng technician (${TPCT})`, 104, y + 1.5); d.text(P(g - c), R - 2, y + 1.5, { align: 'right' }); d.setFont('helvetica', 'normal');
  y += 14; d.setFontSize(8.5); d.setTextColor(...mute);
  d.text(d.splitTextToSize(`Paalala: Fixed na ${PCT} ang commission ng CoolFix sa bayad sa serbisyo. Hindi kasama rito ang booking fee na sinisingil sa customer, dahil buo itong napupunta sa CoolFix at hindi binabawas sa technician.`, R - L), L, y);
  y += 22; d.setDrawColor(...mute); d.line(L, y, L + 70, y); d.line(R - 70, y, R, y); d.setTextColor(...ink); d.setFontSize(9);
  d.text('Inihanda ni (CoolFix)', L, y + 5); d.text('Tinanggap ni: ' + (t.name || ''), R - 70, y + 5);
  const pages = d.getNumberOfPages(); for (let i = 1; i <= pages; i++) { d.setPage(i); d.setFontSize(7.5); d.setTextColor(...mute); d.text(`Ginawa ng CoolFix app · ${new Date().toLocaleString('en-PH')} · Pahina ${i} ng ${pages}`, L, 289) }
  d.save(`CoolFix-Voucher-${k}-${String(t.name || 'technician').replace(/[^a-z0-9]+/gi, '-')}.pdf`);
  return '';
}
// Kalendaryo ng technician: mga naka-schedule na booking sa susunod na 14 na araw.
let TD = null;
function techCal(J) {
  const up = J.filter(x => ACTIVE.includes(x.st) && x.sched_at), cnt = {};
  up.forEach(x => { const k = dkey(x.sched_at); cnt[k] = (cnt[k] || 0) + 1 });
  const end = d0(new Date()); end.setDate(end.getDate() + DAYS);
  const ahead = up.filter(x => new Date(x.sched_at) >= d0(new Date()) && new Date(x.sched_at) < end).length;
  if (!TD || kdate(TD) < d0(new Date())) TD = dkey(new Date());
  const L = up.filter(x => dkey(x.sched_at) == TD).sort((a, b) => bTime(a) - bTime(b));
  return `<div class="jb calbox" id="tcal"><b>Kalendaryo ng schedule</b><p class="mute" style="margin:2px 0 8px;font-size:13px">${ahead ? `${ahead} naka-schedule na booking sa susunod na ${DAYS} araw. I-tap ang petsa para makita.` : `Wala pang naka-schedule na booking sa susunod na ${DAYS} araw.`}</p>${calGrid(TD, d => ({ n: cnt[dkey(d)] || 0 }))}
  <p class="gh">${esc(dlabel(kdate(TD)))}</p>${L.length ? L.map(b => `<button type="button" class="ag" data-job="${b.id}"><span class="agt">${tlabel(b.sched_at)}</span><span class="agd"><b>${esc(b.svc)}</b><small>${esc(b.cust_name)} · ${esc(b.address)}</small></span><span class="pill">${esc(b.st)}</span></button>`).join('') : `<p class="mute" style="margin:0;font-size:14px">Walang naka-schedule sa araw na ito.</p>`}</div>`;
}
let locTry = false;
// Technician: mga request ng quotation. Pwedeng i-edit ang serbisyo at ilagay ang napagkasunduang presyo.
function qCardT(q) {
  const head = q => `<b>${esc(q.cust_name)}</b> <span class="pill">${q.status == 'hinihintay' ? 'Bagong request' : 'Naipadala na ang presyo'}</span>${q.note ? `<p class="note" style="margin:6px 0">Comment: ${esc(q.note)}</p>` : ''}`;
  const itemized = q => `${head(q)}<p class="mute" style="margin:6px 0 4px;font-size:13px">Pwede mong bawasan ang presyo ng bawat serbisyo, o alisin ang hindi kasama. Tapos i-approve para maibalik kay ${esc(first(q.cust_name))}.</p>
  <div class="qed">${q.lines.map((l, i) => `<div class="qer${l.x ? ' off' : ''}"><label class="ck"><input type="checkbox" data-qlx="${q.id}:${i}" ${l.x ? '' : 'checked'}> <span>${esc(l.n)}<small>Rate guide: ${fmt(l.o)}</small></span></label><input type="number" min="0" inputmode="numeric" aria-label="Presyo ng ${esc(l.n)}" data-qlp="${q.id}:${i}" value="${l.p}"></div>`).join('')}</div>
  <div class="ci tot big"><span>Bagong total</span><b id="qtot-${q.id}">${fmt(q.lines.filter(l => !l.x).reduce((n, l) => n + l.p, 0))}</b></div>
  <label>Comment sa customer (opsyonal)<textarea id="qt-${q.id}" rows="2" maxlength="500" placeholder="hal. Tawad na para sa 2 unit. Hindi kasama ang parts.">${esc(q.tech_note || '')}</textarea></label>
  <button class="btn" data-qrs="${q.id}">${q.status == 'hinihintay' ? 'I-approve ang quotation · ipadala kay ' + esc(first(q.cust_name)) : 'I-update at ipadala ulit'}</button>`;
  const legacy = q => `${head(q)}<p class="mute" style="margin:4px 0;font-size:13px">Ayon sa rate guide: ${fmt(q.cat_amt)}. Ikaw ang magpapasya ng presyo.</p>
  <label>Serbisyo (pwede mong i-edit)<textarea id="qs-${q.id}" rows="2" maxlength="500">${esc(q.svc)}</textarea></label><label>Napagkasunduang presyo ng serbisyo (₱)<input type="number" min="1" inputmode="numeric" id="qp-${q.id}" value="${q.price || ''}" placeholder="hal. ${q.cat_amt || 1500}"></label><label>Paliwanag sa customer (opsyonal)<input id="qt-${q.id}" maxlength="500" value="${esc(q.tech_note || '')}" placeholder="hal. Kasama na ang 2 unit. Hindi kasama ang parts."></label>
  <button class="btn" data-qrs="${q.id}">${q.status == 'hinihintay' ? 'Ipadala ang presyo sa customer' : 'I-update ang presyo'}</button>`;
  return `<div class="jb qrq" id="qr-${q.id}"><p class="qtt">Customized na quotation</p>${q.lines && q.lines.length ? itemized(q) : legacy(q)}${VIEW == 'qedit' ? '' : `<button class="btn alt" data-qrc="${q.id}">Mag-message sa customer</button>`}</div>`;
}
function qBoxT(u) {
  const L = QREQ.filter(q => q.tech_id == u.id && qOpen(q)); if (!L.length) return '';
  return `<div class="qtop"><h3 style="margin:0 0 4px">📋 Mga request ng quotation (${L.length})</h3><p class="mute" style="margin:0 0 6px;font-size:13px">I-edit ang presyo, tapos pindutin ang "I-approve ang quotation" para maipadala sa customer.</p>${L.map(qCardT).join('')}</div>`;
}
// Mensahe sa chat tungkol sa quotation (ginagawa ang usapan kung wala pa).
async function qChat(cid, tid, cn, tn, who, body) {
  let c = CONVS.find(x => x.customer_id == cid && x.tech_id == tid);
  if (!c) { const { data } = await sb.from("conversations").upsert({ customer_id: cid, tech_id: tid, cust_name: cn, tech_name: tn }, { onConflict: "customer_id,tech_id" }).select().single(); if (data) { c = { ...data, m: [] }; CONVS.push(c) } }
  if (!c) return; const { data } = await sb.from("messages").insert({ conv_id: c.id, sender: who, body }).select().single();
  if (data && !c.m.some(x => x.id == data.id)) c.m.push({ id: data.id, f: who, t: data.body, ts: new Date(data.created_at).getTime() });
}
// Technician: buksan ang quotation mula sa chat (Mensahe).
function qEdit(id) {
  const q = QREQ.find(x => x.id == id);
  VIEW = 'qedit'; $("app").hidden = true; A.hidden = false;
  if (!q) { A.innerHTML = `<div class="panel au"><button class="chip" id="qeb">‹ Bumalik</button><p class="mute">Hindi makita ang quotation na ito.</p></div>`; $('qeb').onclick = () => show(); return }
  A.innerHTML = `<div class="panel au"><button class="chip" id="qeb">‹ Bumalik sa chat</button><h2 style="margin:10px 0 4px">Quotation para kay ${esc(first(q.cust_name))}</h2>${qOpen(q) ? qCardT(q) : `<p class="note">${q.status == 'nai-book' ? 'Na-book na ito ng customer.' : q.status == 'tinanggihan' ? 'Hindi tinanggap ng customer ang quotation.' : 'Kinansela ng customer ang request.'}</p>${q.lines && q.lines.length ? qLinesHtml(q.lines, q.price != null) : ''}${q.price ? `<div class="ci tot big"><span>Total</span><b>${fmt(q.price)}</b></div>` : ''}`}<p class="err" id="de" role="alert"></p></div>`;
  $('qeb').onclick = () => show(); bindQT();
}

function bindQT() {
  // Bagong total habang binabago ng technician ang presyo o inaalis ang serbisyo.
  const qRead = id => { const q = QREQ.find(x => x.id == id); return q.lines.map((l, i) => ({ n: l.n, p: Math.max(0, Math.round(Number(A.querySelector(`[data-qlp="${id}:${i}"]`).value) || 0)), x: !A.querySelector(`[data-qlx="${id}:${i}"]`).checked })) };
  A.querySelectorAll('[data-qlp],[data-qlx]').forEach(e => e.oninput = e.onchange = () => { const id = +(e.dataset.qlp || e.dataset.qlx).split(':')[0], L = qRead(id); $('qtot-' + id).textContent = fmt(L.filter(l => !l.x).reduce((n, l) => n + l.p, 0)); const r = e.closest('.qer'); if (r && e.dataset.qlx) r.classList.toggle('off', !e.checked) });
  A.querySelectorAll('[data-qrs]').forEach(b => b.onclick = async () => {
    const q0 = QREQ.find(x => x.id == b.dataset.qrs);
    if (q0 && q0.lines && q0.lines.length) {
      const L = qRead(q0.id), tot = L.filter(l => !l.x).reduce((n, l) => n + l.p, 0);
      if (!L.some(l => !l.x)) { $('de').textContent = 'Mag-iwan ng kahit isang serbisyo.'; return } if (!(tot > 0)) { $('de').textContent = 'Maglagay ng tamang presyo.'; return }
      b.disabled = true; const { error } = await sb.rpc('quote_reply', { qid: q0.id, p_lines: L, p_note: $('qt-' + q0.id).value.trim() });
      if (error) { b.disabled = false; $('de').textContent = 'Hindi naipadala: ' + error.message; return }
      await loadQ(); const q1 = QREQ.find(x => x.id == q0.id) || q0; await qChat(q1.customer_id, q1.tech_id, q1.cust_name, q1.tech_name, 't', `✅ Quotation #${q1.id} · inaprubahan ni ${first(q1.tech_name)}\n${(q1.lines || []).filter(l => !l.x).map(l => `• ${l.n} · ${fmt(l.p)}`).join('\n')}\nBagong total: ${fmt(q1.price)}${q1.tech_note ? '\n\nComment: ' + q1.tech_note : ''}`);
      if (VIEW == 'qedit') { TAB = 'chat'; show() } else techDash(); return;
    }
    const id = +b.dataset.qrs, pr = Math.round(Number($('qp-' + id).value)), sv = $('qs-' + id).value.trim(), nt = $('qt-' + id).value.trim();
    if (!(pr > 0)) { $('de').textContent = 'Ilagay ang presyo.'; return } if (sv.length < 3) { $('de').textContent = 'Ilagay ang serbisyo.'; return }
    b.disabled = true; const { error } = await sb.rpc('quote_reply', { qid: id, p_price: pr, p_svc: sv, p_note: nt });
    if (error) { b.disabled = false; $('de').textContent = 'Hindi naipadala: ' + error.message; return }
    await loadQ(); techDash();
  });
  A.querySelectorAll('[data-qrc]').forEach(b => b.onclick = () => { const q = QREQ.find(x => x.id == b.dataset.qrc); if (q) openChatWithCustomer({ customer_id: q.customer_id, cust_name: q.cust_name }) });
}
// ---------- Technician: remittance, iskedyul, radius, parts, queue, undo, cancel at paghahanap ng customer ----------
let REMIT = null, REMIT_AT = 0, AVED = false, CSQ = ''; let OLBUSY = false;
async function loadRemit() { if (!USER || !['technician', 'company'].includes(USER.role)) return; const { data, error } = await sb.rpc('my_remit'); if (error) return; REMIT = (Array.isArray(data) ? data[0] : data) || null; REMIT_AT = Date.now() }
const WDS = ['Lin', 'Lun', 'Mar', 'Miy', 'Huw', 'Biy', 'Sab'];
const avOn = a => !!(a && a.on);
const hm = s => { const [h, m] = String(s || '').split(':').map(Number); return (h || 0) * 60 + (m || 0) };
const mnl = d => { const x = new Date(new Date(d).getTime() + 8 * 3600e3); return { dow: x.getUTCDay(), min: x.getUTCHours() * 60 + x.getUTCMinutes() } };
// Pasok ba ang oras (oras sa Pilipinas) sa iskedyul? Kapareho ng avail_ok sa server.
function availOk(a, at) { if (!avOn(a)) return true; const p = mnl(at || Date.now()); if (Array.isArray(a.days) && !a.days.includes(p.dow)) return false; const f = hm(a.from || '00:00'), e = hm(a.to || '23:59'), t = p.min; if (f == e) return true; return f < e ? t >= f && t < e : t >= f || t < e }
const h12 = s => { const m = hm(s), h = Math.floor(m / 60) % 24; return `${(h + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` };
const availTxt = a => !avOn(a) ? 'Kahit anong araw at oras' : `${(a.days || []).length == 7 ? 'Araw-araw' : [1, 2, 3, 4, 5, 6, 0].filter(d => (a.days || []).includes(d)).map(d => WDS[d]).join(', ')} · ${h12(a.from || '08:00')} hanggang ${h12(a.to || '18:00')}`;
function remitBox() {
  const r = REMIT; if (!r || !r.on_ || PAYER) return '';
  if (r.owed > 0) return `<div class="jb doc tinanggihan remit"><b>Mag-remit muna ng ${fmt(r.owed)} sa CoolFix</b><p class="mute" style="margin:4px 0">Hindi pa nare-remit ang ${PCT} commission mula sa mga nakaraang araw. Hindi ka muna makakapag-online o makakatanggap ng booking hangga't hindi ito nababayaran at naaprubahan ng admin.</p><button class="btn" data-gowl>${TOPON ? 'Mag-remit (Wallet, Top-up)' : 'Paano mag-remit'}</button></div>`;
  const due = r.balance < 0 ? -r.balance : 0;
  return `<div class="jb remit"><b>Remittance ngayong araw</b><p class="mute" style="margin:4px 0;font-size:14px">${r.today_jobs} natapos na job ngayon · commission ng CoolFix (${PCT} ng labor, hindi kasama ang parts): <b>${fmt(r.today_due)}</b><br>${due ? `I-remit ang <b>${fmt(due)}</b> bago matapos ang araw (11:59 PM). Kapag hindi, hindi ka makakatanggap ng booking bukas.` : 'Wala kang kailangang i-remit ngayon.'}</p>${due ? `<button class="btn alt" data-gowl>${TOPON ? 'Mag-remit (Wallet, Top-up)' : 'Paano mag-remit'}</button>` : ''}</div>`;
}
function availBox(u) {
  const a = u.avail || {}, on = avOn(a), days = new Set(a.days || [1, 2, 3, 4, 5, 6]);
  if (!AVED) return `<div class="jb avb"><b>Iskedyul ng pag-online at layo</b><p class="mute" style="margin:2px 0 6px;font-size:14px">🗓 ${esc(availTxt(a))}<br>📍 ${u.radius_km ? `Customer na hanggang ${u.radius_km} km mula sa iyo` : 'Walang limit sa layo ng customer'}</p>${on && !availOk(a) ? `<p class="note" style="margin:6px 0">Wala ka sa oras ng iskedyul mo ngayon, kaya offline ka at hindi ka mabu-book.</p>` : ''}<button class="chip" id="aved">Baguhin</button></div>`;
  return `<div class="jb avb"><b>Iskedyul ng pag-online</b><p class="mute" style="margin:2px 0 8px;font-size:13px">Piliin kung kailan ka lang pwedeng mag-online at ma-book. Sa labas ng oras na ito, awtomatiko kang ino-offline.</p>
  <div class="chips"><button type="button" class="chip" data-avo="0" aria-pressed="${!on}">Kahit kailan</button><button type="button" class="chip" data-avo="1" aria-pressed="${on}">Sa piling araw at oras lang</button></div>
  <div id="avx" ${on ? '' : 'hidden'}><p class="gh">Mga araw</p><div class="chips">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" class="chip" data-avd="${d}" aria-pressed="${days.has(d)}">${WDS[d]}</button>`).join('')}</div>
  <div class="avt"><label>Mula<input type="time" id="avf" value="${esc(a.from || '08:00')}"></label><label>Hanggang<input type="time" id="avt" value="${esc(a.to || '18:00')}"></label></div></div>
  <label>Hanggang ilang km ang layo ng customer na tatanggapin mo?<select id="avr"><option value="">Walang limit</option>${[3, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100].map(k => `<option value="${k}" ${u.radius_km == k ? 'selected' : ''}>${k} km</option>`).join('')}</select></label>
  <p class="err" id="ave" role="alert"></p><button class="btn" id="avs" type="button">I-save ang iskedyul</button><button class="btn alt" id="avc" type="button">Huwag na</button></div>`;
}
function bindAvail() {
  if ($('aved')) $('aved').onclick = () => { AVED = true; techDash(); const x = A.querySelector('.avb'); if (x) x.scrollIntoView({ block: 'center' }) };
  if (!$('avs')) return;
  A.querySelectorAll('[data-avo]').forEach(b => b.onclick = () => { A.querySelectorAll('[data-avo]').forEach(x => x.setAttribute('aria-pressed', x == b)); $('avx').hidden = b.dataset.avo != '1' });
  A.querySelectorAll('[data-avd]').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') != 'true'));
  $('avc').onclick = () => { AVED = false; techDash() };
  $('avs').onclick = async () => {
    const on = A.querySelector('[data-avo="1"]').getAttribute('aria-pressed') == 'true', days = [...A.querySelectorAll('[data-avd][aria-pressed=true]')].map(b => +b.dataset.avd).sort((x, y) => x - y), f = $('avf').value, t = $('avt').value, r = $('avr').value;
    if (on && !days.length) { $('ave').textContent = 'Pumili ng kahit isang araw.'; return }
    if (on && (!f || !t || f == t)) { $('ave').textContent = 'Ilagay ang oras ng simula at ng tapos.'; return }
    busy('avs', true);
    const { data, error } = await sb.from('profiles').update({ avail: on ? { on: true, days, from: f, to: t } : { on: false }, radius_km: r ? +r : null }).eq('id', USER.id).select('id,avail,radius_km,online').single();
    busy('avs', false); if (error) { $('ave').textContent = 'Hindi na-save: ' + error.message; return }
    USER = { ...USER, ...data }; AVED = false; NKM = USER.radius_km || NKM_; techDash();
  };
}
// Valid ID ng technician (para sa mga account na ginawa bago kailanganin ang ID number).
// Revision: sa halip na i-type ang ID number, litrato ng ID ang ia-upload. Susuriin ito ng admin.
function idBox(u) {
  if (u.id_no || u.id_type || !(u.docs && u.docs.vid)) return '';
  return `<div class="jb doc kulang"><b>I-upload ang litrato ng valid ID mo</b><p class="mute" style="margin:4px 0">Kailangan na ito sa lahat ng technician. Dapat kapareho ng pangalan sa account mo ang pangalan sa ID. Susuriin ito ng admin, kaya hindi ka muna makakapag-online hangga't hindi naaaprubahan.</p><label>Uri ng valid ID<select id="idt"><option value="">Piliin ang ID</option>${IDT.map(x => `<option>${esc(x)}</option>`).join('')}</select></label><label class="fl">Litrato ng ID<input type="file" id="idf" accept="image/jpeg,image/png,application/pdf"><small class="mute">Malinaw at buo ang ID, kita ang pangalan. JPG, PNG o PDF, hanggang 5 MB.</small></label><p class="err" id="ide" role="alert"></p><button class="btn" id="ids" type="button">I-upload ang ID</button></div>`;
}
function bindId() {
  if (!$('ids')) return;
  $('ids').onclick = async () => {
    const t = $('idt').value, f = $('idf').files[0];
    if (!t) { $('ide').textContent = 'Piliin ang uri ng ID.'; return }
    if (!f) { $('ide').textContent = 'Pumili ng litrato ng ID mo.'; return }
    if (!/^(image\/(jpeg|png)|application\/pdf)$/.test(f.type)) { $('ide').textContent = 'JPG, PNG o PDF lang ang pwede.'; return }
    if (f.size > 5 * 1024 * 1024) { $('ide').textContent = 'Masyadong malaki ang file. Hanggang 5 MB lang.'; return }
    busy('ids', true); $('ide').textContent = '';
    let blob = f, type = f.type, ext = f.type == 'application/pdf' ? 'pdf' : 'jpg';
    if (/^image\//.test(f.type)) { try { blob = await shrink(f, 1600, false); type = 'image/jpeg' } catch (e) { blob = f; type = f.type; ext = f.type == 'image/png' ? 'png' : 'jpg' } }
    const path = `${USER.id}/vid-${Date.now()}.${ext}`;
    const up = await sb.storage.from('tech-docs').upload(path, blob, { upsert: true, contentType: type, cacheControl: '31536000' });
    if (up.error) { busy('ids', false); $('ide').textContent = 'Hindi na-upload: ' + up.error.message; return }
    const docs = { ...(USER.docs || {}), vid: { path, name: f.name || 'valid-id', type, at: new Date().toISOString(), sha: await sha256(f) } };
    // id_type at docs ay pribado (walang SELECT grant), kaya ang pampublikong column lang (PUB) ang ibinabalik.
    const { data, error } = await sb.from('profiles').update({ id_type: t, docs }).eq('id', USER.id).select(PUB).single(); busy('ids', false);
    if (error) { $('ide').textContent = 'Hindi na-save: ' + error.message; return }
    USER = { ...USER, ...data, id_type: t, docs }; techDash();
  };
}
// #23: trabahong napindot na "Tapos na" na pwede pang ibalik (3 oras, hindi pa nare-rate).
const undoable = b => b.st == 'Natapos' && !b.rating && Date.now() - tms(b.done_at || b.updated_at) < 3 * 3600e3 && (b.undo_n || 0) < 3;
function undoBox(J) {
  const L = J.filter(undoable); if (!L.length) return '';
  return `<div class="jb undo"><b>Kakatapos lang</b><p class="mute" style="margin:2px 0 6px;font-size:13px">Napindot mo ba nang mali ang "Tapos na" habang may ginagawa ka pa? Pwede mo itong ibalik sa "ginagawa" sa loob ng 3 oras, hangga't hindi pa nare-rate ng customer.</p>${L.map(b => `<div class="row"><span>${esc(b.code || '')} · ${esc(b.cust_name)}<br><small class="mute">${esc(b.svc)} · ${fmt(total(b))}</small></span><button class="chip" data-undo="${b.id}">↩ Ibalik sa ginagawa</button></div>`).join('')}</div>`;
}
// #25: hanapin ang customer (may booking o chat sa iyo) at i-locate sa mapa.
function custList() {
  const by = {};
  myJobs().slice().sort((a, b) => b.ts - a.ts).forEach(b => { const o = by[b.customer_id] = by[b.customer_id] || { id: b.customer_id, n: b.cust_name, a: b.address, B: [] }; o.B.push(b) });
  CONVS.forEach(c => { if (c.customer_id && c.customer_id != USER.id && !by[c.customer_id]) by[c.customer_id] = { id: c.customer_id, n: c.cust_name, a: '', B: [], conv: c } });
  return Object.values(by);
}
function custSearchBox() {
  const q = CSQ.trim().toLowerCase(), qd = q.replace(/\D/g, ''), L = q ? custList().filter(o => (o.n || '').toLowerCase().includes(q) || (o.a || '').toLowerCase().includes(q) || o.B.some(b => (b.code || '').toLowerCase().includes(q) || (qd.length >= 4 && (CPH[b.id] || '').replace(/\D/g, '').includes(qd)))).slice(0, 8) : [];
  return `<div class="jb csb"><b>Hanapin ang customer</b><p class="mute" style="margin:2px 0 6px;font-size:13px">Pangalan, address, cellphone o booking code ng customer na nag-book o nag-message sa iyo.</p><input id="csq" type="search" value="${esc(CSQ)}" placeholder="hal. Maria, Marikina o CF-1023" autocomplete="off" aria-label="Hanapin ang customer"><div id="csr" aria-live="polite">${q ? (L.length ? L.map(o => { const b = o.B[0]; return `<div class="row csr"><span><b>${esc(o.n || 'Customer')}</b><br><small class="mute">${esc(o.a || 'Walang address')}${b ? ` · ${o.B.length} booking · huli: ${esc(b.code || '')} (${esc(b.st)})` : ' · chat lang'}${b && CPH[b.id] ? ` · ${esc(CPH[b.id])}` : ''}</small></span><span class="csa"><button class="chip" data-loc="${esc(o.id)}">📍 Locate</button>${b ? `<button class="chip" data-cc="${b.id}">Message</button>` : ''}</span></div>` }).join('') : `<p class="mute" style="margin:6px 0 0;font-size:14px">Walang customer na tugma.</p>`) : ''}</div><p class="err" id="cse" role="alert"></p></div>`;
}
async function locateCust(cid, btn) {
  const o = custList().find(x => x.id == cid); if (!o) return;
  if (btn) { btn.disabled = true; btn.textContent = 'Hinahanap…' }
  const { data } = await sb.rpc('tech_cust_pos', { cid }); const p = Array.isArray(data) ? data[0] : data;
  if (btn) { btn.disabled = false; btn.textContent = '📍 Locate' }
  const b = o.B[0] || { id: 0, cust_name: o.n, address: o.a || '' };
  if (!p && b.cust_lat == null && !b.address) { $('cse').textContent = 'Wala pang naka-save na lokasyon ang customer na ito.'; return }
  techMap({ ...b, cust_lat: p ? p.lat : b.cust_lat, cust_lng: p ? p.lng : b.cust_lng });
}
function bindCS() {
  const i = $("csq"); if (!i) return;
  i.oninput = () => { CSQ = i.value; const box = A.querySelector('.csb'), t = document.createElement('div'); t.innerHTML = custSearchBox(); box.querySelector('#csr').replaceWith(t.querySelector('#csr')); bindCSR() };
  bindCSR();
}
function bindCSR() {
  A.querySelectorAll("#csr [data-loc]").forEach(b => b.onclick = () => locateCust(b.dataset.loc, b));
  A.querySelectorAll("#csr [data-cc]").forEach(b => b.onclick = () => { const j = TX.find(x => x.id == b.dataset.cc); if (j) openChatWithCustomer(j) });
}
async function reB(id) { const { data } = await sb.from("bookings").select("*").eq("id", id).single(); if (data) upsertTx(data) }
function techBanned(u) {
  VIEW = "dash";
  A.innerHTML = `<div class="panel au"><h2>Naka-ban ang account mo</h2><p class="note">${u.acct_note ? 'Dahilan: ' + esc(u.acct_note) + '<br>' : ''}Hindi ka na makakapag-online o makakatanggap ng booking sa CoolFix. Para sa reactivation ng account mo, ${contactH()}.</p></div>`;
  if (!FBPAGE && !SUPMAIL && !FBTRY) { FBTRY = true; loadFbPage().then(() => { if ((FBPAGE || SUPMAIL) && VIEW == 'dash' && USER && USER.acct_status == 'banned') techBanned(USER) }) }
}
function techDash() {
  if (USER.acct_status == 'banned') return techBanned(USER);
  NKM = USER.radius_km || NKM_;
  if (Date.now() - REMIT_AT > 30e3) { REMIT_AT = Date.now(); loadRemit().then(() => { const x = $('rmb'); if (x && VIEW == 'dash') { x.innerHTML = remitBox(); x.querySelectorAll('[data-gowl]').forEach(b => b.onclick = () => { TAB = 'wl'; show() }); const o = $('ol'); if (o && !USER.online && REMIT && REMIT.on_ && REMIT.owed > 0) techDash() } }) }
  if (USER.online && USER.lat == null && !locTry) { locTry = true; getLoc().then(p => { if (p) sb.from("profiles").update({ lat: p.lat, lng: p.lng }).eq("id", USER.id).select(PUB).single().then(({ data }) => { if (data) USER = { ...USER, ...data } }) }) }
  VIEW = "dash"; const u = USER, J = myJobs();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const done = J.filter(x => x.st == 'Natapos'), earn = done.filter(x => new Date(x.updated_at) >= today).reduce((n, x) => n + gross(x) - comm(x) - (x.promo_tech ? x.discount || 0 : 0), 0);
  const act = J.filter(x => ACTIVE.includes(x.st)).sort((a, b) => (a.st == 'Bago' ? 0 : 1) - (b.st == 'Bago' ? 0 : 1) || bTime(a) - bTime(b));
  const busyNow = J.some(x => ['Papunta na', 'Dumating na'].includes(x.st));
  const nextFree = () => { const d = new Date(Date.now() + 2 * 3600e3); d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) };
  const low = wLow(), acc = (id, st, l) => `<button class="btn" data-s="${st}" data-b="${id}" ${low ? 'disabled title="Mag-top up muna"' : ''}>${l}</button>`;
  const card = b => `<div class="jb" id="job-${b.id}">${b.want_receipt ? `<span class="pill">Service Receipt</span> ` : ''}${b.warranty_of ? `<span class="pill wt">Warranty · libreng balik</span> ` : b.plan_id ? `<span class="pill">🔁 Paulit-ulit na cleaning</span> ` : ''}<b>${esc(b.svc)}</b>${b.sched_at ? `<p class="when">${esc(bWhen(b))}</p>` : ''}${b.cust_note ? `<p class="note" style="margin:6px 0">Problema: ${uTxt(b.cust_note)}</p>` : ''}${siteInfo(b, true)}${/FRP/i.test(b.svc || '') ? `<p class="note park" style="margin:6px 0"><b>FRP bypass:</b> tingnan muna ang proof of ownership (resibo o box na tugma ang IMEI, at valid ID). Huwag ituloy kung wala.</p>` : ''}${b.discount ? `<p class="note wty" style="margin:6px 0">May ${fmt(b.discount)} discount ang customer (${b.promo == 'CREDIT' ? 'credit' : esc(b.promo)}), na sagot ng CoolFix. Singilin lang ang ${fmt(total(b))}; papasok ang ${fmt(b.discount)} sa wallet mo pagka-Natapos.</p>` : ''}<p class="mute" style="margin:4px 0">${esc(b.cust_name)}<br>${esc(b.address)}<br>${b.sched_at ? '' : esc(b.sched || '') + ' · '}<b>${fmt(total(b))}</b> sisingilin · <span class="pill">${esc(b.st)}</span></p>
  <div class="cph" data-cph="${b.id}">${cphLink(b)}</div>
  ${['Tinanggap', 'Papunta na', 'Dumating na'].includes(b.st) ? `<div class="jmap" data-jm="${b.id}"></div>` : ''}
  ${b.extra_amt ? `<p class="mute" style="margin:0 0 6px;font-size:13px">Kasama ang aprubadong dagdag: ${fmt(b.extra_amt)} (${esc(b.extra_note)})</p>` : ''}
  ${b.st == 'Bago' && low ? `<p class="note">Kulang ang wallet mo para tanggapin ito. <button class="chip" data-gowl>Mag-top up</button></p>` : ''}
  ${b.st == 'Bago' && !b.sched_at ? `<details class="cadd"${busyNow ? ' open' : ''}><summary>${busyNow ? 'May ginagawa ka pa? Tanggapin bilang susunod mong booking' : 'Hindi ka pa makakapunta ngayon? Tanggapin at i-schedule mamaya'}</summary><p class="mute" style="font-size:13px;margin:0 0 6px">Piliin kung anong oras ka available. Makikita ito ng customer at lalabas sa kalendaryo mo.</p><label>Petsa at oras<input type="datetime-local" id="qat-${b.id}" value="${nextFree()}"></label><button class="btn alt" data-qb="${b.id}">Tanggapin at i-schedule</button></details>` : ''}
  ${b.st == 'Bago' && b.sched_at ? acc(b.id, 'Tinanggap', 'Tanggapin ang schedule') + `<button class="btn alt" data-s="Tinanggihan" data-b="${b.id}">Tanggihan</button>` : b.st == 'Bago' ? acc(b.id, 'Papunta na', 'Tanggapin at pumunta') + `<button class="btn alt" data-s="Tinanggihan" data-b="${b.id}">Tanggihan</button>` : b.st == 'Tinanggap' ? `<button class="btn" data-s="Papunta na" data-b="${b.id}">Papunta na ako</button>` + qBox(b) : b.st == 'Papunta na' ? `<button class="btn" data-s="Dumating na" data-b="${b.id}">Dumating na ako</button>` + qBox(b) : jobEnd(b)}
  ${['Tinanggap', 'Papunta na', 'Dumating na'].includes(b.st) ? `<button class="btn alt mapb" data-map="${b.id}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 22c-5-6.5-8-10.5-8-14a8 8 0 0 1 16 0c0 3.5-3 7.5-8 14z" fill="currentColor"/><circle cx="12" cy="8" r="3" fill="var(--panel)"/></svg> Mapa at direksyon papunta kay ${esc(first(b.cust_name))}</button>` : ''}
  ${['Tinanggap', 'Papunta na', 'Dumating na'].includes(b.st) && !b.warranty_of ? `<details class="qf"${b.parts_amt ? ' open' : ''}><summary>Parts / materyales na binili mo${b.parts_amt ? ': ' + fmt(b.parts_amt) : ''}</summary><p class="mute" style="font-size:13px;margin:0 0 6px">Kasama ito sa babayaran ng customer at nasa resibo, pero <b>hindi kinukunan ng ${PCT} commission</b>. Sa labor lang ang commission.</p><label>Halaga (₱)<input type="number" min="0" inputmode="numeric" id="pa-${b.id}" value="${b.parts_amt || ''}" placeholder="hal. 850"></label><label>Anong parts o materyales?<input id="pn-${b.id}" maxlength="300" value="${esc(b.parts_note || '')}" placeholder="hal. Capacitor 35uF, 2 m drain hose"></label><button class="btn alt" data-pts="${b.id}">I-save ang parts</button></details>` : ''}
  ${editBox(b)}
  ${['Tinanggap', 'Papunta na'].includes(b.st) ? `<details class="qf"><summary>Hindi mo na kaya? I-cancel ang booking</summary><label>Dahilan (makikita ng customer)<input id="cx-${b.id}" maxlength="300" placeholder="hal. Nasira ang motor ko, hindi ako makakarating"></label><button class="btn alt" data-tcx="${b.id}">I-cancel ang booking</button></details>` : ''}
  ${b.st == 'Dumating na' ? `<button class="btn alt" data-srf="${b.id}">${SRS[b.id] ? '✓ I-edit ang service report' : 'Gumawa ng service report'}</button>` : ''}
  <button class="btn alt" data-jo="${b.id}">📄 Job order (PDF)</button>
  <button class="btn alt" data-c="${b.id}">Mag-message sa customer</button></div>`;
  // Quote habang aktibo ang booking: dagdag na parts o gawa, o bawas/tawad. (Ang quotation bago mag-book ay nasa quote_requests.)
  const qBox = b => b.q_status == 'hinihintay' ? `<div class="quote"><b>Hinihintay ang sagot ng customer sa ${b.st == 'Bago' ? 'quotation' : 'quote'} mo</b><p class="mute" style="margin:4px 0">${qsg(b.q_amt)} · ${esc(b.q_note)}</p><p class="mute" style="font-size:13px;margin:0">${b.st == 'Bago' ? 'Pwede mo pa ring tanggapin o tanggihan ang booking habang naghihintay.' : b.q_amt < 0 ? 'Bababa ang singil kapag inaprubahan ng customer.' : 'Huwag munang ituloy ang dagdag na gawa hangga\'t hindi inaaprubahan.'}</p></div>`
    : `${b.q_status == 'tinanggihan' ? `<p class="note">Hindi inaprubahan ng customer ang quote na ${qsg(b.q_amt)}. Hindi ito kasama sa singil.</p>` : ''}<details class="qf"><summary>${b.st == 'Bago' ? 'Magpadala muna ng quotation bago tanggapin' : 'May dagdag na parts, gawa o tawad? Magpadala ng quote'}</summary><p class="mute" style="font-size:13px;margin:0 0 6px">Presyo ngayon: <b>${fmt(total(b))}</b>. Magbabago lang ito kapag inaprubahan ng customer.</p><label>Uri ng quote<select id="qk-${b.id}"><option value="1">Dagdag na singil (+)</option><option value="-1">Bawas o tawad para sa customer (−)</option></select></label><label>Halaga (₱)<input type="number" min="1" inputmode="numeric" id="qa-${b.id}" placeholder="hal. 800"></label><label>Para saan?<input id="qn-${b.id}" maxlength="300" placeholder="hal. Bagong capacitor, o Tawad para sa suki"></label><button class="btn alt" data-q="${b.id}">Ipadala ang quote sa customer</button></details>`;
  // Pagdating sa customer: quote kung kailangan, tapos tapusin ang trabaho at singilin ang halagang nasa app.
  const jobEnd = b => b.q_status == 'hinihintay' ? qBox(b) : editOpen(b.id) ? `${qBox(b)}<p class="note">Aprubahan muna ng customer at technician ang binagong serbisyo bago tapusin ang trabaho.</p>` : `${qBox(b)}
    <button class="btn" data-s="Natapos" data-b="${b.id}">Tapos na · nasingil ko ang ${fmt(total(b))}</button>`;
  const acctOff = (u.acct_status || 'active') != 'active', owe = !!(REMIT && REMIT.on_ && REMIT.owed > 0), offH = avOn(u.avail) && !availOk(u.avail);
  const ds = u.doc_status || "kulang", dlock = !u.online && (REQ ? ds != "aprubado" : !["sinusuri", "aprubado"].includes(ds)), lock = dlock || (!u.online && (low || acctOff || owe || offH)), noId = !(u.docs && u.docs.vid), form = ds != "sinusuri" || RE || noId;
  // Bakit hindi makapag-online: ipinapakita sa ilalim ng Online button kapag pinindot (hindi na "patay" ang button).
  const olWhy = () => acctOff ? [`Naka-pause ang account mo${u.acct_note ? ' (' + esc(u.acct_note) + ')' : ''}. Para sa reactivation, ${contactH()}.`, '']
    : dlock ? (ds == "sinusuri" && !noId ? ["Hinihintay pa ang pag-apruba ng admin sa ID o dokumento mo. Makakapag-online ka kapag naaprubahan na. Para mapabilis, " + contactH() + ".", '']
      : [ds == "tinanggihan" ? `Hindi naaprubahan ang dokumento mo${u.doc_note ? ' (' + esc(u.doc_note) + ')' : ''}. Mag-upload ulit ng malinaw na kopya.` : "Kailangan munang i-upload ang valid ID mo at maaprubahan ng admin bago makapag-online.", '<button class="chip" type="button" data-olgo="doc">I-upload ang ID</button>'])
    : owe ? [`May hindi pa nare-remit na ${fmt(REMIT.owed)} na commission mula sa mga nakaraang araw. Mag-remit muna para makapag-online.`, `<button class="chip" type="button" data-gowl>${TOPON ? 'Mag-remit' : 'Paano mag-remit'}</button>`]
    : offH ? [`Wala ka sa oras ng iskedyul mo ngayon (${esc(availTxt(u.avail))}). Palitan ang iskedyul kung gusto mong mag-online ngayon.`, '<button class="chip" type="button" data-olgo="sched">Baguhin ang iskedyul</button>']
    : low ? [`Kulang ang wallet mo. Kailangan ng hindi bababa sa ${fmt(WMIN)} para makapag-online.`, '<button class="chip" type="button" data-gowl>Mag-top up</button>'] : ['', ''];
  const docBox = ds == "aprubado" && !RE && !noId ? `<p class="mute" style="margin:6px 0 0">Dokumento: ${ctName(u.cert_type)} ${dpill(ds)} <button class="chip" id="reup" style="padding:2px 9px;font-size:12px">Palitan</button></p>${verified(toTech(u)) ? `<p class="note">${CERT} Makikita ng mga customer ang badge mo.</p>` : `<p class="note">Wala ka pang <b>Certified and Verified Technician</b> badge. Magdagdag ng NC II o training certificate sa ibaba para magkaroon nito.</p>`}`
    : `<div class="jb doc ${ds}"><b>${noId && ds != "kulang" ? "Kailangan na rin ng Valid ID" : ds == "aprubado" ? "Palitan ang dokumento" : ds == "sinusuri" ? "Sinusuri na ng admin ang dokumento mo" : ds == "tinanggihan" ? "Hindi naaprubahan ang dokumento mo" : "Kailangan ng dokumento bago makatanggap ng booking"}</b>
    <p class="mute" style="margin:4px 0">${noId && ds != "kulang" ? `Bagong requirement ang valid ID para sa lahat ng technician. I-upload ito sa ibaba.${ds == "aprubado" ? " Susuriin ulit ito ng admin, kaya hindi ka muna makakapag-online hangga't hindi naaaprubahan." : ""}` : ds == "sinusuri" && !RE ? `${ctName(u.cert_type)} · ${REQ ? "Makakapag-online ka kapag naaprubahan na ng admin." : "Pwede ka nang mag-online habang sinusuri."}` : ds == "tinanggihan" ? `Dahilan: ${esc(u.doc_note || "—")}. Mag-upload ulit ng malinaw na kopya.` : ds == "aprubado" ? "Kapag nagpalit ka, susuriin ulit ito ng admin at hindi ka muna makakapag-online." : "I-upload ang valid ID mo. Kung may NC II o training certificate ka, i-upload din para sa Certified and Verified Technician badge."}</p>
    ${form ? `<div id="dz"></div><p class="err" id="dze" role="alert"></p><button class="btn" id="dsub">I-submit ang dokumento</button>${RE ? `<button class="btn alt" id="dcx">Huwag na</button>` : ""}` : `<button class="chip" id="reup">Palitan ang dokumento</button>`}</div>`;
  A.innerHTML = `<div class="panel au"><h2>Kumusta, ${esc(first(u.name))}!</h2>${promoBanner('tech')}${acctOff ? `<div class="jb doc tinanggihan"><b>Naka-pause ang account mo</b><p class="mute" style="margin:4px 0">${u.acct_note ? 'Dahilan: ' + esc(u.acct_note) + '. ' : ''}Kumpletuhin ang kulang na requirements sa ibaba. Hindi ka muna makakapag-online o makakatanggap ng booking. Para sa reactivation, ${contactH()}.</p></div>` : ''}${qBoxT(u)}<p class="mute" style="margin:0">${esc((u.services || []).map(svl).join(", "))} · ${esc(u.addr || "—")}</p><button type="button" class="olbar${u.online ? " on" : ""}${lock ? " lk" : ""}" id="ol" role="switch" aria-checked="${!!u.online}"${lock ? ' aria-disabled="true"' : ""}><span class="old"></span><span class="nt"><b>${u.online ? "Online ka" : "Offline ka"}</b><small>${u.online ? "Nakikita ka ng mga customer at pwede kang ma-book. Sumusunod sa iyo ang lokasyon mo habang bukas ang app. I-tap para mag-offline." : lock ? (!dlock ? (acctOff ? 'Naka-pause ang account mo. Tingnan ang paalala sa itaas.' : owe ? `Mag-remit muna ng ${fmt(REMIT.owed)} sa CoolFix para makapag-online.` : offH ? `Wala ka sa oras ng iskedyul mo (${esc(availTxt(u.avail))}).` : `Kulang ang wallet mo (minimum ${fmt(WMIN)}). Mag-top up muna para makapag-online.`) : ds == "sinusuri" ? "Hinihintay ang pag-apruba ng admin sa dokumento mo." : "I-upload muna ang dokumento sa ibaba para makapag-online.") : "Hindi ka nakikita ng mga customer. I-tap para mag-online."}</small></span><span class="sw" aria-hidden="true"><i></i></span></button><div id="olm" role="alert" aria-live="assertive"></div><div id="rmb">${remitBox()}</div>${availBox(u)}${addrBox()}${idBox(u)}${nearBox()}${pushBox()}${voiceBox()}${docBox}${certBox()}${profMini()}${walletMini()}<div class='stats'><div><b>${fmt(earn)}</b><small>Kita ngayon (${TPCT})</small></div><div><b>${done.length}</b><small>Natapos</small></div><div><b>${unreadN()}</b><small>Bagong mensahe</small></div></div><p class="err" id="de" role="alert"></p>${techCal(J)}${enDashNote()}<h3 style="margin:16px 0 4px">Mga aktibong booking</h3><div aria-live="polite">${act.length ? act.map(card).join('') : `<p class="mute">${u.online ? "Naghihintay ng request… Lalabas dito ang bagong booking." : lock ? "Makikita ka ng mga customer kapag aprubado na ang dokumento mo at naka-Online ka." : "Offline ka. I-on ang Online para makita ka ng mga customer."}</p>`}</div>${undoBox(J)}${custSearchBox()}<button class="btn alt" id="goir">🚨 Mag-report ng incident sa CoolFix</button>${techCleanBox()}${docsBox(J)}${srBox(J)}${earnBox(J)}${acctOff ? '' : tPromoBox()}<div id="myrv"></div>${commBox(u)}${acctBox()}<p class="err" id="pe" role="alert"></p></div>`;
  if ($("dz")) { if (!CT) CT = u.cert_type || null; mountDocs($("dz")) }
  bindCertBox();
  if ($("reup")) $("reup").onclick = () => { RE = true; techDash() };
  if ($("dcx")) $("dcx").onclick = () => { RE = false; FILES = {}; techDash() };
  if ($("dsub")) $("dsub").onclick = async () => {
    const e = docErr(); if (e) { $("dze").textContent = e; return }
    busy("dsub", true); $("dsub").textContent = "Ina-upload…";
    const fs = {}; docKeys(CT).forEach(k => { if (FILES[k]) fs[k] = FILES[k] });
    const r = await uploadDocs(CT, fs);
    if (r) { busy("dsub", false); $("dsub").textContent = "I-submit ang dokumento"; $("dze").textContent = r; return }
    RE = false; FILES = {}; techDash();
  };
  const olMsg = (t, act, warn) => { const m = $("olm"); if (!m) return; m.innerHTML = t ? `<div class="note olm${warn ? ' wrn' : ''}"><span>${t}</span>${act || ''}</div>` : ''; m.querySelectorAll("[data-gowl]").forEach(b => b.onclick = () => { TAB = 'wl'; show() }); m.querySelectorAll("[data-olgo]").forEach(b => b.onclick = () => { if (b.dataset.olgo == 'sched') { AVED = true; techDash() } const x = b.dataset.olgo == 'sched' ? A.querySelector('.avb') : ($('idf') && $('idf').closest('.jb')) || $('dz') || $('reup'); if (x) x.scrollIntoView({ block: 'center', behavior: 'smooth' }) }); if (t) m.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) };
  $("ol").onclick = async () => {
    if (lock) { const [t, act] = olWhy(); return olMsg(t || "Hindi ka pa makakapag-online. Tingnan ang mga paalala sa ibaba.", act, true) }
    if (OLBUSY) return; OLBUSY = true; olMsg('');
    $("ol").classList.add("wait");
    const upd = { online: !u.online }; let warn = '';
    if (upd.online) { const sm = $("ol").querySelector("small"); if (sm) sm.textContent = "Kinukuha ang lokasyon mo…"; const p = await getLoc(); if (p) { upd.lat = p.lat; upd.lng = p.lng } else warn = "Online ka na, pero hindi makuha ang lokasyon mo. Buksan ang Location (GPS) ng cellphone at payagan ang CoolFix, para tama ang layo na makikita ng customer." }
    const { data, error } = await sb.from("profiles").update(upd).eq("id", u.id).select(PUB).single();
    OLBUSY = false;
    if (error) { if ($("ol")) $("ol").classList.remove("wait"); const sm = $("ol") && $("ol").querySelector("small"); if (sm) sm.textContent = "Hindi ka nakikita ng mga customer. I-tap para mag-online."; return olMsg("Hindi ka na-online: " + esc(error.message), '', true) }
    USER = { ...USER, ...data }; if (upd.lat != null) { lastPos = { lat: upd.lat, lng: upd.lng }; lastLoc = Date.now() } syncWatch(); techDash(); if (warn) olMsg(warn, '', true);
    if (USER.online) { const k = techPending(); if (k) nag(k) } else stopNag();
  };
  A.querySelectorAll("[data-gowl]").forEach(b => b.onclick = () => { TAB = 'wl'; show() });
  A.querySelectorAll("[data-q]").forEach(b => b.onclick = async () => {
    const id = +b.dataset.q, v = Math.round(Number($("qa-" + id).value)), a = v * Number($("qk-" + id).value), n = $("qn-" + id).value.trim();
    if (!(v > 0)) { $("de").textContent = "Ilagay ang halaga ng quote."; return } if (n.length < 3) { $("de").textContent = "Ilagay kung para saan ang quote."; return }
    const j = TX.find(x => x.id == id); if (a < 0 && j && gross(j) - (j.discount || 0) + a < 1) { $("de").textContent = "Masyadong malaki ang bawas. Hanggang " + fmt(gross(j) - (j.discount || 0) - 1) + " lang."; return }
    b.disabled = true; const { error } = await sb.rpc("send_quote", { bid: id, amount: a, why: n });
    if (error) { b.disabled = false; $("de").textContent = "Hindi naipadala: " + error.message; return }
    const { data } = await sb.from("bookings").select("*").eq("id", id).single(); if (data) upsertTx(data); techDash();
  });
  const rpcB = async (b, fn, args, id) => { b.disabled = true; const { error } = await sb.rpc(fn, args); if (error) { b.disabled = false; $("de").textContent = error.message; $("de").scrollIntoView({ block: "center" }); return } await reB(id); REMIT_AT = 0; const y = scrollY; techDash(); scrollTo(0, y) };
  A.querySelectorAll("[data-qb]").forEach(b => b.onclick = () => { const id = +b.dataset.qb, v = $("qat-" + id).value, t = v ? new Date(v) : null; if (!t || isNaN(t)) { $("de").textContent = "Piliin ang petsa at oras."; return } rpcB(b, "tech_queue_booking", { bid: id, at: t.toISOString() }, id) });
  A.querySelectorAll("[data-pts]").forEach(b => b.onclick = () => { const id = +b.dataset.pts, a = Math.round(Number($("pa-" + id).value || 0)), n = $("pn-" + id).value.trim(); if (!(a >= 0)) { $("de").textContent = "Maglagay ng tamang halaga."; return } if (a > 0 && n.length < 3) { $("de").textContent = "Ilagay kung anong parts o materyales."; return } rpcB(b, "tech_set_parts", { bid: id, amount: a, why: n }, id) });
  A.querySelectorAll("[data-tcx]").forEach(b => b.onclick = () => { const id = +b.dataset.tcx, w = $("cx-" + id).value.trim(); if (w.length < 3) { $("de").textContent = "Ilagay ang dahilan ng pag-cancel."; return } rpcB(b, "tech_cancel_booking", { bid: id, why: w }, id) });
  A.querySelectorAll("[data-undo]").forEach(b => b.onclick = () => rpcB(b, "tech_undo_done", { bid: +b.dataset.undo }, +b.dataset.undo));
  bindCS();
  bindAvail(); bindTP(); bindAddr(() => { const y = scrollY; techDash(); scrollTo(0, y) }); bindId(); A.querySelectorAll("#rmb [data-gowl]").forEach(b => b.onclick = () => { TAB = 'wl'; show() });
  A.querySelectorAll("[data-s]").forEach(b => b.onclick = async () => { b.disabled = true; const r = await setStatus(+b.dataset.b, b.dataset.s); if (r) { $("de").textContent = r; b.disabled = false } else if (b.dataset.s == 'Papunta na') { const j = TX.find(x => x.id == +b.dataset.b); if (j) techMap(j) } });
  bindAcct(); bindTechClean(A); bindVoice(A, () => { const y = scrollY; techDash(); scrollTo(0, y) });
  bindEdit(A, () => { const y = scrollY; techDash(); scrollTo(0, y) }); bindDocs(A); A.querySelectorAll('[data-goen]').forEach(b => b.onclick = () => { TAB = 'en'; show(); scrollTo(0, 0) }); ncInline(); nearLoad(); if ($("goir")) $("goir").onclick = () => { TAB = 'cs'; show(); scrollTo(0, 0) };
  cphLoad(act); miniMaps(); bindComm(); bindPush(); bindSR(techDash); bindQT(); reviewsInto($("myrv"), u.id, null); if ($("gopf")) $("gopf").onclick = () => { TAB = 'me'; show(); const h = A.querySelector('.pform'); if (h) h.scrollIntoView({ block: 'start' }) };
  A.querySelectorAll("[data-map]").forEach(b => b.onclick = () => { const j = TX.find(x => x.id == +b.dataset.map); if (j) techMap(j) });
  A.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { const j = TX.find(x => x.id == b.dataset.c); openChatWithCustomer(j) });
  A.querySelectorAll("#tcal [data-day]").forEach(b => b.onclick = () => { TD = b.dataset.day; techDash(); const c = $("tcal"); if (c) c.scrollIntoView({ block: "nearest" }) });
  A.querySelectorAll("[data-job]").forEach(b => b.onclick = () => { const c = $("job-" + b.dataset.job); if (c) { c.scrollIntoView({ behavior: "smooth", block: "center" }); c.classList.add("flash"); setTimeout(() => c.classList.remove("flash"), 1200) } });
  A.querySelectorAll("[data-pdf]").forEach(b => b.onclick = async () => { const o = byMonth(myJobs()).find(m => m.k == b.dataset.pdf); b.disabled = true; b.textContent = "…"; const e = await voucher(USER, b.dataset.pdf, o ? o.jobs : []); b.disabled = false; b.textContent = "PDF"; $("pe").textContent = e });
}
// Technician: palitan ang password at ang Gmail / email na pang-login.
let ACCT_OPEN = false;
function acctBox() {
  return `<details class="acct jb" id="acct"${ACCT_OPEN ? ' open' : ''}><summary>Account at login: palitan ang contact number, password o Gmail</summary>
  <p class="mute" style="margin:0;font-size:13px">Naka-login ka bilang <b>${esc(USER.email || '')}</b>.</p>
  <form id="aphf"><h4>Palitan ang contact number</h4>
  <label>Mobile number${USER.phone ? ` (ngayon: ${esc(USER.phone)})` : ''}<input type="tel" id="aph" inputmode="numeric" autocomplete="tel" placeholder="09171234567" maxlength="16" required></label>
  <button class="btn alt" id="aphb">I-save ang contact number</button></form>
  <form id="apf" autocomplete="on"><h4>Palitan ang password</h4>
  <input type="email" value="${esc(USER.email || '')}" autocomplete="username" hidden>
  <label>Kasalukuyang password<input type="password" id="apo" autocomplete="current-password" required></label>
  <label>Bagong password (hindi bababa sa 8 letra o numero)<input type="password" id="apn" autocomplete="new-password" minlength="8" required></label>
  <label>Ulitin ang bagong password<input type="password" id="apn2" autocomplete="new-password" required></label>
  <button class="btn" id="apb">I-save ang bagong password</button></form>
  <form id="aef"><h4>Palitan ang Gmail / email na pang-login</h4>
  <label>Bagong email<input type="email" id="aem" autocomplete="email" placeholder="pangalan@gmail.com" required></label>
  <label>Password mo (para makumpirma na ikaw ito)<input type="password" id="aep" autocomplete="current-password" required></label>
  <button class="btn alt" id="aeb">Palitan ang email</button></form>
  <p class="err" id="ace" role="alert"></p><p class="note" id="acm" role="status" hidden></p></details>`;
}
// Sinusubukan muna ang kasalukuyang password, para hindi mapalitan ng iba kapag naiwang naka-login ang phone.
async function acctCheck(pw) {
  const { data } = await sb.auth.getUser(), em = (data && data.user && data.user.email) || USER.email;
  const { error } = await withCaptcha(captchaToken => sb.auth.signInWithPassword({ email: em, password: pw, options: { captchaToken } }));
  return error ? 'Mali ang kasalukuyang password.' : '';
}
function bindAcct() {
  const d = $('acct'); if (!d) return;
  d.ontoggle = () => { ACCT_OPEN = d.open };
  const say = (e, ok) => { $('ace').textContent = e || ''; const m = $('acm'); m.hidden = !ok; m.innerHTML = ok || '' };
  $('aphf').onsubmit = async ev => {
    ev.preventDefault(); say();
    const ph = normPhone($('aph').value);
    if (!/^09\d{9}$/.test(ph)) return say('Mali ang mobile number. 11 digit ito na nagsisimula sa 09, hal. 09171234567.');
    if (ph == USER.phone) return say('Ito na ang contact number mo ngayon.');
    busy('aphb', true);
    // phone is private (not readable via the API), so only ask back for the id to confirm the row was saved
    const { error } = await sb.from('profiles').update({ phone: ph }).eq('id', USER.id).select('id').single();
    busy('aphb', false);
    if (error) return say('Hindi na-save: ' + error.message);
    USER.phone = ph; $('aph').value = '';
    say('', `<b>Na-save ang bagong contact number: ${esc(USER.phone)}.</b>`);
  };
  $('apf').onsubmit = async ev => {
    ev.preventDefault(); say();
    const o = $('apo').value, n = $('apn').value, n2 = $('apn2').value;
    if (!o) return say('Ilagay ang kasalukuyang password.');
    if (n.length < 8) return say('Hindi bababa sa 8 letra o numero ang bagong password.');
    if (n != n2) return say('Hindi magkapareho ang bagong password.');
    if (n == o) return say('Kapareho ito ng dati mong password.');
    busy('apb', true);
    let e = await acctCheck(o);
    if (!e) { const r = await sb.auth.updateUser({ password: n }); if (r.error) e = 'Hindi napalitan: ' + r.error.message }
    busy('apb', false);
    if (e) return say(e);
    $('apo').value = $('apn').value = $('apn2').value = '';
    say('', '<b>Napalitan na ang password mo.</b> Gamitin na ito sa susunod mong pag-login.');
  };
  $('aef').onsubmit = async ev => {
    ev.preventDefault(); say();
    const em = $('aem').value.trim().toLowerCase(), pw = $('aep').value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return say('Ilagay ang tamang email, halimbawa pangalan@gmail.com.');
    if (em == String(USER.email || '').toLowerCase()) return say('Ito na ang email mo ngayon.');
    if (!pw) return say('Ilagay ang password mo para makumpirma.');
    busy('aeb', true);
    let e = await acctCheck(pw);
    if (!e) { const r = await sb.auth.updateUser({ email: em }, { emailRedirectTo: location.origin + location.pathname }); if (r.error) e = /registered|already|exists/i.test(r.error.message) ? 'May account na gumagamit ng email na ito.' : 'Hindi napalitan: ' + r.error.message }
    busy('aeb', false);
    if (e) return say(e);
    $('aem').value = $('aep').value = '';
    say('', `<b>Tingnan ang inbox ng ${esc(em)}.</b> May ipinadalang link para kumpirmahin ang bagong email. Pindutin ito para matapos ang pagpapalit. Baka may link din na ipinadala sa luma mong email; pindutin din iyon. Hangga't hindi pa nakukumpirma, ang luma mong email pa rin ang gamitin sa pag-login.`);
  };
}
// ---------- Tech Wallet ----------
// Prepaid credits: dito ibinabawas ang commission at booking fee ng bawat cash na job. Hindi ito ma-withdraw.
const WK = { topup: 'Top-up', commission: 'Commission', booking_fee: 'Booking fee', bonus: 'Bonus mula sa CoolFix', adjust: 'Adjustment', reset: 'Reset ng CoolFix admin', promo: 'Discount na sagot ng CoolFix' };
const TST = { sinusuri: ['Sinusuri', 'wt'], aprubado: ['Pumasok na', 'ok'], tinanggihan: ['Tinanggihan', 'no'], naghihintay: ['Hindi pa bayad', 'wt'], expired: ['Hindi natuloy', 'no'] };
const TMTH = { gcash: 'GCash', maya: 'Maya', bdo: 'BDO', gotyme: 'GoTyme', paymongo: 'Online', xendit: 'Online', qrph: 'QR Ph', card: 'Card', credit_card: 'Card', paymaya: 'Maya' };
// Naka-on para sa lahat, o para lang sa mga sumusubok (paymongo_testers)
const pmOn = () => PMON || (USER && PMT.includes(USER.id));
const tmine = x => !['paymongo', 'xendit'].includes(x.method) || x.status != 'expired';
const tpill = s => { const d = TST[s] || TST.sinusuri; return `<span class='pill ${d[1]}'>${d[0]}</span>` };
const tchips = () => [...new Set([TMIN, 500, 1000, 2000, 5000].filter(v => v >= TMIN))].sort((a, b) => a - b);
function walletMini() {
  if (PAYER) return `<button type="button" class="wmini" data-gowl><span><small>Wallet</small><b>${esc(PAYER.name)}</b></span><span class="mute">Ang company mo ang nagbabayad ng commission ng CoolFix</span><span class="chip">Buksan</span></button>`;
  const b = WAL ? WAL.balance : 0, low = wLow(), pend = TOPS.filter(x => x.status == 'sinusuri').length;
  return `<button type="button" class="wmini${low ? ' low' : ''}" data-gowl><span><small>Wallet credits</small><b>${fmt(b)}</b></span><span class="mute">${low ? `Kulang. Minimum ${fmt(WMIN)} para makatanggap ng job.` : pend ? `${pend} top-up na sinusuri` : WREQ ? `Minimum ${fmt(WMIN)}` : 'Dito ibinabawas ang commission'}</span><span class="chip">${low ? 'Mag-top up' : 'Buksan'}</span></button>`;
}
// Kabuuan ng na-top up ng technician (aprubado lang = pumasok talaga sa wallet)
function topSum() {
  if (PAYER) return '';
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); const m0 = +new Date(d0.getFullYear(), d0.getMonth(), 1), sum = L => L.reduce((n, x) => n + (+x.amt || 0), 0);
  const M = TOPOK.filter(x => new Date(x.created_at).getTime() >= m0), last = TOPOK[0];
  return `<section class="tsum" id="tsum" aria-label="Mga na-top up mo"><div><small>Kabuuang na-top up mo</small><b>${fmt(sum(TOPOK))}</b><span class="mute">${TOPOK.length} top-up</span></div><div><small>Ngayong ${d0.toLocaleDateString('fil-PH', { month: 'long' })}</small><b>${fmt(sum(M))}</b><span class="mute">${M.length} top-up</span></div><div><small>Huling top-up</small><b>${last ? fmt(last.amt) : '—'}</b><span class="mute">${last ? dstr(last.created_at) : 'Wala pa'}</span></div></section>`;
}
function walletView() {
  VIEW = "wallet"; const b = WAL ? WAL.balance : 0, low = wLow(), acct = m => TOPUP[m] && TOPUP[m].number ? `${esc(TOPUP[m].number)}${TOPUP[m].name ? ' · ' + esc(TOPUP[m].name) : ''}` : '';
  const ways = PAYM.filter(m => acct(m) || qrOf(m));
  A.innerHTML = `<div class="panel au"><h2>Wallet</h2>${PAYER ? `<p class="note wty">Ang <b>${esc(PAYER.name)}</b> ang nagbabayad ng commission at booking fee ng CoolFix para sa mga job mo. Hindi mo na kailangang mag-top up. Kapag kulang ang wallet nila, hindi ka makakapag-online; sabihan sila.</p>` : ''}${USER.role == 'company' ? remitBox() : ''}
  <div class="wbig${low ? ' low' : ''}"><small>Balance (credits)</small><b>${fmt(b)}</b><span>${low ? `Kulang ang balance mo. Kailangan ng hindi bababa sa ${fmt(WMIN)} para makapag-online at makatanggap ng job.` : WREQ ? `Minimum na balance: ${fmt(WMIN)}` : 'Hindi pa required ang minimum balance.'}</span></div>
  ${topSum()}
  <p class="mute" style="font-size:13px">${USER.role == 'company' ? `Sa bawat <b>cash</b> na job na natapos ng mga technician mo, awtomatikong ibinabawas dito ang ${PCT} commission ng CoolFix at ang ${fmt(FEE)} booking fee. Kapag kulang ang wallet, hindi makakapag-online at makakatanggap ng job ang mga technician mo.` : `Sa bawat <b>cash</b> na job na natapos, awtomatikong ibinabawas dito ang ${PCT} commission ng CoolFix at ang ${fmt(FEE)} booking fee na sinisingil mo sa customer.`} Credits ito para sa app at hindi ma-withdraw.</p>
  ${PAYER ? '' : TOPON ? '' : topOffNote()}<div${TOPON && !PAYER ? '' : ' hidden'}><h3 style="margin:16px 0 4px">Mag-top up</h3><p class="mute" style="margin:0 0 8px;font-size:13px">Pinakamababang top-up: <b>${fmt(TMIN)}</b>.${WREQ ? ` Kapag bumaba sa ${fmt(WMIN)} ang wallet mo, hindi ka makakatanggap ng booking hanggang mag-top up ka.` : ''}</p>
  ${pmOn() && USER.role == 'technician' ? `<div class="pmbox"><b>Bayad online</b><p class="mute" style="margin:2px 0 8px;font-size:13px">GCash, Maya, QR Ph o card. Awtomatikong papasok ang credits pagkabayad, hindi na kailangang hintayin ang admin.</p>
  <div class="chips" role="group" aria-label="Halaga">${tchips().map(v => `<button type="button" class="chip" data-pa="${v}">${fmt(v)}</button>`).join('')}</div>
  <label>Halaga (₱, hindi bababa sa ${fmt(TMIN)})<input type="number" id="pa" min="${TMIN}" max="50000" step="1" inputmode="numeric" placeholder="hal. ${TMIN}"></label>
  <p class="err" id="pae" role="alert"></p><button class="btn" id="pas">Magbayad online</button></div>
  ${ways.length ? `<h3 style="margin:16px 0 4px;font-size:15px">O kaya, magpadala at mag-upload ng resibo</h3>` : ''}` : ''}
  ${qrBox()}${ways.length ? `<ol class="mute steps2"><li>Ipadala ang halaga gamit ang QR sa itaas (${ways.map(m => `<b>${PAYN[m]}</b>${acct(m) ? ': ' + acct(m) : ''}`).join(', ')}).</li><li>Ilagay sa ibaba ang reference number at i-upload ang screenshot ng resibo.</li><li>Papasok ang credits kapag na-check na ng admin.</li></ol>
  <div class="chips" role="group" aria-label="Halaga">${tchips().map(v => `<button type="button" class="chip" data-ta="${v}">${fmt(v)}</button>`).join('')}</div>
  <label>Halaga (₱, hindi bababa sa ${fmt(TMIN)})<input type="number" id="ta" min="${TMIN}" step="1" inputmode="numeric" placeholder="hal. ${TMIN}"></label>
  <label>Paraan<select id="tmth">${ways.map(m => `<option value="${m}">${PAYN[m]}</option>`).join('')}</select></label>
  <label>Reference number<input id="tref" maxlength="40" placeholder="Nasa resibo ng GCash, Maya, GoTyme o BDO"></label>
  <label>Screenshot ng resibo<input type="file" id="tpf" accept="image/jpeg,image/png"></label>
  <p class="err" id="tpe" role="alert"></p><button class="btn" id="tps">I-submit ang top-up</button>` : pmOn() && USER.role == 'technician' ? '' : `<p class="note">Wala pang nakalagay na GCash o Maya number ng CoolFix para sa top-up. Makipag-ugnayan sa admin.</p>`}</div>
  ${TOPS.filter(tmine).length ? `<h3 style="margin:18px 0 4px">Mga top-up mo</h3>${TOPS.filter(tmine).map(x => `<div class="row"><span>${fmt(x.amt)} · ${TMTH[x.method] || x.method}${x.paid_with ? ' (' + esc(TMTH[x.paid_with] || x.paid_with) + ')' : ''}<br><small class="mute">${x.method == 'paymongo' ? 'PayMongo' : x.method == 'xendit' ? 'Xendit' : 'Ref ' + esc(x.ref)} · ${dstr(x.created_at)}${x.status == 'tinanggihan' && x.note ? ' · ' + esc(x.note) : ''}</small></span>${tpill(x.status)}</div>`).join('')}` : ''}
  <h3 style="margin:18px 0 4px">Mga galaw ng wallet</h3>${WTX.length ? WTX.map(x => `<div class="row"><span>${esc(WK[x.kind] || x.kind)}<br><small class="mute">${esc(x.note)} · ${dstr(x.created_at)}</small></span><span style="text-align:right"><b class="${x.amt < 0 ? 'neg' : 'pos'}">${x.amt < 0 ? '−' : '+'}${fmt(Math.abs(x.amt))}</b><br><small class="mute">${fmt(x.balance_after)}</small></span></div>`).join('') : '<p class="mute">Wala pang galaw. Lalabas dito ang mga top-up at ang commission na ibinawas.</p>'}</div>`;
  A.querySelectorAll("[data-ta]").forEach(x => x.onclick = () => { $("ta").value = x.dataset.ta });
  A.querySelectorAll("[data-pa]").forEach(x => x.onclick = () => { $("pa").value = x.dataset.pa });
  if ($("pas")) $("pas").onclick = async () => {
    const a = Math.round(Number($("pa").value)), e = $("pae");
    if (!(a >= TMIN && a <= 50000)) return e.textContent = `Ilagay ang halaga (${fmt(TMIN)} hanggang ₱50,000).`;
    e.textContent = ""; busy("pas", true); $("pas").textContent = "Binubuksan ang PayMongo…";
    const { data, error } = await sb.functions.invoke(OPROV == "paymongo" ? "paymongo-checkout" : "xendit-checkout", { body: { amt: a } });
    let msg = data && data.error;
    if (error) { msg = "Hindi makakonekta. Subukan ulit."; try { const j = await error.context.json(); if (j && j.error) msg = j.error } catch (_) { } }
    if (msg || !data || !data.checkout_url) { busy("pas", false); $("pas").textContent = "Magbayad online"; return e.textContent = msg || "Hindi makakonekta. Subukan ulit." }
    location.href = data.checkout_url;
    // Kung bumalik gamit ang Back, gumagana ulit ang button
    setTimeout(() => { if ($("pas")) { busy("pas", false); $("pas").textContent = "Magbayad online" } }, 4000);
  };
  if (!$("tps")) return;
  $("tps").onclick = async () => {
    const a = Math.round(Number($("ta").value)), m = $("tmth").value, ref = $("tref").value.trim(), f = $("tpf").files[0], e = $("tpe");
    if (!(a >= TMIN)) return e.textContent = `Ang pinakamababang top-up ay ${fmt(TMIN)}.`;
    if (ref.replace(/[^a-z0-9]/gi, '').length < 4) return e.textContent = "Ilagay ang reference number na nasa resibo.";
    if (!f) return e.textContent = "I-upload ang screenshot ng resibo.";
    if (!/^image\/(jpeg|png)$/.test(f.type) || f.size > 5242880) return e.textContent = "JPG o PNG lang, hanggang 5 MB.";
    busy("tps", true); $("tps").textContent = "Ina-upload…";
    const path = `${USER.id}/${Date.now()}.${f.type == 'image/png' ? 'png' : 'jpg'}`, up = await sb.storage.from("topup-proofs").upload(path, f, { contentType: f.type });
    if (up.error) { busy("tps", false); $("tps").textContent = "I-submit ang top-up"; return e.textContent = "Hindi na-upload ang screenshot: " + up.error.message }
    const { error } = await sb.from("topups").insert({ tech_id: USER.id, amt: a, method: m, ref, proof: path });
    if (error) { busy("tps", false); $("tps").textContent = "I-submit ang top-up"; return e.textContent = "Hindi na-submit: " + error.message }
    await loadWallet(); walletView(); A.firstElementChild.insertAdjacentHTML("afterbegin", `<p class="note">Natanggap ang top-up request mo. Papasok ang credits kapag na-check na ng admin.</p>`);
  };
}

// Share the technician's live location while Online or while a job is in progress (tinanggap, papunta, nasa customer),
// para makita ng customer at ng company nila. On the way: every 15 s. Otherwise: whenever they move 100 m or more (at most every 30 s).
const WORKING = ['Tinanggap', 'Papunta na', 'Dumating na'];
const enWork = s => ENS.some(e => e.tech_id == USER.id && (s ? [s] : ['Tinanggap', 'Papunta na']).includes(e.status));
let lastPos = null;
function syncWatch() {
  const on = USER && USER.role == 'technician' && (USER.online || myJobs().some(x => WORKING.includes(x.st)) || enWork());
  if (on && watchId == null && navigator.geolocation) watchId = navigator.geolocation.watchPosition(sendLoc, () => { }, { enableHighAccuracy: true, maximumAge: 10000 });
  else if (!on) stopWatch();
}
let locT = null;
function sendLoc(p) {
  clearTimeout(locT); locT = null;
  if (!USER || USER.role != 'technician' || watchId == null) return;
  const c = { lat: p.coords.latitude, lng: p.coords.longitude }, going = myJobs().some(x => x.st == 'Papunta na') || enWork('Papunta na'), wait = (going ? 15000 : 30000) - (Date.now() - lastLoc);
  if (lastPos && hv(lastPos, c) < (going ? 0.01 : 0.1)) return;
  // Too soon after the last save: save this spot once the wait is over, even if the phone stops moving.
  if (lastPos && wait > 0) { locT = setTimeout(() => sendLoc(p), wait); return }
  lastLoc = Date.now(); lastPos = c; USER.lat = c.lat; USER.lng = c.lng;
  sb.from("profiles").update(c).eq("id", USER.id).then(() => { });
}
function stopWatch() { if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; lastPos = null; clearTimeout(locT); locT = null }

// ---------- Chat ----------
function mine() { return CONVS.filter(c => c.m.length).sort((a, b) => (b.m.at(-1)?.ts || 0) - (a.m.at(-1)?.ts || 0)) }
function inbox() {
  VIEW = "inbox"; const r = rk(), L = mine();
  A.innerHTML = `<div class='panel au'><h2>Mensahe</h2>${L.length ? L.map(c => { const r = rk(c), n = r == 'c' ? c.tech_name : c.cust_name, l = c.m.at(-1), u = unreadOf(c); return `<button class='t' data-k='${esc(c.id)}'>${avH(n, avId(r == 'c' ? c.tech_id : c.customer_id))}<div><b>${esc(n)}</b><small>${uTxt(l.t.slice(0, 44))}</small></div><div class='km'>${tm(l.ts)}${u ? `<small><span class='badge'>${u}</span></small>` : ''}</div></button>` }).join('') : `<p class='mute'>Wala ka pang mensahe. ${r == 'c' ? 'Pumili ng technician sa Hanapin at i-tap ang Mag-message.' : 'Lalabas dito ang mga mensahe ng customer.'}</p>`}</div>`;
  A.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { CUR = b.dataset.k; show() });
}
async function openChat(t) {
  let c = CONVS.find(x => x.tech_id == t.id && x.customer_id == USER.id);
  if (!c) {
    const { data, error } = await sb.from("conversations").upsert({ customer_id: USER.id, tech_id: t.id, cust_name: USER.role == 'company' && CO ? CO.company.name : USER.name, tech_name: t.n }, { onConflict: "customer_id,tech_id" }).select().single();
    if (error) return alertNote("Hindi mabuksan ang chat: " + error.message);
    c = { ...data, m: [] }; CONVS.push(c);
  }
  CUR = c.id; TAB = 'chat'; show();
}
async function openChatWithCustomer(j) {
  if (!j) return;
  let c = CONVS.find(x => x.customer_id == j.customer_id && x.tech_id == USER.id);
  if (!c) {
    const { data, error } = await sb.from("conversations").insert({ customer_id: j.customer_id, tech_id: USER.id, cust_name: j.cust_name, tech_name: USER.name }).select().single();
    if (error) { await loadConvs(); c = CONVS.find(x => x.customer_id == j.customer_id && x.tech_id == USER.id); if (!c) return alertNote("Hindi mabuksan ang chat: " + error.message) }
    else { c = { ...data, m: [] }; CONVS.push(c) }
  }
  CUR = c.id; TAB = 'chat'; show();
}
function alertNote(m) { const p = VIEW == "pick" || VIEW == "track" || VIEW == "home" ? $("panel") : A.firstElementChild || A; p.insertAdjacentHTML("afterbegin", `<p class="err">${esc(m)}</p>`) }
function markRead(c) {
  const col = rk(c) == 'c' ? 'read_c' : 'read_t', now = new Date().toISOString();
  if (unreadOf(c) == 0 && c[col]) return;
  c[col] = now; sb.from("conversations").update({ [col]: now }).eq("id", c.id).then(() => { }); tabsBar();
}
// ---------- Attachment sa chat ----------
// Nasa private na bucket ang file. Kumukuha ng pansamantalang link (1 oras) kapag ipinapakita.
const FMAX = 10 * 1048576, FURL = {};
const isImg = f => /^image\//.test(f.type) && !/hei[cf]/.test(f.type);
const fsize = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const fileBubble = m => isImg(m.file) ? `<a class="fimg" data-fp="${esc(m.file.path)}" target="_blank" rel="noopener" aria-label="Buksan ang larawan ${esc(m.file.name)}"><span class="fload">Naglo-load ng larawan…</span></a>`
  : `<a class="fdoc" data-fp="${esc(m.file.path)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M14 3H6v18h12V7zM14 3v4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><span><b>${esc(m.file.name)}</b><small>${fsize(m.file.size || 0)} · i-tap para buksan</small></span></a>`;
async function fillFiles(root) {
  for (const a of root.querySelectorAll('[data-fp]')) {
    const p = a.dataset.fp; let u = FURL[p];
    if (!u || u.exp < Date.now()) { const { data } = await sb.storage.from('chat-files').createSignedUrl(p, 3600); if (!data) { a.querySelector('.fload') && (a.querySelector('.fload').textContent = 'Hindi mabuksan ang file'); continue } u = FURL[p] = { url: data.signedUrl, exp: Date.now() + 3300e3 } }
    if (!a.isConnected) continue;
    a.href = u.url;
    if (a.classList.contains('fimg') && !a.querySelector('img')) { const im = new Image(); im.alt = 'Larawan'; im.onload = () => { const ms = $('ms'); const near = ms && ms.scrollHeight - ms.scrollTop - ms.clientHeight < 260; a.innerHTML = ''; a.appendChild(im); if (near) ms.scrollTop = ms.scrollHeight }; im.src = u.url }
  }
}
// Button sa chat para buksan ang quotation: technician = i-customize, customer = tingnan at i-approve.
function qBtn(t, r) {
  const m = /^(?:📋 Request ng quotation|✅ Quotation) #(\d+)/.exec(t || ''); if (!m) return '';
  const q = QREQ.find(x => x.id == m[1]), open = q && qOpen(q);
  const l = r == 't' ? (open ? (q.status == 'hinihintay' ? 'I-customize ang quotation' : 'Baguhin ang quotation') : 'Tingnan ang quotation') : (open && q.status == 'may_presyo' ? 'Tingnan at i-approve' : 'Tingnan ang quotation');
  return `<button class='qcb' data-qopen='${m[1]}'>${l}</button>`;
}
function chatView(f) {
  const c = CONVS.find(x => x.id == CUR), r = rk(c);
  if (!c) { CUR = null; return inbox() }
  VIEW = "chat"; markRead(c);
  const keep = $('mi') ? $('mi').value : '';
  const n = r == 'c' ? c.tech_name : c.cust_name, co = USER.role == 'company' && r == 't', qr = co ? ['Salamat sa pag-message! Saan po ang lugar ninyo?', 'Ilang unit po ang aircon?', 'Ipapasa po namin sa technician namin.'] : r == 't' ? ['Papunta na po ako.', 'Ilang unit po ang aircon?', 'Pwede po ba bukas ng umaga?'] : USER.role == 'company' ? ['Nasaan ka na?', 'Tapos na ba ang job?', 'Salamat!'] : ['Magkano po ang cleaning?', 'Pwede po ba ngayon?', 'Salamat po!'].map(cfT);
  A.innerHTML = `<div class='panel au chat'><div class='ch-h'><button class='chip' id='cb'>‹ Bumalik</button>${avH(n, avId(r == 'c' ? c.tech_id : c.customer_id))}<b>${esc(n)}</b>${co ? `<button class='chip' id='cen' type='button' style='margin-left:auto'>📨 I-endorse sa technician</button>` : ''}</div><div class='msgs' id='ms'>${c.m.map(m => `<div class='b ${m.f == r ? 'me' : 'them'}${m.file ? ' fb' : ''}'>${m.file ? fileBubble(m) : /^✅ Quotation #/.test(m.t) ? esc(m.t) : uTxt(m.t)}${qBtn(m.t, r)}<small>${tm(m.ts)}</small></div>`).join('') || '<p class="mute">Simulan ang usapan. Mag-hi!</p>'}</div><div class='chips' style='margin:8px 0'>${qr.map(q => `<button class='chip' data-q='${esc(q)}'>${esc(q)}</button>`).join('')}</div><div class='send'><label class='att' title='Mag-attach ng larawan o file' aria-label='Mag-attach ng larawan o file'><input type='file' id='mf' accept='image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt,video/mp4,video/quicktime' hidden><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></label><input id='mi' placeholder='Mag-type ng mensahe' maxlength='500' autocomplete='off'><button class='btn' id='sn' style='width:auto;margin:0;padding:10px 16px'>Ipadala</button></div><p class="err" id="ce" role="alert"></p></div>`;
  const ms = $('ms'); ms.scrollTop = ms.scrollHeight;
  $('mi').value = keep;
  const go = async t => {
    t = t.trim(); if (!t) return;
    $('sn').disabled = true;
    const { data, error } = await sb.from("messages").insert({ conv_id: c.id, sender: r, body: t }).select().single();
    if (error) { $('sn').disabled = false; $('ce').textContent = "Hindi naipadala: " + error.message; return }
    if (!c.m.some(x => x.id == data.id)) c.m.push({ id: data.id, f: r, t: data.body, ts: new Date(data.created_at).getTime() });
    $('mi').value = ''; chatView(1);
  };
  $('cb').onclick = () => { CUR = null; show() };
  // Company: ipasa sa technician ang customer na nag-message (napupunan ang pangalan; idagdag ang address at pin sa form).
  if ($('cen')) $('cen').onclick = () => { ENF = { name: c.cust_name }; ENPIN = null; CUR = null; TAB = 'en'; tabsBar(); show() };
  $('sn').onclick = () => go($('mi').value); $('mi').onkeydown = e => { if (e.key == 'Enter') go($('mi').value) };
  A.querySelectorAll('[data-q]').forEach(b => b.onclick = () => go(b.dataset.q));
  A.querySelectorAll('[data-qopen]').forEach(b => b.onclick = async () => { const id = +b.dataset.qopen; if (!QREQ.some(x => x.id == id)) await loadQ(); if (r == 't' && USER.role == 'technician') qEdit(id); else { CUR = null; TAB = 'find'; TRACK = null; show(); const e = $('qc-' + id); if (e) { e.scrollIntoView({ behavior: 'smooth', block: 'center' }); e.classList.add('flash'); setTimeout(() => e.classList.remove('flash'), 1500) } } });
  $('mf').onchange = async e => {
    const fl = e.target.files[0]; e.target.value = ''; if (!fl) return;
    if (fl.size > FMAX) { $('ce').textContent = `Masyadong malaki ang file (hanggang ${FMAX / 1048576} MB lang).`; return }
    $('ce').textContent = ''; $('sn').disabled = true; $('sn').textContent = 'Ina-upload…';
    const ext = (fl.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin', path = `${c.id}/${USER.id}-${Date.now()}.${ext}`;
    const up = await sb.storage.from('chat-files').upload(path, fl, { contentType: fl.type || 'application/octet-stream' });
    if (up.error) { $('sn').disabled = false; $('sn').textContent = 'Ipadala'; $('ce').textContent = 'Hindi na-upload: ' + up.error.message; return }
    const file = { path, name: fl.name.slice(0, 120), type: fl.type || '', size: fl.size };
    const { data, error } = await sb.from("messages").insert({ conv_id: c.id, sender: r, body: '📎 ' + file.name, file }).select().single();
    if (error) { $('sn').disabled = false; $('sn').textContent = 'Ipadala'; $('ce').textContent = "Hindi naipadala: " + error.message; return }
    if (!c.m.some(x => x.id == data.id)) c.m.push({ id: data.id, f: r, t: data.body, file: data.file || file, ts: new Date(data.created_at).getTime() });
    chatView();
  };
  fillFiles(A);
  if (f) $('mi').focus();
}

// ---------- Account ----------
function profile() {
  VIEW = "me"; const u = USER, c = u.role == 'customer', row = (a, b) => `<div class='row'><span class='mute'>${a}</span><span>${esc(b)}</span></div>`;
  const B = c ? myBookings() : myJobs();
  A.innerHTML = `<div class='panel au'>${picBox()}${row('Email', u.email || '')}${u.phone ? row('Cellphone', u.phone) : ''}${addrBox()}${pushBox()}${voiceBox()}${c ? custAcctBox() + savedBox() + refBox() + plansBox() : techCoBox() + techProfForm()}
 <h2 style='margin-top:16px'>${c ? 'Mga booking' : 'Mga trabaho'}</h2>${B.length ? B.slice(0, 10).map(b => `<div class='row'><span>${esc(b.svc)}<br><small class='mute'>${esc(c ? b.tech_name : b.cust_name)} · ${esc(b.code || '')}</small></span><span style="text-align:right"><span class='pill ${b.st == 'Natapos' ? 'ok' : ['Kinansela', 'Tinanggihan'].includes(b.st) ? 'no' : ''}'>${esc(b.st)}</span><br><small class='mute'>${dstr(b.ts)}</small>${c && (ACTIVE.includes(b.st) || b.st == 'Natapos') ? `<br><button class="chip" data-tr="${b.id}">${b.st == 'Natapos' ? (b.rating ? 'Tingnan' : 'I-rate') : 'I-track'}</button>` : ''}${c && b.st == 'Natapos' ? ` <button class="chip" data-rcp="${b.id}">Resibo</button>` : ''}</span></div>`).join('') : '<p class="mute">Wala pa.</p>'}<button class='btn alt' id='pl'>Mag-log out</button></div>`;
  $('pl').onclick = () => $('lo').click(); if (!c) bindTechCo(); bindPic(() => { const y = scrollY; profile(); scrollTo(0, y) }); bindTechProf(); bindPush(); bindAddr(() => { const y = scrollY; profile(); scrollTo(0, y) });
  bindVoice(A, () => { const y = scrollY; profile(); scrollTo(0, y) });
  if (c) { const re = () => { const y = scrollY; profile(); scrollTo(0, y) }; bindRef(re); bindPlans(re); bindSaved(A); bindCustAcct(re) }
  A.querySelectorAll('[data-tr]').forEach(b => b.onclick = () => { TRACK = TX.find(x => x.id == b.dataset.tr); TAB = 'find'; show() });
  if (c) bindRcp(A);
}

// ---------- Rate guide ----------
// Housekeeper o Pet Groomer: ang sariling serbisyo lang ang nasa rate guide (hindi ang aircon at iba pa).
const provCat = pk => (CATM || CAT).find(c => c.k == PROV[pk].s) || DEFCAT.find(c => c.k == PROV[pk].s);
function provRates(pk, tb) {
  const c = provCat(pk); if (!c) return `<p class='mute'>Wala pang presyo para sa ${esc(PROV[pk].n)}.</p>`;
  return `<p class='note'>Rate guide para sa <b>${esc(PROV[pk].n)}</b> lang. Ito ang presyong makikita at babayaran ng customer.</p><p class='mute' style='margin:0;font-size:13px'>${esc(c.n)}</p>${c.g.map(g => `<h3 style='margin:18px 0 0'>${esc(g[0])}</h3>${tb(['Serbisyo', 'Presyo'], g[1].map(x => [esc(x[0]), fmt(x[1])]))}`).join('')}`;
}
// Sa sign-up: maikling rate guide ng napiling serbisyo.
function provGuide(pk) {
  const c = provCat(pk); if (!c) return '';
  return `<div class="jb pguide"><span class="cim">${applSvg(applKey(c.k, c.t, ''))}</span><b>Rate guide para sa ${esc(PROV[pk].n)}</b><small class="mute" style="display:block;margin:2px 0 6px">${esc(c.n)}</small>${c.g.map(g => `<p class="gh">${esc(g[0])}</p>${g[1].map(x => `<div class="plr"><span>${esc(x[0])}</span><b>${fmt(x[1])}</b></div>`).join('')}`).join('')}</div>`;
}
function rateGuide() {
  // Market reference (Teko): admin lang. Wala na sa technician at customer.
  if (USER.role != 'admin') A.innerHTML = ''; else rateMarket();
  const tb = (h, r) => `<div class='tw'><table style='min-width:420px'><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${r.map(a => `<tr>${a.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  A.insertAdjacentHTML('afterbegin', `<div class='panel au wide'><h2>Rate guide ng CoolFix</h2><p class='mute' style='margin:0'>Suggested starting rates para sa CoolFix catalog. Hindi ito verified na pambansang standard na presyo.</p>${USER.role == 'customer' ? rgLine() + priceList() : provOf(USER) ? provRates(provOf(USER), tb) : CAT.map(c => `<h3 style='margin:18px 0 0'>${esc(c.t)}</h3><p class='mute' style='margin:0;font-size:13px'>${esc(c.n)}</p>${tb(['Serbisyo', 'Presyo'], c.g.flatMap(g => g[1].map(x => [esc(x[0]), fmt(x[1])])))}`).join('')}${provOf(USER) ? '' : `<h3 style='margin:18px 0 0'>Iba pang singil</h3>${tb(['Serbisyo', 'Presyo'], [...OC.map(o => [esc(o.n), ocs(o)]), ['PMO permit (kapag technician ang kukuha)', fmt(PMOFEE)], ['Parking fee sa condo o commercial', 'Sagot ng customer, babayaran sa lugar']])}${MATNOTE}`}<p class='mute' style='font-size:13px'>Ito ay suggested app pricing rules, hindi fixed industry rates.</p></div>`);
}
function rateMarket() {
  const P = n => n == null ? '—' : fmt(n), tb = (h, r) => `<div class='tw'><table style='min-width:560px'><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${r.map(a => `<tr>${a.map(x => `<td>${typeof x == 'number' || x == null ? P(x) : x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const AC = [['Window (hanggang 1.5 HP)', 990, 450, 1200, 1500, 890, 2100], ['U-shaped (hanggang 1.5 HP)', 1775, 450, 1200, 1800, 990, 2500], ['Split / Wall mount', 1775, 450, 1200, 9500, 2100, 12200], ['Tower / Floor mount', 2550, 450, 1200, 10500, 3200, 14500], ['Cassette / Ceiling mount', 3675, 450, 1200, null, 5400, null], ['Suspended', 3675, 450, 1200, null, 5400, null], ['Concealed', 3675, 450, 1200, null, 5400, null]];
  const RF = [['Refrigerator (lahat ng uri)', 450, 1200], ['Chest freezer', 450, 1200], ['Light commercial chiller', 450, 1200]];
  const AD = [['Window: dagdag kada +0.5 HP lampas 1.5 HP', 350], ['Window: bagong bracket', 1300], ['Hagdan (ladder) para sa mataas na unit', 450], ['Minor repair, walang pinalitan na parts (labor)', 1100], ['Major repair, may/walang parts (labor)', 2500], ['System repair at reprocess hanggang 2.5 HP (labor)', 2500], ['System repair at reprocess hanggang 2.5 HP (materyales)', 2500], ['Compressor replacement hanggang 2.5 HP (labor lang)', 3000]];
  A.innerHTML = `<div class='panel au wide'><h2>Market reference (Teko, Metro Manila)</h2><p class='mute' style='margin:0'>Gabay na presyo sa Metro Manila para ihambing. Labor/serbisyo lang ito. Hindi kasama ang parts, freon, materials at parking.</p>
 <h3 style='margin:18px 0 0'>Aircon: ayon sa uri ng unit</h3>${tb(['Uri ng aircon', 'Cleaning', 'Check-up', 'Repair (minimum)', 'Install', 'Dismantle', 'Relocate'], AC)}
 <p class='mute' style='font-size:13px'>Pareho ang presyo ng inverter at non-inverter sa mga rate na ito. Walang hiwalay na presyo kada brand (Carrier, Daikin, LG, Samsung, atbp.). Ang HP at uri ng unit ang batayan.</p>
 <h3 style='margin:18px 0 0'>Refrigeration</h3>${tb(['Uri ng unit', 'Check-up', 'Repair (minimum)'], RF)}
 <p class='mute' style='font-size:13px'>Ang check-up ay may kasamang diagnosis at repair quotation. Ang aktwal na repair ay depende sa sira, kaya mag-quote muna ang technician bago gumawa.</p>
 <h3 style='margin:18px 0 0'>Dagdag na gawain at singil ng technician</h3>${tb(['Gawain', 'Presyo'], AD)}
 <p class='mute' style='font-size:13px'>Mas mababa nang kaunti ang ilang labor rate na ito kumpara sa talahanayan sa itaas, dahil iba ang pinagkunan.</p>
 <h3 style='margin:18px 0 0'>Tips bago pumayag sa presyo</h3>
 <ul class='mute' style='margin:6px 0 0;padding-left:20px'><li>Humingi ng nakasulat o chat na quotation bago simulan ang repair.</li><li>Itanong kung kasama ba ang parts, freon at materials.</li><li>Ang low freon ay kadalasang palatandaan ng leak. Dapat hanapin at ayusin ang leak, hindi basta i-refill.</li><li>Linisin ang aircon tuwing 3 hanggang 4 na buwan para tumagal at mas makatipid sa kuryente.</li></ul>
 <p class='mute' style='font-size:12px;margin-top:14px'>Pinagkunan: Teko Out-of-Warranty Service Rates at Teko Pro Field Service Rates (NCR, 2026), at Home Credit PH para sa tantiya ng ref repair. Magkakaiba ang presyo sa bawat lugar at technician, kaya gabay lang ito.</p></div>`;
}

// ---------- Admin ----------
function adminView() { adminView0(); admBar() }
function adminView0() { VIEW = "admin"; TAB == 'bk' ? admBk() : TAB == 'vq' ? admVq() : TAB == 'cp' ? admCp() : TAB == 'cu' ? admCu() : TAB == 'rp' ? admRp() : TAB == 'ov' ? admOv() : TAB == 'rq' ? admRq() : TAB == 'tx' ? admTx() : TAB == 'sv' ? admSv() : TAB == 'pr' ? admPr() : TAB == 'wl' ? admWl() : TAB == 'pm' ? admPm() : admTc() }
let AP = 7;
function admOv() {
  const DAY = 864e5, t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const st = t0.getTime() - (AP - 1) * DAY, pst = st - AP * DAY;
  const RT = RTX(), cur = RT.filter(x => x.ts >= st), prev = RT.filter(x => x.ts >= pst && x.ts < st);
  const done = a => a.filter(x => x.st == 'Natapos'), sum = a => a.reduce((n, x) => n + gross(x), 0);
  const bf = a => a.reduce((n, x) => n + (x.booking_fee || 0), 0), rev = a => done(a).reduce((n, x) => n + comm(x), 0) + bf(done(a));
  const g = sum(done(cur)), gp = sum(done(prev)), nd = done(cur).length, ndp = done(prev).length;
  const act = TX.filter(x => ACTIVE.includes(x.st));
  const techs = PROFILES.filter(u => u.role == 'technician'), custs = PROFILES.filter(u => u.role == 'customer');
  const dl = (a, b) => b ? (a >= b ? '▲ ' : '▼ ') + Math.abs(Math.round((a - b) / b * 100)) + '% kumpara sa dati' : (a ? 'Bago ngayong period' : 'Wala pa');
  const days = [...Array(AP)].map((_, i) => { const a = st + i * DAY, L = done(RT.filter(x => x.ts >= a && x.ts < a + DAY)); return { d: new Date(a), v: sum(L), n: L.length } });
  const raw = Math.max(...days.map(x => x.v)), step = raw <= 0 ? 1000 : Math.pow(10, Math.floor(Math.log10(raw))) * (raw / Math.pow(10, Math.floor(Math.log10(raw))) > 5 ? 2 : raw / Math.pow(10, Math.floor(Math.log10(raw))) > 2 ? 1 : .5), mx = Math.max(step, Math.ceil(raw * 1.08 / step) * step);
  const ticks = [mx, mx / 2, 0], peak = days.reduce((m, x, i) => x.v > days[m].v ? i : m, 0);
  const lbl = (d, i) => AP <= 7 ? d.toLocaleDateString('en-PH', { weekday: 'short' }) : (i % 5 == 0 || i == AP - 1) ? d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }) : '';
  const SS = ['Bago', 'Tinanggap', 'Papunta na', 'Dumating na', 'Natapos', 'Kinansela', 'Tinanggihan'], sc = SS.map(s => [s, cur.filter(x => x.st == s).length]), smx = Math.max(1, ...sc.map(x => x[1]));
  const tm = {}; done(cur).forEach(x => { const o = tm[x.tech_id] = tm[x.tech_id] || { n: x.tech_name, g: 0, j: 0, c: 0 }; o.g += gross(x); o.c += comm(x); o.j++ });
  const top = Object.values(tm).sort((a, b) => b.g - a.g).slice(0, 5), recent = [...RT].sort((a, b) => b.ts - a.ts).slice(0, 6);
  const pill = s => `<span class='pill ${s == 'Natapos' ? 'ok' : ['Kinansela', 'Tinanggihan'].includes(s) ? 'no' : ''}'>${esc(s)}</span>`;
  const kpi = (l, v, sub) => `<div class='kpi'><small>${l}</small><b>${v}</b><span>${sub}</span></div>`;
  const pend = techs.filter(u => u.doc_status == 'sinusuri').length;
  const inP = (t, a, b) => t >= a && t < b, NOW = Date.now() + DAY;
  const nCur = a => a.filter(u => inP(tms(u.created_at), st, NOW)).length, nPrev = a => a.filter(u => inP(tms(u.created_at), pst, st)).length;
  const accs = [...custs, ...techs], na = nCur(accs), nap = nPrev(accs), pl = AP == 1 ? 'ngayong araw' : `sa huling ${AP} araw`;
  const dev = {}; INST.forEach(x => { const t = tms(x.created_at); if (!dev[x.device] || t < dev[x.device].t) dev[x.device] = { t, p: x.platform } });
  const DV = Object.values(dev), ni = DV.filter(x => inP(x.t, st, NOW)).length, nip = DV.filter(x => inP(x.t, pst, st)).length;
  const PF = [['android', 'Android'], ['iphone', 'iPhone'], ['desktop', 'Computer'], ['iba', 'Iba pa']].map(([k, l]) => [l, DV.filter(x => x.p == k).length]).filter((x, i) => i < 3 || x[1]), pmx = Math.max(1, ...PF.map(x => x[1]));
  const since = DV.length ? new Date(Math.min(...DV.map(x => x.t))).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  A.innerHTML = `<div class='dash'>${rfqNew() ? `<p class='note attn'><b>${rfqNew()}</b> bagong VRV/VRF quotation request mula sa customer. <button class='chip' id='govq'>Tingnan</button></p>` : ''}${pend ? `<p class='note'><b>${pend}</b> technician ang naghihintay ng pag-apruba ng dokumento. <button class='chip' id='gotc'>Suriin</button></p>` : ''}
  <div class='dh'><div><h2>Overview</h2><p class='mute'>${t0.toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p></div>
   <div class='chips' role='group' aria-label='Period'>${[[1, 'Ngayon'], [7, '7 araw'], [30, '30 araw']].map(([n, l]) => `<button class='chip' aria-pressed='${AP == n}' data-ap='${n}'>${l}</button>`).join('')}</div></div>
  ${TXR ? `<p class='note'>Naka-reset sa zero ang bilang noong <b>${dtm(TXR)}</b>. Ang mga booking mula noon lang ang kasama sa totals${TXK.length ? `, maliban sa ${TXK.length} technician na hindi isinama sa reset` : ''}. <button class='chip' id='gorst'>Tingnan</button></p>` : ''}<div class='kpis'>${kpi('Kabuuang bayad', fmt(g), dl(g, gp))}${kpi('Kita ng CoolFix', fmt(rev(cur)), `${PCT} + ${fmt(bf(done(cur)))} booking fee`)}${kpi('Natapos na booking', nd + `<small> / ${cur.length}</small>`, dl(nd, ndp))}${kpi('Aktibong booking', act.length, act.filter(x => x.st == 'Bago').length + ' naghihintay ng technician')}</div>
  <div class='grid2'>
   <section class='card'><div class='ch'><h3>Kita kada araw</h3><span class='mute'>Natapos na booking lang</span></div>
    ${AP == 1 ? `<div class='hero'><b>${fmt(g)}</b><span class='mute'>${nd} natapos na booking ngayong araw</span></div>` : `<div class='chart' id='ch'><div class='yax'>${ticks.map(t => `<span>${t >= 1000 ? '₱' + (t / 1000) + 'k' : fmt(t)}</span>`).join('')}</div>
    <div class='plot'>${ticks.map((t, i) => `<i class='gl' style='top:${i * 50}%'></i>`).join('')}<div class='cols'>${days.map((x, i) => `<div class='col' tabindex='0' data-i='${i}'>${i == peak && x.v > 0 ? `<em style='bottom:calc(${x.v / mx * 100}% + 4px)'>${fmt(x.v)}</em>` : ''}<i style='height:${x.v / mx * 100}%'></i></div>`).join('')}</div></div>
    <div class='xax'>${days.map((x, i) => `<span>${lbl(x.d, i)}</span>`).join('')}</div><div class='tip' id='tip' hidden></div></div>`}
   </section>
   <section class='card'><div class='ch'><h3>Status ng booking</h3><span class='mute'>${cur.length} booking</span></div>
    ${sc.map(([s, n]) => `<div class='hb'><span>${s}</span><div><i style='width:${n / smx * 100}%'></i></div><b>${n}</b></div>`).join('')}
    <div class='mini'><div><b>${techs.filter(u => u.online).length}<small> / ${techs.length}</small></b><span>Technician na online</span></div><div><b>${custs.length}</b><span>Customer</span></div></div>
   </section>
  </div>
  <div class='grid2'>
   <section class='card' id='ovacc'><div class='ch'><h3>Mga nag-create ng account</h3><span class='mute'>${accs.length} lahat</span></div>
    <div class='hero sm'><b>${na}</b><span class='mute'>bagong account ${pl}</span><small class='mute'>${dl(na, nap)}</small></div>
    <div class='mini'><div><b>${custs.length}</b><span>Customer · +${nCur(custs)} bago</span></div><div><b>${techs.length}</b><span>Technician · +${nCur(techs)} bago</span></div></div>
   </section>
   <section class='card' id='ovapp'><div class='ch'><h3>Nag-download ng app</h3><span class='mute'>${DV.length} device lahat</span></div>
    <div class='hero sm'><b>${ni}</b><span class='mute'>bagong install ${pl}</span><small class='mute'>${dl(ni, nip)}</small></div>
    ${PF.map(([l, n]) => `<div class='hb'><span>${l}</span><div><i style='width:${n / pmx * 100}%'></i></div><b>${n}</b></div>`).join('')}
    <p class='mute' style='font-size:12px;margin:8px 0 0'>${since ? `Binibilang mula ${since}. ` : 'Wala pang nabibilang na install. '}Sa iPhone, nabibilang lang kapag binuksan na ang app mula sa home screen.</p>
   </section>
  </div>
  <div class='grid2'>
   <section class='card'><div class='ch'><h3>Pinakabagong booking</h3><button class='chip' id='allTx'>Tingnan lahat</button></div>
    ${recent.length ? recent.map(x => `<div class='li'><div class='av'>${esc(ini(x.cust))}</div><div><b>${esc(x.cust)}</b><small>${esc(x.svc)} · ${esc(first(x.tech))}</small></div><div class='km'>${fmt(gross(x))}<small>${pill(x.st)}</small></div></div>`).join('') : `<p class='mute'>Wala pang booking.</p>`}
   </section>
   <section class='card'><div class='ch'><h3>Top technician</h3><span class='mute'>ayon sa kita</span></div>
    ${top.length ? top.map((o, i) => `<div class='li'><div class='rk'>${i + 1}</div><div><b>${esc(o.n)}</b><small>${o.j} natapos</small></div><div class='km'>${fmt(o.g)}<small>${fmt(o.g - o.c)} sa technician</small></div></div>`).join('') : `<p class='mute'>Wala pang natapos na booking sa period na ito.</p>`}
   </section>
  </div></div>`;
  A.querySelectorAll('[data-ap]').forEach(b => b.onclick = () => { AP = +b.dataset.ap; admOv() });
  $('allTx').onclick = () => { TAB = 'tx'; show() }; if ($('gorst')) $('gorst').onclick = () => { TAB = 'tx'; show() };
  if ($('gotc')) $('gotc').onclick = () => { TAB = 'rq'; RQF = 'sinusuri'; show() };
  if ($('govq')) $('govq').onclick = () => { TAB = 'vq'; VQF = 'bago'; show() };
  const tip = $('tip');
  if (tip) A.querySelectorAll('.col').forEach(c => {
    const on = () => { const x = days[c.dataset.i]; tip.innerHTML = `<b>${x.d.toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' })}</b><br>${fmt(x.v)} · ${x.n} booking`; tip.hidden = false; const r = c.getBoundingClientRect(), p = $('ch').getBoundingClientRect(); tip.style.left = Math.min(p.width - 140, Math.max(0, r.left - p.left + r.width / 2 - 70)) + 'px'; c.classList.add('on') };
    const off = () => { tip.hidden = true; c.classList.remove('on') };
    c.onmouseenter = on; c.onfocus = on; c.onmouseleave = off; c.onblur = off;
  });
}
function admTx() {
  const S = ['Lahat', 'Bago', 'Tinanggap', 'Papunta na', 'Dumating na', 'Natapos', 'Kinansela', 'Tinanggihan'], q = AF.q.toLowerCase();
  const L = RTX().filter(x => (AF.st == 'Lahat' || x.st == AF.st) && (x.tech + x.cust + x.svc + x.code).toLowerCase().includes(q)).sort((a, b) => b.ts - a.ts);
  A.innerHTML = `<div class='panel au wide'><h2>Mga transaction</h2>${resetCard()}<div class='chips'>${S.map(s => `<button class='chip' aria-pressed='${AF.st == s}' data-s='${s}'>${s}</button>`).join('')}</div><input id='aq' placeholder='Hanapin: technician, customer, serbisyo' value='${esc(AF.q)}'><div class='tw'><table><thead><tr><th>ID</th><th>Petsa</th><th>Schedule</th><th>Customer</th><th>Technician</th><th>Serbisyo</th><th>Bayad sa serbisyo</th><th>Booking fee</th><th>Fee (${PCT})</th><th>Status</th><th>Report</th></tr></thead><tbody>${L.map(x => `<tr><td>${esc(x.code)}</td><td>${dstr(x.ts)}</td><td>${esc(x.sched_at ? dabs(x.sched_at) + ' · ' + tlabel(x.sched_at) : x.sched || '—')}</td><td>${esc(x.cust)}</td><td>${esc(x.tech)}</td><td>${esc(x.svc)}</td><td>${fmt(gross(x))}${x.extra_amt ? `<br><small class='mute'>kasama ang ${fmt(x.extra_amt)} na dagdag</small>` : ''}</td><td>${fmt(x.booking_fee || 0)}</td><td>${x.st == 'Natapos' ? fmt(comm(x)) : '—'}</td><td><span class='pill ${x.st == 'Natapos' ? 'ok' : ['Kinansela', 'Tinanggihan'].includes(x.st) ? 'no' : ''}'>${esc(x.st)}</span></td><td>${SRS[x.id] ? `<button class='chip' data-srv='${x.id}'>Tingnan</button>` : x.st == 'Natapos' ? `<span class='mute'>Wala</span>` : '—'}</td></tr>`).join('') || `<tr><td colspan='11' class='mute'>Walang transaction na tugma.</td></tr>`}</tbody></table></div><p class='mute'>${L.length} transaction · Kabuuang natapos: ${fmt(L.filter(x => x.st == 'Natapos').reduce((n, x) => n + gross(x), 0))}</p></div>`;
  bindReset(); A.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { AF.st = b.dataset.s; admTx() }); bindSR(() => { VIEW = 'admin'; admTx() });
  $('aq').oninput = e => { AF.q = e.target.value; admTx(); const i = $('aq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length) };
}
function admPr() {
  A.innerHTML = `<div class='panel au'><h2>Presyo ng mga serbisyo</h2><p class='mute' style='margin:0 0 8px'>Base price ng bawat uri ng serbisyo.</p>${SERVICES.slice(1).map(s => `<label class='prow'><span>${s}</span><span>₱ <input type='number' min='0' step='50' inputmode='numeric' data-p='${s}' value='${PRICES[s]}' aria-label='Presyo ng ${s}'></span></label>`).join('')}<h3 style='margin:20px 0 0'>Booking fee</h3><p class='mute' style='margin:0 0 4px;font-size:13px'>Sinisingil sa customer sa bawat booking. Buo itong napupunta sa CoolFix, at hindi binabawas sa technician.</p><label class='prow'><span>Booking fee</span><span>₱ <input type='number' min='0' max='500' step='1' inputmode='numeric' id='bfee' value='${FEE}' aria-label='Booking fee'></span></label><h3 style='margin:20px 0 0'>Komunidad ng technician</h3><p class='mute' style='margin:0 0 4px;font-size:13px'>Lalabas ang mga button sa dashboard ng technician. Iwanang blangko para itago.</p><label>Facebook group chat link<input id='lgc' type='url' value='${esc(GC_LINK)}' placeholder='https://m.me/j/...'></label><label>Community link<input id='lcm' type='url' value='${esc(COMM_LINK)}' placeholder='https://facebook.com/groups/...'></label><h3 style='margin:20px 0 0'>Contact para sa naka-ban o naka-pause na account</h3><p class='mute' style='margin:0 0 4px;font-size:13px'>Ipapakita sa technician na na-ban o na-pause para makapag-request ng reactivation.</p><label>Support email<input id='spe' type='email' value='${esc(SUPEM)}' placeholder='support@example.com'></label><label>Facebook page ng CoolFix<input id='spf' type='url' value='${esc(SUPFB)}' placeholder='https://facebook.com/...'></label>
<p class='mute' id='pe' role='status'></p><button class='btn' id='ps'>I-save ang presyo</button><button class='btn alt' id='pd'>Ibalik sa dating presyo</button></div>`;
  $('ps').onclick = async () => { const n = {}; let bad = 0; A.querySelectorAll('[data-p]').forEach(i => { const v = Math.round(Number(i.value)); if (i.value === '' || !(v >= 0)) bad = 1; n[i.dataset.p] = v }); const e = $('pe'), bv = Math.round(Number($('bfee').value)); if (bad) { e.className = 'err'; e.textContent = 'Maglagay ng tamang presyo sa bawat serbisyo.'; return } if ($('bfee').value === '' || !(bv >= 0)) { e.className = 'err'; e.textContent = 'Maglagay ng tamang booking fee (0 kung wala).'; return } const lg = $('lgc').value.trim(), lc = $('lcm').value.trim(); if ([lg, lc].some(v => v && !/^https:\/\/\S+$/.test(v))) { e.className = 'err'; e.textContent = 'Dapat magsimula sa https:// ang mga link ng komunidad.'; return }
    const se = $('spe').value.trim(), sf = $('spf').value.trim(); if (se && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(se)) { e.className = 'err'; e.textContent = 'Mali ang support email.'; return } if (sf && !/^https:\/\/\S+$/.test(sf)) { e.className = 'err'; e.textContent = 'Dapat magsimula sa https:// ang Facebook page.'; return }
    const er = await saveSetting('prices', n) || await saveSetting('booking_fee', bv) || await saveSetting('fb_gc', lg) || await saveSetting('community_link', lc) || await saveSetting('support_email', se) || await saveSetting('support_fb', sf); if (!er) { GC_LINK = lg; COMM_LINK = lc; SUPEM = se; SUPFB = sf } if (er) { e.className = 'err'; e.textContent = 'Hindi na-save: ' + er.message; return } PRICES = n; FEE = bv; e.className = 'mute'; e.textContent = 'Na-save na ang mga presyo.' };
  $('pd').onclick = async () => { PRICES = { ...DEF }; await saveSetting('prices', PRICES); admPr() };
}
function admTc() {
  const m = {};
  PROFILES.filter(u => u.role == 'technician').forEach(u => { m[u.id] = { n: u.name, j: 0, g: 0, c: 0, u } });
  RTX().forEach(x => { const o = m[x.tech_id] = m[x.tech_id] || { n: x.tech, j: 0, g: 0, c: 0 }; if (x.st == 'Natapos') { o.j++; o.g += gross(x); o.cm = (o.cm || 0) + comm(x) } if (['Kinansela', 'Tinanggihan'].includes(x.st)) o.c++ });
  const pri = o => o.u?.doc_status == 'sinusuri' ? 0 : 1, ALLT = Object.values(m).sort((a, b) => pri(a) - pri(b) || b.g - a.g), pend = ALLT.filter(o => pri(o) == 0).length;
  const TF = [['lahat', 'Lahat'], ['suriin', 'Naghihintay ng apruba'], ['online', 'Online'], ['offline', 'Offline'], ['paused', 'Paused'], ['banned', 'Banned']], fok = o => TCF.f == 'suriin' ? pri(o) == 0 : TCF.f == 'online' ? !!o.u?.online : TCF.f == 'offline' ? !!o.u && !o.u.online : ['paused', 'banned'].includes(TCF.f) ? o.u?.acct_status == TCF.f : true;
  ALLT.forEach(o => { o.L = o.u ? locOf(o.u) : { g: '', c: '' } });
  // Top-up ng technician (aprubado lang = pumasok talaga sa wallet), sa piniling panahon
  if (!TCTP && !TCTPL) { TCTPL = 1; fetchAll('topups').then(x => { TCTP = x }).catch(() => { TCTP = [] }).finally(() => { TCTPL = 0; if (VIEW == 'admin' && TAB == 'tt') admTc() }) }
  const TPP = [['lahat', 'Kahit kailan'], ['araw', 'Ngayong araw'], ['7', 'Huling 7 araw'], ['buwan', 'Ngayong buwan'], ['30', 'Huling 30 araw']], d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const tps = TCF.p == 'araw' ? +d0 : TCF.p == '7' ? Date.now() - 7 * 864e5 : TCF.p == '30' ? Date.now() - 30 * 864e5 : TCF.p == 'buwan' ? +new Date(d0.getFullYear(), d0.getMonth(), 1) : 0, tpl = TPP.find(x => x[0] == TCF.p)?.[1] || TPP[0][1];
  ALLT.forEach(o => { o.tp = 0; o.tn = 0; o.tl = 0 });
  (TCTP || []).forEach(x => { if (x.status != 'aprubado') return; const t = new Date(x.created_at).getTime(); if (t < tps) return; const o = ALLT.find(a => a.u?.id == x.tech_id); if (!o) return; o.tp += +x.amt || 0; o.tn++; o.tl = Math.max(o.tl, t) });
  const tok = o => !TCF.t || (!!o.u && (TCF.t == 'may' ? o.tn > 0 : !o.tn));
  const IGO = { L: 0, V: 1, M: 2, '': 3 }, gk = o => o.L.g || '-', ing = o => !TCF.g || gk(o) == TCF.g, inc = o => !TCF.c || (o.L.c || '-') == TCF.c;
  const CITS = Object.entries(ALLT.filter(ing).reduce((m, o) => { const k = o.L.c || '-'; m[k] = (m[k] || 0) + 1; return m }, {})).sort((a, b) => (a[0] == '-') - (b[0] == '-') || a[0].localeCompare(b[0])); if (TCF.c && !CITS.some(x => x[0] == TCF.c)) TCF.c = '';
  // Serbisyo (category) ng technician
  const tsv = o => o.u?.services || [], SVN = {}; ALLT.forEach(o => tsv(o).forEach(k => { SVN[k] = (SVN[k] || 0) + 1 }));
  const SVO = [...new Set([...SERVICES.slice(1), ...Object.values(PROV).map(x => x.s), ...Object.keys(SVN).sort()])].filter(k => SVN[k] || k == TCF.v), svok = o => !TCF.v || tsv(o).includes(TCF.v);
  const L = ALLT.filter(o => fok(o) && tok(o) && svok(o) && ing(o) && inc(o) && qhit(TCF.q, [o.n, o.u?.email, o.u?.phone, o.u?.addr, o.u?.company_name, o.L.c, IGN[o.L.g], ...(o.u?.services || []).map(svl)], [o.u?.phone])), tq = TCF.q.trim() || TCF.f != 'lahat' || TCF.t || TCF.v || TCF.g || TCF.c;
  const tfd = [TCF.q.trim() && `"${esc(TCF.q.trim())}"`, TCF.f != 'lahat' && TF.find(x => x[0] == TCF.f)?.[1], TCF.t && (TCF.t == 'may' ? 'May top up' : 'Walang top up') + ' (' + tpl.toLowerCase() + ')', TCF.v && esc(svl(TCF.v)), TCF.g && (TCF.g == '-' ? 'Hindi alam ang lugar' : IGN[TCF.g]), TCF.c && (TCF.c == '-' ? 'Walang city' : esc(TCF.c))].filter(Boolean).join(' + ');
  if (TCF.s == 'topup') L.sort((a, b) => b.tp - a.tp || b.tl - a.tl || String(a.n).localeCompare(b.n));
  if (TCF.s == 'lugar') L.sort((a, b) => IGO[a.L.g] - IGO[b.L.g] || (!a.L.c) - (!b.L.c) || String(a.L.c).localeCompare(b.L.c) || pri(a) - pri(b) || String(a.n).localeCompare(b.n));
  const gcount = {}; L.forEach(o => { const k = gk(o) + '|' + o.L.c; gcount[k] = (gcount[k] || 0) + 1 });
  const grpRow = (o, i) => { if (TCF.s != 'lugar') return ''; const k = gk(o) + '|' + o.L.c, pk = i ? gk(L[i - 1]) + '|' + L[i - 1].L.c : ''; return k == pk ? '' : `<tr class='tgrp'><td colspan='11'>${IGN[o.L.g]} · ${esc(o.L.c || 'Walang city sa address')} <small class='mute'>(${gcount[k]})</small></td></tr>` };
  const months = [...new Set([mkey(Date.now()), ...TX.filter(x => x.st == 'Natapos').map(x => mkey(doneAt(x)))])].sort().reverse(); if (!months.includes(VM)) VM = months[0];
  A.innerHTML = `<div class='panel au wide'><h2>Mga technician</h2><div id='tcmsg'></div><div id='acbox' class='jb' hidden></div><label class='prow' style='max-width:420px'><span>Commission voucher para sa</span><select id='vm'>${months.map(k => `<option value='${k}' ${k == VM ? 'selected' : ''}>${mname(k)}</option>`).join('')}</select></label><p class='err' id='ve' role='alert'></p>${pend ? `<p class='note'><b>${pend}</b> technician ang naghihintay ng pag-apruba ng dokumento. Pindutin ang <b>Suriin</b>.</p>` : ''}<div class='irow'><input id='tcq' type='search' placeholder='Hanapin: pangalan, email, cellphone, address, company, serbisyo' value='${esc(TCF.q)}' aria-label='Hanapin ang technician'></div><div class='irow'><select id='tcv' aria-label='Serbisyo ng technician'><option value=''>Lahat ng serbisyo (${ALLT.filter(o => o.u).length})</option>${SVO.map(k => `<option value='${esc(k)}' ${TCF.v == k ? 'selected' : ''}>${esc(svl(k))} (${SVN[k] || 0})</option>`).join('')}</select></div><div class='chips'>${TF.map(([k, l]) => `<button class='chip' aria-pressed='${TCF.f == k}' data-tf='${k}'>${l}${k == 'suriin' && pend ? ` (${pend})` : ''}</button>`).join('')}</div><div class='chips' role='group' aria-label='Top-up' id='tctp'>${[['', 'Lahat ng tech'], ['may', 'May top up'], ['wala', 'Walang top up']].map(([k, l]) => `<button class='chip' aria-pressed='${TCF.t == k}' data-tt='${k}'>${l}${k && TCTP ? ` (${ALLT.filter(o => o.u && (k == 'may' ? o.tn > 0 : !o.tn)).length})` : ''}</button>`).join('')}<select id='tcp' aria-label='Panahon ng top-up' style='width:auto'>${TPP.map(([k, l]) => `<option value='${k}' ${TCF.p == k ? 'selected' : ''}>Top-up: ${l}</option>`).join('')}</select></div>${!TCTP ? `<p class='mute' style='margin:0 0 4px;font-size:13px'>Kinukuha pa ang mga top-up…</p>` : TCF.t == 'may' ? `<p class='note' role='status' id='tcsum'><b>${L.length}</b> technician ang nakapag top up (${tpl.toLowerCase()}) · kabuuang <b>${fmt(L.reduce((n, o) => n + o.tp, 0))}</b> sa ${L.reduce((n, o) => n + o.tn, 0)} top-up</p>` : ''}<div class='chips' role='group' aria-label='Lugar'>${[['', 'Lahat ng lugar'], ['L', 'Luzon'], ['V', 'Visayas'], ['M', 'Mindanao'], ['-', 'Hindi alam']].map(([k, l]) => { const n = k ? ALLT.filter(o => gk(o) == k).length : ALLT.length; return k == '-' && !n ? '' : `<button class='chip' aria-pressed='${TCF.g == k}' data-tg='${k}'>${l} (${n})</button>` }).join('')}</div><div class='irow'><select id='tcc' aria-label='City'><option value=''>Lahat ng city${TCF.g ? ' sa ' + IGN[TCF.g == '-' ? '' : TCF.g] : ''}</option>${CITS.map(([c, n]) => `<option value='${esc(c)}' ${TCF.c == c ? 'selected' : ''}>${c == '-' ? 'Walang city sa address' : esc(c)} (${n})</option>`).join('')}</select><select id='tcs' aria-label='Ayusin ayon sa'><option value='lugar' ${TCF.s == 'lugar' ? 'selected' : ''}>Ayon sa lugar (Luzon, Visayas, Mindanao, city)</option><option value='kita' ${TCF.s == 'kita' ? 'selected' : ''}>Ayon sa kita</option><option value='topup' ${TCF.s == 'topup' ? 'selected' : ''}>Ayon sa top-up (pinakamalaki)</option></select></div>${tq && !L.length ? `<p class='note' role='status'>Walang lumalabas dahil sa filter: <b>${tfd}</b>. Hindi nawala ang mga account, <b>${ALLT.length}</b> technician pa rin lahat. <button class='chip' data-tall>Ipakita lahat</button></p>` : tq ? `<p class='mute' style='margin:4px 0;font-size:13px' role='status'>${L.length} sa ${ALLT.length} technician ang tugma · naka-filter: ${tfd} <button class='chip' data-tall>Ipakita lahat</button></p>` : ''}<div class='tw'><table><thead><tr><th>Pangalan</th><th>Lokasyon</th><th>Dokumento</th><th>Cellphone</th><th>Natapos</th><th>Kinansela</th><th>Kabuuang bayad</th><th>Kita ng technician (${TPCT})</th><th>Fee ng CoolFix</th><th>Top-up (${esc(tpl.toLowerCase())})</th><th>Status</th></tr></thead><tbody>${L.map((o, i) => `${grpRow(o, i)}<tr><td>${esc(o.n)}${tsv(o).length ? `<small class='mute tsvc' style='display:block;white-space:normal;max-width:260px'>🛠 ${tsv(o).map(k => k == TCF.v ? `<b>${esc(svl(k))}</b>` : esc(svl(k))).join(', ')}</small>` : ''}${o.u?.company_name ? `<small class='mute' style='display:block'>🏢 ${esc(o.u.company_name)}${o.u.company_id ? (o.u.company_ok ? '' : ' (hinihintay ang company)') : ' (hindi naka-register)'}</small>` : ''}${o.u && o.u.socials && Object.keys(SOC).some(k => o.u.socials[k]) ? `<span class='socm'>${Object.keys(SOC).filter(k => o.u.socials[k]).map(k => `<a href='${esc(o.u.socials[k])}' target='_blank' rel='noopener' title='${SOC[k].n}: ${esc(socShow(k, o.u.socials[k]))}' aria-label='${SOC[k].n} ni ${esc(o.n)}' style='background:${SOC[k].c}'>${socIcon(k, 14)}</a>`).join('')}</span>` : ''}${o.u ? `<br><button class='chip' data-vc='${esc(o.u.id)}' style='margin-top:4px'>Voucher PDF</button> <button class='chip' data-pw='${esc(o.u.id)}' style='margin-top:4px'>Password</button>` : ''}${o.u ? `<div style='margin-top:6px'>${apill(o.u.acct_status)}${o.u.acct_note ? `<small class='mute' style='display:block'>${uTxt(o.u.acct_note)}</small>` : ''}<div class='acb'>${(o.u.acct_status || 'active') == 'active' ? `<button class='chip' data-as='${esc(o.u.id)}:paused'>Pause</button><button class='chip' data-as='${esc(o.u.id)}:banned'>Ban</button>` : `<button class='chip' data-as='${esc(o.u.id)}:active'>Reactivate</button>${o.u.acct_status == 'paused' ? `<button class='chip' data-as='${esc(o.u.id)}:banned'>Ban</button>` : ''}`}<button class='chip dgr' data-del='${esc(o.u.id)}'>Delete</button></div></div>` : ''}</td><td style='white-space:normal;min-width:120px'>${o.L.c ? esc(o.L.c) : '—'}<small class='mute' style='display:block'>${IGN[o.L.g]}</small></td><td>${o.u ? `${dpill(o.u.doc_status)}<br><small class='mute'>${ctName(o.u.cert_type)}</small><br><button class='chip' data-rv='${esc(o.u.id)}' style='margin-top:4px'>Suriin</button>` : '—'}</td><td>${esc(o.u?.phone || '')}</td><td>${o.j}</td><td>${o.c}</td><td>${fmt(o.g)}</td><td>${fmt(o.g - (o.cm || 0))}</td><td>${fmt(o.cm || 0)}</td><td data-tpc>${!o.u ? '—' : !TCTP ? '…' : o.tn ? `<b>${fmt(o.tp)}</b><small class='mute' style='display:block'>${o.tn} top-up · huli ${new Date(o.tl).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}</small>` : `<span class='mute'>Wala</span>`}</td><td><span class='pill ${o.u && o.u.online ? 'ok' : ''}'>${o.u ? (o.u.online ? 'Online' : 'Offline') : '—'}</span></td></tr>`).join('') || `<tr><td colspan='11' class='mute'>${ALLT.length ? 'Walang tugma.' : 'Wala pang technician.'}</td></tr>`}</tbody></table></div></div>`;
  $('tcq').oninput = e => { TCF.q = e.target.value; admTc(); const i = $('tcq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length) };
  A.querySelectorAll('[data-tf]').forEach(b => b.onclick = () => { TCF.f = b.dataset.tf; admTc() });
  A.querySelectorAll('[data-tall]').forEach(b => b.onclick = () => { Object.assign(TCF, { q: '', f: 'lahat', g: '', c: '', t: '', v: '' }); admTc() });
  A.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => { TCF.g = b.dataset.tg; TCF.c = ''; admTc() });
  A.querySelectorAll('[data-tt]').forEach(b => b.onclick = () => { TCF.t = b.dataset.tt; admTc() }); $('tcp').onchange = e => { TCF.p = e.target.value; admTc() };
  $('tcc').onchange = e => { TCF.c = e.target.value; admTc() }; $('tcv').onchange = e => { TCF.v = e.target.value; admTc() }; $('tcs').onchange = e => { TCF.s = e.target.value; admTc() };
  A.querySelectorAll('[data-rv]').forEach(b => b.onclick = () => admDoc(b.dataset.rv));
  A.querySelectorAll('[data-pw]').forEach(b => b.onclick = async () => { await admDoc(b.dataset.pw); const c = $('pwc'); if (c) { c.scrollIntoView({ block: 'start' }); $('pwn').focus({ preventScroll: true }) } });
  $('vm').onchange = e => { VM = e.target.value };
  A.querySelectorAll('[data-as]').forEach(b => b.onclick = () => { const [id, st] = b.dataset.as.split(':'); acctAct(id, st) });
  A.querySelectorAll('[data-del]').forEach(b => b.onclick = () => delTech2(b.dataset.del));
  A.querySelectorAll('[data-vc]').forEach(b => b.onclick = async () => { const u = PROFILES.find(p => p.id == b.dataset.vc), o = byMonth(TX.filter(x => x.tech_id == u.id)).find(m => m.k == VM); b.disabled = true; const e = await voucher(u, VM, o ? o.jobs : []); b.disabled = false; $('ve').textContent = e });
}
let VM = '';
// ---------- Admin: Wallet at top-up ----------
let WALS = [], WMAN = [];
async function loadTopups() {
  const [t, w, m] = await Promise.all([sb.from("topups").select("*").order("created_at", { ascending: false }).limit(200), sb.from("wallets").select("*"), sb.from("wallet_tx").select("*").in("kind", ["bonus", "adjust", "reset"]).order("created_at", { ascending: false }).limit(15)]);
  TOPS = t.data || []; WALS = w.data || []; WMAN = m.data || [];
}
function admWl() {
  VIEW = "admin"; const nm = id => (PROFILES.find(p => p.id == id) || {}).name || 'Technician', bal = id => (WALS.find(w => w.tech_id == id) || {}).balance || 0;
  const pend = TOPS.filter(x => x.status == 'sinusuri'), done = TOPS.filter(x => ['aprubado', 'tinanggihan'].includes(x.status)).slice(0, 20), T = PROFILES.filter(u => u.role == 'technician').sort((a, b) => bal(a.id) - bal(b.id));
  const mth = m => TMTH[m] || m, E = x => esc(String(x ?? ''));
  // Reset na pwede pang i-undo: pinakahuling reset ng technician na hindi pa na-undo (WMAN = 15 pinakabagong manwal na galaw).
  const undone = new Set(WMAN.filter(x => x.undo_of).map(x => String(x.undo_of))), canUndo = x => x.kind == 'reset' && !x.undo_of && !undone.has(String(x.id)) && !WMAN.some(y => y.tech_id == x.tech_id && y.kind == 'reset' && !y.undo_of && y.id > x.id);
  A.innerHTML = `<div class='dash'><div class='dh'><div><h2>Wallet ng mga technician</h2><p class='mute'>Prepaid credits para sa commission ng cash na job. Suriin ang top-up bago aprubahan: tingnan kung pumasok talaga ang pera sa GCash/Maya ng CoolFix.</p></div></div>
  ${topSwCard()}
  ${remSwCard()}
  <section class='card wact ${WREQ ? 'on' : ''}'><div><h3>Minimum na wallet (${fmt(WMIN)})</h3><p class='mute' style='margin:4px 0 0'>${WREQ ? `<span class='pill ok'>ACTIVE</span> Kailangan may ${fmt(WMIN)} pataas ang wallet bago makapag-online at tumanggap ng job.` : `<span class='pill no'>NAKA-OFF</span> Lahat ng technician ay pwedeng mag-online kahit kulang ang wallet. Mano-mano ang pag-load ng wallet.`}</p>${WREQ ? '' : `<p class='mute' style='margin:4px 0 0;font-size:12px'>Kapag in-activate, maa-offline agad ang technician na kulang sa ${fmt(WMIN)} ang wallet.</p>`}<p class='err' id='wae' role='alert'></p></div><button class='btn ${WREQ ? 'alt' : ''}' id='wact' aria-pressed='${WREQ}'>${WREQ ? 'I-off' : 'I-activate'}</button></section>
  <section class='card' id='adjf'><div class='ch'><h3>Magdagdag ng pera sa wallet ng technician</h3></div><p class='mute' style='margin:0 0 8px;font-size:13px'>Para sa cash na ibinigay sa iyo nang personal, bonus, o pagtatama. Makikita ito ng technician sa "Mga galaw ng wallet" at naka-record kung sinong admin ang naglagay.</p>
   <label>Hanapin ang technician (pangalan o cellphone)<input id='ajq' placeholder='hal. Juan o 0917…' autocomplete='off'></label><div id='ajl'></div>
   <p id='ajw' class='note' hidden></p>
   <label>Halaga (₱)<input type='number' id='aja' inputmode='numeric' min='1' max='100000' step='1' placeholder='hal. 500'></label><label class='ck'><input type='checkbox' id='ajm'> Magbawas sa halip na magdagdag</label>
   <label>Note (opsyonal, makikita ng technician)<input id='ajn' maxlength='200' placeholder='hal. Cash na binayad sa opisina'></label><p class='err' id='aje' role='alert'></p><button class='btn' id='ajs' disabled>Pumili muna ng technician</button>
   ${WMAN.length ? `<h3 style='margin:16px 0 4px;font-size:15px'>Mga huling manwal na dagdag/bawas/reset</h3>${WMAN.map(x => `<div class='li'><div><b>${E(nm(x.tech_id))}</b>${x.kind == 'reset' ? ` <span class='pill ${x.undo_of ? 'ok' : 'wt'}'>${x.undo_of ? 'Undo ng reset' : 'Reset'}</span>` : ''}<small>${E(x.note)} · ${dstr(x.created_at)} ${tlabel(x.created_at)}${x.by_id ? ' · ni ' + E(nm(x.by_id) == 'Technician' ? 'admin' : nm(x.by_id)) : ''}</small></div><div class='km'><span class='${x.amt < 0 ? 'neg' : 'pos'}'>${x.amt < 0 ? '−' : '+'}${fmt(Math.abs(x.amt))}</span><small>${fmt(x.balance_after)}</small>${canUndo(x) ? `<small><button class='chip' data-wru='${x.id}'>↩ I-undo</button></small>` : ''}</div></div>`).join('')}` : ''}
  </section>
  <section class='card'><div class='ch'><h3>Mga top-up na naghihintay</h3><span class='mute'>${pend.length}</span></div>
  ${pend.length ? pend.map(x => `<div class='tpr'><div class='dv' data-tp='${x.id}'><span class='mute'>Naglo-load…</span></div><div><b>${E(nm(x.tech_id))}</b><p style='margin:2px 0'><b>${fmt(x.amt)}</b> · ${mth(x.method)} · Ref <b>${E(x.ref)}</b></p><small class='mute'>${dstr(x.created_at)} · ${tlabel(x.created_at)} · Balance ngayon: ${fmt(bal(x.tech_id))}</small>
   <input data-tn='${x.id}' placeholder='Dahilan kung tatanggihan (hal. walang pumasok na pera)'><p class='err' data-te='${x.id}' role='alert'></p><div class='row2'><button class='btn' data-tok='${x.id}'>Aprubahan · +${fmt(x.amt)}</button><button class='btn alt' data-tno='${x.id}'>Tanggihan</button></div></div></div>`).join('') : `<p class='mute'>Walang naghihintay na top-up.</p>`}</section>
  <div class='grid2'>
  <section class='card' id='wbal'><div class='ch'><h3>Balance ng bawat technician</h3></div><div id='wrmsg'></div>
   ${T.length ? T.map(u => `<div class='li'><div class='av'>${esc(ini(u.name))}</div><div><b>${E(u.name)}</b><small>${WREQ && bal(u.id) < WMIN ? `<span class='pill no'>Kulang</span>` : `<span class='pill ok'>OK</span>`}</small></div><div class='km'>${fmt(bal(u.id))}<small><button class='chip' data-adj='${E(u.id)}'>+ Pera</button>${bal(u.id) ? ` <button class='chip' data-wrs='${E(u.id)}'>Reset sa ₱0</button>` : ''}</small></div></div><div data-wrb='${E(u.id)}' hidden></div>`).join('') : `<p class='mute'>Wala pang technician.</p>`}
  </section>
  <section class='card'><div class='ch'><h3>Patakaran ng wallet at bayad</h3></div>
   <label class='prow'><span>Minimum na balance</span><span>₱ <input type='number' id='wmin' min='0' step='50' value='${WMIN}'></span></label>
   <label class='prow'><span>Pinakamababang top-up</span><span>₱ <input type='number' id='tmin' min='50' max='50000' step='50' value='${TMIN}'></span></label>
   <label class='prow'><span>Commission ng CoolFix</span><span><input type='number' id='wpct' min='0' max='50' step='1' value='${Math.round(RATE * 100)}'> %</span></label>
   <label class='prow'><span>Warranty ng cleaning (araw)</span><span><input type='number' id='wdc' min='0' max='365' step='1' value='${WCLEAN}'></span></label><label class='prow'><span>Warranty ng repair (araw)</span><span><input type='number' id='wdr' min='0' max='365' step='1' value='${WREPAIR}'></span></label><label class='prow'><span>Warranty ng iba pa, hal. install (araw)</span><span><input type='number' id='wday' min='0' max='365' step='1' value='${WDAYS}'></span></label><label class='prow'><span>PMO permit kapag technician ang kukuha (₱)</span><span><input type='number' id='wpmo' min='0' max='5000' step='1' value='${PMOFEE}'></span></label>
   <label class='ck'><input type='checkbox' id='pmon' ${PMON ? 'checked' : ''}> Online na top-up (Xendit: GCash, Maya, QR Ph, card). Awtomatikong pumapasok ang credits.</label>
   <p class='gh'>Saan magpapadala ng top-up ang technician (mano-mano, may resibo)</p>
   ${['gcash', 'maya'].map(m => `<div class='row2'><label style='flex:1'>${mth(m)} number<input id='n_${m}' inputmode='tel' value='${E(TOPUP[m] && TOPUP[m].number)}' placeholder='09XXXXXXXXX'></label><label style='flex:1'>Account name<input id='a_${m}' value='${E(TOPUP[m] && TOPUP[m].name)}' placeholder='hal. CoolFix'></label></div>`).join('')}
   <p class='mute' id='wse' role='status'></p><button class='btn' id='wss'>I-save</button>
   <p class='mute' style='font-size:12px'>Ang bagong commission % ay para lang sa mga bagong booking.</p>
  </section></div>
  ${remitCard()}${cashbondCard()}${topupLog()}${qrAdmCard()}${done.length ? `<section class='card'><div class='ch'><h3>Mga nasuring top-up</h3></div>${done.map(x => `<div class='li'><div><b>${E(nm(x.tech_id))}</b><small>${fmt(x.amt)} · ${mth(x.method)}${x.paid_with ? ' (' + E(mth(x.paid_with)) + ')' : ''} · ${x.method == 'paymongo' ? 'PayMongo, awtomatiko' : x.method == 'xendit' ? 'Xendit, awtomatiko' : 'Ref ' + E(x.ref)} · ${dtm(x.created_at)}${x.reviewed_at ? ' · nasuri ' + dtm(x.reviewed_at) : ''}${x.note ? ' · ' + E(x.note) : ''}</small></div><div class='km'>${tpill(x.status)}</div></div>`).join('')}</section>` : ''}</div>`;
  bindQrAdm(() => { const y = scrollY; admWl(); scrollTo(0, y) });
  // Litrato ng resibo (pansamantalang link)
  (async () => { for (const el of [...A.querySelectorAll('[data-tp]')]) { const x = TOPS.find(t => t.id == el.dataset.tp); if (!x || !x.proof) { el.innerHTML = `<span class='mute'>Walang screenshot</span>`; continue } const { data } = await sb.storage.from('topup-proofs').createSignedUrl(x.proof, 600); if (!el.isConnected) return; const u = data && data.signedUrl; el.innerHTML = u ? `<a href='${esc(u)}' target='_blank' rel='noopener'><img src='${esc(u)}' alt='Resibo ng top-up ni ${esc(nm(x.tech_id))}'></a>` : `<span class='err'>Hindi mabuksan</span>` } })();
  const review = async (id, ok) => {
    const n = (A.querySelector(`[data-tn='${id}']`) || {}).value || '', e = A.querySelector(`[data-te='${id}']`);
    if (!ok && !n.trim()) { e.textContent = 'Ilagay kung bakit tinanggihan.'; return }
    A.querySelectorAll(`[data-tok='${id}'],[data-tno='${id}']`).forEach(b => b.disabled = true);
    const { error } = await sb.rpc('review_topup', { tid: +id, ok, why: n.trim() });
    if (error) { e.textContent = 'Hindi na-save: ' + error.message; A.querySelectorAll(`[data-tok='${id}'],[data-tno='${id}']`).forEach(b => b.disabled = false); return }
    await loadTopups(); tabsBar(); admWl();
  };
  bindCashbond();
  if ($('rmon')) $('rmon').onclick = async () => { const v = !RMDAY; busy('rmon', true); const er = await saveSetting('remit_daily', v); busy('rmon', false); if (er) return $('rmne').textContent = 'Hindi na-save: ' + er.message; RMDAY = v; admWl(); $('rmsw').scrollIntoView({ block: 'center' }) };
  if ($('tpon')) $('tpon').onclick = async () => { const v = !TOPON; busy('tpon', true); const er = await saveSetting('topup_on', v); busy('tpon', false); if (er) return $('tpne').textContent = 'Hindi na-save: ' + er.message; TOPON = v; admWl(); $('tpsw').scrollIntoView({ block: 'center' }) };
  A.querySelectorAll('[data-tok]').forEach(b => b.onclick = () => review(b.dataset.tok, true));
  A.querySelectorAll('[data-tno]').forEach(b => b.onclick = () => review(b.dataset.tno, false));
  let AJ = null;
  const pick = id => {
    AJ = id; const u = PROFILES.find(p => p.id == id) || {}, w = $('ajw'); $('ajl').innerHTML = ''; $('ajq').value = u.name || '';
    w.hidden = false; w.innerHTML = `Napili: <b>${E(u.name || 'Technician')}</b>${u.phone ? ' · ' + E(u.phone) : ''} · Balance ngayon: <b>${fmt(bal(id))}</b>`;
    $('aje').textContent = ''; lbl();
  };
  const lbl = () => { const a = Math.round(Number($('aja').value)), m = $('ajm').checked, b = $('ajs'); b.disabled = !AJ; b.textContent = !AJ ? 'Pumili muna ng technician' : a > 0 ? `${m ? 'Ibawas' : 'Idagdag'} ang ${fmt(a)} ${m ? 'mula sa' : 'sa'} wallet ni ${first(nm(AJ))}` : 'I-save' };
  $('ajq').oninput = () => {
    const q = $('ajq').value.trim().toLowerCase(), d = q.replace(/\D/g, ''); AJ = null; $('ajw').hidden = true; lbl();
    const L = q ? T.filter(u => (u.name || '').toLowerCase().includes(q) || (d.length >= 3 && (u.phone || '').replace(/\D/g, '').includes(d))).slice(0, 8) : [];
    $('ajl').innerHTML = q ? (L.length ? L.map(u => `<div class='li'><div class='av'>${esc(ini(u.name))}</div><div><b>${E(u.name)}</b><small>${E(u.phone || '')}</small></div><div class='km'>${fmt(bal(u.id))}<small><button class='chip' data-ajp='${E(u.id)}'>Piliin</button></small></div></div>`).join('') : `<p class='mute'>Walang technician na tugma.</p>`) : '';
    $('ajl').querySelectorAll('[data-ajp]').forEach(b => b.onclick = () => pick(b.dataset.ajp));
  };
  $('aja').oninput = lbl; $('ajm').onchange = lbl;
  A.querySelectorAll('[data-adj]').forEach(b => b.onclick = () => { pick(b.dataset.adj); $('adjf').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('aja').focus() });
  $('ajs').onclick = async () => {
    const v = Math.round(Number($('aja').value)), m = $('ajm').checked, n = $('ajn').value.trim() || (m ? 'Bawas mula sa CoolFix admin' : 'Dagdag mula sa CoolFix admin');
    if (!AJ) return $('aje').textContent = 'Pumili muna ng technician.';
    if (!(v > 0 && v <= 100000)) return $('aje').textContent = 'Ilagay ang halaga (₱1 hanggang ₱100,000).';
    const a = m ? -v : v;
    if (!confirm(`${m ? 'Ibawas' : 'Idagdag'} ang ${fmt(v)} ${m ? 'mula sa' : 'sa'} wallet ni ${nm(AJ)}?`)) return;
    busy('ajs', true); const { error } = await sb.rpc('wallet_adjust', { t: AJ, a, why: n }); busy('ajs', false);
    if (error) return $('aje').textContent = 'Hindi na-save: ' + error.message;
    const who = nm(AJ); await loadTopups(); admWl(); $('adjf').insertAdjacentHTML('afterbegin', `<p class='note'>Na-save: ${m ? '−' : '+'}${fmt(v)} kay ${E(who)}. Bagong balance: ${fmt(bal(AJ))}.</p>`);
  };
  // Reset ng wallet ng isang technician sa ₱0 (may kumpirmasyon, naka-log, at may Undo).
  A.querySelectorAll('[data-wrs]').forEach(b => b.onclick = () => {
    const id = b.dataset.wrs, box = A.querySelector(`[data-wrb='${id}']`), v = bal(id); if (!box) return;
    A.querySelectorAll('[data-wrb]').forEach(x => { if (x != box) { x.hidden = true; x.innerHTML = '' } });
    box.hidden = false;
    box.innerHTML = `<p class='note'><b>I-reset sa ₱0 ang wallet ni ${E(nm(id))}?</b> Ang balance ngayon ay <b>${fmt(v)}</b>. ${v > 0 ? `Mababawas ang ${fmt(v)}` : `Madadagdagan ng ${fmt(-v)}`} para maging ₱0. Makikita ito ng technician sa "Mga galaw ng wallet" at naka-record kung sinong admin ang nag-reset.${WREQ ? ` Dahil naka-ACTIVE ang minimum na wallet, maa-offline siya hanggang mag-top up.` : ''} Pwede itong i-undo.</p><label>Dahilan (opsyonal, makikita ng technician)<input data-wrn maxlength='150' placeholder='hal. Pagtatama ng balance'></label><label>I-type ang <b>RESET</b> para ituloy<input data-wrc autocomplete='off'></label><div class='row2'><button class='btn danger' data-wrok>I-reset sa ₱0</button><button class='btn alt' data-wrx>Huwag</button></div><p class='err' role='alert'></p>`;
    const er = box.querySelector('.err'), ok = box.querySelector('[data-wrok]');
    box.querySelector('[data-wrx]').onclick = () => { box.hidden = true; box.innerHTML = '' };
    box.querySelector('[data-wrc]').oninput = () => er.textContent = ''; box.querySelector('[data-wrc]').focus();
    ok.onclick = async () => {
      if (box.querySelector('[data-wrc]').value.trim().toUpperCase() != 'RESET') return er.textContent = 'I-type ang RESET.';
      ok.disabled = true; const { data, error } = await sb.rpc('admin_wallet_reset', { t: id, why: box.querySelector('[data-wrn]').value.trim() });
      if (error) { ok.disabled = false; return er.textContent = 'Hindi na-reset: ' + error.message }
      const who = nm(id); await loadTopups(); admWl();
      $('wrmsg').innerHTML = `<p class='note wty' role='status'>Na-reset na sa ₱0 ang wallet ni ${E(who)} (dating ${fmt(v)}). <button class='chip' data-wru='${E(data)}'>↩ I-undo</button></p>`;
      bindUndo(); $('wbal').scrollIntoView({ block: 'start' });
    };
  });
  const bindUndo = () => A.querySelectorAll('[data-wru]').forEach(b => b.onclick = async () => {
    b.disabled = true; const { error } = await sb.rpc('admin_wallet_reset_undo', { rid: +b.dataset.wru });
    if (error) { b.disabled = false; const e = $('wrmsg'); if (e) e.innerHTML = `<p class='err' role='alert'>Hindi na-undo: ${E(error.message)}</p>`; return }
    await loadTopups(); admWl(); $('wrmsg').innerHTML = `<p class='note wty' role='status'>Na-undo na ang reset. Naibalik ang pera sa wallet.</p>`; $('wbal').scrollIntoView({ block: 'start' });
  });
  bindUndo();
  $('wact').onclick = async () => {
    const v = !WREQ; busy('wact', true); const er = await saveSetting('wallet_required', v); busy('wact', false);
    if (er) return $('wae').textContent = 'Hindi na-save: ' + (er.message || er);
    WREQ = v; await loadProfiles(); admWl();
  };
  $('wss').onclick = async () => {
    const e = $('wse'), tn = Math.round(Number($('tmin').value)), mn = Math.round(Number($('wmin').value)), pc = Math.round(Number($('wpct').value)), dy = Math.round(Number($('wday').value)), dc = Math.round(Number($('wdc').value)), dr = Math.round(Number($('wdr').value)), pf = Math.round(Number($('wpmo').value));
    if (!(mn >= 0) || !(tn >= 50 && tn <= 50000) || !(pc >= 0 && pc <= 50) || ![dy, dc, dr].every(v => v >= 0 && v <= 365) || !(pf >= 0 && pf <= 5000)) { e.className = 'err'; e.textContent = 'Ayusin ang mga numero (commission 0 hanggang 50%).'; return }
    const ti = { ...TOPUP }; let bad = ''; ['gcash', 'maya'].forEach(m => { const num = normPhone($('n_' + m).value); if ($('n_' + m).value.trim() && num.length != 11) bad = `Mali ang ${mth(m)} number.`; ti[m] = { ...(TOPUP[m] || {}), number: $('n_' + m).value.trim() ? num : '', name: $('a_' + m).value.trim() } });
    if (bad) { e.className = 'err'; e.textContent = bad; return }
    const er = await saveSetting('wallet_min', mn) || await saveSetting('topup_min', tn) || await saveSetting('commission_pct', pc) || await saveSetting('warranty_days', dy) || await saveSetting('warranty_clean_days', dc) || await saveSetting('warranty_repair_days', dr) || await saveSetting('pmo_fee', pf) || await saveSetting('topup_info', ti) || await saveSetting('paymongo_on', $('pmon').checked);
    if (er) { e.className = 'err'; e.textContent = 'Hindi na-save: ' + er.message; return }
    PMON = $('pmon').checked; WMIN = mn; TMIN = tn; setRate(pc); WDAYS = dy; WCLEAN = dc; WREPAIR = dr; PMOFEE = pf; TOPUP = ti; admWl(); const e2 = $('wse'); e2.className = 'mute'; e2.textContent = 'Na-save na.';
  };
}
// Mga requirement: litrato o PDF ng bawat dokumento, gamit ang pansamantalang link (1 oras).
// Para makatipid sa bandwidth ng Supabase: HINDI na awtomatikong dina-download ang lahat ng litrato.
// Pipindutin muna ng admin ang "Tingnan" sa dokumentong gusto niyang makita. Iisang link bawat file
// sa loob ng isang oras, kaya galing na sa cache ng browser kapag binuksan ulit.
const DURL = {};
async function docUrl(p) { const u = DURL[p]; if (u && u.exp > Date.now()) return u.url; const { data } = await sb.storage.from('tech-docs').createSignedUrl(p, 3600); if (!data) return ''; DURL[p] = { url: data.signedUrl, exp: Date.now() + 3300e3 }; return data.signedUrl }
const docTile = (u, k) => { const d = u.docs && u.docs[k]; return `<div class='dc ${d ? '' : 'miss'}'><b>${DOCS[k]}</b><small class='mute'>${d ? esc(d.name || '') + ' · ' + dstr(d.at || Date.now()) : 'Wala pang na-upload'}</small>${d ? `<div class='dv' data-du='${esc(u.id)}' data-dk='${k}'><button class='chip dvb' type='button'>${/^image\//.test(d.type || '') ? 'Tingnan ang litrato' : 'Buksan ang PDF'}</button></div>` : ''}</div>` };
async function showTile(el) {
  const u = PROFILES.find(p => p.id == el.dataset.du), d = u && u.docs && u.docs[el.dataset.dk]; if (!d) return;
  el.innerHTML = `<span class='mute'>Naglo-load…</span>`;
  const url = await docUrl(d.path), k = el.dataset.dk; if (!el.isConnected) return;
  el.innerHTML = url ? `${/^image\//.test(d.type) ? `<a href='${esc(url)}' target='_blank' rel='noopener'><img src='${esc(url)}' alt='${DOCS[k]} ni ${esc(u.name)}'></a>` : `<a class='pdf' href='${esc(url)}' target='_blank' rel='noopener'>PDF</a>`}<a class='chip' href='${esc(url)}' target='_blank' rel='noopener'>Buksan ang buong file</a>` : `<span class='err'>Hindi mabuksan ang file.</span>`;
}
async function fillTiles(view) {
  for (const el of [...A.querySelectorAll('[data-du]')]) {
    const u = PROFILES.find(p => p.id == el.dataset.du), d = u && u.docs && u.docs[el.dataset.dk]; if (!d) continue;
    // Kung nabuksan na ito kanina (may link pa sa cache), ipakita agad: walang bagong download.
    if (DURL[d.path] && DURL[d.path].exp > Date.now()) { showTile(el); continue }
    const b = el.querySelector('.dvb'); if (b) b.onclick = () => showTile(el);
  }
}
let RQF = 'sinusuri';
// Naghihintay na puwedeng aprubahan nang sabay-sabay: technician na kumpleto ang dokumento, at mga certificate/dokumento.
const rqPend = T => [T.filter(u => (u.doc_status || 'kulang') == 'sinusuri' && docKeys(u.cert_type).every(k => u.docs && u.docs[k])), CERTS.filter(c => c.status == 'sinusuri')];
function admRq() {
  VIEW = 'rq';
  const T = PROFILES.filter(u => u.role == 'technician'), st = u => u.doc_status || 'kulang', cnt = s => T.filter(u => st(u) == s).length;
  const F = [['sinusuri', 'Naghihintay'], ['tinanggihan', 'Tinanggihan'], ['kulang', 'Kulang pa'], ['aprubado', 'Aprubado'], ['Lahat', 'Lahat']];
  const L = T.filter(u => RQF == 'Lahat' || st(u) == RQF).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  A.innerHTML = `<div class='dash'><div class='dh'><div><h2>Requirements ng technician</h2><p class='mute'>${REQ ? 'Valid ID (kailangan), at NC II o training certificate kung meron. Suriin bago payagang tumanggap ng booking.' : 'Automatic na naaaprubahan ang technician na Valid ID lang, at ang Brgy Clearance, NBI at COE. Ang NC II at training certificate lang ang naghihintay sa iyo. Gamitin ang Aprubahan lahat para hindi isa-isa.'}</p></div></div>
  ${(() => { const [PP, PC] = rqPend(T); return PP.length + PC.length ? `<section class='card rqall'><div><b>${PP.length + PC.length} ang naghihintay ng pag-apruba</b><small class='mute'>${PP.length} technician at ${PC.length} certificate o dokumento. Kasama ang NC II: kapag inaprubahan, magkakaroon sila ng Certified and Verified badge.</small></div><button class='btn' id='rqall' type='button'>Aprubahan lahat</button><p class='err' id='rqae' role='alert'></p></section>` : '' })()}
  ${(() => { const P = CERTS.filter(c => c.status == 'sinusuri'); return `<section class='card rq' id='crq'><div class='ch'><div><h3>Certificate at dokumento na susuriin ${P.length ? `<span class='pill wt'>${P.length} naghihintay</span>` : ''}</h3><span class='mute'>NC II at training certificate: ang aprubado ay makikita ng customer, at magkakaroon ang technician ng Certified and Verified badge. Brgy Clearance, NBI at COE: pribado, admin lang ang nakakakita.</span></div></div>${P.length ? certAdmH(P, true) : `<p class='mute' style='margin:0'>Walang naghihintay na certificate o dokumento ngayon.</p>`}</section>` })()}
  <div class='chips' role='group' aria-label='Status'>${F.map(([k, l]) => `<button class='chip' aria-pressed='${RQF == k}' data-rf='${k}'>${l} <b>${k == 'Lahat' ? T.length : cnt(k)}</b></button>`).join('')}</div>
  ${L.length ? L.map(u => `<section class='card rq'><div class='ch'><div><h3>${esc(u.name)} ${dpill(st(u))}</h3><span class='mute'>${esc(u.email || '')} · ${esc(u.phone || '')} · ${ctName(u.cert_type)}<br>ID: ${esc(u.id_type || '—')}${u.id_no ? ' · ' + esc(u.id_no) : ''}${u.home_addr ? ` · 📍 ${esc(u.home_addr)}` : ''}</span></div><div class='cact'><button class='chip' data-rv='${esc(u.id)}'>Suriin at aprubahan</button>${st(u) != 'aprubado' ? `<button class='chip del' data-del='${esc(u.id)}'>Burahin</button>` : ''}</div></div><div class='delc' id='del-${esc(u.id)}' hidden></div>${u.doc_note && st(u) == 'tinanggihan' ? `<p class='mute' style='margin:0 0 8px'>Dahilan: ${esc(u.doc_note)}</p>` : ''}<div class='docs'>${docKeys(u.cert_type).map(k => docTile(u, k)).join('')}</div></section>`).join('') : `<section class='card'><p class='mute'>${RQF == 'sinusuri' ? 'Walang naghihintay na requirement ngayon.' : 'Walang technician dito.'}</p></section>`}</div>`;
  A.querySelectorAll('[data-rf]').forEach(b => b.onclick = () => { RQF = b.dataset.rf; admRq() });
  A.querySelectorAll('[data-rv]').forEach(b => b.onclick = () => admDoc(b.dataset.rv));
  A.querySelectorAll('[data-del]').forEach(b => b.onclick = () => delTech(b.dataset.del));
  if ($('rqall')) { let armed = 0; $('rqall').onclick = async () => {
    const [PP, PC] = rqPend(T), b = $('rqall');
    // Unang pindot: magtanong muna. Pangalawang pindot sa loob ng 6 segundo: aprubahan lahat.
    if (!armed) { armed = setTimeout(() => { armed = 0; if (b.isConnected) { b.textContent = 'Aprubahan lahat'; b.classList.remove('warn') } }, 6000); b.textContent = `Sigurado? I-tap ulit para aprubahan ang ${PP.length + PC.length}`; b.classList.add('warn'); return }
    clearTimeout(armed); armed = 0; busy('rqall', true); b.textContent = 'Inaaprubahan…';
    if (PP.length) { const { data, error } = await sb.from('profiles').update({ doc_status: 'aprubado', doc_note: '' }).in('id', PP.map(u => u.id)).select(PUB); if (error) { busy('rqall', false); b.textContent = 'Aprubahan lahat'; $('rqae').textContent = 'Hindi na-save: ' + error.message; return } (data || []).forEach(d => { const i = PROFILES.findIndex(p => p.id == d.id); if (i >= 0) PROFILES[i] = { ...PROFILES[i], doc_note: '', ...d } }) }
    if (PC.length) { const { data, error } = await sb.from('tech_certs').update({ status: 'aprubado', note: '' }).in('id', PC.map(c => c.id)).select('*'); if (error) { busy('rqall', false); b.textContent = 'Aprubahan lahat'; $('rqae').textContent = 'Hindi na-save: ' + error.message; return } (data || []).forEach(d => { const i = CERTS.findIndex(c => c.id == d.id); if (i >= 0) CERTS[i] = d }) }
    RQF = 'aprubado'; adminView();
  } }
  fillTiles('rq');
  bindCertAdm(admRq);
}
// Burahin ang technician na hindi naaprubahan, para makagawa siya ulit ng account (022_admin_delete_tech.sql)
function delTech(id) {
  const u = PROFILES.find(x => x.id == id), box = $('del-' + id); if (!u || !box) return;
  const hasB = TX.some(x => x.tech_id == id);
  box.hidden = false;
  box.innerHTML = hasB ? `<p class='note'>May booking na si ${esc(u.name)}, kaya hindi na ito pwedeng burahin. Tanggihan na lang ang dokumento niya.</p><button class='chip' data-dx>Isara</button>`
    : `<p class='note'><b>Burahin ang account ni ${esc(u.name)}?</b> Mabubura ang login, profile at mga na-upload na dokumento niya (${esc(u.email || '')}). Hindi na ito maibabalik. Pwede siyang mag-sign up ulit gamit ang parehong email.</p><div class='cact'><button class='btn danger' data-dok>Oo, burahin</button><button class='btn alt' data-dx>Huwag</button></div><p class='err' role='alert'></p>`;
  box.querySelector('[data-dx]').onclick = () => { box.hidden = true; box.innerHTML = '' };
  const ok = box.querySelector('[data-dok]'); if (!ok) return;
  ok.onclick = async () => {
    ok.disabled = true; ok.textContent = 'Binubura…'; const er = box.querySelector('.err');
    const st = sb.storage.from('tech-docs'); let ps = [];
    if (st.list) { const { data } = await st.list(id, { limit: 100 }); ps = (data || []).filter(f => f.name).map(f => id + '/' + f.name) }
    ps.push(...Object.values(u.docs || {}).map(d => d && d.path).filter(Boolean)); ps = [...new Set(ps)];
    if (ps.length && st.remove) await st.remove(ps).catch(() => { });
    const { error } = await sb.rpc('admin_delete_tech', { t: id });
    if (error) { ok.disabled = false; ok.textContent = 'Oo, burahin'; er.textContent = 'Hindi nabura: ' + error.message; return }
    PROFILES = PROFILES.filter(x => x.id != id); TECHS = TECHS.filter(x => x.id != id); tabsBar(); admRq();
    A.firstElementChild.insertAdjacentHTML('afterbegin', `<p class='note wty'>Nabura na ang account ni ${esc(u.name)}. Pwede na siyang mag-sign up ulit.</p>`);
  };
}
// Password ng technician (036_admin_tech_password.sql). Hindi ito makikita kahit ng admin dahil naka-hash,
// kaya dalawa ang paraan: maglagay ng pansamantalang password, o magpadala ng reset link sa email niya.
const genPw = () => { const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint32Array(10)); return 'CF-' + [...r].map(n => c[n % c.length]).join('') };
const pwSec = u => `<section class='card pwc' id='pwc'><h3 style='margin:0 0 4px'>Password ng account</h3><p class='mute' style='margin:0 0 8px;font-size:13px'>Hindi makikita ang password ng technician, kahit ng admin, dahil naka-encrypt ito. Kung nakalimutan niya, pumili sa dalawa:</p>
  <b style='font-size:14px'>1. Maglagay ng pansamantalang password</b><div class='irow'><input id='pwn' type='text' autocomplete='off' spellcheck='false' placeholder='8 character pataas' aria-label='Bagong password'><button class='chip' id='pwg' type='button'>Gumawa</button></div>
  <button class='btn' id='pws' type='button'>I-save ang bagong password</button><p class='mute' style='margin:4px 0 0;font-size:12px'>Mala-log out siya sa lahat ng device. Ibigay mo sa kanya ang bagong password, tapos ipapalit niya ito sa Account.</p><div id='pwo' role='status'></div>
  <b style='font-size:14px;display:block;margin-top:14px'>2. Magpadala ng reset link sa email</b><p class='mute' style='margin:2px 0 6px;font-size:13px'>Ipapadala sa <b>${esc(u.email || 'walang email')}</b>. Siya mismo ang gagawa ng bagong password.</p>
  <button class='btn alt' id='pwl' type='button' ${u.email ? '' : 'disabled'}>Ipadala ang reset link</button><div id='pwlo' role='status'></div></section>`;
function bindPw(u) {
  if (!$('pwc')) return;
  $('pwg').onclick = () => { $('pwn').value = genPw(); $('pwo').innerHTML = '' };
  let armed = 0;
  $('pws').onclick = async () => {
    const w = $('pwn').value.trim(), o = $('pwo'), b = $('pws');
    if (w.length < 8) { o.innerHTML = `<p class='err'>Hindi bababa sa 8 character ang password. Pindutin ang Gumawa para sa random na password.</p>`; return }
    // Unang pindot: magtanong muna. Pangalawang pindot sa loob ng 6 segundo: i-save.
    if (!armed) { armed = setTimeout(() => { armed = 0; if (b.isConnected) { b.textContent = 'I-save ang bagong password'; b.classList.remove('warn') } }, 6000); b.textContent = `Sigurado? I-tap ulit para palitan ang password ni ${u.name}`; b.classList.add('warn'); o.innerHTML = ''; return }
    clearTimeout(armed); armed = 0; b.classList.remove('warn'); busy('pws', true); b.textContent = 'Pinapalitan…';
    const { error } = await sb.rpc('admin_set_tech_password', { t: u.id, pw: w });
    busy('pws', false); b.textContent = 'I-save ang bagong password';
    if (error) { o.innerHTML = `<p class='err'>Hindi napalitan: ${esc(error.message)}</p>`; return }
    $('pwn').value = '';
    o.innerHTML = `<p class='note wty'><b>Napalitan na ang password ni ${esc(u.name)}.</b><br>Email: <b>${esc(u.email || '')}</b><br>Bagong password: <code class='pwv'>${esc(w)}</code><br><button class='chip' id='pwc2' type='button'>Kopyahin</button> <small class='mute'>Ibigay ito sa kanya sa text o chat. Hindi na ito makikita ulit pagkaalis mo sa page na ito.</small></p>`;
    $('pwc2').onclick = async () => { try { await navigator.clipboard.writeText(`CoolFix login\nEmail: ${u.email}\nPassword: ${w}\n` + cfT('Palitan agad ang password sa Account.')); $('pwc2').textContent = 'Nakopya na' } catch (e) { $('pwc2').textContent = 'Hindi makopya, i-type na lang' } };
  };
  $('pwl').onclick = async () => {
    const o = $('pwlo'); busy('pwl', true);
    const { error } = await withCaptcha(captchaToken => sb.auth.resetPasswordForEmail(u.email, { captchaToken, redirectTo: redirect() }));
    busy('pwl', false);
    o.innerHTML = error ? `<p class='err'>Hindi naipadala: ${esc(authErr(error))}</p>` : `<p class='note wty'>Naipadala na ang reset link sa <b>${esc(u.email)}</b>. Sabihan siyang tingnan ang inbox at ang Spam folder.</p>`;
  };
}
// #5: tulong sa admin sa pagsuri kung totoo ang pangalan at ID ng technician bago aprubahan.
const RJ = ['Hindi tugma ang pangalan sa ID', 'Hindi tugma ang ID number sa ID', 'Malabo o putol ang litrato ng ID', 'Hindi valid o peke ang ID'];
const idChk = u => `<div class='note idchk'><b>Suriin ang Valid ID</b><br>Pangalan sa account: <b>${esc(u.name || '—')}</b><br>ID: <b>${esc(u.id_type || 'Walang uri')}</b>${u.id_no ? ` · <b>${esc(u.id_no)}</b>` : ''}<br><small>Aprubahan lang kapag pareho ang pangalan sa litrato ng ID at sa account. Kapag peke, Tanggihan, at i-Ban sa Technicians para hindi na siya makagawa ulit ng account gamit ang parehong pangalan, ID o file.</small></div>`;
async function admDoc(id) {
  VIEW = 'doc'; const u = PROFILES.find(p => p.id == id); if (!u) return adminView();
  const ks = docKeys(u.cert_type).filter(k => u.docs && u.docs[k]), miss = docKeys(u.cert_type).filter(k => !(u.docs && u.docs[k])).map(k => DOCS[k]);
  A.innerHTML = `<div class='panel au wide'><button class='chip' id='bk'>← Bumalik</button><h2 style='margin-top:12px'>${esc(u.name)}</h2><p class='mute' style='margin:0'>${esc(u.email || '')} · ${esc(u.phone || '')}<br>${esc((u.services || []).map(svl).join(', '))} · ${esc(u.addr || '—')}${u.home_addr ? `<br>📍 Address: ${esc(u.home_addr)}` : ''}</p>
  <p>Uri ng dokumento: <b>${ctName(u.cert_type)}</b> ${dpill(u.doc_status)}</p>
  ${idChk(u)}
  ${miss.length ? `<p class='note'>Kulang pa: <b>${miss.join(', ')}</b></p>` : ''}<div class='docs'>${docKeys(u.cert_type).map(k => docTile(u, k)).join('')}</div>
  <h3 style='margin:16px 0 4px'>Certificate at iba pang dokumento</h3><p class='mute' style='margin:0 0 6px;font-size:13px'>Ang aprubadong NC II at training certificate lang ang nakikita ng customer. Pribado ang Brgy Clearance, NBI at COE.</p>${certAdmH(CERTS.filter(c => c.tech_id == u.id), false)}
  ${u.doc_note ? `<p class='mute'>Huling dahilan ng pagtanggi: ${esc(u.doc_note)}</p>` : ''}
  <label>Dahilan kung tatanggihan (makikita ito ng technician)<input id='dn' placeholder='hal. Malabo ang litrato ng NC II'></label><div class='chips'>${RJ.map((r, i) => `<button type='button' class='chip' data-rj='${i}'>${esc(r)}</button>`).join('')}</div><p class='err' id='dre' role='alert'></p>
  <div class='row2'><button class='btn' id='dok' ${miss.length ? 'disabled title="Kulang pa ang requirements"' : ''}>Aprubahan</button><button class='btn alt' id='dno'>Tanggihan</button></div>
  ${pwSec(u)}</div>`;
  $('bk').onclick = () => adminView();
  bindPw(u);
  const set = async st => {
    const n = $('dn').value.trim(); if (st == 'tinanggihan' && !n) { $('dre').textContent = 'Ilagay kung bakit tinanggihan, para alam ng technician ang aayusin.'; return }
    busy('dok', true); busy('dno', true);
    const { data, error } = await sb.from('profiles').update({ doc_status: st, doc_note: st == 'tinanggihan' ? n : '' }).eq('id', id).select(PUB).single();
    if (error) { busy('dok', false); busy('dno', false); $('dre').textContent = 'Hindi na-save: ' + error.message; return }
    const i = PROFILES.findIndex(p => p.id == id); if (i >= 0) PROFILES[i] = { ...PROFILES[i], doc_note: st == 'tinanggihan' ? n : '', ...data }; adminView();
  };
  $('dok').onclick = () => set('aprubado'); $('dno').onclick = () => set('tinanggihan');
  A.querySelectorAll('[data-rj]').forEach(b => b.onclick = () => { $('dn').value = RJ[b.dataset.rj]; $('dre').textContent = '' });
  fillTiles('doc');
  bindCertAdm(() => admDoc(id));
}
// Listahan ng presyo na ine-edit: Metro Manila ('catalog') o Probinsya ('catalog_prov').
const svBase = () => SVR == 'prov' ? (CATP || CATM || CAT) : (CATM || CAT), svKey = () => SVR == 'prov' ? 'catalog_prov' : 'catalog';
function svSet(v) { if (SVR == 'prov') CATP = v; else CATM = v; CAT = CATM || v }
function admSv() {
  if (!ED) ED = { c: cl(svBase()), o: cl(OC) };
  EC = Math.max(0, Math.min(EC, ED.c.length - 1)); const c = ED.c[EC], E = x => esc(String(x ?? ''));
  const num = (d, v) => `<input type="number" min="0" inputmode="numeric" data-${d} value="${v == null ? '' : v}">`;
  A.innerHTML = `<div class='panel au wide'><h2>Mga serbisyo at presyo</h2><p class='mute' style='margin:0'>I-edit ang presyo at serbisyo, o magdagdag ng bago. Pindutin ang I-save sa ibaba para lumabas ito sa customer.</p>
 <div class='chips rgsw' role='group' aria-label='Listahan ng presyo' style='margin-top:10px'>${[['mm', 'Metro Manila'], ['prov', 'Probinsya']].map(([k, l]) => `<button class='chip' aria-pressed='${SVR == k}' data-svr='${k}'>📍 ${l}</button>`).join('')}</div><p class='mute' style='margin:4px 0 0;font-size:13px'>Ine-edit: <b>${RGN[SVR]}</b>. ${SVR == 'prov' ? 'Makikita ito ng customer na nasa labas ng Metro Manila (ayon sa pin o address nila).' : 'Makikita ito ng customer na nasa Metro Manila.'} Magkahiwalay ang serbisyo, presyo at on/off ng dalawang listahan.${SVR == 'prov' && !CATP ? ' <b>Kopya pa ito ng Metro Manila</b>: i-save para magkaroon ng sariling listahan ang Probinsya.' : ''}</p>${SVR == 'prov' ? `<button class='chip' id='svcp' type='button' style='margin-top:6px'>Kopyahin lahat mula sa Metro Manila</button>` : ''}
 <h3 style='margin:16px 0 2px'>Bukas na serbisyo sa customer</h3><p class='mute' style='margin:0;font-size:13px'>I-tap para i-on o i-off. <b>ON</b>: makikita at mabu-book ng customer. <b>OFF</b>: "Soon to open" (lalabas pero hindi mapipili). Nase-save agad.</p>
 <div class='svtg'>${ED.c.map((x, i) => `<button type='button' class='olbar svt${x.off ? '' : ' on'}' role='switch' aria-checked='${!x.off}' data-svt='${i}'><span class='nt'><b>${E(x.t || 'Walang pangalan')}</b><small>${x.off ? 'OFF · Soon to open' : 'ON · bukas sa customer'}</small></span><span class='sw' aria-hidden='true'><i></i></span></button>`).join('')}</div><p class='mute' id='svte' role='status' style='font-size:13px;margin:4px 0 0'></p>
 <h3 style='margin:22px 0 0'>I-edit ang presyo</h3>
 <div class='chips' style='margin-top:12px'>${ED.c.map((x, i) => `<button class='chip' aria-pressed='${i == EC}' data-ec='${i}'>${E(x.t || 'Walang pangalan')}</button>`).join('')}<button class='chip' id='acat'>+ Bagong kategorya</button></div>
 <label>Pangalan ng kategorya<input data-f='t' value='${E(c.t)}'></label>
 <label>Maikling paglalarawan<input data-f='d' value='${E(c.d)}'></label>
 <label>Paalala sa customer<input data-f='n' value='${E(c.n)}'></label>
 <label>Technician na pwedeng kumuha<select data-f='m'>${[...SERVICES.slice(1), ...Object.values(PROV).map(x => x.s)].map(s => `<option value='${s}' ${(c.m || c.k) == s ? 'selected' : ''}>${svl(s)}</option>`).join('')}</select></label>
 ${c.g.map((g, gi) => `<div class='ged'><div class='grow'><input data-gn='${gi}' value='${E(g[0])}' aria-label='Pangalan ng group'><button class='chip' data-dg='${gi}'>Alisin ang group</button></div><div class='irow mute' style='margin:8px 0 0;font-size:12px'><span style='flex:3 1 160px'>Serbisyo</span><span style='flex:1 1 90px'>Presyo (₱)</span><span style='width:44px'></span></div>${g[1].map((x, xi) => `<div class='irow'><input data-i='${gi}:${xi}:0' value='${E(x[0])}' aria-label='Serbisyo'>${num(`i='${gi}:${xi}:1'`, x[1])}<button class='chip' data-dx='${gi}:${xi}' aria-label='Alisin ang serbisyo'>✕</button></div>`).join('')}<button class='chip' data-ax='${gi}'>+ Dagdag na serbisyo</button></div>`).join('')}
 <button class='btn alt' id='ag'>+ Dagdag na group</button><button class='btn alt' id='dcat'>Alisin ang kategoryang ito</button>
 <h3 style='margin:22px 0 0'>Iba pang singil</h3><p class='mute' style='margin:0;font-size:13px'>Ang may tsek sa Awtomatiko ay laging kasama sa tinatayang bayad. Ang iba ay pipiliin ng customer.</p>
 ${ED.o.map((o, i) => `<div class='irow'><input data-o='${i}:n' value='${E(o.n)}' aria-label='Pangalan ng singil'><select data-o='${i}:k' aria-label='Uri'><option value='fixed' ${o.k == 'fixed' ? 'selected' : ''}>Fixed (₱)</option><option value='pct' ${o.k == 'pct' ? 'selected' : ''}>Porsyento (%)</option><option value='custom' ${o.k == 'custom' ? 'selected' : ''}>Custom quotation</option></select>${num(`o='${i}:p'`, o.p)}<label class='ck' style='border:0;padding:0'><input type='checkbox' data-o='${i}:a' ${o.a ? 'checked' : ''}> Awtomatiko</label><button class='chip' data-do='${i}' aria-label='Alisin ang singil'>✕</button></div>`).join('')}
 <button class='chip' id='ao'>+ Dagdag na singil</button><p class='mute' style='font-size:12px;margin:6px 0 0'>Para sa Porsyento, ilagay ang % (hal. 30). Para sa Custom quotation, hindi na kailangan ang number.</p>
 <p class='err' id='se' role='alert'></p><button class='btn' id='ss'>I-save</button><button class='btn alt' id='sr'>Ibalik sa default</button></div>`;
  const q = s => A.querySelectorAll(s), re = () => admSv();
  q('[data-f]').forEach(i => i.oninput = i.onchange = () => { c[i.dataset.f] = i.value; if (i.dataset.f == 't') q('[data-ec]')[EC].textContent = i.value || 'Walang pangalan' });
  // On/off ng serbisyo: naka-save agad sa catalog (hindi na kailangang pindutin ang I-save sa ibaba).
  q('[data-svt]').forEach(b => b.onclick = async () => {
    const x = ED.c[+b.dataset.svt], on = !!x.off, live = svBase().find(k => k.k == x.k), e = $('svte'), sv = (o, v) => { if (v) delete o.off; else o.off = true };
    sv(x, on); if (!live) { re(); const e2 = $('svte'); e2.className = 'mute'; e2.textContent = `Bagong kategorya pa ito. Pindutin ang I-save sa ibaba para ma-save ang ${x.t}.`; return }
    const nc = cl(svBase()); sv(nc.find(k => k.k == x.k), on);
    b.disabled = true; const err = await saveSetting(svKey(), nc); b.disabled = false;
    if (err) { sv(x, !on); e.className = 'err'; e.textContent = 'Hindi na-save: ' + err.message; return }
    svSet(nc); if (isSoon(cat)) cat = null; CART = CART.filter(y => !isSoon(CAT.find(k => k.k == y.c))); re();
    const e2 = $('svte'); e2.className = 'mute'; e2.textContent = `${on ? 'Naka-ON na' : 'Naka-OFF na'} ang ${x.t}. ${on ? 'Makikita at mabu-book na ito ng customer' : 'Soon to open na ito sa customer'} (${RGN[SVR]}).`;
  });
  q('[data-svr]').forEach(b => b.onclick = () => { if (SVR == b.dataset.svr) return; SVR = b.dataset.svr; ED = null; EC = 0; re() });
  if ($('svcp')) $('svcp').onclick = () => { if (!confirm('Papalitan ang listahan ng Probinsya ng kopya ng Metro Manila. Hindi pa ito mase-save hangga\'t hindi mo pinipindot ang I-save. Ituloy?')) return; ED.c = cl(CATM || CAT); re(); const e = $('se'); e.className = 'mute'; e.textContent = 'Nakopya. Baguhin ang mga presyo, tapos pindutin ang I-save.' };
  q('[data-gn]').forEach(i => i.oninput = () => { c.g[i.dataset.gn][0] = i.value });
  q('[data-i]').forEach(i => i.oninput = () => { const [a, b, f] = i.dataset.i.split(':').map(Number); c.g[a][1][b][f] = f ? (i.value === '' ? '' : Number(i.value)) : i.value });
  q('[data-o]').forEach(i => { const h = () => { const [n, f] = i.dataset.o.split(':'), o = ED.o[n]; o[f] = f == 'a' ? i.checked : f == 'p' ? (i.value === '' ? '' : Number(i.value)) : i.value }; i.oninput = h; i.onchange = h });
  q('[data-ec]').forEach(b => b.onclick = () => { EC = +b.dataset.ec; re() });
  $('acat').onclick = () => { ED.c.push({ k: 'c' + Date.now(), t: 'Bagong kategorya', d: '', n: '', m: 'Aircon repair', g: [['Bagong group', [['Bagong serbisyo', 500]]]] }); EC = ED.c.length - 1; re() };
  q('[data-dg]').forEach(b => b.onclick = () => { c.g.splice(+b.dataset.dg, 1); re() });
  q('[data-dx]').forEach(b => b.onclick = () => { const [a, x] = b.dataset.dx.split(':').map(Number); c.g[a][1].splice(x, 1); re() });
  q('[data-ax]').forEach(b => b.onclick = () => { c.g[+b.dataset.ax][1].push(['Bagong serbisyo', 500]); re() });
  $('ag').onclick = () => { c.g.push(['Bagong group', [['Bagong serbisyo', 500]]]); re() };
  $('dcat').onclick = () => { if (ED.c.length < 2) { const e = $('se'); e.className = 'err'; e.textContent = 'Kailangan ng kahit isang kategorya.'; return } ED.c.splice(EC, 1); EC = 0; re() };
  q('[data-do]').forEach(b => b.onclick = () => { ED.o.splice(+b.dataset.do, 1); re() });
  $('ao').onclick = () => { ED.o.push({ n: 'Bagong singil', k: 'fixed', p: 150, a: false }); re() };
  $('sr').onclick = async () => { svSet(cl(DEFCAT)); OC = cl(DEFOC); await saveSetting(svKey(), svBase()); await saveSetting('other_charges', OC); cat = null; CART = []; ED = null; admSv(); const e = $('se'); e.className = 'mute'; e.textContent = 'Naibalik sa default ang mga serbisyo at singil.' };
  $('ss').onclick = async () => {
    const e = $('se'); e.className = 'err'; let m = ''; const bad = v => v === '' || !(v >= 0);
    ED.c.forEach(k => { if (!k.t.trim()) m = m || 'Lagyan ng pangalan ang bawat kategorya.'; if (!k.g.length) m = m || `Walang group ang ${k.t || 'kategorya'}.`; k.g.forEach(g => { if (!g[0].trim()) m = m || `Lagyan ng pangalan ang group sa ${k.t}.`; if (!g[1].length) m = m || `Walang serbisyo ang group na ${g[0]}.`; g[1].forEach(x => { if (!String(x[0]).trim()) m = m || `May serbisyong walang pangalan sa ${k.t}.`; if (bad(x[1])) m = m || `Maglagay ng tamang presyo sa ${x[0]}.` }) }) });
    ED.o.forEach(o => { if (!o.n.trim()) m = m || 'Lagyan ng pangalan ang bawat singil.'; if (o.k == 'fixed') { if (bad(o.p)) m = m || `Ayusin ang presyo ng ${o.n}.` } else if (o.k == 'pct' && (bad(o.p) || o.p > 100)) m = m || `Maglagay ng % (0 hanggang 100) sa ${o.n}.` });
    if (m) { e.textContent = m; return }
    const e1 = await saveSetting(svKey(), ED.c), e2 = await saveSetting('other_charges', ED.o);
    if (e1 || e2) { e.textContent = 'Hindi na-save: ' + (e1 || e2).message; return }
    svSet(cl(ED.c)); OC = cl(ED.o); cat = null; CART = []; ED = null; admSv(); const e3 = $('se'); e3.className = 'mute'; e3.textContent = `Na-save ang listahan ng ${RGN[SVR]}! Makikita na ito ng mga customer doon.`;
  };
}

// ---------- Google Maps (optional) ----------
const GM = !!CFG.mapsKey;
// ---------- Mapa ng technician papunta sa customer ----------
// Live na lokasyon ng technician (GPS), pin ng customer, ruta (Routes API) at link sa Google Maps para sa turn-by-turn.
let TM = null;
// Maliit na mapa sa mismong card ng tinanggap na booking. Iniingatan ang ginawang mapa para hindi na mag-load ulit sa bawat refresh.
const JM = {};
async function miniMaps() {
  for (const ph of A.querySelectorAll("[data-jm]")) {
    const id = +ph.dataset.jm, b = TX.find(x => x.id == id); if (!b) continue;
    if (JM[id]) { ph.replaceWith(JM[id].node); continue }
    const node = document.createElement('div'); node.className = 'jmap'; node.setAttribute('role', 'button'); node.tabIndex = 0; node.setAttribute('aria-label', 'Buksan ang mapa papunta kay ' + first(b.cust_name));
    node.innerHTML = `<div class="jm-m"></div><span class="jm-t">Mapa · i-tap para sa direksyon</span>`;
    node.onclick = () => techMap(TX.find(x => x.id == id) || b); node.onkeydown = e => { if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); node.onclick() } };
    JM[id] = { node }; ph.replaceWith(node);
    if (!GM || !await loadGM() || GMBAD) { node.querySelector('.jm-m').innerHTML = `<p class="mute" style="padding:12px;margin:0">${esc(b.address)}</p>`; continue }
    if (!node.isConnected) { delete JM[id]; continue } // napalitan na ang dashboard habang naglo-load
    const map = new google.maps.Map(node.querySelector('.jm-m'), { center: C, zoom: 14, disableDefaultUI: true, clickableIcons: false, gestureHandling: 'none', keyboardShortcuts: false });
    const d = await custPos(b), o = USER.lat != null ? { lat: USER.lat, lng: USER.lng } : null, bb = new google.maps.LatLngBounds();
    if (d) { new google.maps.Marker({ position: d, map, icon: svgPin(28, '#D93636', 'C') }); bb.extend(d) }
    if (o) { new google.maps.Marker({ position: o, map, icon: svgPin(24, '#2F7FE0', '', true) }); bb.extend(o) }
    if (d && o) { const r = await gRoute(o, d); const path = r ? r.path : [o, d]; new google.maps.Polyline({ path, map, strokeColor: '#2F7FE0', strokeWeight: 4, strokeOpacity: .9 }); path.forEach(p => bb.extend(p)); map.fitBounds(bb, 24) }
    else if (d || o) { map.setCenter(d || o); map.setZoom(15) }
  }
}
const navUrl = (d, addr) => 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(d ? d.lat + ',' + d.lng : addr);
async function custPos(b) {
  if (b.cust_lat != null && b.cust_lng != null) return { lat: b.cust_lat, lng: b.cust_lng, exact: true };
  try { const { Geocoder } = await google.maps.importLibrary('geocoding'); const { results } = await new Geocoder().geocode({ address: b.address, region: 'ph' }); const l = results[0]?.geometry.location; if (l) return { lat: l.lat(), lng: l.lng(), exact: false } } catch (e) { }
  return null;
}
function closeTM() { if (!TM) return; if (TM.w != null) navigator.geolocation.clearWatch(TM.w); TM.el.remove(); TM = null; document.body.style.overflow = '' }
async function techMap(b) {
  closeTM();
  const el = document.createElement('div'); el.className = 'tmap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Mapa papunta sa customer');
  el.innerHTML = `<div class="tm-h"><button class="chip" id="tmx">‹ Bumalik</button><div class="nt"><b>Papunta kay ${esc(first(b.cust_name))}</b><small>${esc(b.address)}</small></div></div><div id="tmm" class="tm-m"></div>
  <div class="tm-f"><div class="tm-s" id="tms" role="status">Kinukuha ang lokasyon mo…</div><a class="btn" id="tmn" target="_blank" rel="noopener" href="${navUrl(null, b.address)}">Simulan ang navigation sa Google Maps</a><div class="tm-a" id="tma"></div></div>`;
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  TM = { el, b, w: null, me: null, line: null, at: 0, from: null };
  $("tmx").onclick = closeTM;
  const acts = () => { const j = TX.find(x => x.id == b.id) || b; $("tma").innerHTML = j.st == 'Tinanggap' ? `<button class="btn alt" id="tmgo">Papunta na ako (sabihan ang customer)</button>` : j.st == 'Papunta na' ? `<button class="btn alt" id="tmgo">Dumating na ako</button>` : '';
    const g = $("tmgo"); if (g) g.onclick = async () => { g.disabled = true; const r = await setStatus(j.id, j.st == 'Tinanggap' ? 'Papunta na' : 'Dumating na'); if (r) { $("tms").textContent = r; g.disabled = false; return } if (j.st == 'Papunta na' || (TX.find(x => x.id == j.id) || {}).st == 'Dumating na') closeTM(); else acts() } };
  acts();
  if (!TM || TM.el != el) return;
  if (!GM || !await loadGM() || GMBAD) { if (!$("tmm")) return; $("tmm").innerHTML = `<p class="mute" style="padding:16px">Hindi ma-load ang mapa. Gamitin ang button sa ibaba para buksan ang Google Maps.</p>`; $("tms").textContent = ''; return }
  if (!TM || TM.el != el) return;
  const map = new google.maps.Map($("tmm"), { center: C, zoom: 14, disableDefaultUI: true, zoomControl: true, clickableIcons: false, gestureHandling: 'greedy' });
  const d = await custPos(b); if (!TM || TM.el != el) return;
  if (d) { new google.maps.Marker({ position: d, map, title: b.cust_name, icon: svgPin(34, '#D93636', 'C'), zIndex: 3 }); $("tmn").href = navUrl(d) }
  const draw = async (o, force) => {
    if (!TM || TM.el != el) return;
    if (!TM.me) TM.me = new google.maps.Marker({ position: o, map, title: 'Ikaw', icon: svgPin(30, '#2F7FE0', '', true), zIndex: 2 }); else TM.me.setPosition(o);
    if (!d) { map.setCenter(o); $("tms").innerHTML = `Hindi makita sa mapa ang address. Gamitin ang Google Maps sa ibaba.`; return }
    const km = hv(o, d);
    // I-update ang ruta kapag lumayo na ng 150 m o lumipas ang 60 segundo.
    if (force || !TM.from || hv(TM.from, o) > .15 || Date.now() - TM.at > 60e3) {
      TM.from = o; TM.at = Date.now();
      const r = await gRoute(o, d); if (!TM || TM.el != el) return;
      const path = r ? r.path : [o, d];
      if (TM.line) TM.line.setMap(null);
      TM.line = new google.maps.Polyline({ path, strokeColor: '#2F7FE0', strokeWeight: 6, strokeOpacity: .9, map, ...(r ? {} : { strokeOpacity: 0, icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 3 }, offset: '0', repeat: '14px' }] }) });
      TM.min = r ? r.min : Math.max(4, Math.round(km * 5 + 3));
      if (force) { const bb = new google.maps.LatLngBounds(); path.forEach(p => bb.extend(p)); bb.extend(o); map.fitBounds(bb, 60) }
    }
    $("tms").innerHTML = km < .08 ? `<b>Nandito ka na sa lokasyon ng customer.</b>` : `<b>${km.toFixed(1)} km</b> · mga <b>${TM.min} min</b> bago dumating${d.exact ? '' : ' <small>(tinatayang lokasyon mula sa address)</small>'}`;
  };
  // Ipakita agad gamit ang huling naka-save na lokasyon, tapos palitan kapag may bagong GPS.
  if (USER.lat != null) await draw({ lat: USER.lat, lng: USER.lng }, true); else if (d) { map.setCenter(d); map.setZoom(15) }
  const p = await getLoc(); if (!TM || TM.el != el) return;
  if (p) await draw(p, USER.lat == null);
  else if (USER.lat == null && d) $("tms").textContent = 'Hindi makuha ang lokasyon mo. Payagan ang location para makita ang ruta.';
  if (navigator.geolocation) TM.w = navigator.geolocation.watchPosition(q => draw({ lat: q.coords.latitude, lng: q.coords.longitude }), () => { }, { enableHighAccuracy: true, maximumAge: 5000 });
}
let GL = false, gmap, gme, gmk = [], gRt = [], GT = 0;
// Marker bilang SVG (walang ibang file na kailangang i-load).
const svgPin = (px, c, txt, ring) => { const r = px / 2, v = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}">${ring ? `<circle cx="${r}" cy="${r}" r="${r}" fill="${c}" fill-opacity=".25"/>` : ''}<circle cx="${r}" cy="${r}" r="${ring ? r * .45 : r - 1.5}" fill="${c}" stroke="#fff" stroke-width="${ring ? 3 : 2.5}"/>${txt ? `<text x="${r}" y="${r}" dy=".35em" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="${px * .42}" fill="#fff">${txt.replace(/[<&]/g, '')}</text>` : ''}</svg>`; return { url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(v), scaledSize: new google.maps.Size(px, px), anchor: new google.maps.Point(r, r) } };
// Marker ng technician: logo ng CoolFix sa loob ng pin. big = napili o sinusundan.
const techIcon = (big, t) => { const w = big ? 50 : 40, h = Math.round(w * 116 / 96); return { url: pinUrl(t), scaledSize: new google.maps.Size(w, h), anchor: new google.maps.Point(w / 2, h - 2) } };
let GMBAD = false; // tinanggihan ng Google ang key (hal. ibang domain)
window.gm_authFailure = () => { GMBAD = true; GL = false; $('gm').hidden = true; $('svg').style.display = ''; pins() };
let GMP = null; // iisang pag-load lang ng Google Maps kahit sabay-sabay ang tawag
function loadGM() { if (GMP && !window.google?.maps) return GMP; return GMP = new Promise(r => { if (!GM) return r(false); if (window.google?.maps) return r(true); window.__gm = () => r(true); const s = document.createElement('script'); s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(CFG.mapsKey) + '&callback=__gm&loading=async'; s.onerror = () => r(false); document.head.appendChild(s) }) }
async function initGM() {
  if (!GM) return initLM();
  if (GL || !await loadGM() || GMBAD) return;
  GL = true; $('svg').style.display = 'none'; const el = $('gm'); el.hidden = false;
  gmap = new google.maps.Map(el, { center: C, zoom: 14, disableDefaultUI: true, zoomControl: true, clickableIcons: false, gestureHandling: 'greedy' });
  gme = new google.maps.Marker({ position: C, map: gmap, title: 'Ikaw', icon: svgPin(30, '#2F7FE0', '', true), zIndex: 1 });
  gpins();
}
function gpins() {
  if (!GL) return;
  if (LF) return lpins();
  gmk.forEach(m => m.setMap(null)); gmk = [];
  const b = new google.maps.LatLngBounds(C);
  list().forEach(t => { const p = tpos(t); b.extend(p); const cu = USER && USER.role == 'customer', m = new google.maps.Marker({ position: p, map: gmap, title: cu ? 'Technician' : t.n, icon: techIcon(sel === t, t), zIndex: sel === t ? 3 : 2 }); if (!cu) m.addListener('click', () => pick(t)); gmk.push(m) });
  if (sel) gmap.panTo(tpos(sel)); else gmap.fitBounds(b, 40);
}
function gClear() { GT++; if (LF) { lrt.forEach(x => x.remove()); lrt = []; return } gRt.forEach(x => x.setMap(null)); gRt = [] }
async function gRoute(a, b) { try { const { Route } = await google.maps.importLibrary('routes'); const r = await Route.computeRoutes({ origin: a, destination: b, travelMode: 'DRIVING', fields: ['path', 'durationMillis'] }), q = r.routes[0], g = p => ({ lat: typeof p.lat == 'function' ? p.lat() : p.lat, lng: typeof p.lng == 'function' ? p.lng() : p.lng }); return { path: q.path.map(g), min: Math.max(1, Math.round(q.durationMillis / 6e4)) } } catch (e) { return null } }
async function gtrack(t, b) {
  if (LF) return ltrack(t, b);
  gClear(); const tk = GT; gmk.forEach(m => m.setMap(null));
  const o = tpos(t), d = C;
  const mv = new google.maps.Marker({ position: o, map: gmap, title: t.n, icon: techIcon(true, t), zIndex: 2 }); gRt.push(mv);
  if (!ACTIVE.includes(b.st)) return;
  const r = await gRoute(o, d); if (tk != GT) return;
  const path = r ? r.path : [o, d];
  gRt.push(new google.maps.Polyline({ path, strokeColor: '#2F7FE0', strokeWeight: 5, strokeOpacity: .85, map: gmap }));
  const bb = new google.maps.LatLngBounds(); path.forEach(p => bb.extend(p)); gmap.fitBounds(bb, 50);
}

function mapMe() { if (!GL) return; if (LF) { lme.setLatLng(C); lmap.setView(C) } else { gme.setPosition(C); gmap.setCenter(C) } gpins() }

// ---------- OpenStreetMap (Leaflet) kapag walang Google Maps key ----------
// Tiles: OpenStreetMap. Address: Nominatim (hindi hihigit sa 1 request kada segundo).
const LF = !GM && !!window.L;
const OSM_T = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', OSM_A = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const NOM = 'https://nominatim.openstreetmap.org/';
let lmap, lme, lmk = [], lrt = [];
const ltech = (big, t) => { const w = big ? 50 : 40, h = Math.round(w * 116 / 96); return window.L.icon({ iconUrl: pinUrl(t), iconSize: [w, h], iconAnchor: [w / 2, h - 2] }) };
const ldot = (txt, px) => window.L.divIcon({ className: 'ldot', html: `<span>${esc(txt)}</span>`, iconSize: [px, px] });
const osm = (el, z, zc = true) => { const m = window.L.map(el, { zoomControl: zc }).setView(C, z); window.L.tileLayer(OSM_T, { maxZoom: 19, attribution: OSM_A }).addTo(m); return m };
function initLM() {
  if (GL || !LF) return;
  GL = true; $('svg').style.display = 'none'; const el = $('gm'); el.hidden = false;
  lmap = osm(el, 15);
  lme = window.L.marker(C, { icon: window.L.divIcon({ className: 'lme', iconSize: [18, 18] }), interactive: false, title: 'Ikaw' }).addTo(lmap);
  gpins();
}
function lpins() {
  lmap.invalidateSize(); lmk.forEach(m => m.remove()); lmk = [];
  const pts = [[C.lat, C.lng]];
  list().forEach(t => { const p = tpos(t); pts.push([p.lat, p.lng]); const cu = USER && USER.role == 'customer', m = window.L.marker(p, { icon: ltech(sel === t, t), title: cu ? 'Technician' : t.n, keyboard: !cu }).addTo(lmap); if (!cu) m.on('click', () => pick(t)); lmk.push(m) });
  if (sel) lmap.panTo(tpos(sel)); else if (pts.length > 1) lmap.fitBounds(pts, { padding: [40, 40], maxZoom: 16 }); else lmap.setView(C, 15);
}
function ltrack(t, b) {
  gClear(); lmap.invalidateSize(); lmk.forEach(m => m.remove()); lmk = [];
  const o = tpos(t);
  lrt.push(window.L.marker(o, { icon: ltech(true, t), title: t.n }).addTo(lmap));
  if (!ACTIVE.includes(b.st)) return lmap.setView(o, 16);
  lrt.push(window.L.polyline([o, C], { color: '#2F7FE0', weight: 5, opacity: .85, dashArray: '8 8' }).addTo(lmap));
  lmap.fitBounds([[o.lat, o.lng], [C.lat, C.lng]], { padding: [50, 50], maxZoom: 17 });
}
// Gawing maikli at malinaw ang address mula sa Nominatim.
function addrOf(r) {
  const a = r.address || {}, road = [a.house_number, a.road || a.pedestrian || a.footway].filter(Boolean).join(' ');
  const top = r.name && r.name != a.road ? r.name : road || a.neighbourhood || a.suburb || a.village || (r.display_name || '').split(',')[0];
  const rest = [r.name && r.name != a.road ? road : '', a.neighbourhood, a.suburb || a.quarter || a.village, a.city || a.town || a.municipality, a.state || a.province].filter((x, i, arr) => x && x != top && arr.indexOf(x) == i);
  return { top: top || 'Napiling lugar', sub: rest.join(', ') };
}
const nomFetch = q => fetch(NOM + q + '&accept-language=fil,en', { headers: { 'Accept': 'application/json' } }).then(r => r.ok ? r.json() : null).catch(() => null);
const PIN_SVG = `<svg viewBox="0 0 44 58" aria-hidden="true"><path d="M22 57C9 40 2 30 2 21a20 20 0 0 1 40 0c0 9-7 19-20 36z" fill="#2F7FE0" stroke="#fff" stroke-width="3"/><circle cx="22" cy="21" r="8" fill="#fff"/></svg>`;
const ME_SVG = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/></svg>`;
// Google: address mula sa Geocoding API.
function gAddr(r) {
  const c = t => (r.address_components || []).find(x => x.types.includes(t))?.long_name || '', fa = (r.formatted_address || '').replace(/^[2-9A-Z]{4,8}\+[2-9A-Z]{2,3},?\s*/, '');
  const road = [c('street_number'), c('route')].filter(Boolean).join(' '), poi = (r.types || []).some(t => ['establishment', 'point_of_interest', 'natural_feature'].includes(t)) ? fa.split(',')[0] : '';
  const top = poi && poi != road ? poi : road || c('neighborhood') || c('sublocality') || fa.split(',')[0];
  const rest = [poi && poi != road ? road : '', c('neighborhood'), c('sublocality_level_1') || c('sublocality'), c('locality'), c('administrative_area_level_2')].filter((x, i, a) => x && x != top && a.indexOf(x) == i);
  return { top: top || 'Napiling lugar', sub: rest.join(', ') };
}
const PICK = {
  osm: {
    map(el, start) { const m = osm(el, 18, false); if (start) m.setView(start, 18); return { center: () => m.getCenter(), go: p => m.setView(p, 18), on: (a, b) => { m.on('movestart', a); m.on('moveend', b) }, remove: () => m.remove() } },
    async reverse(c) { const r = await nomFetch(`reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${c.lat}&lon=${c.lng}`); return r && !r.error ? addrOf(r) : null },
    async search(q) { return (await nomFetch(`search?format=jsonv2&addressdetails=1&countrycodes=ph&limit=6&q=${encodeURIComponent(q)}`) || []).map(r => ({ ...addrOf(r), lat: +r.lat, lng: +r.lon })) }
  },
  google: {
    map(el, start) { const m = new google.maps.Map(el, { center: start || C, zoom: 18, disableDefaultUI: true, clickableIcons: false, gestureHandling: 'greedy' }); return { center: () => { const c = m.getCenter(); return { lat: c.lat(), lng: c.lng() } }, go: p => { m.setCenter(p); m.setZoom(18) }, on: (a, b) => { m.addListener('dragstart', a); m.addListener('idle', b) }, remove: () => { } } },
    async reverse(c) { try { const { results } = await new google.maps.Geocoder().geocode({ location: c }); const ok = results.filter(x => !x.types.includes('plus_code')), r = ok.find(x => x.types.includes('street_address') || x.types.includes('premise')) || ok[0]; return r ? gAddr(r) : null } catch (e) { return null } },
    async search(q) {
      try { const { Place } = await google.maps.importLibrary('places'); const { places } = await Place.searchByText({ textQuery: q, fields: ['displayName', 'formattedAddress', 'location'], region: 'ph', locationBias: C, maxResultCount: 6 }); if (places && places.length) return places.map(x => { const fa = (x.formattedAddress || '').replace(/^[2-9A-Z]{4,8}\+[2-9A-Z]{2,3},?\s*/, ''); return { top: x.displayName || fa.split(',')[0], sub: fa.split(',').filter(y => y.trim() != x.displayName).join(',').trim(), lat: x.location.lat(), lng: x.location.lng() } }) } catch (e) { console.warn('places', e) }
      try { const { results } = await new google.maps.Geocoder().geocode({ address: q, componentRestrictions: { country: 'PH' } }); return results.filter(x => !x.types.includes('plus_code')).slice(0, 6).map(r => ({ ...gAddr(r), lat: r.geometry.location.lat(), lng: r.geometry.location.lng() })) } catch (e) { return [] } }
  }
};
// Buong-screen na mapa: igalaw ang mapa para itapat ang pin sa eksaktong lugar.
async function addressPicker(start, done, q0) {
  const E = GM && await loadGM() ? PICK.google : LF ? PICK.osm : null;
  if (!E) return done(null);
  const d = document.createElement('div'); d.className = 'pk'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Piliin ang address sa mapa');
  d.innerHTML = `<div class="pk-map"><div id="pkm"></div><div class="pk-pin">${PIN_SVG}</div><i></i>
   <div class="pk-top"><button id="pkx" aria-label="Bumalik">‹</button><input id="pkq" type="search" placeholder="Hanapin ang lugar o kalye" enterkeyhint="search" autocomplete="off"></div><div class="pk-res" id="pkr" hidden></div>
   <button class="pk-me" id="pkme" aria-label="Gamitin ang location ko">${ME_SVG}</button></div>
   <div class="pk-bot"><h3 id="pkt">Hinahanap ang address…</h3><p id="pks">Igalaw ang mapa para itapat ang pin sa bahay mo.</p>
   <label>Bahay/Unit no., palapag, o palatandaan (opsyonal)<input id="pkd" placeholder="hal. Unit 2, berdeng gate"></label>
   <button class="btn" id="pkok">Kumpirmahin ang address</button></div>`;
  document.body.appendChild(d);
  const m = E.map($('pkm'), start);
  let cur = null, tk = 0, tmr = null;
  const look = () => {
    const c = m.center(), my = ++tk; $('pkt').textContent = 'Hinahanap ang address…'; d.classList.remove('mv');
    clearTimeout(tmr); tmr = setTimeout(async () => {
      const r = await E.reverse(c); if (my != tk) return;
      cur = { lat: c.lat, lng: c.lng, ...(r || { top: 'Napiling lugar', sub: c.lat.toFixed(5) + ', ' + c.lng.toFixed(5) }) };
      $('pkt').textContent = cur.top; $('pks').textContent = cur.sub;
    }, 700);
  };
  m.on(() => d.classList.add('mv'), look); look();
  const close = v => { m.remove(); d.remove(); done(v) };
  $('pkx').onclick = () => close(null);
  $('pkme').onclick = async () => { const p = await getLoc(); if (p) m.go(p); else $('pks').textContent = 'Hindi makuha ang location mo. Payagan ang location sa settings ng browser.' };
  const search = async () => {
    const q = $('pkq').value.trim(), box = $('pkr'); if (q.length < 3) { box.hidden = true; return }
    box.hidden = false; box.innerHTML = '<button disabled>Hinahanap…</button>';
    const rs = await E.search(q);
    box.innerHTML = rs.length ? rs.map((a, i) => `<button data-r="${i}"><b>${esc(a.top)}</b><small>${esc(a.sub)}</small></button>`).join('') : '<button disabled>Walang nakita. Subukan ang ibang salita.</button>';
    box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const r = rs[b.dataset.r]; box.hidden = true; $('pkq').blur(); m.go({ lat: r.lat, lng: r.lng }) });
  };
  let qt = null;
  $('pkq').onkeydown = e => { if (e.key == 'Enter') { e.preventDefault(); clearTimeout(qt); search() } };
  $('pkq').onsearch = search;
  // Lumalabas ang mga resulta habang nagta-type (may maikling hintay para hindi sunod-sunod ang hanap).
  $('pkq').oninput = () => { clearTimeout(qt); if ($('pkq').value.trim().length < 4) { $('pkr').hidden = true; return } qt = setTimeout(search, 700) };
  if (q0) { $('pkq').value = q0; search() }
  $('pkok').onclick = () => { if (!cur) return; const det = $('pkd').value.trim(); close({ ...cur, text: [det, cur.top, cur.sub].filter(Boolean).join(', ') }) };
}

// ---------- Sign-up: i-pin ang address sa mapa (customer, technician, company) ----------
// Pareho ang picker ng sa booking at Account: hanapin ang lugar, tapos igalaw ang mapa para itapat ang pin.
// Ipinapadala ang pin (pin_lat, pin_lng) kasama ng sign-up; ang 105_signup_address_pin.sql ang nagse-save sa profile.
const PIN_REQ = "I-pin ang address mo sa mapa para eksakto ang lokasyon mo. Pindutin ang “Hanapin at i-pin sa mapa”.";
const canPin = () => GM || LF;
const supPin = () => SUF.pin && SUF.pin.role == role ? SUF.pin : null;
const pinMissing = () => canPin() && !supPin();
const PIN_ICO = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 22c-5-6.5-8-10.5-8-14a8 8 0 0 1 16 0c0 3.5-3 7.5-8 14z" fill="currentColor"/><circle cx="12" cy="8" r="3" fill="var(--panel)"/></svg>`;
function pinField(req) {
  if (!canPin()) return '';
  const p = supPin();
  return `<div class="supin"><button class="chip adb" type="button" id="supb">${PIN_ICO}${p ? 'Ilipat ang pin sa mapa' : 'Hanapin at i-pin sa mapa'}${req && !p ? ' <b>(kailangan)</b>' : ''}</button>
   <div class="supm" id="supm" role="button" tabindex="0" aria-label="Pin ng address mo sa mapa. Pindutin para ilipat." ${p ? '' : 'hidden'}><div id="supmm"></div></div>
   <small class="mute" id="supt" style="display:block">${p ? '✓ Naka-pin sa mapa. Pindutin ang mapa kung kailangang ilipat.' : 'Hanapin ang lugar mo, tapos igalaw ang mapa para itapat ang pin sa mismong bahay o opisina.'}</small></div>`;
}
const pinDataUrl = () => 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(PIN_SVG.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="40" '));
// Maliit na mapa (hindi nagagalaw) na nagpapakita kung saan naka-pin.
async function pinPreview(p) {
  const el = $('supmm'); if (!el || !p) return;
  if (GM && await loadGM()) {
    if (!$('supmm')) return;
    const m = new google.maps.Map(el, { center: p, zoom: 17, disableDefaultUI: true, clickableIcons: false, gestureHandling: 'none', keyboardShortcuts: false });
    new google.maps.Marker({ position: p, map: m, icon: { url: pinDataUrl(), scaledSize: new google.maps.Size(30, 40), anchor: new google.maps.Point(15, 40) } });
  } else if (LF) {
    const m = window.L.map(el, { zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false, attributionControl: true }).setView(p, 17);
    window.L.tileLayer(OSM_T, { maxZoom: 19, attribution: OSM_A }).addTo(m);
    window.L.marker(p, { interactive: false, icon: window.L.divIcon({ className: 'supdot', html: PIN_SVG, iconSize: [30, 40], iconAnchor: [15, 40] }) }).addTo(m);
  }
}
function bindPinField(inputId) {
  if (!$('supb')) return;
  const open = () => {
    const inp = $(inputId), typed = inp ? inp.value.trim() : '', p = supPin();
    addressPicker(p || C, v => {
      if (!v) return;
      SUF.pin = { role, lat: v.lat, lng: v.lng };
      if (inp) { inp.value = v.text; if (inputId == 'f_ha') SUF.ha = v.text; else SUF.ad = v.text }
      const b = $('supb'); if (b) b.innerHTML = PIN_ICO + 'Ilipat ang pin sa mapa';
      const t = $('supt'); if (t) t.textContent = '✓ Naka-pin sa mapa. Puwede mong dagdagan ang address sa itaas (hal. Unit o palatandaan).';
      const m = $('supm'); if (m) { m.hidden = false; $('supmm').replaceWith(Object.assign(document.createElement('div'), { id: 'supmm' })); pinPreview(v) }
      if ($('er') && [PIN_REQ, cfT(PIN_REQ)].includes($('er').textContent)) $('er').textContent = err = '';
    }, p ? '' : typed);
  };
  $('supb').onclick = open; $('supm').onclick = open; $('supm').onkeydown = e => { if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); open() } };
  const p = supPin(); if (p) pinPreview(p);
}

// ---------- Address ko: palitan ng customer at technician ang address at pin nila ----------
// Customer: profiles.addr + pin (lat, lng). Ito ang batayan ng presyo (Metro Manila o Probinsya) at ng pin sa mapa ng technician.
// Technician: home_addr (pribado, admin lang ang nakakakita) + pin na gamit kapag hindi naka-on ang GPS. 067_edit_address.sql.
let ADE = null, ADMSG = '';
const myAddr = u => u.role == 'customer' ? (u.addr || '') : (u.home_addr || '');
const myPin = () => USER && USER.lat != null && USER.lng != null ? { lat: USER.lat, lng: USER.lng } : null;
// Pin mula sa sinulat na address (kapag hindi pumili sa mapa).
async function findPin(t) {
  if (GM) return geoAddr(t);
  if (LF) { const r = (await PICK.osm.search(t))[0]; return r ? { lat: r.lat, lng: r.lng } : null }
  return null;
}
async function saveAddr(text, pin) {
  const u = USER, c = u.role == 'customer';
  let { error } = await sb.rpc('set_my_address', { a: text, la: pin ? pin.lat : null, ln: pin ? pin.lng : null });
  // Kung hindi pa napapatakbo ang 067: diretso sa profile ang customer.
  if (error && c && (error.code == 'PGRST202' || /set_my_address/.test(error.message || ''))) ({ error } = await sb.from('profiles').update({ addr: text, lat: pin ? pin.lat : null, lng: pin ? pin.lng : null }).eq('id', u.id).select('id').single());
  if (error) return error.message;
  if (c) { u.addr = text; u.lat = pin ? pin.lat : null; u.lng = pin ? pin.lng : null; localStorage.setItem('cf_ap_' + u.id, '1') }
  else { u.home_addr = text; if (pin) { u.lat = pin.lat; u.lng = pin.lng } }
  if (c && pin && !CK) { C = { ...pin }; TECHS.forEach(place) }
  return '';
}
function addrBox() {
  const u = USER; if (!u || !['customer', 'technician'].includes(u.role)) return '';
  const c = u.role == 'customer', a = myAddr(u), pin = myPin(), E = ADE;
  const rg = c && (a || pin) ? rgOf(a, pin && pin.lat, pin && pin.lng) : null;
  const can = LF || GM;
  if (!E) return `<section class="jb adbx" id="adbx"><div class="adh"><div style="flex:1;min-width:0"><b>📍 ${c ? 'Address ko' : 'Address at pin ko sa mapa'}</b>
   <p style="margin:2px 0 0">${a ? esc(a) : `<span class="mute">Wala pang address.</span>`}</p>
   <small class="mute">${pin ? '✓ Naka-pin sa mapa' : 'Wala pang pin sa mapa'}${rg ? ` · Presyo para sa <b>${RGN[rg]}</b>` : ''}</small></div>
   <button class="chip" id="ade" type="button">${a || pin ? 'Palitan' : 'Ilagay'}</button></div>${ADMSG ? `<p class="okt" role="status" style="margin:6px 0 0">${esc(ADMSG)}</p>` : ''}</section>`;
  const nrg = c ? rgOf(E.text, E.pin && E.pin.lat, E.pin && E.pin.lng) : null;
  return `<section class="jb adbx" id="adbx"><b>📍 ${c ? 'Palitan ang address ko' : 'Palitan ang address at pin ko'}</b>
   <p class="mute" style="font-size:13px;margin:4px 0 8px">${c ? 'Ito ang gagamitin sa booking, sa presyo (Metro Manila o Probinsya), at sa pin mo sa mapa ng technician.' : 'Admin lang ng CoolFix ang makakakita ng address mo. Ang pin ang lokasyon mo sa mapa kapag hindi naka-on ang GPS. Habang Online at naka-on ang GPS, sumusunod sa iyo ang pin.'}</p>
   ${can ? `<div class="chips"><button class="chip adb" id="adm2" type="button">🗺️ Piliin sa mapa</button><button class="chip adb" id="adg" type="button">${ME_SVG} Gamitin ang location ko ngayon</button></div>` : ''}
   <label>Address<textarea id="adt" maxlength="300" rows="2" placeholder="Bahay/Unit, Kalye, Brgy., Lungsod, Probinsya">${esc(E.text)}</textarea></label>
   <small class="mute" id="adp">${E.pin ? (E.moved ? '✓ Bagong pin sa mapa' : '✓ Naka-pin sa mapa') : 'Wala pang pin. Piliin sa mapa para eksakto.'}${nrg ? ` · Presyo para sa <b>${RGN[nrg]}</b>` : ''}</small>
   <p class="err" id="adx" role="alert"></p><div class="adact"><button class="btn alt" id="adc" type="button">Huwag na</button><button class="btn" id="ads" type="button">I-save</button></div></section>`;
}
function bindAddr(re) {
  const box = $('adbx'); if (!box) return;
  const redraw = () => { box.outerHTML = addrBox(); bindAddr(re) };
  if ($('ade')) { $('ade').onclick = () => { ADMSG = ''; ADE = { text: myAddr(USER), pin: myPin(), moved: false, typed: false }; redraw(); const t = $('adt'); if (t) t.focus() }; return }
  const E = ADE, pick = start => addressPicker(start, v => { if (!v || ADE !== E) return; E.text = v.text; E.pin = { lat: v.lat, lng: v.lng }; E.moved = true; E.typed = false; redraw() });
  $('adt').oninput = () => { E.text = $('adt').value; E.typed = true };
  if ($('adm2')) $('adm2').onclick = () => pick(E.pin || (CK ? C : null) || C);
  if ($('adg')) $('adg').onclick = async () => { const b = $('adg'); b.disabled = true; const p = await getLoc(); b.disabled = false; if (!p) { $('adx').textContent = 'Hindi makuha ang location mo. Payagan ang location sa settings ng browser, o piliin sa mapa.'; return } pick(p) };
  $('adc').onclick = () => { ADE = null; redraw() };
  $('ads').onclick = async () => {
    const text = $('adt').value.replace(/\s+/g, ' ').trim(); E.text = text;
    if (text.length < 5) { $('adx').textContent = 'Ilagay ang buong address (Bahay/Unit, Kalye, Brgy., Lungsod).'; return }
    busy('ads', true); $('adx').textContent = '';
    let pin = E.pin, note = '';
    // Binago ang sulat pero hindi pumili sa mapa: hanapin ang bagong pin mula sa address.
    if (E.typed && !E.moved && text != myAddr(USER)) { const p = await findPin(text); if (p) pin = p; else if (USER.role == 'customer') { pin = null; note = ' Hindi ma-pin ang address na ito. Piliin sa mapa para eksakto.' } }
    const r0 = RG, e = await saveAddr(text, pin); busy('ads', false);
    if (e) { $('adx').textContent = 'Hindi na-save: ' + e; return }
    ADE = null; let msg = 'Na-save ang address mo.' + note;
    if (USER.role == 'customer') { useRegion(); if (r0 != RG) msg += ` Nagbago ang presyo: ${RGN[RG]} na.` }
    ADMSG = msg; setTimeout(() => { ADMSG = '' }, 0); re ? re() : redraw();
  };
}

// Mabilis na pagpalit ng address mula sa home (linya ng presyo).
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-rgad]'); if (!b || !USER || USER.role != 'customer') return;
  addressPicker(myPin() || C, async v => {
    if (!v) return; const r0 = RG, er = await saveAddr(v.text, { lat: v.lat, lng: v.lng });
    if (er) { const x = document.querySelector('.rgl'); if (x) x.insertAdjacentHTML('beforeend', `<br><span class="err">Hindi na-save: ${esc(er)}</span>`); return }
    useRegion(); if (VIEW == 'home') home(); else if (VIEW == 'rg') rateGuide(); const x = document.querySelector('.rgl'); if (x) x.insertAdjacentHTML('beforeend', `<br><span class="okt">Na-save ang address mo.${r0 != RG ? ` Nagbago ang presyo: ${RGN[RG]} na.` : ''}</span>`);
  });
});

// ---------- Onboarding (Terms, location) ----------
const TERMS_V = "2026-11-27";
const LOC_ART = `<svg viewBox="0 0 240 180" aria-hidden="true"><circle cx="120" cy="92" r="86" fill="#DCEBFC"/><path d="M30 120l60-22 60 22 60-22v52l-60 22-60-22-60 22z" fill="#fff" stroke="#14378F" stroke-width="3" stroke-linejoin="round"/><path d="M90 98v52M150 120v52M48 128l36 14M104 104l40 30M160 112l40-10M170 150l30-12" stroke="#9DB8E3" stroke-width="3" stroke-linecap="round"/><path d="M118 142l-8 6" stroke="#2F7FE0" stroke-width="6" stroke-linecap="round"/><path d="M60 134l18-6 10 8-16 6z" fill="#8DD3A5"/><path d="M168 142l20-7 4 10-18 6z" fill="#7FB8F5"/><path d="M120 128c-22-26-34-42-34-58a34 34 0 0 1 68 0c0 16-12 32-34 58z" fill="#2F7FE0" stroke="#14378F" stroke-width="3"/><circle cx="120" cy="70" r="20" fill="#fff"/><path d="M120 56v28M108 63l24 14M108 77l24-14" stroke="#2F7FE0" stroke-width="3.2" stroke-linecap="round"/></svg>`;
const SHIELD_ART = `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="92" fill="#DCEBFC"/><path d="M100 30l56 20v44c0 38-24 64-56 76-32-12-56-38-56-76V50z" fill="#fff" stroke="#14378F" stroke-width="5" stroke-linejoin="round"/><path d="M100 46l40 14v34c0 28-17 48-40 58z" fill="#2F7FE0" opacity=".18"/><path d="M76 100l17 17 33-36" fill="none" stroke="#2F7FE0" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const onb = on => document.body.classList.toggle("onb", on);
function termsView() {
  VIEW = "terms"; onb(true); A.hidden = false; $("app").hidden = true; $("tabs").hidden = true;
  A.innerHTML = `<div class="ob"><div class="ob-art">${SHIELD_ART}</div><h2>Basahin at tanggapin ang Terms at Privacy Policy ng CoolFix</h2><p class="mute">Sa pagpindot ng "I Agree", pumapayag ka sa <a href="terms.html" target="_blank">Terms of Use</a> at <a href="privacy.html" target="_blank">Privacy Policy</a> ng CoolFix. Pinoprotektahan namin ang impormasyon mo ayon sa Data Privacy Act of 2012.</p><button class="btn ob-go" id="agree">I Agree</button></div>`;
  $("agree").onclick = () => { localStorage.setItem("cf_terms", TERMS_V); locSheet() };
}
async function locSheet() {
  onb(false);
  let st = "prompt"; try { st = (await navigator.permissions.query({ name: "geolocation" })).state } catch (e) { }
  if (st != "prompt" || localStorage.getItem("cf_loc")) return authView();
  authView();
  const d = document.createElement("div"); d.className = "sheet-bg"; d.id = "lsh";
  d.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="lst"><div class="ob-art">${LOC_ART}</div><h2 id="lst">Payagan ang location</h2><p class="mute">Para makita ang pinakamalapit na technician at ang eksaktong address mo, kailangan namin ang location ng device mo.</p><button class="btn ob-go" id="lok">Payagan ang location</button><button class="chip" id="lno" style="border:0;margin-top:8px">Mamaya na</button></div>`;
  document.body.appendChild(d);
  const close = () => { localStorage.setItem("cf_loc", "1"); d.remove() };
  $("lok").onclick = async () => { $("lok").disabled = true; const p = await getLoc(); if (p) { C = p; CK = true } close() };
  $("lno").onclick = close;
}
const needTerms = () => localStorage.getItem("cf_terms") != TERMS_V;

// ---------- Push notification (may tunog sa phone kahit sarado ang app) ----------
// Web Push gamit ang service worker (sw.js). Sa iPhone, gumagana lang ito kapag naka-install na sa Home Screen.
let PUSHK = '', PUSHED = false;
const b64u = s => { const b = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)) };
const IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushCan = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!PUSHK;
const swReady = () => Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 8000))]);
// ask=true: hihingi ng permiso. Ibinabalik: 'on', 'off', 'denied', 'x' (hindi kaya ng device), o error.
async function pushSub(ask) {
  try {
    if (!pushCan()) return 'x';
    if (Notification.permission == 'denied') return 'denied';
    if (Notification.permission != 'granted') { if (!ask) return 'off'; const r = await Notification.requestPermission(); if (r != 'granted') return r == 'denied' ? 'denied' : 'off' }
    if (!navigator.serviceWorker.controller && !(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register('sw.js');
    const reg = await swReady(); if (!reg) return 'Hindi pa handa ang app. I-refresh ang page at subukan ulit.';
    let s = await reg.pushManager.getSubscription();
    const key = b64u(PUSHK);
    if (s && s.options && s.options.applicationServerKey && new Uint8Array(s.options.applicationServerKey).join() != key.join()) { await s.unsubscribe(); s = null }
    if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = s.toJSON(), { error } = await sb.rpc('push_save', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
    if (error) return 'Hindi na-save: ' + error.message;
    PUSHED = true; return 'on';
  } catch (e) { return 'Hindi na-on: ' + (e.message || e) }
}
async function pushOff() {
  try { if (!('serviceWorker' in navigator)) return; const reg = await navigator.serviceWorker.getRegistration(), s = reg && await reg.pushManager.getSubscription(); if (s) { await sb.rpc('push_drop', { p_endpoint: s.endpoint }); await s.unsubscribe() } } catch (e) { }
  PUSHED = false;
}
// Kahon na nag-aanyaya na i-on ang notification. Walang lalabas kapag naka-on na.
function pushBox(why) {
  if (PUSHED || !PUSHK || !USER || USER.role == 'admin') return '';
  if (!pushCan() || (IOS && !STANDALONE)) return IOS && !STANDALONE ? `<div class="pushb"><b>🔔 Notification sa iPhone</b><small>I-install muna ang CoolFix: pindutin ang <b>Share</b>, tapos <b>Add to Home Screen</b>. Buksan ito mula sa home screen, tapos i-on ang notification dito.</small></div>` : '';
  if (Notification.permission == 'denied') return `<div class="pushb"><b>🔕 Naka-block ang notification</b><small>Buksan ang settings ng browser (ang icon sa tabi ng address), at payagan ang Notifications para sa CoolFix.</small></div>`;
  return `<div class="pushb"><b>🔔 I-on ang notification</b><small>${why || (USER.role == 'technician' ? 'Para tumunog ang phone mo kapag may bagong booking o mensahe, kahit sarado ang app.' : 'Para malaman mo agad kapag tinanggap o papunta na ang technician, kahit sarado ang app.')}</small><button class="btn" data-push>I-on</button><span class="err" data-pushe role="alert"></span></div>`;
}
function bindPush(after) {
  document.querySelectorAll('[data-push]').forEach(b => b.onclick = async () => {
    b.disabled = true; b.textContent = 'Sandali…'; const r = await pushSub(true);
    if (r == 'on') { const x = b.closest('.pushb'); if (x) x.outerHTML = `<p class="note wty">Naka-on na ang notification sa device na ito.</p>`; if (after) after(); return }
    b.disabled = false; b.textContent = 'I-on'; const e = b.parentNode.querySelector('[data-pushe]');
    if (e) e.textContent = r == 'denied' ? 'Hindi pinayagan. Buksan ang settings ng browser para payagan.' : r == 'off' ? 'Hindi pa napayagan. Pindutin ulit at piliin ang Allow.' : r == 'x' ? 'Hindi kaya ng browser na ito ang notification.' : r;
  });
}
// Pagbukas mula sa notification: #b=ID (booking), #c=ID (chat), #me (account)
function deepLink(h) {
  h = h || location.hash; if (!USER || !h || h.length < 2) return; let m;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  if ((m = h.match(/#b=(\d+)/))) { const b = TX.find(x => x.id == m[1]); if (b) openNotif({ id: b.id }) }
  else if ((m = h.match(/#c=([\w-]+)/))) { if (CONVS.some(x => x.id == m[1])) { CUR = m[1]; TAB = 'chat'; show() } }
  else if (h == '#me' && USER.role != 'admin') { TAB = 'me'; show() }
  else if (h == '#ly' && USER.role == 'customer') { TAB = 'ly'; CUR = null; show() }
  else if (h == '#nt' && ntOn()) { TAB = 'nt'; CUR = null; show() }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { const d = e.data || {}; if (d.cf == 'open' && d.u) deepLink(d.u.slice(d.u.indexOf('#'))) });

// ---------- Referral, credit at promo code ----------
let CREDITS = [], REFS = [], MYREF = null, REFC = '', PLANS = [], REFN = 50, REFI = 50;
const credOk = () => CREDITS.filter(x => !x.booking_id);
const credNext = () => credOk().sort((a, b) => tms(a.created_at) - tms(b.created_at) || a.id - b.id)[0] || null;
const credSum = () => credOk().reduce((n, x) => n + x.amt, 0);
async function loadMine() {
  if (!USER || USER.role != 'customer') return;
  const [c, r, p] = await Promise.all([sb.from('credits').select('*').eq('user_id', USER.id), sb.from('referrals').select('*'), sb.from('repeat_plans').select('*').eq('customer_id', USER.id)]);
  CREDITS = c.data || []; REFS = r.data || []; MYREF = REFS.find(x => x.new_user == USER.id) || null; PLANS = p.data || [];
}
// ---------- Digital loyalty card ng customer (117_loyalty_card.sql) ----------
// Bawat natapos na booking = 1 stamp (trigger sa database). Sa ika-20: libreng aircon cleaning o minor repair.
const LYGOAL = 20;
// Rules (118_loyalty_rules.sql): libre ang isang regular na cleaning o minor na repair; 50% off kapag mabigat.
let LYS = [], LYR = [], LYCMAX = 2200, LYRMAX = 1500, LYPCT = 50, LYWORDS = ['pull down', 'pull-down', 'deep cleaning', 're-process', 'reprocess', 'compressor'];
async function loadLoy() {
  if (!USER || USER.role != 'customer') return;
  const [s, r] = await Promise.all([sb.from('loyalty_stamps').select('*').eq('customer_id', USER.id), sb.from('loyalty_rewards').select('*').eq('customer_id', USER.id)]);
  LYS = (s.data || []).sort((a, b) => tms(a.created_at) - tms(b.created_at) || a.id - b.id); LYR = (r.data || []).sort((a, b) => a.card_no - b.card_no);
}
const lyReady = () => LYR.filter(x => x.status == 'handa');
// Kapareho ng loyalty_kind() at loyalty_quote() sa database (pantantiya lang; ang server ang masusunod).
const lyKindOf = (c, n) => /(ladder|hazz?ard|pull-out \/ home service|service fee)/i.test(n || '') ? null : /cleaning/i.test(c || '') || /cleaning/i.test(n || '') ? 'cleaning' : /repair/i.test(c || '') || /(repair|replacement|check-up|diagnos|troubleshoot)/i.test(n || '') ? 'repair' : null;
function lyQuote(cart, price) {
  let b = { d: 0, k: null, hv: false, n: '' };
  for (const x of cart) {
    const k = lyKindOf(x.c, x.n), p = k ? price(x) : 0; if (!k || !(p > 0)) continue;
    const t = (x.c + ' ' + x.n).toLowerCase(), hv = p > (k == 'cleaning' ? LYCMAX : LYRMAX) || LYWORDS.some(w => w.trim().length > 1 && t.includes(w.trim().toLowerCase()));
    const v = Math.round(hv ? p * LYPCT / 100 : p); if (v > b.d) b = { d: v, k, hv, n: x.n };
  }
  return b;
}
const lyName = (k, hv) => hv ? `${LYPCT}% off sa mabigat na ${k == 'cleaning' ? 'cleaning' : 'repair'}` : k == 'cleaning' ? 'Libreng regular cleaning' : 'Libreng minor repair';
const lyRules = () => `Libre ang isang <b>regular na cleaning</b> (hanggang ${fmt(LYCMAX)} ang isang unit) o isang <b>minor na repair</b> (hanggang ${fmt(LYRMAX)}). Kung mabigat ang ipapagawa (hal. pull down o deep cleaning, re-process, compressor, o lampas sa presyong iyon), <b>${LYPCT}% off</b> ang isang unit.`;
// Kasalukuyang card: kapag kumpleto at hindi pa nagagamit ang reward, ipinapakita pa rin ang punong card.
function lyCard() {
  const n = LYS.length, full = n && n % LYGOAL == 0 && LYR.some(r => r.card_no == n / LYGOAL && r.status == 'handa');
  const no = full ? n / LYGOAL : Math.floor(n / LYGOAL) + 1, got = full ? LYGOAL : n % LYGOAL;
  return { no, got, list: LYS.slice((no - 1) * LYGOAL, no * LYGOAL) };
}
function loyaltyView() {
  VIEW = 'ly'; const c = lyCard(), left = LYGOAL - c.got, rdy = lyReady(), done = LYR.filter(x => x.status != 'handa').reverse();
  const slot = i => { const st = c.list[i]; return st ? `<span class="lys on${i == c.list.length - 1 && Date.now() - tms(st.created_at) < 864e5 ? ' nw' : ''}" title="${esc(st.code)} · ${dstr(st.created_at)}" style="--r:${(st.id * 37) % 24 - 12}deg"><img src="img/logo.png" alt="Stamp ${i + 1}"></span>` : i == LYGOAL - 1 ? `<span class="lys gift" aria-label="Ika-20: libre"><b>🎁</b><small>LIBRE</small></span>` : `<span class="lys" aria-label="Walang stamp pa">${i + 1}</span>` };
  A.innerHTML = `<div class="panel au ly"><h2>Loyalty card</h2><p class="mute" style="margin:0 0 12px">Bawat natapos na booking ay may stamp. Kapag nakumpleto mo ang ${LYGOAL} stamps, may <b>libreng regular cleaning</b> o <b>libreng minor repair</b> ka!</p>
  ${rdy.length ? `<section class="lyrw" id="lyrw"><b>🎉 May reward ka${rdy.length > 1 ? ` (${rdy.length})` : ''}! Gamitin sa susunod mong booking.</b><p style="margin:6px 0 10px;font-size:14px">${lyRules()}</p><p class="mute" style="margin:0 0 10px;font-size:13px">Pumili ng cleaning o repair sa Hanapin. Sa booking, naka-check na ang "Gamitin ang loyalty reward".</p><button class="btn" id="lygo" type="button">Mag-book na</button></section>` : ''}
  <div class="lycard" aria-label="Loyalty card #${c.no}: ${c.got} sa ${LYGOAL} stamps">
   <div class="lyh"><img src="img/logo.png" alt="CoolFix" class="lylogo"><div><b><i class="c">Cool</i><i class="f">Fix</i></b><small>LOYALTY CARD</small></div><span class="lyno">Card #${c.no}</span></div>
   <div class="lyg">${Array.from({ length: LYGOAL }, (_, i) => slot(i)).join('')}</div>
   <div class="lyft"><span>${esc(USER.name || '')}</span><b id="lyn">${c.got}/${LYGOAL}</b></div>
  </div>
  <div class="lybar" role="progressbar" aria-valuemin="0" aria-valuemax="${LYGOAL}" aria-valuenow="${c.got}"><i style="width:${c.got / LYGOAL * 100}%"></i></div>
  <p class="lymsg"><b>${c.got == LYGOAL ? 'Kumpleto na! Gamitin ang reward sa susunod mong booking.' : left == 1 ? 'Isang booking na lang para sa libreng serbisyo mo!' : `${left} booking na lang para sa libreng cleaning o minor repair.`}</b></p>
  ${c.list.length ? `<p class="gh">Mga stamp sa card na ito</p>${c.list.slice().reverse().map((s, i) => `<div class="li"><div><b>Stamp ${c.list.length - i}</b><small>${esc(s.code)} · ${dstr(s.created_at)}</small></div></div>`).join('')}` : `<p class="mute" style="font-size:14px">Wala pang stamp. Mag-book sa Hanapin at makukuha mo ang unang stamp mo pagkatapos ng trabaho.</p>`}
  ${done.length ? `<p class="gh">Mga nagamit na reward</p>${done.map(r => { const b = TX.find(x => x.id == r.booking_id); return `<div class="li"><div><b>${r.kind ? lyName(r.kind, r.heavy) : 'Reward'} · −${fmt(r.amt)}</b><small>Card #${r.card_no}${r.line ? ' · ' + esc(r.line) : ''}${b ? ' · ' + esc(b.code || '') : ''} · ${dstr(r.claimed_at || r.created_at)}</small></div></div>` }).join('')}` : ''}
  <details class="qf"><summary>Paano ito gumagana?</summary><ul class="mute" style="font-size:14px;padding-left:18px">
   <li>Awtomatikong may stamp kapag "Natapos" na ang booking mo. Isang stamp bawat booking.</li>
   <li>Walang stamp ang warranty na pagbalik at ang booking na ginamitan ng reward.</li>
   <li>Sa ika-${LYGOAL} stamp: ${lyRules()}</li>
   <li>Ginagamit ito sa booking: i-check ang "Gamitin ang loyalty reward". Hindi ito puwedeng isabay sa promo code.</li>
   <li>Kung kinansela o tinanggihan ang booking, babalik ang reward mo.</li>
   <li>Pagkatapos ng ika-${LYGOAL}, bagong card ulit.</li></ul></details></div>`;
  if ($('lygo')) $('lygo').onclick = () => { TAB = 'find'; CUR = null; TRACK = null; show() };
}
function onLoy(r, t) {
  if (!r || !USER || USER.role != 'customer' || r.customer_id != USER.id) return;
  const had = t == 's' ? LYS.some(x => x.id == r.id) : LYR.some(x => x.id == r.id);
  loadLoy().then(() => {
    tabsBar(); if (VIEW == 'ly') loyaltyView(); if (had) return;
    // Kung may ibang toast (hal. "Tapos na ang trabaho"), ipakita ito pagkatapos para hindi matabunan.
    const n = t == 'r' ? { t: 'Kumpleto na ang loyalty card mo! 🎉', s: 'Libreng regular cleaning o minor repair sa susunod mong booking.', ly: 1 }
      : LYS.length % LYGOAL ? { t: `May bagong stamp ka: ${LYS.length % LYGOAL}/${LYGOAL}`, s: `${LYGOAL - LYS.length % LYGOAL} na lang para sa libreng serbisyo. I-tap para makita.`, ly: 1 } : null;
    const go = k => $('toast') && k ? setTimeout(() => go(0), 5000) : toast(n);
    if (n) setTimeout(() => go(1), 1200);
  });
}
const canRef = () => USER && USER.role == 'customer' && !MYREF && !myBookings().some(b => !['Kinansela', 'Tinanggihan'].includes(b.st)) && Date.now() - tms(USER.created_at || Date.now()) < 30 * 864e5;
// Link na may referral code: coollfix.com/?ref=CODE
{ const r = new URLSearchParams(location.search).get('ref'); if (r && /^[a-z0-9]{4,12}$/i.test(r)) { localStorage.setItem('cf_ref', r.toUpperCase()); history.replaceState(null, '', location.pathname + location.hash) } }
async function autoRef() {
  const code = localStorage.getItem('cf_ref'); if (!code || !canRef()) return '';
  localStorage.removeItem('cf_ref');
  const { data, error } = await sb.rpc('apply_ref', { p_code: code }); if (error) return '';
  await loadMine(); return `Salamat sa pag-sign up gamit ang referral code! May <b>${fmt(data)}</b> discount ka sa unang booking mo.`;
}
function refBox() {
  const inv = REFS.filter(x => x.referrer == USER.id), got = inv.filter(x => x.rewarded_at).length, link = REFC ? location.origin + location.pathname + '?ref=' + REFC : '';
  return `<section class="refb"><h3>Imbitahan ang kaibigan, may ${fmt(REFN)} kayong pareho</h3><p class="mute">May <b>${fmt(REFN)} discount</b> ang kaibigan mo sa unang booking niya. Kapag natapos ito, may <b>${fmt(REFI)} credit</b> ka rin para sa susunod mong booking.</p>
  ${REFC ? `<div class="refc"><span>Code mo</span><b id="rcode">${esc(REFC)}</b></div><div class="row2"><button class="btn" id="rshare">I-share ang link</button><button class="btn alt" id="rcopy">Kopyahin</button></div><p class="mute" id="rmsg" role="status" style="font-size:13px">${inv.length ? `${inv.length} ang gumamit ng code mo · ${got} ang natapos na ang unang booking` : ''}</p>` : `<button class="btn alt" id="rget">Ipakita ang code ko</button>`}
  ${credSum() ? `<p class="note wty">Credits mo: <b>${fmt(credSum())}</b>. Awtomatikong ibabawas sa susunod mong booking.</p>` : ''}
  ${canRef() ? `<details class="qf"${localStorage.getItem('cf_ref') ? ' open' : ''}><summary>May referral code ka ba mula sa kaibigan?</summary><div class="row2"><input id="rin" maxlength="12" placeholder="hal. MARIA482" value="${esc(localStorage.getItem('cf_ref') || '')}" autocapitalize="characters"><button class="btn alt" id="rapp" type="button">Gamitin</button></div><p class="err" id="rerr" role="alert"></p></details>` : ''}</section>`;
  // link used in bindRef
}
function bindRef(re) {
  const link = () => location.origin + location.pathname + '?ref=' + REFC, msg = `Gamitin ang code kong ${REFC} sa CoolFix (aircon at ref technician) para may ${fmt(REFN)} discount ka sa unang booking mo: `;
  if ($('rget')) $('rget').onclick = async () => { $('rget').disabled = true; const { data, error } = await sb.rpc('my_ref_code'); if (error) { $('rget').disabled = false; $('rget').textContent = 'Subukan ulit'; return } REFC = data; re() };
  if ($('rshare')) $('rshare').onclick = async () => { try { if (navigator.share) return await navigator.share({ title: 'CoolFix', text: cfT(msg), url: link() }) } catch (e) { return } $('rcopy').click() };
  if ($('rcopy')) $('rcopy').onclick = async () => { try { await navigator.clipboard.writeText(cfT(msg) + link()); $('rmsg').textContent = 'Nakopya na ang link. I-paste sa Messenger o text.' } catch (e) { $('rmsg').textContent = link() } };
  if ($('rapp')) $('rapp').onclick = async () => { const c = $('rin').value.trim(); if (c.length < 4) { $('rerr').textContent = 'Ilagay ang code.'; return } busy('rapp', true); const { data, error } = await sb.rpc('apply_ref', { p_code: c }); busy('rapp', false); if (error) { $('rerr').textContent = error.message; return } localStorage.removeItem('cf_ref'); await loadMine(); re(); alertNote(`May ${fmt(data)} discount ka na sa susunod mong booking!`) };
}

// ---------- Paulit-ulit na cleaning ----------
const isClean = b => /cleaning/i.test(b.svc || '') && !b.warranty_of;
function plansBox() {
  const L = PLANS.filter(p => p.active); if (!L.length) return '';
  return `<h2 style="margin-top:16px">Paulit-ulit na cleaning</h2>${L.map(p => `<div class="row"><span>${esc(p.svc)}<br><small class="mute">Kay ${esc(first((TX.find(b => b.tech_id == p.tech_id) || {}).tech_name || 'technician'))} · tuwing ${p.every_m} buwan · susunod: ${dabs(p.next_at)}, ${tlabel(new Date(new Date(p.next_at).setHours(p.hour, 0, 0, 0)))}</small>${p.last_note ? `<br><small class="err">Huling subok: ${esc(p.last_note)}</small>` : ''}</span><span><button class="chip" data-pstop="${p.id}">Itigil</button></span></div>`).join('')}<p class="mute" style="font-size:13px">Kusang magbu-book ang app 3 araw bago ang petsa, at aabisuhan ka. Pwede mo itong i-cancel gaya ng ibang booking.</p>`;
}
function bindPlans(re) {
  document.querySelectorAll('[data-pstop]').forEach(b => b.onclick = async () => { b.disabled = true; const { error } = await sb.rpc('repeat_stop', { pid: +b.dataset.pstop }); if (error) { b.disabled = false; return alertNote(error.message) } await loadMine(); re() });
}
function repeatBox(b) {
  if (!isClean(b) || USER.role != 'customer') return '';
  const p = PLANS.find(x => x.active && x.src_booking == b.id) || (b.plan_id ? PLANS.find(x => x.active && x.id == b.plan_id) : null);
  if (p) return `<p class="note wty">🔁 Uulitin ang cleaning na ito tuwing <b>${p.every_m} buwan</b>. Susunod: <b>${dabs(p.next_at)}</b>. <button class="chip" data-gome>Baguhin</button></p>`;
  return `<div class="rate"><b>🔁 Gawing regular ang cleaning?</b><p class="mute" style="margin:2px 0 8px;font-size:13px">Kusang ibu-book ng app si ${esc(first(b.tech_name))} para sa parehong serbisyo, at aabisuhan ka bago ang petsa. Pwedeng itigil anumang oras.</p><div class="row2"><button class="btn alt" data-rp="3">Tuwing 3 buwan</button><button class="btn alt" data-rp="6">Tuwing 6 na buwan</button></div></div>`;
}

// ---------- Warranty: libreng balik at resibo ----------
const wtyOpen = b => USER.role == 'customer' && b.st == 'Natapos' && b.warranty_until && new Date(b.warranty_until) > new Date();
const wtyActive = b => TX.find(x => x.warranty_of == b.id && ACTIVE.includes(x.st));
function wtyView(b) {
  VIEW = "wty"; const t = TECHS.find(x => x.id == b.tech_id) || place({ id: b.tech_id, n: b.tech_name, s: [] });
  let SK = null, ST = null, BUSY = [];
  $("panel").innerHTML = `<h2>Libreng balik (warranty)</h2><p class="mute" style="margin:0 0 8px">Babalikan ka ni ${esc(first(b.tech_name))} para ayusin ulit ang <b>${esc(b.code)}</b> (${esc(b.svc.replace(/^Warranty: /, ''))}), <b>nang walang bayad</b>. May warranty hanggang ${dabs(b.warranty_until)}.</p>
  <label>Ano ang problema?<textarea id="wn" maxlength="500" rows="3" placeholder="hal. Tumutulo ulit ang tubig sa aircon, at hindi na malamig"></textarea></label>
  <label class="mute" style="display:block;margin-top:10px">Address<input id="wad" value="${esc(b.address)}"></label>
  <p class="gh">Kailan ka pwede?</p><div id="wsc"></div>
  <p class="mute" style="font-size:13px">Libre ang labor. Kung may bagong sirang parts na hindi kasama sa unang trabaho, magpapadala muna ang technician ng quote at ikaw ang mag-aapruba.</p>
  <p class="err" id="we" role="alert"></p><button class="btn" id="wgo">Ipadala ang warranty request</button><button class="btn alt" id="wbk">Bumalik</button>`;
  const draw = () => {
    if (VIEW != "wty" || !$("wsc")) return;
    const dayOff = d => !slotsOf(dkey(d)).some(m => slotOk(m, BUSY));
    if (!SK) { for (let i = 0; i < DAYS; i++) { const d = d0(new Date()); d.setDate(d.getDate() + i); if (!dayOff(d)) { SK = dkey(d); break } } SK = SK || dkey(new Date()) }
    if (ST && !slotOk(ST, BUSY)) ST = null; if (!ST) ST = slotsOf(SK).find(m => slotOk(m, BUSY)) || null;
    $("wsc").innerHTML = calGrid(SK, d => ({ off: dayOff(d) })) + `<p class="mute" style="margin:8px 0 4px;font-size:14px">${dlabel(kdate(SK))}</p><div class="slots">${slotsOf(SK).map(m => `<button type="button" class="chip" data-tm="${m}" aria-pressed="${ST == m}" ${slotOk(m, BUSY) ? '' : 'disabled'}>${tlabel(m)}</button>`).join('')}</div><p class="mute" style="font-size:13px;margin:6px 0 0">${ST ? `Naka-schedule: <b>${schedLabel(ST)}</b>` : 'Pumili ng oras.'}</p>`;
    $("wsc").querySelectorAll("[data-day]").forEach(x => x.onclick = () => { SK = x.dataset.day; ST = null; draw() });
    $("wsc").querySelectorAll("[data-tm]").forEach(x => x.onclick = () => { ST = +x.dataset.tm; draw() });
  };
  draw();
  if (sb.rpc) sb.rpc("tech_busy", { t: b.tech_id }).then(({ data }) => { BUSY = (data || []).map(x => new Date(typeof x == 'object' && x ? x.tech_busy : x).getTime()).filter(x => x); draw() });
  $("wbk").onclick = () => { TRACK = b; trackView() };
  $("wgo").onclick = async () => {
    const n = $("wn").value.trim(), ad = $("wad").value.trim();
    if (n.length < 5) { $("we").textContent = "Ilarawan ang problema."; return } if (ad.length < 5) { $("we").textContent = "Ilagay ang buong address mo."; return } if (!ST) { $("we").textContent = "Pumili ng oras sa kalendaryo."; return }
    busy("wgo", true);
    const { data, error } = await sb.from("bookings").insert({ customer_id: USER.id, tech_id: b.tech_id, cust_name: USER.name, tech_name: b.tech_name, svc: 'Warranty: ' + b.svc, address: ad, ...(b.cust_lat != null ? { cust_lat: b.cust_lat, cust_lng: b.cust_lng } : {}), sched: `${dabs(ST)} · ${tlabel(ST)}`, sched_at: new Date(ST).toISOString(), amt: 0, booking_fee: 0, pay_method: 'cash', warranty_of: b.id, cust_note: n }).select().single();
    busy("wgo", false);
    if (error) { $("we").textContent = "Hindi naipadala: " + error.message; return }
    TRACK = upsertTx(data); trackView();
  };
}
// Sa home ng customer: resibo ng mga natapos na serbisyo nitong nakaraang 30 araw.
function rcptBox() {
  const L = myBookings().filter(x => x.st == 'Natapos' && Date.now() - tms(x.done_at || x.updated_at) < 30 * 864e5).sort((a, b) => tms(b.done_at || b.updated_at) - tms(a.done_at || a.updated_at)).slice(0, 3);
  if (!L.length) return '';
  return foldBox('rcpt', 'Resibo ng natapos mong serbisyo', `${L.length} resibo · I-tap para makita`, `<div class="rcpt">${L.map(b => `<div class="rr"><span><b>${esc(b.svc)}</b><small>${esc(first(b.tech_name))} · ${dabs(b.done_at || b.updated_at)} · ${fmt(total(b))}</small></span><button class="chip" data-rcp="${b.id}">⬇ Resibo</button></div>`).join('')}<p class="err" id="rcpe" role="alert"></p></div>`);
}
function bindRcp(el) {
  el.querySelectorAll('[data-rcp]').forEach(btn => btn.onclick = async () => {
    const b = TX.find(x => x.id == btn.dataset.rcp); if (!b) return;
    const t = btn.textContent; btn.disabled = true; btn.textContent = 'Ginagawa…';
    const e = await receipt(b); btn.disabled = false; btn.textContent = t;
    const er = $('rcpe'); if (e) { if (er) er.textContent = e; else alertNote(e) }
  });
}
// Resibo ng serbisyo (PDF) para sa natapos na booking.
const ADDR = 'P. Angeles St., Barangay Concepcion Baliwag, Bulacan';
async function receipt(b) {
  if (!await loadPDF()) return 'Hindi ma-load ang PDF maker. Subukan ulit.';
  const { jsPDF } = window.jspdf, d = new jsPDF({ unit: 'mm', format: 'a5' }), P = n => 'PHP ' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ink = [12, 35, 112], mute = [90, 107, 154], L = 12, R = 136, done = new Date(b.done_at || b.updated_at);
  const logo = await imgData('img/logo.png'); if (logo) d.addImage(logo, 'PNG', L, 10, 14, 14);
  d.setTextColor(...ink); d.setFont('helvetica', 'bold'); d.setFontSize(15); d.text('CoolFix', L + 17, 17);
  d.setFont('helvetica', 'normal'); d.setFontSize(7.5); d.setTextColor(...mute); d.text(ADDR, L + 17, 21.5); d.text('coollfix.com', L + 17, 25.5);
  d.setTextColor(...ink); d.setFont('helvetica', 'bold'); d.setFontSize(12); d.text('ACKNOWLEDGEMENT RECEIPT', R, 16, { align: 'right' });
  d.setFont('helvetica', 'normal'); d.setFontSize(8); d.setTextColor(...mute); d.text('Booking ' + (b.code || b.id), R, 21, { align: 'right' }); d.text(done.toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }), R, 25, { align: 'right' });
  d.setDrawColor(211, 222, 242); d.setLineWidth(.4); d.line(L, 30, R, 30);
  let y = 37; d.setFontSize(9);
  [['Customer', b.cust_name], ['Address', b.address], ['Technician', b.tech_name], ['Bayad', 'Cash o GCash sa technician']].forEach(([a, v]) => { const t = d.splitTextToSize(String(v || '-'), R - L - 26); d.setTextColor(...mute); d.text(a, L, y); d.setTextColor(...ink); d.text(t, L + 26, y); y += 5 * t.length });
  y += 3; d.setFillColor(238, 244, 252); d.rect(L, y - 4.5, R - L, 7, 'F'); d.setFont('helvetica', 'bold'); d.setTextColor(...ink); d.text('Serbisyo', L + 1, y); d.text('Halaga', R - 1, y, { align: 'right' }); d.setFont('helvetica', 'normal'); y += 7;
  const row = (a, v, bold) => { const t = d.splitTextToSize(a, R - L - 34); if (bold) d.setFont('helvetica', 'bold'); d.setTextColor(...ink); d.text(t, L + 1, y); d.text(v, R - 1, y, { align: 'right' }); d.setFont('helvetica', 'normal'); y += 4.6 * t.length + 1.5 };
  String(b.svc || '').split(/; | \+ /).forEach((s, i) => row(s, i ? '' : P(b.amt)));
  if (b.extra_amt) row('Dagdag na inaprubahan: ' + (b.extra_note || ''), P(b.extra_amt));
  if (b.parts_amt) row('Parts / materyales: ' + (b.parts_note || ''), P(b.parts_amt));
  if (b.booking_fee) row('Booking fee (CoolFix app)', P(b.booking_fee));
  if (b.discount) row(b.promo == 'CREDIT' ? 'Credit / referral' : 'Promo code ' + b.promo, '- ' + P(b.discount));
  if (b.cancel_due) row('Cancellation fee (naunang booking)', P(b.cancel_due));
  if (taxOf(b)) row('Tax (Service Receipt)', P(taxOf(b)));
  d.line(L, y - 2, R, y - 2); y += 3; row('KABUUANG BAYAD', P(total(b)), true);
  y += 4; d.setFillColor(234, 248, 239); d.rect(L, y - 4, R - L, b.warranty_until ? 12 : 0, 'F');
  if (b.warranty_until) { d.setTextColor(19, 80, 43); d.setFontSize(9); d.text(d.splitTextToSize(`Warranty: libreng balik hanggang ${new Date(b.warranty_until).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' })} kapag bumalik ang sira. I-request sa CoolFix app.`, R - L - 4), L + 2, y + 1); y += 14 }
  y = sigPdf(d, b, await loadSigs(b.id, true), y, { L, R, ink, mute });
  d.setFontSize(7.5); d.setTextColor(...mute); d.text(d.splitTextToSize('Resibo ito ng serbisyo mula sa CoolFix app. Hindi ito BIR Official Receipt. Kung may problema sa bayad o trabaho, i-report sa app.', R - L), L, y + 2);
  d.save(`CoolFix-Resibo-${b.code || b.id}.pdf`);
  return '';
}

// ---------- E-signature ng customer at technician sa resibo (091) ----------
// Pipirma sa signature pad (daliri o mouse) kapag "Dumating na" o "Natapos". Ang customer ay pipirma sa sarili niyang
// app o sa phone ng technician. Isang beses lang ang bawat pirma; lalabas ang pangalan at pirma sa baba ng resibo (PDF).
let SIGS = {};
const sigOpen = b => ['Dumating na', 'Natapos'].includes(b.st || b.status);
async function loadSigs(id, force) {
  if (SIGS[id] && !force) return SIGS[id];
  const { data, error } = await sb.from('booking_signatures').select('*').eq('booking_id', id);
  if (error) return SIGS[id] || {};
  const o = {}; (data || []).forEach(x => o[x.who] = x); return SIGS[id] = o;
}
const sigBox = b => `<div class="sigb" data-sgb="${b.id}">${sigInner(b, SIGS[b.id] || {})}</div>`;
function sigInner(b, S) {
  const me = USER.role == 'technician' ? 'tech' : 'customer', both = S.customer && S.tech;
  const line = w => { const s = S[w], nm = (w == 'tech' ? b.tech_name : b.cust_name) || '-', can = !s && sigOpen(b) && (w == me || (me == 'tech' && w == 'customer'));
    return `<div class="sgl"><div class="sgi">${s ? `<img src="${esc(s.img)}" alt="Pirma ni ${esc(nm)}">` : ''}</div><b>${esc(nm)}</b><small class="mute">${w == 'tech' ? 'Technician' : 'Customer'} · ${s ? 'Pumirma ' + dtm(s.signed_at) : 'Wala pang pirma'}</small>${can ? `<button class="chip" data-sgn="${w}">${w == me ? '✍ Pumirma' : '✍ Ipapirma sa customer'}</button>` : ''}</div>` };
  return `<b>Pirma sa resibo (e-signature)</b><p class="mute" style="margin:2px 0 8px;font-size:13px">${both ? 'Kumpleto na ang pirma. Nasa baba ng resibo (PDF) ang pangalan at pirma ninyo.' : 'Lalabas sa baba ng resibo (PDF) ang pangalan at pirma ng customer at technician.'}</p><div class="sgr">${line('customer')}${line('tech')}</div><p class="err" data-sge role="alert"></p>`;
}
// Pinupunan at binibind ang lahat ng sig box sa loob ng root (kinukuha ang pirma mula sa server).
function fillSigs(root, b) {
  const el = root && root.querySelector(`[data-sgb="${b.id}"]`); if (!el) return;
  const draw = S => { el.innerHTML = sigInner(b, S); el.querySelectorAll('[data-sgn]').forEach(x => x.onclick = () => sigPad(b, x.dataset.sgn, () => draw(SIGS[b.id] || {}))) };
  draw(SIGS[b.id] || {}); loadSigs(b.id, true).then(S => { if (el.isConnected) draw(S) });
}
function sigPad(b, who, after) {
  const nm = (who == 'tech' ? b.tech_name : b.cust_name) || '', hand = who == 'customer' && USER.role == 'technician';
  const d = document.createElement('div'); d.className = 'sheet-bg'; d.id = 'sgsh';
  d.innerHTML = `<div class="sheet sgp" role="dialog" aria-modal="true" aria-labelledby="sgt"><h2 id="sgt">Pirma ng ${who == 'tech' ? 'technician' : 'customer'}</h2><p class="mute" style="margin:0 0 8px">${esc(nm)} · ${esc(b.code || '')}${hand ? '<br><b>Iabot ang phone sa customer para siya ang pumirma.</b>' : ''}</p><canvas id="sgc" aria-label="Kahon ng pirma"></canvas><p class="mute" style="font-size:12px;margin:4px 0 0">Pumirma sa loob ng kahon gamit ang daliri. Hindi na ito mapapalitan kapag na-save.</p><p class="err" id="sge" role="alert"></p><div class="row2"><button class="btn alt" id="sgclr">Burahin</button><button class="btn" id="sgok">I-save ang pirma</button></div><button class="btn alt" id="sgx">Huwag muna</button></div>`;
  document.body.appendChild(d);
  const c = $('sgc'), r = window.devicePixelRatio || 1, W = c.clientWidth || 320, H = Math.round(W * .4);
  c.width = W * r; c.height = H * r; c.style.height = H + 'px';
  const g = c.getContext('2d'); g.scale(r, r); g.lineWidth = 2.6; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0c2370';
  let on = false, inked = false;
  const pt = e => { const q = c.getBoundingClientRect(); return [e.clientX - q.left, e.clientY - q.top] };
  c.onpointerdown = e => { e.preventDefault(); on = true; try { c.setPointerCapture(e.pointerId) } catch (x) { } const [x, y] = pt(e); g.beginPath(); g.moveTo(x, y); g.lineTo(x + .1, y + .1); g.stroke(); inked = true };
  c.onpointermove = e => { if (!on) return; e.preventDefault(); const [x, y] = pt(e); g.lineTo(x, y); g.stroke() };
  c.onpointerup = c.onpointercancel = () => { on = false };
  const close = () => d.remove();
  $('sgx').onclick = close; d.onclick = e => { if (e.target == d) close() };
  $('sgclr').onclick = () => { g.clearRect(0, 0, W, H); inked = false; $('sge').textContent = '' };
  $('sgok').onclick = async () => {
    if (!inked) return $('sge').textContent = 'Pumirma muna sa loob ng kahon.';
    const o = document.createElement('canvas'); o.width = 500; o.height = 200; o.getContext('2d').drawImage(c, 0, 0, 500, 200);
    busy('sgok', true);
    const { error } = await sb.rpc('sign_booking', { bid: b.id, p_who: who, p_img: o.toDataURL('image/png') });
    busy('sgok', false);
    if (error) return $('sge').textContent = 'Hindi na-save: ' + error.message;
    await loadSigs(b.id, true); close(); if (after) after();
  };
}
// Sa technician: sheet na may pirma ng customer at technician para sa isang booking.
function sigSheet(b) {
  const d = document.createElement('div'); d.className = 'sheet-bg'; d.id = 'sgls';
  d.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Pirma sa resibo"><div class="sigb" data-sgb="${b.id}"></div><button class="btn alt" id="sglx">Isara</button></div>`;
  document.body.appendChild(d); $('sglx').onclick = () => d.remove(); d.onclick = e => { if (e.target == d) d.remove() };
  fillSigs(d, b);
}
// Sa PDF: pangalan, linya at pirma ng customer (kaliwa) at technician (kanan).
function sigPdf(d, b, S, y, { L, R, ink, mute }) {
  if (y > 160) { d.addPage(); y = 20 }
  const cw = 56, ih = 16; y += ih + 4;
  [[L, 'customer', b.cust_name, 'Pirma ng customer'], [R - cw, 'tech', b.tech_name, 'Pirma ng technician']].forEach(([x, w, nm, lb]) => {
    const s = S && S[w];
    if (s && s.img) try { d.addImage(s.img, 'PNG', x + (cw - ih * 2.5) / 2, y - ih - 1, ih * 2.5, ih) } catch (e) { }
    d.setDrawColor(...ink); d.setLineWidth(.3); d.line(x, y, x + cw, y);
    d.setFont('helvetica', 'bold'); d.setFontSize(8.5); d.setTextColor(...ink); d.text(d.splitTextToSize(String(nm || '-'), cw)[0], x + cw / 2, y + 4, { align: 'center' });
    d.setFont('helvetica', 'normal'); d.setFontSize(6.8); d.setTextColor(...mute); d.text(lb, x + cw / 2, y + 7.5, { align: 'center' });
    if (s) d.text('E-signed ' + new Date(s.signed_at).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }), x + cw / 2, y + 10.5, { align: 'center' });
  });
  return y + 15;
}

// ---------- Promo banner at promo code ng technician (075) ----------
// Banner: settings.promo_banner { on, title, text (customer), tnote (technician), img, code, who: all|customer|tech, until }.
// Promo code ng technician: siya ang sasagot ng discount, at sa kanya lang magagamit. Link: coollfix.com/?promo=CODE
let PBAN = null, PPROMO = null, TPROMOS = [];
{ const r = new URLSearchParams(location.search).get('promo'); if (r && /^[a-z0-9]{3,20}$/i.test(r)) { localStorage.setItem('cf_promo', r.toUpperCase()); const q = new URLSearchParams(location.search); q.delete('promo'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash) } }
const pbImg = u => typeof u == 'string' && /^(https:\/\/|img\/|blob:)/.test(u) ? u : '';
const pbOn = who => { const b = PBAN; return !!(b && b.on && (b.title || pbImg(b.img)) && (!b.until || Date.now() < tms(b.until)) && (!b.who || b.who == 'all' || b.who == who)) };
const siteUrl = () => /^https?:/.test(location.origin) ? location.origin + location.pathname : 'https://coollfix.com/';
function promoBanner(who, prev) {
  const b = prev || PBAN; if (!prev && !pbOn(who)) return ''; const cust = who == 'customer', img = pbImg(b.img), txt = cust ? b.text : (b.tnote || b.text);
  return `<section class="pban" aria-label="${esc(b.title || 'Promo')}">${img ? `<img class="pbi" src="${esc(img)}" alt="${esc(b.title || 'Promo')}">` : `<div class="pbt"><b>${esc(b.title)}</b></div>`}<div class="pbx">${img && b.title ? `<b class="pbh">${esc(b.title)}</b>` : ''}${txt ? `<p>${esc(txt)}</p>` : ''}${b.code ? `<div class="pbr"><span class="pbc">${esc(b.code)}</span>${cust && !prev ? `<button class="btn" type="button" id="pbuse"${PPROMO && PPROMO.code == b.code ? ' aria-pressed="true"' : ''}>${PPROMO && PPROMO.code == b.code ? '✓ Ia-apply sa booking mo' : 'Gamitin sa booking'}</button>` : ''}</div>` : ''}${b.until ? `<small class="mute">Hanggang ${dstr(b.until)}</small>` : ''}</div></section>`;
}
// Customer: promo code mula sa link o banner, awtomatikong ilalagay sa booking form.
async function initPromo() {
  const code = localStorage.getItem('cf_promo'); if (!code || !USER || USER.role != 'customer') return '';
  const { data, error } = sb.rpc ? await sb.rpc('promo_info', { p_code: code }) : { data: { code } };
  if (error && !/function|schema cache|no fn/i.test(error.message || '')) { localStorage.removeItem('cf_promo'); PPROMO = null; return `Hindi magamit ang promo code na ${esc(code)}: ${esc(error.message)}` }
  PPROMO = data && data.code ? data : { code };
  if (PPROMO.tech_id && !WANT) { const t = ALLT.find(x => x.id == PPROMO.tech_id) || TECHS.find(x => x.id == PPROMO.tech_id); if (t) WANT = t }
  return '';
}
const promoUse = code => { PPROMO = { code }; localStorage.setItem('cf_promo', code) };
const promoDone = code => { if (PPROMO && PPROMO.code == code) { PPROMO = null; localStorage.removeItem('cf_promo') } };
function promoNote() {
  const p = PPROMO; if (!p || (PBAN && PBAN.code == p.code && pbOn('customer'))) return '';
  const v = p.value ? (p.kind == 'pct' ? p.value + '%' : fmt(p.value)) + ' off' : 'discount';
  return `<p class="note wty pnote">🎟️ Promo code <b>${esc(p.code)}</b>${p.tech_name ? ` ni ${esc(first(p.tech_name))}` : p.co_name ? ` ng ${esc(p.co_name)}` : ''}: <b>${v}</b>. ${p.tech_id ? `Magagamit ito kapag si ${esc(first(p.tech_name || 'technician'))} ang na-book mo. ` : p.co_name ? `Magagamit ito kapag technician ng ${esc(p.co_name)} ang na-book mo. ` : ''}Awtomatiko itong ilalagay sa booking. <button class="chip" type="button" id="ppx">Huwag gamitin</button></p>`;
}
function bindPromoC(re) {
  if ($('pbuse')) $('pbuse').onclick = () => { promoUse(PBAN.code); re() };
  if ($('ppx')) $('ppx').onclick = () => { if (WANT && PPROMO && WANT.id == PPROMO.tech_id) WANT = null; PPROMO = null; localStorage.removeItem('cf_promo'); re() };
}
// Technician: sariling promo code.
async function loadTP() { if (!USER || !['technician', 'company'].includes(USER.role)) return; const { data, error } = await sb.from('promo_codes').select('*').eq('owner', USER.id); TPROMOS = error ? [] : (data || []).sort((a, b) => (b.active - a.active) || tms(b.created_at) - tms(a.created_at)) }
function tPromoBox() {
  const L = TPROMOS, used = c => myJobs().filter(b => b.promo == c && !['Kinansela', 'Tinanggihan'].includes(b.st)).length, sg = (first(USER.name).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8) || 'TECH') + '100';
  return `<section class="refb tpromo" id="tpb"><h3>🎟️ Promo code ko</h3><p class="mute">${USER.role == 'company' ? `Gumawa ng discount code ng company mo at i-share ang link. Magagamit ito kapag <b>kahit sinong kumpirmadong technician mo</b> ang na-book, isang beses bawat customer. <b>Kayo ang sasagot ng discount</b>: ibabawas ito sa babayaran ng customer, at hindi ito kinukunan ng ${PCT} commission.` : `Gumawa ng sariling discount code para sa mga customer mo at i-share ang link. <b>Ikaw ang sasagot ng discount</b>: ibabawas ito sa babayaran ng customer sa iyo, at hindi ito kinukunan ng ${PCT} commission. Magagamit lang ang code kapag ikaw ang na-book, isang beses bawat customer.`}</p>
  ${L.map(p => `<div class="tpc${p.active ? '' : ' off'}"><div class="refc"><span>${fmt(p.value)} off<small>${USER.role == 'company' ? (p.max_uses ? 'hanggang ' + p.max_uses + ' customer' : 'walang limit') : used(p.code) + (p.max_uses ? '/' + p.max_uses : '') + ' nagamit'}${p.expires_at ? ' · hanggang ' + dstr(p.expires_at) : ''}${p.active ? '' : ' · naka-off'}</small></span><b>${esc(p.code)}</b></div><div class="row2">${p.active ? `<button class="btn" type="button" data-tpsh="${esc(p.code)}">I-share ang link</button><button class="btn alt" type="button" data-tpcp="${esc(p.code)}">Kopyahin</button>` : ''}<button class="btn alt" type="button" data-tpon="${esc(p.code)}" data-on="${p.active ? '' : '1'}">${p.active ? 'Patayin' : 'Buksan ulit'}</button></div></div>`).join('')}
  <details class="qf"${L.length ? '' : ' open'}><summary>Gumawa ng bagong promo code</summary>
  <label>Code (4 hanggang 15 letra o numero)<input id="tpc" maxlength="15" placeholder="hal. ${esc(sg)}" autocapitalize="characters"></label>
  <div class="row2"><label style="flex:1">Discount (₱20 hanggang ₱1,000)<input type="number" id="tpv" min="20" max="1000" step="10" placeholder="hal. 100"></label><label style="flex:1">Ilang customer (blangko = walang limit)<input type="number" id="tpm" min="1" max="1000"></label></div>
  <label>Expiry (blangko = wala)<input type="date" id="tpe"></label>
  <p class="err" id="tperr" role="alert"></p><button class="btn" id="tps" type="button">Gumawa ng code</button></details>
  <p class="mute" id="tpmsg" role="status" style="font-size:13px;margin:6px 0 0"></p></section>`;
}
function techPromo() { VIEW = 'pm'; A.innerHTML = `<div class='panel au'><h2>Promo code</h2>${tPromoBox()}</div>`; bindTP() }
function bindTP() {
  const box = $('tpb'); if (!box) return;
  const re = async m => { await loadTP(); const x = $('tpb'); if (!x) return; x.outerHTML = tPromoBox(); bindTP(); if (m) $('tpmsg').textContent = m };
  const msg = c => { const p = TPROMOS.find(x => x.code == c) || {}; return `May ${fmt(p.value)} discount ka sa CoolFix (aircon at appliance technician) ${USER.role == 'company' && CO ? 'kapag technician ng ' + CO.company.name + ' ang na-book mo' : 'kapag ako ang na-book mo'}. Gamitin ang promo code ${c}: ` };
  const link = c => siteUrl() + '?promo=' + c;
  box.querySelectorAll('[data-tpcp]').forEach(b => b.onclick = async () => { const c = b.dataset.tpcp; try { await navigator.clipboard.writeText(cfT(msg(c)) + link(c)); $('tpmsg').textContent = 'Nakopya na ang link. I-paste sa Facebook, Messenger o text.' } catch (e) { $('tpmsg').textContent = link(c) } });
  box.querySelectorAll('[data-tpsh]').forEach(b => b.onclick = async () => { const c = b.dataset.tpsh; try { if (navigator.share) return await navigator.share({ title: 'CoolFix promo ' + c, text: cfT(msg(c)), url: link(c) }) } catch (e) { return } box.querySelector(`[data-tpcp="${c}"]`).click() });
  box.querySelectorAll('[data-tpon]').forEach(b => b.onclick = async () => { b.disabled = true; const { error } = await sb.rpc('tech_promo_toggle', { p_code: b.dataset.tpon, p_on: !!b.dataset.on }); if (error) { b.disabled = false; $('tpmsg').textContent = error.message; return } re(b.dataset.on ? 'Naka-on ulit ang code.' : 'Naka-off na ang code. Hindi na ito magagamit ng bagong booking.') });
  if ($('tps')) $('tps').onclick = async () => {
    const c = $('tpc').value.trim().toUpperCase(), v = Math.round(+$('tpv').value), m = $('tpm').value ? Math.round(+$('tpm').value) : null, ex = $('tpe').value, e = $('tperr');
    if (!/^[A-Z0-9]{4,15}$/.test(c)) { e.textContent = 'Code: 4 hanggang 15 letra o numero, walang espasyo.'; return }
    if (!(v >= 20 && v <= 1000)) { e.textContent = 'Discount: ₱20 hanggang ₱1,000 lang.'; return }
    if (m !== null && !(m >= 1 && m <= 1000)) { e.textContent = 'Ilang customer: 1 hanggang 1000.'; return }
    busy('tps', true); const { error } = await sb.rpc('tech_promo_save', { p_code: c, p_value: v, p_max: m, p_until: ex ? new Date(ex + 'T23:59:59+08:00').toISOString() : null }); busy('tps', false);
    if (error) { e.textContent = error.message; return }
    re(`Nagawa na ang ${c}. I-share ang link sa mga customer mo.`);
  };
}
// Admin: editor ng promo banner (nasa tab na Promo).
function pbAdm() {
  const b = PBAN || { on: false, who: 'all' }, E = x => esc(String(x ?? '')), codes = PROMOS.filter(p => !p.owner && p.active);
  return `<section class='card' id='pbadm'><div class='ch'><h3>Promo banner</h3><span class='mute'>${pbOn('customer') || pbOn('tech') ? 'Naka-on' : 'Naka-off'}</span></div>
  <p class='mute' style='margin:0 0 8px'>Lalabas sa itaas ng home ng customer at dashboard ng technician (hal. 8.8, 11.11, 12.12). Pwedeng palitan buwan-buwan.</p>
  <label class='ck'><input type='checkbox' id='pbon' ${b.on ? 'checked' : ''}> Ipakita ang banner</label>
  <label>Pamagat<input id='pbt' maxlength='40' value='${E(b.title)}' placeholder='hal. 12.12 PROMO'></label>
  <label>Mensahe sa customer<input id='pbx' maxlength='200' value='${E(b.text)}' placeholder='hal. ₱100 OFF sa total bill mo! Gamitin ang code CF1212.'></label>
  <label>Mensahe sa technician<input id='pbn' maxlength='200' value='${E(b.tnote)}' placeholder='hal. Sagot ng CoolFix ang discount.'></label>
  <div class='row2'><label style='flex:1'>Promo code<select id='pbc'><option value=''>Wala</option>${[...new Set([...codes.map(p => p.code), ...(b.code ? [b.code] : [])])].map(c => `<option ${c == b.code ? 'selected' : ''}>${E(c)}</option>`).join('')}</select></label><label style='flex:1'>Para kanino<select id='pbw'>${[['all', 'Customer at technician'], ['customer', 'Customer lang'], ['tech', 'Technician lang']].map(([k, l]) => `<option value='${k}' ${(b.who || 'all') == k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label style='flex:1'>Hanggang (blangko = wala)<input type='date' id='pbu' value='${b.until ? new Date(tms(b.until) + 8 * 3600e3).toISOString().slice(0, 10) : ''}'></label></div>
  <p class='gh'>Banner design (PNG o JPG, hanggang 3 MB; mas maganda kung 3:1, hal. 1200 × 400)</p>
  <div class='row2'><label class='btn alt' style='flex:1;text-align:center'>${pbImg(b.img) ? 'Palitan ang design' : 'Mag-upload ng design'}<input type='file' id='pbf' accept='image/png,image/jpeg' hidden></label>${pbImg(b.img) ? `<button class='btn alt' id='pbrm' type='button' style='flex:1'>Alisin ang design</button>` : ''}</div>
  <p class='gh'>Preview</p><div id='pbpv'>${promoBanner('customer', b)}</div>
  <p class='mute' id='pbe' role='status'></p><button class='btn' id='pbs' type='button'>I-save ang banner</button></section>`;
}
function bindPbAdm(re) {
  const e = $('pbe'); if (!e) return; const say = (t, bad) => { e.className = bad ? 'err' : 'mute'; e.textContent = t };
  let img = (PBAN && PBAN.img) || '';
  const cur = () => { const u = $('pbu').value; return { on: $('pbon').checked, title: $('pbt').value.trim(), text: $('pbx').value.trim(), tnote: $('pbn').value.trim(), code: $('pbc').value, who: $('pbw').value, img, until: u ? new Date(u + 'T23:59:59+08:00').toISOString() : null } };
  const pv = () => { $('pbpv').innerHTML = promoBanner('customer', cur()) };
  ['pbt', 'pbx', 'pbn', 'pbc', 'pbu'].forEach(id => $(id).addEventListener('input', pv));
  $('pbf').onchange = async () => {
    const f = $('pbf').files[0]; if (!f) return;
    if (!/^image\/(png|jpeg)$/.test(f.type) || f.size > 3145728) return say('PNG o JPG lang, hanggang 3 MB.', true);
    say('Ina-upload…'); const path = `${USER.id}/banner-${Date.now()}.${f.type == 'image/png' ? 'png' : 'jpg'}`;
    const up = await sb.storage.from(AVB).upload(path, f, { upsert: true, contentType: f.type, cacheControl: '31536000' });
    if (up.error) return say('Hindi na-upload: ' + up.error.message, true);
    img = purl(path); pv(); say('Na-upload. Pindutin ang I-save para gamitin.');
  };
  if ($('pbrm')) $('pbrm').onclick = () => { img = ''; pv(); say('Inalis ang design. Pindutin ang I-save.') };
  $('pbs').onclick = async () => {
    const v = cur(); if (v.on && !v.title && !img) return say('Lagyan ng pamagat o design ang banner.', true);
    busy('pbs', true); const er = await saveSetting('promo_banner', v); busy('pbs', false);
    if (er) return say('Hindi na-save: ' + (er.message || er), true);
    PBAN = v; re(); const x = $('pbe'); if (x) x.textContent = 'Na-save na. Makikita na ito ng mga customer at technician.';
  };
}

// ---------- Admin: promo code at referral ----------
let PROMOS = [], AREFS = [], ACRED = [];
async function loadPromo() { const [p, r, c] = await Promise.all([sb.from('promo_codes').select('*').order('created_at', { ascending: false }), sb.from('referrals').select('*'), sb.from('credits').select('*')]); PROMOS = p.data || []; AREFS = r.data || []; ACRED = c.data || [] }
function admPm() {
  VIEW = "admin"; const E = x => esc(String(x ?? '')), used = c => TX.filter(b => b.promo == c && !['Kinansela', 'Tinanggihan'].includes(b.st)).length, nm = id => (PROFILES.find(p => p.id == id) || {}).name || '—';
  const out = ACRED.filter(x => !x.booking_id).reduce((n, x) => n + x.amt, 0), spent = TX.filter(b => b.st == 'Natapos' && !b.promo_tech).reduce((n, b) => n + (b.discount || 0), 0);
  A.innerHTML = `<div class='dash'><div class='dh'><div><h2>Promo at referral</h2><p class='mute'>Sagot ng CoolFix ang discount ng code na gawa ng admin: ibinabalik ito sa wallet ng technician pagka-Natapos ng booking. Ang code na gawa ng technician ay siya ang sumasagot.</p></div></div>
  ${pbAdm()}
  <div class='grid2'><section class='card'><div class='ch'><h3>Referral</h3></div>
   <div class='stats'><div><b>${AREFS.length}</b><small>Gumamit ng code</small></div><div><b>${AREFS.filter(x => x.rewarded_at).length}</b><small>Natapos ang unang booking</small></div><div><b>${fmt(out)}</b><small>Credits na hindi pa nagagamit</small></div><div><b>${fmt(spent)}</b><small>Kabuuang discount na naibigay</small></div></div>
   <label class='prow'><span>Credit ng bagong customer</span><span>₱ <input type='number' id='rfn' min='0' max='1000' step='10' value='${REFN}'></span></label>
   <label class='prow'><span>Credit ng nag-imbita (pagkatapos ng unang booking ng kaibigan)</span><span>₱ <input type='number' id='rfi' min='0' max='1000' step='10' value='${REFI}'></span></label>
   <p class='mute' id='rfe' role='status'></p><button class='btn' id='rfs'>I-save</button>
   ${AREFS.length ? `<p class='gh'>Mga huling referral</p>${AREFS.slice(-10).reverse().map(x => `<div class='li'><div><b>${E(nm(x.new_user))}</b><small>inimbita ni ${E(nm(x.referrer))} · ${dstr(x.created_at)}</small></div><div class='km'>${x.rewarded_at ? `<span class='pill ok'>Natapos</span>` : `<span class='pill wt'>Wala pang natapos</span>`}</div></div>`).join('')}` : ''}</section>
  <section class='card'><div class='ch'><h3>Gumawa ng promo code</h3></div>
   <label>Code (letra at numero lang)<input id='pmc' maxlength='20' placeholder='hal. LINIS100' autocapitalize='characters'></label>
   <div class='row2'><label style='flex:1'>Uri<select id='pmk'><option value='fixed'>₱ discount</option><option value='pct'>% discount</option></select></label><label style='flex:1'>Halaga<input type='number' id='pmv' min='1' placeholder='hal. 100'></label></div>
   <div class='row2'><label style='flex:1'>Ilang beses magagamit (blangko = walang limit)<input type='number' id='pmm' min='1'></label><label style='flex:1'>Simula (blangko = ngayon)<input type='date' id='pmst'></label><label style='flex:1'>Expiry (blangko = wala)<input type='date' id='pme'></label></div>
   <label class='ck'><input type='checkbox' id='pmf'> Para lang sa unang booking ng customer</label>
   <label>Note (para sa admin)<input id='pmn' maxlength='100' placeholder='hal. Promo sa Facebook, Disyembre'></label>
   <p class='err' id='pmerr' role='alert'></p><button class='btn' id='pms'>Gumawa</button></section></div>
  <section class='card'><div class='ch'><h3>Loyalty card ng customer</h3><span class='mute'>${LYGOAL} stamps = 1 libreng serbisyo</span></div>
   <p class='mute' style='margin:0 0 6px;font-size:14px'>Bawat natapos na booking ng customer ay may stamp. Sa ika-${LYGOAL}, libre ang isang regular na cleaning o minor na repair sa susunod niyang booking; kung mabigat ang ipapagawa, may porsyentong discount. Sagot ng CoolFix ang discount.</p>
   <label class='prow'><span>Regular cleaning: libre kung hanggang (isang unit)</span><span>₱ <input type='number' id='lyca' min='100' max='20000' step='50' value='${LYCMAX}'></span></label>
   <label class='prow'><span>Minor repair: libre kung hanggang (isang unit)</span><span>₱ <input type='number' id='lyra' min='100' max='20000' step='50' value='${LYRMAX}'></span></label>
   <label class='prow'><span>Discount kapag mabigat ang ipapagawa</span><span><input type='number' id='lyp' min='0' max='100' step='5' value='${LYPCT}'> %</span></label>
   <label>Salitang nagpapabigat (kahit mura, hiwalay ng kuwit)<input id='lyw' maxlength='400' value='${esc(LYWORDS.join(', '))}'></label>
   <p class='mute' id='lye' role='status'></p><button class='btn' id='lys'>I-save</button></section>
  <section class='card'><div class='ch'><h3>Mga promo code</h3><span class='mute'>${PROMOS.length}</span></div>
  ${PROMOS.length ? `<div class='tw'><table><thead><tr><th>Code</th><th>Gawa ni</th><th>Discount</th><th>Nagamit</th><th>Simula</th><th>Expiry</th><th>Para kanino</th><th>Note</th><th>Status</th></tr></thead><tbody>${PROMOS.map(p => `<tr><td><b>${E(p.code)}</b></td><td>${p.owner ? E(nm(p.owner)) + ' <small class="mute">(technician)</small>' : 'CoolFix'}</td><td>${p.kind == 'pct' ? p.value + '%' : fmt(p.value)}</td><td>${used(p.code)}${p.max_uses ? ' / ' + p.max_uses : ''}</td><td>${p.starts_at ? dstr(p.starts_at) : '—'}</td><td>${p.expires_at ? dstr(p.expires_at) : '—'}</td><td>${p.first_only ? 'Unang booking' : 'Lahat'}</td><td>${E(p.note)}</td><td><button class='chip' data-pmt='${E(p.code)}'>${p.active ? 'Naka-on · patayin' : 'Naka-off · buksan'}</button></td></tr>`).join('')}</tbody></table></div>` : `<p class='mute'>Wala pang promo code.</p>`}</section></div>`;
  $('rfs').onclick = async () => { const a = Math.round(+$('rfn').value), b = Math.round(+$('rfi').value), e = $('rfe'); if (!(a >= 0 && a <= 1000 && b >= 0 && b <= 1000)) { e.className = 'err'; e.textContent = '0 hanggang 1000 lang.'; return } const er = await saveSetting('ref_new', a) || await saveSetting('ref_inv', b); if (er) { e.className = 'err'; e.textContent = 'Hindi na-save: ' + er.message; return } REFN = a; REFI = b; admPm(); $('rfe').textContent = 'Na-save na.' };
  $('lys').onclick = async () => { const a = Math.round(+$('lyca').value), b = Math.round(+$('lyra').value), c = Math.round(+$('lyp').value), w = $('lyw').value.split(',').map(x => x.trim()).filter(x => x.length > 1).slice(0, 30), e = $('lye'); if (!(a >= 100 && a <= 20000 && b >= 100 && b <= 20000 && c >= 0 && c <= 100)) { e.className = 'err'; e.textContent = 'Presyo: ₱100 hanggang ₱20,000. Discount: 0 hanggang 100%.'; return } const er = await saveSetting('loyalty_clean_max', a) || await saveSetting('loyalty_repair_max', b) || await saveSetting('loyalty_heavy_pct', c) || await saveSetting('loyalty_heavy_words', w); if (er) { e.className = 'err'; e.textContent = 'Hindi na-save: ' + er.message; return } LYCMAX = a; LYRMAX = b; LYPCT = c; LYWORDS = w; admPm(); $('lye').textContent = 'Na-save na.' };
  $('pms').onclick = async () => {
    const c = $('pmc').value.trim().toUpperCase(), k = $('pmk').value, v = Math.round(+$('pmv').value), m = $('pmm').value ? Math.round(+$('pmm').value) : null, ex = $('pme').value, e = $('pmerr');
    if (!/^[A-Z0-9]{3,20}$/.test(c)) { e.textContent = 'Code: 3 hanggang 20 letra o numero, walang espasyo.'; return }
    if (!(v > 0) || (k == 'pct' && v > 100)) { e.textContent = 'Ayusin ang halaga ng discount.'; return } if (m !== null && !(m > 0)) { e.textContent = 'Ayusin ang bilang ng gamit.'; return }
    busy('pms', true); const { error } = await sb.from('promo_codes').insert({ code: c, kind: k, value: v, max_uses: m, first_only: $('pmf').checked, expires_at: ex ? new Date(ex + 'T23:59:59+08:00').toISOString() : null, note: $('pmn').value.trim(), ...($('pmst').value ? { starts_at: new Date($('pmst').value + 'T00:00:00+08:00').toISOString() } : {}) }); busy('pms', false);
    if (error) { e.textContent = /duplicate|unique/i.test(error.message) ? 'May ganito nang code.' : 'Hindi na-save: ' + error.message; return }
    await loadPromo(); admPm();
  };
  bindPbAdm(admPm);
  A.querySelectorAll('[data-pmt]').forEach(b => b.onclick = async () => { const p = PROMOS.find(x => x.code == b.dataset.pmt); b.disabled = true; const { error } = await sb.from('promo_codes').update({ active: !p.active }).eq('code', p.code); if (error) { b.disabled = false; return alertNote(error.message) } await loadPromo(); admPm() });
}

// ---------- Service report ----------
// Report ng technician sa bawat trabaho: nakita, ginawa, parts, rekomendasyon, before/after na litrato.
// Makikita ng customer, admin at company. Pwedeng gawin/i-edit habang "Dumating na" o hanggang 7 araw pagka-Natapos (021_service_reports.sql).
let SRS = {}, SRCHK = {};
const SRB = 'service-photos', SRDAYS = 7, SRMAX = 4;
async function loadSR() { const { data } = await sb.from('service_reports').select('*').order('updated_at', { ascending: false }).limit(500); SRS = {}; (data || []).forEach(r => SRS[r.booking_id] = r) }
async function fetchSR(id) { const { data } = await sb.from('service_reports').select('*').eq('booking_id', id); const r = data && data[0]; if (r) SRS[id] = r; return r || null }
const srEditable = b => !!b && USER.role == 'technician' && b.tech_id == USER.id && (b.st == 'Dumating na' || (b.st == 'Natapos' && doneAt(b) > Date.now() - SRDAYS * 864e5));
const srMeta = b => ({ id: b.id, code: b.code || ('#' + b.id), svc: b.svc, tech: b.tech_name, cust: b.cust_name || b.cust || '', addr: b.address || '', done: b.done_at || b.updated_at });
const SURL = {};
async function srUrl(p) { const u = SURL[p]; if (u && u.exp > Date.now()) return u.url; const { data } = await sb.storage.from(SRB).createSignedUrl(p, 3600); if (!data) return ''; SURL[p] = { url: data.signedUrl, exp: Date.now() + 3300e3 }; return data.signedUrl }
async function srFill(root) { for (const im of (root || A).querySelectorAll('img[data-srp]')) { const u = await srUrl(im.dataset.srp); if (!u || !im.isConnected) continue; im.src = u; const a = im.closest('a'); if (a) a.href = u } }
const srSec = (h, t) => t ? `<h3 class="srh">${h}</h3><p class="srt">${esc(t)}</p>` : '';
const srPhotos = (ps, k) => { const L = (ps || []).filter(x => x.k == k); return L.length ? `<h3 class="srh">${k == 'before' ? 'Bago ayusin (before)' : 'Pagkatapos (after)'}</h3><div class="srph">${L.map((x, i) => `<a target="_blank" rel="noopener"><img data-srp="${esc(x.p)}" alt="${k == 'before' ? 'Before' : 'After'} na litrato ${i + 1}"></a>`).join('')}</div>` : '' };
function srHtml(r, m) {
  return `<div class="srep"><div class="rph"><h2 style="margin:0">Service report</h2><span class="pill ok">${esc(m.code)}</span></div>
  <p class="mute" style="margin:4px 0 10px;font-size:14px">${esc(m.svc)}<br>${m.done ? dabs(m.done) + ' · ' : ''}Technician: <b>${esc(m.tech || '')}</b>${m.cust ? ' · Customer: ' + esc(m.cust) : ''}${m.addr ? '<br>' + esc(m.addr) : ''}</p>
  ${srSec('Nakita / problema', r.findings)}${srSec('Ginawa', r.work_done)}${srSec('Parts o materials na ginamit', r.parts)}${srSec('Rekomendasyon', r.recommend)}
  ${srPhotos(r.photos, 'before')}${srPhotos(r.photos, 'after')}
  <p class="mute" style="font-size:12px;margin:10px 0 0">Huling update: ${new Date(r.updated_at || r.created_at).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</p></div>`;
}
// Ipinapakita ang report. el: kung saan ilalagay (A o #panel). back: babalikan.
function srOpen(el, r, m, back) {
  VIEW = "srv";
  el.innerHTML = `${el === A ? '<div class="panel au">' : ''}${srHtml(r, m)}<button class="btn" id="srpdf">I-download ang report (PDF)</button>${srEditable(TX.find(x => x.id == m.id)) ? `<button class="btn alt" id="sred">I-edit ang report</button>` : ''}<button class="btn alt" id="srbk">Bumalik</button><p class="err" id="sre" role="alert"></p>${el === A ? '</div>' : ''}`;
  el.scrollTop = 0; if (el === A) scrollTo(0, 0);
  srFill(el);
  $("srbk").onclick = back;
  if ($("sred")) $("sred").onclick = () => srForm(TX.find(x => x.id == m.id));
  $("srpdf").onclick = async () => { busy("srpdf", true); const e = await srPDF(r, m); busy("srpdf", false); $("sre").textContent = e };
}
// Form ng technician
function srForm(b) {
  if (!b) return; VIEW = "srf"; const r = SRS[b.id] || {}, KEEP = [...(r.photos || [])], NEW = [], DROP = [];
  A.innerHTML = `<div class="panel au"><h2>Service report</h2><p class="mute" style="margin:0 0 8px">${esc(b.code || '')} · ${esc(b.svc)}<br>${esc(b.cust_name)} · ${esc(b.address)}</p>
  <p class="note">Makikita ito ng customer${USER.company_ok ? ', ng company mo,' : ''} at ng CoolFix. Isulat nang malinaw at totoo. Pwede mo itong i-edit hanggang ${SRDAYS} araw pagkatapos ng trabaho.</p>
  <label>Ano ang nakita mo? (problema o kondisyon)<textarea id="sr1" maxlength="2000" rows="3" placeholder="hal. Madumi ang filter at evaporator, mahina ang lamig, may tulo sa drain">${esc(r.findings || '')}</textarea></label>
  <label>Ano ang ginawa mo?<textarea id="sr2" maxlength="2000" rows="3" placeholder="hal. General cleaning ng indoor at outdoor unit, nilinis ang drain line, tinest ang lamig">${esc(r.work_done || '')}</textarea></label>
  <label>Piyesa o materyales na ginamit (kung meron)<textarea id="sr3" maxlength="1000" rows="2" placeholder="hal. 1 capacitor 35uF, 2 metrong drain hose">${esc(r.parts || '')}</textarea></label>
  <label>Rekomendasyon sa customer (kung meron)<textarea id="sr4" maxlength="1000" rows="2" placeholder="hal. Linisin ulit pagkalipas ng 3 buwan. Palitan ang remote battery.">${esc(r.recommend || '')}</textarea></label>
  ${['before', 'after'].map(k => `<div class="srup"><b>${k == 'before' ? 'Litrato bago ayusin (before)' : 'Litrato pagkatapos (after)'}</b> <small class="mute">hanggang ${SRMAX}</small><div class="srph" id="srp-${k}"></div><label class="chip srad" id="sra-${k}">+ Magdagdag ng litrato<input type="file" accept="image/*" multiple data-k="${k}" hidden></label></div>`).join('')}
  <p class="err" id="sre" role="alert"></p><button class="btn" id="srsv">I-save ang report</button><button class="btn alt" id="srbk">Bumalik</button></div>`;
  scrollTo(0, 0);
  const draw = k => {
    const box = $("srp-" + k), old = KEEP.filter(x => x.k == k), nw = NEW.filter(x => x.k == k);
    box.innerHTML = old.map(x => `<span class="srth"><img data-srp="${esc(x.p)}" alt="${k} na litrato"><button type="button" class="srx" data-rmo="${esc(x.p)}" aria-label="Alisin ang litrato">×</button></span>`).join('') + nw.map(x => `<span class="srth"><img src="${x.u}" alt="${k} na litrato"><button type="button" class="srx" data-rmn="${x.id}" aria-label="Alisin ang litrato">×</button></span>`).join('');
    $("sra-" + k).hidden = old.length + nw.length >= SRMAX; srFill(box);
    box.querySelectorAll('[data-rmo]').forEach(x => x.onclick = () => { const i = KEEP.findIndex(y => y.p == x.dataset.rmo); if (i >= 0) DROP.push(...KEEP.splice(i, 1)); draw(k) });
    box.querySelectorAll('[data-rmn]').forEach(x => x.onclick = () => { const i = NEW.findIndex(y => y.id == x.dataset.rmn); if (i >= 0) { URL.revokeObjectURL(NEW[i].u); NEW.splice(i, 1) } draw(k) });
  };
  ['before', 'after'].forEach(draw);
  A.querySelectorAll('input[type=file][data-k]').forEach(inp => inp.onchange = async () => {
    const k = inp.dataset.k; $("sre").textContent = "";
    for (const f of [...inp.files]) {
      if (KEEP.filter(x => x.k == k).length + NEW.filter(x => x.k == k).length >= SRMAX) { $("sre").textContent = `Hanggang ${SRMAX} litrato lang bawat isa.`; break }
      if (f.type && !/^image\//.test(f.type)) { $("sre").textContent = "Litrato lang ang pwede (JPG o PNG)."; continue }
      try { const bl = await shrink(f, 1280); NEW.push({ id: Math.random().toString(36).slice(2), k, b: bl, u: URL.createObjectURL(bl) }) } catch (e) { $("sre").textContent = e.message }
    }
    inp.value = ""; draw(k);
  });
  $("srbk").onclick = () => { NEW.forEach(x => URL.revokeObjectURL(x.u)); techDash() };
  $("srsv").onclick = async () => {
    const v = i => $("sr" + i).value.trim(), e = $("sre");
    if (v(1).length < 5) return e.textContent = "Isulat ang nakita mong problema o kondisyon.";
    if (v(2).length < 5) return e.textContent = "Isulat ang ginawa mo.";
    busy("srsv", true); $("srsv").textContent = "Sine-save…";
    const up = [];
    for (const x of NEW) {
      const p = `${USER.id}/${b.id}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`;
      const { error } = await sb.storage.from(SRB).upload(p, x.b, { contentType: 'image/jpeg' });
      if (error) { busy("srsv", false); $("srsv").textContent = "I-save ang report"; return e.textContent = "Hindi na-upload ang litrato: " + error.message }
      up.push({ k: x.k, p });
    }
    const row = { booking_id: b.id, findings: v(1), work_done: v(2), parts: v(3), recommend: v(4), photos: [...KEEP, ...up] };
    const { data, error } = await sb.from('service_reports').upsert(row, { onConflict: 'booking_id' }).select().single();
    if (error) { busy("srsv", false); $("srsv").textContent = "I-save ang report"; if (up.length && sb.storage.from(SRB).remove) sb.storage.from(SRB).remove(up.map(x => x.p)).then(() => { }, () => { }); return e.textContent = "Hindi na-save: " + error.message }
    if (DROP.length && sb.storage.from(SRB).remove) sb.storage.from(SRB).remove(DROP.map(x => x.p)).then(() => { }, () => { });
    NEW.forEach(x => URL.revokeObjectURL(x.u));
    SRS[b.id] = data; techDash(); const n = A.firstElementChild; if (n) n.insertAdjacentHTML('afterbegin', `<p class="note wty">Na-save ang service report ng ${esc(b.code || 'booking')}. Makikita na ito ng customer.</p>`);
  };
}
// Technician dashboard: listahan ng mga report
function srBox(J) {
  const D = J.filter(x => x.st == 'Natapos').sort((a, b) => doneAt(b) - doneAt(a)), miss = D.filter(x => !SRS[x.id] && srEditable(x)), L = D.slice(0, SRALL ? 200 : 8);
  return `<section class="earn" id="srbox"><h3>Mga service report</h3><p class="mute" style="margin:0 0 6px;font-size:13px">Report ng bawat natapos na trabaho. Makikita ito ng customer${USER.company_ok ? ', ng company mo,' : ''} at ng CoolFix.</p>
  ${miss.length ? `<p class="note">${miss.length} natapos na trabaho ang wala pang report. Gawin ito sa loob ng ${SRDAYS} araw pagkatapos ng trabaho.</p>` : ''}
  ${L.length ? L.map(x => `<div class="mrow"><div><b>${esc(x.code || '')} · ${esc(x.svc)}</b><small>${dabs(doneAt(x))} · ${esc(first(x.cust_name))}</small></div>${SRS[x.id] ? `<span class="pill ok">May report</span><button class="chip" data-srv="${x.id}">Tingnan</button>` : srEditable(x) ? `<span class="pill wt">Wala pa</span><button class="chip" data-srf="${x.id}">Gumawa</button>` : `<span class="pill">Wala</span>`}</div>`).join('') + (D.length > L.length ? `<button class="chip" id="srall" style="margin-top:8px">Ipakita lahat (${D.length})</button>` : '') : '<p class="mute">Wala pang natapos na trabaho. Lalabas dito ang mga report mo.</p>'}</section>`;
}
let SRALL = false;
function bindSR(back) {
  A.querySelectorAll('[data-srf]').forEach(x => x.onclick = () => srForm(TX.find(y => y.id == x.dataset.srf)));
  A.querySelectorAll('[data-srv]').forEach(x => x.onclick = async () => { const id = +x.dataset.srv, b = TX.find(y => y.id == id), j = !b && CO ? CO.jobs.find(y => y.id == id) : null, r = SRS[id] || await fetchSR(id); if (!r) return; srOpen(A, r, b ? srMeta(b) : { id, code: j.code, svc: j.svc, tech: j.tech_name, cust: j.cust, addr: '', done: j.done_at }, back) });
  if ($("srall")) $("srall").onclick = () => { SRALL = true; back(); const s = $("srbox"); if (s) s.scrollIntoView({ block: "start" }) };
}
// PDF ng report (kasama ang mga litrato)
async function srPDF(r, m) {
  if (!await loadPDF()) return 'Hindi ma-load ang PDF maker. Subukan ulit.';
  const { jsPDF } = window.jspdf, d = new jsPDF({ unit: 'mm', format: 'a4' }), ink = [12, 35, 112], mute = [90, 107, 154], L = 15, R = 195;
  const logo = await imgData('img/logo.png'); if (logo) d.addImage(logo, 'PNG', L, 12, 16, 16);
  d.setTextColor(...ink); d.setFont('helvetica', 'bold'); d.setFontSize(17); d.text('CoolFix', L + 20, 20);
  d.setFont('helvetica', 'normal'); d.setFontSize(9); d.setTextColor(...mute); d.text('coollfix.com', L + 20, 25);
  d.setTextColor(...ink); d.setFont('helvetica', 'bold'); d.setFontSize(14); d.text('SERVICE REPORT', R, 19, { align: 'right' });
  d.setFont('helvetica', 'normal'); d.setFontSize(9); d.setTextColor(...mute); d.text('Booking ' + m.code, R, 25, { align: 'right' });
  d.setDrawColor(211, 222, 242); d.setLineWidth(.4); d.line(L, 31, R, 31);
  let y = 39; const kv = (a, v) => { const t = d.splitTextToSize(String(v || '-'), R - L - 32); d.setFontSize(10); d.setTextColor(...mute); d.text(a, L, y); d.setTextColor(...ink); d.text(t, L + 32, y); y += 5.5 * t.length };
  kv('Petsa', m.done ? new Date(m.done).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }) : '-'); kv('Serbisyo', m.svc); kv('Technician', m.tech); if (m.cust) kv('Customer', m.cust); if (m.addr) kv('Address', m.addr);
  const page = h => { if (y + h > 280) { d.addPage(); y = 20 } };
  const sec = (h, t) => { if (!t) return; const tt = d.splitTextToSize(String(t), R - L); page(10 + tt.length * 5); y += 4; d.setFont('helvetica', 'bold'); d.setFontSize(11); d.setTextColor(...ink); d.text(h, L, y); y += 6; d.setFont('helvetica', 'normal'); d.setFontSize(10); d.text(tt, L, y); y += tt.length * 5 };
  sec('Nakita / problema', r.findings); sec('Ginawa', r.work_done); sec('Parts o materials na ginamit', r.parts); sec('Rekomendasyon', r.recommend);
  for (const k of ['before', 'after']) {
    const P = (r.photos || []).filter(x => x.k == k); if (!P.length) continue;
    page(70); y += 5; d.setFont('helvetica', 'bold'); d.setFontSize(11); d.setTextColor(...ink); d.text(k == 'before' ? 'Bago ayusin (before)' : 'Pagkatapos (after)', L, y); y += 3; d.setFont('helvetica', 'normal');
    const W = (R - L - 6) / 2, H = 62;
    for (let i = 0; i < P.length; i++) {
      if (i % 2 == 0) { if (i) y += H + 4; page(H + 4) }
      const u = await srUrl(P[i].p), src = u && await imgData(u);
      const x = L + (i % 2) * (W + 6);
      if (src) { try { const pr = d.getImageProperties(src), s = Math.min(W / pr.width, H / pr.height), w = pr.width * s, h = pr.height * s; d.addImage(src, 'JPEG', x + (W - w) / 2, y + (H - h) / 2, w, h) } catch (e) { } }
      else { d.setDrawColor(211, 222, 242); d.rect(x, y, W, H); d.setFontSize(9); d.setTextColor(...mute); d.text('Hindi ma-load ang litrato', x + 4, y + 8) }
    }
    y += H + 4;
  }
  page(30); y += 8; d.setFontSize(8.5); d.setTextColor(...mute);
  d.text(d.splitTextToSize('Ginawa ng technician sa CoolFix app pagkatapos ng trabaho. Kung may tanong o problema sa trabaho, i-report sa app.', R - L), L, y);
  const pages = d.getNumberOfPages(); for (let i = 1; i <= pages; i++) { d.setPage(i); d.setFontSize(7.5); d.setTextColor(...mute); d.text(`CoolFix service report · ${m.code} · Pahina ${i} ng ${pages}`, L, 289) }
  d.save(`CoolFix-Service-Report-${String(m.code).replace(/[^a-z0-9-]+/gi, '')}.pdf`);
  return '';
}
// ---------- Pag-edit ng serbisyo habang ongoing ang trabaho (035_wallet500_edits_incidents.sql) ----------
// Customer o technician ang magmumungkahi ng bagong listahan ng serbisyo. Kailangang aprubahan ng dalawa
// bago magbago ang serbisyo at presyo ng booking. Sa server kinukuwenta ang totoong presyo.
let EDITS = [], EDT = null; // EDT: editor na bukas { bid, cart, note, ci }
async function loadEdits() { const { data } = await sb.from('booking_edits').select('*').order('created_at', { ascending: false }).limit(300); EDITS = data || [] }
const editOpen = id => EDITS.find(e => e.booking_id == id && e.status == 'hinihintay');
const editLast = id => EDITS.find(e => e.booking_id == id && e.status != 'hinihintay');
const canEdit = b => ['Tinanggap', 'Papunta na', 'Dumating na'].includes(b.st);
function catLine(c, n) { const k = CAT.find(x => x.k == c); if (!k) return null; for (const g of k.g || []) for (const s of g[1] || []) if (s[0] == n) return { t: k.t, p: s[1], kg: s[2] == 'kg' }; return null }
const cartOf = b => (b.items && Array.isArray(b.items.cart) ? b.items.cart : []).map(x => ({ c: x.c, n: x.n, q: x.q }));
const cartBase = L => L.reduce((s, x) => s + ((catLine(x.c, x.n) || {}).p || 0) * x.q, 0);
// Dagdag na trabaho na custom (041): pangalan + napagkasunduang presyo, technician ang naglalagay.
const custOf = b => (b.items && Array.isArray(b.items.custom) ? b.items.custom : []).map(x => ({ n: x.n, p: x.p }));
const custSum = L => L.reduce((s, x) => s + (+x.p || 0), 0);
const qtyTxt = (x, l) => l && l.kg ? ' · ' + (+x.q).toFixed(1) + ' kg' : x.q > 1 ? ' × ' + x.q : '';
// Tinatayang bagong presyo: dating presyo + diperensya ng listahan (para manatili ang tawad at ibang singil).
function editAmt(b, L, C) {
  const ex = (b.items && b.items.extras) || []; let pct = 0;
  OC.forEach(o => { if ((o.a || ex.includes(o.n)) && o.k == 'pct' && typeof o.p == 'number') pct += o.p });
  return Math.max(b.warranty_of ? 0 : 1, Math.round((b.amt || 0) + (cartBase(L) - cartBase(cartOf(b))) * (1 + pct / 100)) + custSum(C || custOf(b)) - custSum(custOf(b)));
}
function editBox(b) {
  const me = USER.role == 'technician' ? 'technician' : 'customer', other = me == 'technician' ? 'customer' : 'technician', e = editOpen(b.id), last = editLast(b.id);
  const err = `<p class="err" id="ede-${b.id}" role="alert"></p>`;
  if (e) {
    const mine = me == 'customer' ? e.ok_c : e.ok_t, st = (ok, l) => `<span class="pill ${ok ? 'ok' : 'wt'}">${l}: ${ok ? '✓ Aprubado' : 'Hinihintay'}</span>`;
    const by = e.by_role == me ? 'mo' : 'ni ' + esc(first(e.by_role == 'customer' ? b.cust_name : b.tech_name));
    const xt = e.by_role == 'technician' && me == 'customer' && !mine;
    return `<div class="quote edq" role="alert"><b>${xt ? `Dagdag na trabaho mula kay ${esc(first(b.tech_name))}: kailangan ng approval mo` : 'Binagong serbisyo: kailangan ng approval ng customer at technician'}</b>
    <p class="mute" style="font-size:13px;margin:4px 0">Mungkahi ${by}${e.note ? `: “${esc(e.note)}”` : ''}</p>
    <div class="edcmp"><div><small>Dati</small><p>${esc(e.old_svc)}</p><b>${fmt(e.old_amt)}</b></div><div class="nw"><small>Bago</small><p>${esc(e.new_svc)}</p><b>${fmt(e.new_amt)}</b></div></div>
    <p class="mute" style="font-size:13px;margin:6px 0">Bagong total na babayaran ng customer: <b>${fmt(total({ ...b, amt: e.new_amt }))}</b>${me == 'technician' && !mine ? '. Huwag munang gawin ang dagdag hangga\'t hindi naaaprubahan.' : ''}</p>
    <div class="edst">${st(e.ok_c, 'Customer')}${st(e.ok_t, 'Technician')}</div>${err}
    ${mine ? `<button class="btn alt" data-er="${e.id}" data-eb="${b.id}">Bawiin ang pagbabago</button>` : `<div class="row2"><button class="btn" data-ea="${e.id}" data-eb="${b.id}">Aprubahan</button><button class="btn alt" data-er="${e.id}" data-eb="${b.id}">Tanggihan</button></div>`}</div>`;
  }
  const done = !last ? '' : last.status == 'aprubado' ? `<p class="note wty">✓ Na-update ang serbisyo: ${fmt(last.old_amt)} → <b>${fmt(last.new_amt)}</b>. Inaprubahan ng customer at technician.</p>` : canEdit(b) ? `<p class="note">${last.status == 'tinanggihan' ? 'Hindi inaprubahan' : 'Binawi'} ang huling pagbabago sa serbisyo.</p>` : '';
  if (!canEdit(b)) return done;
  const tech = me == 'technician';
  if (!EDT || EDT.bid != b.id) return done + (tech ? `<button class="btn edo" data-edo="${b.id}">➕ Magdagdag ng trabaho (custom o galing sa services)</button>` : `<button class="btn alt edo" data-edo="${b.id}">✏️ I-edit ang serbisyo (may dagdag o babaguhin)</button>`);
  const L = EDT.cart, C = EDT.cust, cat = CAT[EDT.ci];
  return done + `<div class="quote edf"><b>${tech ? 'Magdagdag ng trabaho o i-edit ang serbisyo' : 'I-edit ang serbisyo'}</b><p class="mute" style="font-size:13px;margin:2px 0 8px">${tech ? 'Pag-usapan muna ninyo ng customer. Pagkatapos, ilagay dito ang dagdag na trabaho at ipadala. Madadagdag lang ito sa bill kapag inaprubahan ng customer sa app niya.' : `Baguhin ang dami, alisin, o magdagdag ng serbisyo. Mapapalitan lang ang booking kapag inaprubahan din ng ${other}.`}</p>
  ${L.length ? L.map((x, i) => { const l = catLine(x.c, x.n); return `<div class="edl"><span><b>${esc(x.n)}</b><small>${esc(l ? l.t : x.c)} · ${l ? fmt(l.p) + (l.kg ? ' bawat kilo' : '') + qtyTxt(x, l) : 'dating presyo'}</small></span><span class="edq2">${l && l.kg ? `<input type="number" inputmode="decimal" step="0.1" min="0.1" max="50" value="${x.q}" data-edk="${i}" aria-label="Kilo ng freon" style="width:76px"> kg` : `<button type="button" class="chip" data-edm="${i}" aria-label="Bawasan">−</button><b>${x.q}</b><button type="button" class="chip" data-edp="${i}" aria-label="Dagdagan">+</button>`}<button type="button" class="chip" data-edr="${i}" aria-label="Alisin">✕</button></span></div>` }).join('') : ''}
  ${C.map((x, i) => `<div class="edl"><span><b>${esc(x.n)}</b><small>Dagdag na trabaho · napagkasunduang presyo ${fmt(x.p)}</small></span>${tech ? `<span class="edq2"><button type="button" class="chip" data-edcr="${i}" aria-label="Alisin">✕</button></span>` : ''}</div>`).join('')}
  ${!L.length && !C.length ? '<p class="mute">Walang serbisyo. Magdagdag sa ibaba.</p>' : ''}
  ${tech ? `<p class="gh" style="margin:12px 0 4px"><b>1. Custom na trabaho</b> <small class="mute">(pangalan at presyong napagkasunduan)</small></p>
  <div class="row2"><label style="flex:2">Ano ang trabaho<input id="edcn-${b.id}" maxlength="80" value="${esc(EDT.cn)}" placeholder="hal. Paglipat ng outdoor unit"></label>
  <label style="flex:1">Presyo (₱)<input id="edcp-${b.id}" type="number" inputmode="numeric" min="1" max="200000" value="${esc(EDT.cp)}" placeholder="1500"></label></div>
  <button type="button" class="chip" data-edca="${b.id}">+ Idagdag ang custom na trabaho</button>
  <p class="gh" style="margin:12px 0 4px"><b>2. Galing sa services</b></p>` : ''}
  <div class="row2"><label style="flex:1">Kategorya<select id="edc-${b.id}"><option value="">Pumili…</option>${CAT.map((c, i) => `<option value="${i}" ${i == EDT.ci ? 'selected' : ''}>${esc(c.t)}</option>`).join('')}</select></label>
  <label style="flex:1">Serbisyo<select id="eds-${b.id}" ${cat ? '' : 'disabled'}>${cat ? (cat.g || []).map(g => `<optgroup label="${esc(g[0])}">${(g[1] || []).map(s => `<option value="${esc(s[0])}">${esc(s[0])} · ${fmt(s[1])}</option>`).join('')}</optgroup>`).join('') : ''}</select></label></div>
  <button type="button" class="chip" data-eda="${b.id}" ${cat ? '' : 'disabled'}>+ Idagdag ang serbisyo</button>
  <label>Dahilan (makikita ng ${other})<input id="edn-${b.id}" maxlength="300" value="${esc(EDT.note)}" placeholder="hal. May isa pang aircon na kailangang linisin"></label>
  <div class="sum"><div class="ci tot"><span>Serbisyo ngayon</span><b>${fmt(b.amt)}</b></div><div class="ci tot big"><span>Tinatayang bagong presyo ng serbisyo</span><b>${fmt(editAmt(b, L, C))}</b></div></div>${err}
  <div class="row2"><button class="btn" data-esd="${b.id}">${tech ? 'Ipadala sa customer para ma-approve' : 'Ipadala para ma-approve'}</button><button class="btn alt" data-edx="1">Huwag na</button></div></div>`;
}
function bindEdit(root, after) {
  if (!root) return; const q = s => root.querySelectorAll(s);
  const reload = async id => { const [{ data }] = await Promise.all([sb.from('bookings').select('*').eq('id', id).single(), loadEdits()]); if (data) { const b = upsertTx(data); if (TRACK && TRACK.id == b.id) TRACK = b } after() };
  const fail = (id, m) => { const e = $('ede-' + id); if (e) e.textContent = m };
  q('[data-edo]').forEach(x => x.onclick = () => { const j = TX.find(y => y.id == x.dataset.edo); if (!j) return; EDT = { bid: j.id, cart: cartOf(j), cust: custOf(j), note: '', ci: -1, cn: '', cp: '' }; after() });
  q('[data-edx]').forEach(x => x.onclick = () => { EDT = null; after() });
  q('[data-edm]').forEach(x => x.onclick = () => { const L = EDT.cart, i = +x.dataset.edm; if (L[i].q > 1) L[i].q--; else L.splice(i, 1); after() });
  q('[data-edp]').forEach(x => x.onclick = () => { const L = EDT.cart, i = +x.dataset.edp; L[i].q = Math.min(200, L[i].q + 1); after() });
  q('[data-edr]').forEach(x => x.onclick = () => { EDT.cart.splice(+x.dataset.edr, 1); after() });
  q('[data-edcr]').forEach(x => x.onclick = () => { EDT.cust.splice(+x.dataset.edcr, 1); after() });
  q('[data-edk]').forEach(x => x.onchange = () => { const v = Math.round(parseFloat(x.value) * 10) / 10; EDT.cart[+x.dataset.edk].q = v >= 0.1 && v <= 50 ? v : 1; setTimeout(after, 0) });
  q('[data-edca]').forEach(x => x.onclick = () => {
    const n = EDT.cn.trim(), p = Math.round(+EDT.cp);
    if (n.length < 2) return fail(EDT.bid, 'Ilagay kung ano ang dagdag na trabaho.');
    if (!(p >= 1 && p <= 200000)) return fail(EDT.bid, 'Ilagay ang napagkasunduang presyo (₱1 hanggang ₱200,000).');
    if (EDT.cust.length >= 15) return fail(EDT.bid, 'Hanggang 15 custom na trabaho lang.');
    EDT.cust.push({ n, p }); EDT.cn = ''; EDT.cp = ''; after();
  });
  if (EDT) { const c = $('edc-' + EDT.bid), n = $('edn-' + EDT.bid), cn = $('edcn-' + EDT.bid), cp = $('edcp-' + EDT.bid); if (c) c.onchange = () => { EDT.ci = c.value === '' ? -1 : +c.value; after() }; if (n) n.oninput = () => { EDT.note = n.value }; if (cn) cn.oninput = () => { EDT.cn = cn.value }; if (cp) cp.oninput = () => { EDT.cp = cp.value } }
  q('[data-eda]').forEach(x => x.onclick = () => { const c = CAT[EDT.ci], s = $('eds-' + EDT.bid); if (!c || !s || !s.value) return; const i = EDT.cart.findIndex(y => y.c == c.k && y.n == s.value); if (i >= 0) EDT.cart[i].q++; else EDT.cart.push({ c: c.k, n: s.value, q: 1 }); after() });
  q('[data-esd]').forEach(x => x.onclick = async () => {
    const id = +x.dataset.esd; if (!EDT || EDT.bid != id) return;
    if (!EDT.cart.length && !EDT.cust.length) return fail(id, 'Mag-iwan o magdagdag ng kahit isang serbisyo.');
    x.disabled = true; const { error } = await sb.rpc('edit_ask', { bid: id, p_items: { cart: EDT.cart, custom: EDT.cust }, p_note: EDT.note.trim() });
    if (error) { x.disabled = false; return fail(id, 'Hindi naipadala: ' + error.message) }
    EDT = null; reload(id);
  });
  const ans = ok => x => x.onclick = async () => {
    const id = +x.dataset.eb; x.disabled = true; const { error } = await sb.rpc('edit_answer', { eid: +(ok ? x.dataset.ea : x.dataset.er), ok });
    if (error) { x.disabled = false; return fail(id, 'Hindi na-save: ' + error.message) }
    reload(id);
  };
  q('[data-ea]').forEach(ans(true)); q('[data-er]').forEach(ans(false));
}
// Realtime: bagong mungkahi o sagot
function onEdit(r) {
  if (!r || !r.id) return; const i = EDITS.findIndex(x => x.id == r.id), o = i >= 0 ? EDITS[i] : null; if (i >= 0) EDITS[i] = r; else EDITS.unshift(r);
  const b = TX.find(x => x.id == r.booking_id); if (!b) return;
  const me = USER.role == 'technician' ? 'technician' : 'customer';
  if (!o && r.status == 'hinihintay' && r.by_role != me) { toast({ t: 'May binagong serbisyo sa ' + (b.code || 'booking'), s: 'Bagong presyo ng serbisyo: ' + fmt(r.new_amt) + '. I-tap para aprubahan.', id: b.id }); if (me == 'technician') nag('job') }
  else if (o && o.status == 'hinihintay' && r.status != 'hinihintay' && r.by_role == me) toast({ t: r.status == 'aprubado' ? 'Inaprubahan ang bagong serbisyo' : 'Hindi inaprubahan ang pagbabago sa serbisyo', s: (b.code || '') + ' · ' + fmt(r.status == 'aprubado' ? r.new_amt : r.old_amt), id: b.id });
  refresh('booking');
}

// ---------- Job order at resibo (PDF) para sa technician ----------
// Job order: bago at habang ginagawa ang trabaho (detalye, serbisyo, presyo at pirma). Resibo: pagka-Natapos.
async function jobOrder(b) {
  if (!await loadPDF()) return 'Hindi ma-load ang PDF maker. Subukan ulit.';
  const { jsPDF } = window.jspdf, d = new jsPDF({ unit: 'mm', format: 'a5' }), P = n => 'PHP ' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ink = [12, 35, 112], mute = [90, 107, 154], L = 12, R = 136, now = new Date(), dl = x => new Date(x).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' });
  const logo = await imgData('img/logo.png'); if (logo) d.addImage(logo, 'PNG', L, 10, 14, 14);
  d.setTextColor(...ink); d.setFont('helvetica', 'bold'); d.setFontSize(15); d.text('CoolFix', L + 17, 17);
  d.setFont('helvetica', 'normal'); d.setFontSize(7.5); d.setTextColor(...mute); d.text(ADDR, L + 17, 21.5); d.text('coollfix.com', L + 17, 25.5);
  d.setTextColor(...ink); d.setFont('helvetica', 'bold'); d.setFontSize(12); d.text('JOB ORDER', R, 16, { align: 'right' });
  d.setFont('helvetica', 'normal'); d.setFontSize(8); d.setTextColor(...mute); d.text('JO ' + (b.code || b.id), R, 21, { align: 'right' }); d.text('Ginawa: ' + dl(now), R, 25, { align: 'right' });
  d.setDrawColor(211, 222, 242); d.setLineWidth(.4); d.line(L, 30, R, 30);
  let y = 37; d.setFontSize(9);
  const site = b.site && b.site != 'bahay' ? siteName(b.site) : '';
  [['Customer', b.cust_name], ['Address', b.address + (site ? ' (' + site + ')' : '')], ['Schedule', bWhen(b) || ('Booked ' + dl(b.created_at))], ['Technician', b.tech_name], ['Status', b.status || b.st]].forEach(([a, v]) => { const t = d.splitTextToSize(String(v || '-'), R - L - 26); d.setTextColor(...mute); d.text(a, L, y); d.setTextColor(...ink); d.text(t, L + 26, y); y += 5 * t.length });
  if (b.cust_note) { const t = d.splitTextToSize('Problema: ' + b.cust_note, R - L); d.setTextColor(...ink); d.text(t, L, y + 1); y += 5 * t.length + 1 }
  y += 3; d.setFillColor(238, 244, 252); d.rect(L, y - 4.5, R - L, 7, 'F'); d.setFont('helvetica', 'bold'); d.setTextColor(...ink); d.text('Serbisyo', L + 1, y); d.text('Halaga', R - 1, y, { align: 'right' }); d.setFont('helvetica', 'normal'); y += 7;
  const row = (a, v, bold) => { const t = d.splitTextToSize(a, R - L - 34); if (bold) d.setFont('helvetica', 'bold'); d.setTextColor(...ink); d.text(t, L + 1, y); d.text(v, R - 1, y, { align: 'right' }); d.setFont('helvetica', 'normal'); y += 4.6 * t.length + 1.5 };
  const C2 = cartOf(b), CU = custOf(b), sum = cartBase(C2) + custSum(CU), priced = (C2.length || CU.length) && C2.every(x => catLine(x.c, x.n)) && sum <= b.amt && !b.quote_id;
  if (priced) { C2.forEach(x => { const l = catLine(x.c, x.n); row(`${l.t}: ${x.n}${qtyTxt(x, l).replace(' × ', ' x')}`, P(Math.round(l.p * x.q))) }); CU.forEach(x => row('Dagdag na trabaho: ' + x.n, P(x.p))); if (b.amt - sum > 0) row('Iba pang singil (dispatch fee, PMO, atbp.)', P(b.amt - sum)) }
  else String(b.svc || '').split(/; | \+ /).forEach((s, i) => row(s, i ? '' : P(b.amt)));
  if (b.extra_amt) row('Dagdag na inaprubahan: ' + (b.extra_note || ''), (b.extra_amt < 0 ? '- ' : '') + P(Math.abs(b.extra_amt)));
  if (b.parts_amt) row('Parts / materyales: ' + (b.parts_note || ''), P(b.parts_amt));
  if (b.booking_fee) row('Booking fee (CoolFix app)', P(b.booking_fee));
  if (b.discount) row(b.promo == 'CREDIT' ? 'Credit / referral' : 'Promo code ' + b.promo, '- ' + P(b.discount));
  if (b.cancel_due) row('Cancellation fee (naunang booking)', P(b.cancel_due));
  if (taxOf(b)) row('Tax (Service Receipt)', P(taxOf(b)));
  d.line(L, y - 2, R, y - 2); y += 3; row(b.status == 'Natapos' ? 'KABUUANG BAYAD' : 'TINATAYANG KABUUAN', P(total(b)), true);
  y += 3; d.setTextColor(...mute); d.setFontSize(8); d.text('Mga tala ng technician (nakita, ginawa, parts):', L, y); y += 3;
  d.setDrawColor(200, 210, 230); for (let i = 0; i < 4; i++) { y += 6; d.line(L, y, R, y) }
  y += 16; d.setDrawColor(...ink); d.line(L, y, L + 54, y); d.line(R - 54, y, R, y); d.setTextColor(...mute); d.setFontSize(7.5);
  d.text('Pirma ng customer (pagsang-ayon)', L, y + 4); d.text('Pirma ng technician', R - 54, y + 4); y += 10;
  d.text(d.splitTextToSize('Ang presyong nasa CoolFix app ang susundin. Anumang dagdag na serbisyo o parts ay dapat aprubado ng customer sa app bago gawin.', R - L), L, y + 2);
  d.save(`CoolFix-JobOrder-${b.code || b.id}.pdf`);
  return '';
}
// Tech dashboard: listahan ng job order at resibo ng mga booking (aktibo at natapos nitong huling 30 araw).
let DOCALL = false;
function docsBox(J) {
  const L = J.filter(x => ACTIVE.includes(x.st) || (x.st == 'Natapos' && Date.now() - doneAt(x) < 30 * 864e5)).sort((a, b) => (ACTIVE.includes(a.st) ? 0 : 1) - (ACTIVE.includes(b.st) ? 0 : 1) || doneAt(b) - doneAt(a)), S = L.slice(0, DOCALL ? 60 : 6);
  return `<section class="earn" id="docbox"><h3>Job order at resibo</h3><p class="mute" style="margin:0 0 6px;font-size:13px">Job order bago at habang ginagawa ang trabaho (ipakita o ipapirma sa customer). Resibo pagkatapos ng trabaho.</p>
  ${S.length ? S.map(x => `<div class="mrow"><div><b>${esc(x.code || '')} · ${esc(x.svc)}</b><small>${esc(first(x.cust_name))} · ${x.st == 'Natapos' ? dabs(doneAt(x)) : esc(bWhen(x) || x.st)} · ${fmt(total(x))}</small></div><button class="chip" data-jo="${x.id}">📄 Job order</button>${x.st == 'Natapos' ? `<button class="chip" data-rcp="${x.id}">⬇ Resibo</button>` : ''}${sigOpen(x) ? `<button class="chip" data-sg="${x.id}">✍ Pirma</button>` : ''}</div>`).join('') + (L.length > S.length ? `<button class="chip" id="docall" style="margin-top:8px">Ipakita lahat (${L.length})</button>` : '') : '<p class="mute">Lalabas dito ang job order kapag may booking ka, at ang resibo kapag natapos ang trabaho.</p>'}<p class="err" id="rcpe" role="alert"></p></section>`;
}
function bindDocs(root) {
  root.querySelectorAll('[data-jo]').forEach(btn => btn.onclick = async () => {
    const b = TX.find(x => x.id == btn.dataset.jo); if (!b) return; const t = btn.textContent; btn.disabled = true; btn.textContent = 'Ginagawa…';
    const e = await jobOrder(b); btn.disabled = false; btn.textContent = t; const er = $('rcpe'); if (e) { if (er) er.textContent = e; else alertNote(e) }
  });
  bindRcp(root);
  root.querySelectorAll('[data-sg]').forEach(btn => btn.onclick = () => { const b = TX.find(x => x.id == btn.dataset.sg); if (b) sigSheet(b) });
  if ($('docall')) $('docall').onclick = () => { DOCALL = true; techDash(); const s = $('docbox'); if (s) s.scrollIntoView({ block: 'start' }) };
}

// ---------- Mapa ng mga customer na malapit (para sa technician) ----------
// Tinatayang lugar lang (grid na ~500 m) at bilang ng customer na bukas ang app nitong huling oras. Walang pangalan o address.
const NC = { pts: [], at: 0, busy: false };
const ncMe = () => USER && USER.lat != null ? { lat: USER.lat, lng: USER.lng } : lastPos;
const ncN = () => NC.pts.reduce((t, p) => t + (p.n || 0), 0);
const NKM_ = 25; let NKM = NKM_; // napapalitan ng radius ng technician (#14)
const ncNear = () => { const me = ncMe(); return me ? NC.pts.filter(p => hv(me, p) <= NKM).reduce((t, p) => t + (p.n || 0), 0) : 0 };
const ncTxt = () => !ncMe() ? 'Mag-Online at payagan ang location para makita ang mga customer sa mapa.' : ncN() ? `${ncN()} customer sa mapa · ${ncNear()} sa loob ng ${NKM} km mula sa iyo.` : 'Wala pang customer sa mapa. Lalabas dito ang bawat bagong customer pagka-register nila.';
const nearBox = () => `<section class="earn" id="ncbox"><h3>Mga customer na malapit sa iyo</h3><p class="mute" style="margin:0 0 6px;font-size:13px">Lahat ng customer na may CoolFix account. I-zoom out para makita ang mas malayo. Ang pin ay nasa lugar nila (mga 100 m ang layo, mula sa GPS o address nila), walang pangalan o address para sa privacy nila.</p><p class="ncs" id="ncs" role="status">${ncTxt()}</p><div id="ncslot"></div><div class="nclg"><span><i class="me"></i>Ikaw</span><span><img src="img/cust-pin.png" alt="" width="14" height="17">Customer</span></div></section>`;
// Contact number ng customer na nag-book (045): sa technician lang ng booking, habang aktibo pa ito.
let CPH = {};
const cphLink = b => { const n = CPH[b.id]; return n ? `<a class="btn alt callb" href="tel:${esc(n.replace(/[^\d+]/g, ''))}" aria-label="Tawagan si ${esc(first(b.cust_name))} sa ${esc(n)}">📞 Tawagan si ${esc(first(b.cust_name))} · <b>${esc(n)}</b></a>` : '' };
async function cphLoad(act) {
  if (!act.length || act.every(b => b.id in CPH) || !sb.rpc) return;
  const { data, error } = await sb.rpc('tech_job_phones'); if (error) return;
  act.forEach(b => { if (!(b.id in CPH)) CPH[b.id] = '' });
  (data || []).forEach(r => { CPH[r.booking_id] = r.phone || '' });
  act.forEach(b => { const el = A.querySelector(`[data-cph="${b.id}"]`); if (el) el.innerHTML = cphLink(b) });
}
async function nearLoad(force) {
  const me = ncMe(); if (!me || NC.busy || (!force && Date.now() - NC.at < 60e3)) return;
  NC.busy = true; const { data, error } = await sb.rpc('near_customers', { la: me.lat, ln: me.lng, km: 3000 }); NC.busy = false;
  if (!error) { NC.pts = data || []; NC.at = Date.now() }
  const s = $('ncs'); if (s) s.textContent = ncTxt(); ncDraw();
}
// Mapang laging nakikita sa dashboard. Iisang map lang ang ginagawa at inililipat sa bawat render (para hindi paulit-ulit ang map load).
const NI = { el: null, map: null, gm: false, lay: [], fit: false, busy: false };
function ncInline() {
  const slot = $('ncslot'); if (!slot) return;
  if (!NI.el) { NI.el = document.createElement('div'); NI.el.className = 'ncim'; NI.el.setAttribute('role', 'region'); NI.el.setAttribute('aria-label', 'Mapa ng mga customer na malapit sa iyo') }
  slot.appendChild(NI.el);
  if (!NI.map) ncInit(); else { if (!NI.gm) NI.map.invalidateSize(); ncDraw() }
}
async function ncInit() {
  if (NI.busy) return; NI.busy = true; const el = NI.el, c = ncMe() || C;
  if (GM && await loadGM() && !GMBAD) { if (NI.el != el || !el.isConnected) { NI.busy = false; return } NI.map = new google.maps.Map(el, { center: c, zoom: 13, disableDefaultUI: true, zoomControl: true, clickableIcons: false, gestureHandling: 'cooperative' }); NI.gm = true }
  else if (window.L) { if (!el.isConnected) { NI.busy = false; return } NI.map = osm(el, 13); NI.gm = false }
  NI.busy = false; ncDraw();
}
// Laging nasa DOM ang map node (nakatago kapag wala sa dashboard) para hindi magka-error ang Google Maps.
function ncPark() { if (!NI.el || (NI.el.parentNode && NI.el.parentNode.id == 'ncpark')) return; let k = $('ncpark'); if (!k) { k = document.createElement('div'); k.id = 'ncpark'; k.setAttribute('aria-hidden', 'true'); k.style.cssText = 'position:fixed;left:-9999px;top:0;width:320px;height:340px;visibility:hidden'; document.body.appendChild(k) } k.appendChild(NI.el) }
function ncKill() { NI.lay.forEach(x => NI.gm ? x.setMap(null) : x.remove()); NI.lay = []; NI.fit = false; ncPark() }
const ncLbl = p => (p.n > 1 ? p.n + ' customer' : 'Customer') + (p.mins != null && p.mins < 60 ? ' · aktibo ngayon' : p.mins != null ? ' · huling nakita ' + (p.mins < 1440 ? Math.round(p.mins / 60) + ' oras' : Math.round(p.mins / 1440) + ' araw') + ' na ang nakalipas' : '');
function ncDraw() {
  if (!NI.map) return; const me = ncMe();
  NI.lay.forEach(x => NI.gm ? x.setMap(null) : x.remove()); NI.lay = [];
  if (!me) return;
  if (NI.gm) {
    const bb = new google.maps.LatLngBounds(), ic = { url: 'img/cust-pin.png', scaledSize: new google.maps.Size(34, 41), anchor: new google.maps.Point(17, 40), labelOrigin: new google.maps.Point(32, 2) };
    bb.extend(me); NI.lay.push(new google.maps.Marker({ position: me, map: NI.map, title: 'Ikaw', icon: svgPin(28, '#2F7FE0', '', true), zIndex: 3 }));
    const fitAll = !NC.pts.some(p => hv(me, p) <= 60);
    NC.pts.forEach(p => { const c = { lat: p.lat, lng: p.lng }; if (fitAll || hv(me, p) <= 60) bb.extend(c); NI.lay.push(new google.maps.Marker({ position: c, map: NI.map, title: ncLbl(p), icon: ic, label: p.n > 1 ? { text: String(p.n), color: '#B42318', fontSize: '12px', fontWeight: '700' } : null, zIndex: 2 })) });
    if (!NI.fit) { if (NC.pts.length) NI.map.fitBounds(bb, 60); else { NI.map.setCenter(me); NI.map.setZoom(14) } NI.fit = NC.at > 0 }
  } else {
    const ic = window.L.icon({ iconUrl: 'img/cust-pin.png', iconSize: [34, 41], iconAnchor: [17, 40] }), pts = [[me.lat, me.lng]];
    NI.lay.push(window.L.marker(me, { icon: window.L.divIcon({ className: 'lme', iconSize: [18, 18] }), interactive: false, title: 'Ikaw' }).addTo(NI.map));
    const fitAll = !NC.pts.some(p => hv(me, p) <= 60);
    NC.pts.forEach(p => { if (fitAll || hv(me, p) <= 60) pts.push([p.lat, p.lng]); NI.lay.push(window.L.marker([p.lat, p.lng], { icon: ic, title: ncLbl(p), alt: ncLbl(p) }).addTo(NI.map)) });
    if (!NI.fit) { if (pts.length > 1) NI.map.fitBounds(pts, { padding: [50, 50], maxZoom: 15 }); else NI.map.setView(me, 14); NI.fit = NC.at > 0 }
  }
}
setInterval(() => { if (USER && USER.role == 'technician' && VIEW == 'dash' && !document.hidden) nearLoad() }, 60e3);
// Address → tinatayang lokasyon (Google Geocoder sa browser).
async function geoAddr(a) { if (!a || !GM || !await loadGM() || GMBAD) return null; try { const { Geocoder } = await google.maps.importLibrary('geocoding'); const { results } = await new Geocoder().geocode({ address: a, region: 'ph', componentRestrictions: { country: 'PH' } }); const l = results[0]?.geometry.location; return l ? { lat: l.lat(), lng: l.lng() } : null } catch (e) { return null } }
// Customer: kapag bagong account o wala pang lokasyon, gawing pin ang address (hindi papalitan ang GPS).
async function addrPin() { const u = USER; if (!u || u.role != 'customer' || !u.addr || localStorage.getItem('cf_ap_' + u.id)) return; const p = await geoAddr(u.addr); if (!p || USER != u) return; const { error } = await sb.rpc('cust_addr_pin', { la: p.lat, ln: p.lng }); if (!error) localStorage.setItem('cf_ap_' + u.id, '1') }
// Admin: i-pin ang address ng mga customer na wala pang lokasyon (para sa mapa ng technician).
async function admPins() {
  const { data, error } = await sb.rpc('admin_unpinned'); if (error || !data || !data.length) return;
  for (const r of data) { const id = typeof r == 'string' ? r : r.admin_unpinned, u = PROFILES.find(p => p.id == id); if (USER?.role != 'admin') return; if (!u || !u.addr) continue; const p = await geoAddr(u.addr); if (p) await sb.rpc('admin_cust_pin', { u: id, la: p.lat, ln: p.lng }); await new Promise(z => setTimeout(z, 250)) }
}
// Customer: ipaalam ang tinatayang lokasyon habang bukas ang app (para sa mapa ng technician).
let PINGAT = 0;
function custPing() { if (!USER || USER.role != 'customer' || !CK || Date.now() - PINGAT < 240e3) return; PINGAT = Date.now(); sb.rpc('cust_ping', { la: C.lat, ln: C.lng }).then(() => { }, () => { }) }
setInterval(() => { if (!document.hidden) custPing() }, 300e3);

// ---------- Incident report ng technician ----------
// Ipinapadala sa admin (Reports tab). Pwedeng mag-attach ng hanggang 5 litrato, video o file (50 MB bawat isa).
const ICAT = { aksidente: 'Aksidente o may nasaktan', pinsala: 'Nasirang gamit o ari-arian', customer: 'Problema sa customer (banta, pang-aabuso, ayaw magbayad)', nawala: 'Nawala o ninakaw na gamit', kaligtasan: 'Panganib sa kaligtasan (kuryente, gas, sunog)', bayad: 'Bayad o singil', app: 'Problema sa app', iba: 'Iba pa' };
const IMAX = 50 * 1048576, INMAX = 5;
let IF = { cat: '', b: '', t: '', when: '', place: '' }, IFILES = [];
const rcat = x => (x.kind == 'incident' ? ICAT : RCAT)[x.cat] || RCAT[x.cat] || ICAT[x.cat] || x.cat;
const rfiles = x => [...(x.file ? [x.file] : []), ...(Array.isArray(x.files) ? x.files : [])];
const ficon = f => /^video\//.test(f.type || '') || /\.(mp4|mov|webm|3gp)$/i.test(f.name || '') ? '🎬' : /^image\//.test(f.type || '') || /\.(jpe?g|png|webp|heic|gif)$/i.test(f.name || '') ? '🖼️' : '📎';
const rfilesH = x => rfiles(x).map(f => `<a class="fdoc" data-rf="${esc(f.path)}" target="_blank" rel="noopener">${ficon(f)} ${esc(f.name)}</a>`).join(' ');
const localDT = d => { const x = new Date(d - new Date().getTimezoneOffset() * 6e4); return x.toISOString().slice(0, 16) };
function incidentView() {
  VIEW = 'cs'; const mine = REPS.filter(x => x.reporter_id == USER.id), B = myJobs().slice().sort((a, b) => b.ts - a.ts).slice(0, 30);
  if (!IF.when) IF.when = localDT(Date.now());
  A.innerHTML = `<div class="panel au"><h2>🚨 Incident report</h2><p class="mute" style="margin:0">May nangyaring aksidente, pinsala, o problema sa customer habang nasa trabaho? I-report agad sa CoolFix. Ang admin lang ang makakabasa nito.</p>
  <label>Ano ang nangyari?<select id="ic"><option value="">Pumili…</option>${Object.entries(ICAT).map(([k, v]) => `<option value="${k}" ${IF.cat == k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
  <label>Booking (kung may kinalaman)<select id="ib"><option value="">Wala / hindi tungkol sa booking</option>${B.map(b => `<option value="${b.id}" ${IF.b == String(b.id) ? 'selected' : ''}>${esc(b.code || '')} · ${esc(first(b.cust_name))} · ${dstr(b.ts)}</option>`).join('')}</select></label>
  <div class="row2"><label style="flex:1">Kailan<input type="datetime-local" id="iw" value="${esc(IF.when)}" max="${localDT(Date.now() + 6e4)}"></label><label style="flex:1">Saan<input id="ip" maxlength="200" value="${esc(IF.place)}" placeholder="hal. Brgy. Concepcion, Baliwag"></label></div>
  <label>Ikuwento ang nangyari<textarea id="it" rows="5" maxlength="1000" placeholder="Ano ang nangyari, sino ang kasali, may nasaktan o nasira ba, at ano ang ginawa mo pagkatapos.">${esc(IF.t)}</textarea></label>
  <label class="fl">Litrato, video o file (hanggang ${INMAX}, ${IMAX / 1048576} MB bawat isa)<input type="file" id="ifi" multiple accept="image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt"></label>
  ${IFILES.length ? `<div class="ifl">${IFILES.map((f, i) => `<span class="chip">${ficon(f)} ${esc(f.name)} · ${fsize(f.size)} <button type="button" class="ifx" data-ifx="${i}" aria-label="Alisin">✕</button></span>`).join('')}</div>` : ''}
  <p class="err" id="ie" role="alert"></p><button class="btn" id="is">Ipadala sa admin</button>
  <h2 style="margin-top:20px">Mga report mo</h2>${mine.length ? mine.map(x => `<div class="jb rpt"><div class="rph"><b>${x.kind == 'incident' ? '🚨 ' : ''}${esc(rcat(x))}</b>${rpill(x.status)}</div><small class="mute">${esc(x.code)} · ${dstr(tms(x.created_at))}${x.happened_at ? ' · nangyari ' + dstr(tms(x.happened_at)) + ' ' + tlabel(x.happened_at) : ''}${x.place ? ' · ' + esc(x.place) : ''}${x.booking_id ? ' · booking ' + esc((TX.find(b => b.id == x.booking_id) || {}).code || '') : ''}</small><p style="margin:6px 0;white-space:pre-wrap">${uTxt(x.body)}</p>${rfilesH(x)}${x.admin_note ? `<div class="note"><b>Sagot ng CoolFix:</b> ${uTxt(x.admin_note)}</div>` : `<p class="mute" style="font-size:13px;margin:0">Sasagutin ka ng admin dito at sa notification.</p>`}</div>`).join('') : '<p class="mute">Wala ka pang report.</p>'}</div>`;
  const keep = () => { IF = { cat: $('ic').value, b: $('ib').value, t: $('it').value, when: $('iw').value, place: $('ip').value } };
  ['ic', 'ib', 'it', 'iw', 'ip'].forEach(i => $(i).oninput = keep);
  $('ifi').onchange = e => { keep(); const fs = [...e.target.files]; e.target.value = ''; const big = fs.find(f => f.size > IMAX); if (big) { $('ie').textContent = `Masyadong malaki ang ${big.name} (hanggang ${IMAX / 1048576} MB). Paikliin ang video o pumili ng iba.`; return } const all = IFILES.concat(fs); IFILES = all.slice(0, INMAX); incidentView(); if (all.length > INMAX) $('ie').textContent = `Hanggang ${INMAX} file lang ang maisasama.` };
  A.querySelectorAll('[data-ifx]').forEach(x => x.onclick = () => { keep(); IFILES.splice(+x.dataset.ifx, 1); incidentView() });
  $('is').onclick = async () => {
    keep(); const t = IF.t.trim(), e = $('ie');
    if (!IF.cat) return e.textContent = 'Pumili kung ano ang nangyari.';
    if (t.length < 10) return e.textContent = 'Ikuwento nang mas detalyado (hindi bababa sa 10 letra).';
    const wh = IF.when ? new Date(IF.when) : null; if (wh && (isNaN(wh) || wh.getTime() > Date.now() + 6e4)) return e.textContent = 'Ilagay ang tamang oras ng nangyari.';
    busy('is', true); const files = [];
    for (let i = 0; i < IFILES.length; i++) {
      const f = IFILES[i]; $('is').textContent = `Ina-upload ang file ${i + 1} ng ${IFILES.length}…`;
      const ext = (f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin', path = `${USER.id}/${Date.now()}-${i}.${ext}`;
      const up = await sb.storage.from('reports').upload(path, f, { contentType: f.type || 'application/octet-stream' });
      if (up.error) { busy('is', false); $('is').textContent = 'Ipadala sa admin'; return e.textContent = `Hindi na-upload ang ${f.name}: ${up.error.message}` }
      files.push({ path, name: f.name.slice(0, 120), type: f.type || '', size: f.size });
    }
    $('is').textContent = 'Ipinapadala…';
    const { data, error } = await sb.from('reports').insert({ reporter_id: USER.id, kind: 'incident', cat: IF.cat, booking_id: IF.b ? +IF.b : null, body: t, files, happened_at: wh ? wh.toISOString() : null, place: IF.place.trim().slice(0, 200) }).select().single();
    busy('is', false); $('is').textContent = 'Ipadala sa admin';
    if (error) return e.textContent = 'Hindi naipadala: ' + error.message;
    if (!REPS.some(x => x.id == data.id)) REPS.unshift(data); IF = { cat: '', b: '', t: '', when: '', place: '' }; IFILES = []; incidentView();
    A.firstElementChild.insertAdjacentHTML('afterbegin', `<p class="note okt" role="status">Natanggap ng admin ang incident report mo (${esc(data.code)}). Tatawagan o sasagutin ka nila sa lalong madaling panahon.</p>`);
  };
  signFiles('reports', '[data-rf]', 'rf');
}
// ---------- Boot ----------
let RECOVERY = /type=recovery/.test(location.hash);
sb.auth.onAuthStateChange((ev, session) => {
  if (ev == "PASSWORD_RECOVERY") { RECOVERY = true; return void setTimeout(recoverView, 0) }
  if (ev == "SIGNED_IN" && session && !USER && !RECOVERY) setTimeout(() => { clearAuthHash(); start(session) }, 0);
});
// ---------- Company (business owner) ----------
// CO: dashboard data ng company na naka-log in. COMPS: lahat ng company (para sa admin).
let CO = null, COMPS = [], COF = '';
const CST = { sinusuri: ['Sinusuri', 'wt'], aprubado: ['Aprubado', 'ok'], tinanggihan: ['Tinanggihan', 'no'] };
const cpill = s => { const d = CST[s] || CST.sinusuri; return `<span class='pill ${d[1]}'>${d[0]}</span>` };
async function loadCo() { const { data, error } = await sb.rpc("company_dash"); if (error) console.error(error); CO = data || { company: { name: USER.name, status: 'sinusuri' }, techs: [], jobs: [] } }
async function loadComps() { const { data } = await sb.from("companies").select("*").order("created_at", { ascending: false }); COMPS = data || [] }
// Booking na dumating sa company (114) at hindi pa naipapasa: paalala sa itaas ng Dashboard, sinusuri tuwing 30 segundo.
let COHT = null;
function coHold() {
  loadJobs(true).then(() => { const H = (JOBS || []).filter(j => j.co_hold && j.status == 'Bago'), el = $('cohold'); if (!el || VIEW != 'co') return;
    const k = String(H.length); if (el.dataset.n == k) return; el.dataset.n = k;
    if (H.length && el.dataset.n0 != null && +k > +el.dataset.n0) toast({ t: 'Bagong booking para sa company', s: 'Ipasa sa technician mo sa Job orders' });
    el.dataset.n0 = k;
    el.innerHTML = H.length ? `<button class='btn' id='cohb' type='button' style='margin-bottom:10px'>📥 May ${H.length} booking na naghihintay. Ipasa sa technician</button>` : '';
    if ($('cohb')) $('cohb').onclick = () => { JOF.st = ''; JOF.tech = ''; TAB = 'jo'; tabsBar(); show() } });
  clearInterval(COHT); COHT = setInterval(() => { if (USER && USER.role == 'company' && VIEW == 'co' && !document.hidden) coHold() }, 30e3);
}
function coDash() {
  VIEW = "co"; const c = CO.company, T = CO.techs.filter(t => t.ok), P = CO.techs.filter(t => !t.ok), tn = id => (T.find(t => t.id == id) || {}).name;
  const J = CO.jobs.filter(j => !COF || j.tech_id == COF), gsum = J.reduce((n, j) => n + (j.amt || 0), 0);
  const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0); const jm = CO.jobs.filter(j => tms(j.done_at) >= m0.getTime());
  const exp = (c.permits || []).filter(x => pmDays(x) != null && pmDays(x) <= 30);
  A.innerHTML = `<div class='panel au wide'><div class='rph'><span class='coh'>${c.logo ? `<img class='colg' src='${esc(purl(c.logo))}' alt='Logo ng ${esc(c.name)}'>` : ''}<h2 style='margin:0'>${esc(c.name)}</h2></span>${c.status == 'aprubado' ? `<span class='pill ok'>✓ Verified ng CoolFix</span>` : cpill(c.status)}</div>
  <p class='mute' style='margin:2px 0 10px;font-size:14px'>${c.reg_no ? 'Reg. no. ' + esc(c.reg_no) + ' · ' : ''}${esc(c.addr || '')}</p><div id='cohold'></div>
  ${c.status == 'sinusuri' ? `<p class='note'>Sinusuri pa ng CoolFix ang company mo. Kapag naaprubahan, makikita na ng mga technician ang <b>${esc(c.name)}</b> sa sign-up at maidadagdag ka nila bilang company nila.</p>` : c.status == 'tinanggihan' ? `<p class='note'>Hindi naaprubahan ang company mo${c.note ? ': ' + esc(c.note) : ''}. Mag-message sa CoolFix para maayos ito.</p>` : `<p class='note wty'>Sabihan ang mga technician mo na mag-sign up bilang <b>Technician</b> sa CoolFix at piliin ang <b>${esc(c.name)}</b> sa "Under ka ba ng isang company?". Kung may account na sila, sa <b>Account</b> nila ito mapipili.</p>${coJoinBox(c)}`}
  ${exp.length ? `<p class='note'>${exp.map(x => `<b>${esc(PMK[x.k] || x.name)}</b>: ${pmDays(x) < 0 ? 'expired na' : pmDays(x) ? 'mag-e-expire sa ' + pmDays(x) + ' araw' : 'mag-e-expire ngayon'}`).join(' · ')}. I-upload ang bago sa <b>Account</b>.</p>` : ''}
  <div class='stats' style='grid-template-columns:repeat(auto-fit,minmax(140px,1fr))'><div><b>${T.length}</b><small>Technician</small></div><div><b>${T.filter(t => t.online).length}</b><small>Online ngayon</small></div><div><b>${jm.length}</b><small>Natapos ngayong buwan</small></div><div><b>${CO.jobs.length}</b><small>Lahat ng natapos</small></div></div>
  ${T.length ? `<button class='btn' id='coen' type='button'>📨 May nag-inquire? I-endorse ang customer sa technician</button>` : ''}
  ${c.status == 'aprubado' ? `<button type="button" class="olbar${c.off ? '' : ' on'}" id="coon" role="switch" aria-checked="${!c.off}"><span class="old"></span><span class="nt"><b>${c.off ? 'Offline ang company' : 'Online ang company'}</b><small>${c.off ? 'Naka-offline ang lahat ng technician mo at hindi sila ma-book. I-tap para i-Online ang company, tapos sila na ang mag-o-online sa sarili nilang app.' : 'Puwedeng mag-online at ma-book ang mga technician mo. I-tap para i-Offline ang company at lahat ng technician mo.'}</small></span><span class="sw" aria-hidden="true"><i></i></span></button>` : ''}
  ${cmBox()}
  ${remitBox()}${WREQ && WAL && WAL.balance < WMIN ? `<p class='note'>Kulang ang wallet ng company (${fmt(WAL.balance)}). Kailangan ng hindi bababa sa ${fmt(WMIN)} para makapag-online at makatanggap ng job ang mga technician mo. Mag-top up sa <b>Wallet</b>.</p>` : ''}${P.length ? `<h3 style='margin:16px 0 4px'>Gustong sumali (${P.length})</h3><p class='mute' style='margin:0 0 4px;font-size:13px'>Kumpirmahin lang kung technician mo talaga sila.</p>${P.map(t => `<div class='jb'><b>${esc(t.name)}</b><small class='mute' style='display:block'>${esc((t.services || []).map(svl).join(', '))} · nag-sign up ${dstr(tms(t.created_at))}</small><div class='cact'><button class='chip' data-coa='${esc(t.id)}' data-ok='1'>Kumpirmahin</button><button class='chip' data-coa='${esc(t.id)}' data-ok='0'>Hindi ko technician</button></div></div>`).join('')}` : ''}
  <h3 style='margin:18px 0 4px'>Mga technician mo</h3>
  ${T.length ? `<div class='tw'><table class='cotab'><thead><tr><th>Pangalan</th><th>Cellphone</th><th>Status</th><th>Dokumento</th><th>Natapos</th><th>Ginagawa</th><th>Rating</th><th>Kabuuang singil</th><th></th></tr></thead><tbody>${T.map(t => `<tr><td><b>${esc(t.name)}</b><br><small class='mute'>${t.cert_type == 'nc2' ? 'NC II' : t.cert_type == 'dti_bir' ? 'DTI + BIR' : ''}${t.since ? ' · kasama mula ' + dstr(tms(t.since)) : ''}</small></td><td>${esc(t.phone || '')}</td><td>${t.online ? `<span class='pill ok'>Online</span>` : `<span class='pill'>Offline</span>`}</td><td>${dpill(t.doc_status)}</td><td>${t.done}</td><td>${t.active}</td><td>${t.rating ? '★ ' + t.rating : '—'}</td><td>${fmt(t.gross)}</td><td><span class='cact' style='flex-wrap:nowrap'><button class='chip' data-coc='${esc(t.id)}'>Chat</button><button class='chip' data-cor='${esc(t.id)}'>Reviews</button><button class='chip' data-coa='${esc(t.id)}' data-ok='0' data-rm='1'>Alisin</button><button class='chip dgr' data-cod='${esc(t.id)}'>Delete</button></span></td></tr>`).join('')}</tbody></table></div><div id='corv'></div>` : `<p class='mute'>Wala pang kumpirmadong technician.</p>`}
  <div class='rph' style='margin-top:18px'><h3 style='margin:0'>Mga natapos na trabaho</h3>${T.length > 1 ? `<select id='cof' style='width:auto'><option value=''>Lahat ng technician</option>${T.map(t => `<option value='${esc(t.id)}' ${COF == t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>` : ''}</div>
  ${J.length ? `<p class='mute' style='margin:4px 0;font-size:13px'>${J.length} trabaho · ${fmt(gsum)} na singil sa serbisyo</p><div class='tw'><table class='cotab'><thead><tr><th>Petsa</th><th>Booking</th><th>Serbisyo</th><th>Technician</th><th>Customer</th><th>Total</th><th>Rating</th><th>Warranty</th><th>Report</th></tr></thead><tbody>${J.map(j => `<tr><td>${dstr(tms(j.done_at))}</td><td>${esc(j.code)}</td><td>${j.warranty ? `<span class='pill wt'>Warranty</span> ` : ''}${esc(j.svc)}</td><td>${esc(tn(j.tech_id) || j.tech_name)}</td><td>${esc(j.cust || '')}</td><td>${fmt(j.total)}</td><td>${j.rating ? '★ ' + j.rating : '—'}</td><td>${j.warranty_until ? (new Date(j.warranty_until) > new Date() ? 'Hanggang ' + dabs(j.warranty_until) : 'Tapos na') : '—'}</td><td>${SRS[j.id] ? `<button class='chip' data-srv='${j.id}'>Tingnan</button>` : `<span class='mute'>Wala pa</span>`}</td></tr>`).join('')}</tbody></table></div>` : `<p class='mute'>Lalabas dito ang mga trabahong natapos ng mga technician mo, mula nang kinumpirma mo sila.</p>`}
  <p class='err' id='coe' role='alert'></p></div>`;
  if ($('cof')) $('cof').onchange = e => { COF = e.target.value; coDash() }; bindSR(coDash); bindJoin(); cmMount();
  A.querySelectorAll('[data-cor]').forEach(b => b.onclick = () => { const t = T.find(x => x.id == b.dataset.cor), el = $('corv'); el.innerHTML = '<p class="mute" data-ld>Naglo-load ng reviews…</p>'; reviewsInto(el, t.id, t.name).then(() => { if (el.querySelector('[data-ld]')) el.innerHTML = '' }); el.scrollIntoView({ block: 'nearest' }) });
  A.querySelectorAll('[data-coc]').forEach(b => b.onclick = () => { const t = T.find(x => x.id == b.dataset.coc); openChat({ id: t.id, n: t.name }) });
  if ($('coen')) $('coen').onclick = () => { TAB = 'en'; tabsBar(); show() };
  // Booking na dumating sa company (114) at hindi pa naipapasa sa technician.
  coHold();
  if ($('coon')) $('coon').onclick = async () => {
    const on = !!c.off; if (!on && !confirm(`I-offline ang ${c.name}? Maa-offline ang lahat ng technician mo at hindi sila ma-book hanggang i-Online mo ulit. Tuloy pa rin ang mga booking na tinanggap na.`)) return;
    $('coon').classList.add('wait'); const { error } = await sb.rpc('company_set_online', { p_on: on });
    if (error) { $('coon').classList.remove('wait'); $('coe').textContent = 'Hindi na-save: ' + error.message; return }
    await loadCo(); coDash(); cmLoad();
  };
  // Delete: tinatanggal sa company at nagpapadala ng delete request sa admin (104_company_del_tech.sql). Ang admin ang nagbubura.
  A.querySelectorAll('[data-cod]').forEach(b => b.onclick = async () => {
    const t = T.find(x => x.id == b.dataset.cod), why = prompt(`Burahin ang account ni ${t.name}?\n\nMatatanggal agad siya sa company mo at ma-o-offline. Ang CoolFix admin ang magbubura ng account niya pagkatapos suriin.\n\nIlagay ang dahilan:`);
    if (why == null) return; if (why.trim().length < 10) { $('coe').textContent = 'Ilagay ang dahilan (hindi bababa sa 10 letra).'; return }
    b.disabled = true; const { data, error } = await sb.rpc('company_del_tech', { t: t.id, why: why.trim() });
    if (error) { b.disabled = false; $('coe').textContent = 'Hindi naipadala: ' + error.message; return }
    await loadCo(); tabsBar(); coDash(); [...A.querySelectorAll('h3')].find(h => ['Mga technician mo', cfT('Mga technician mo')].includes(h.textContent)).insertAdjacentHTML('beforebegin', `<p class='note wty' role='status'>Natanggal na si <b>${esc(t.name)}</b> sa company mo. Naipadala sa CoolFix admin ang delete request${data ? ' (' + esc(data) + ')' : ''}.</p>`);
  });
  A.querySelectorAll('[data-coa]').forEach(b => b.onclick = async () => {
    b.disabled = true; const { error } = await sb.rpc('company_answer', { t: b.dataset.coa, ok: b.dataset.ok == '1' });
    if (error) { b.disabled = false; $('coe').textContent = 'Hindi na-save: ' + error.message; return }
    await loadCo(); tabsBar(); coDash();
  });
}
// ---------- Mapa ng company (096_company_map.sql) ----------
// Iisang Leaflet map lang; inililipat sa bawat render ng dashboard at nire-refresh kada 30 s habang nakabukas.
const CM = { el: null, map: null, lay: [], d: null, at: 0, t: null, fit: false };
const cmBox = () => window.L ? `<div class='rph' style='margin-top:18px'><h3 style='margin:0'>Mapa</h3><span class='mute' id='cmn' style='font-size:13px'></span></div>
  <p class='mute cmlg' style='margin:2px 0 6px;font-size:13px'><i class='cmon'></i>Technician na Online o may job (litrato nila) · <i class='cmoff'></i>Offline (huling lokasyon) · <i class='cmcu'></i>Customer ng aktibong booking · <i class='cmnr'></i>Customer na malapit (tinatayang lugar lang)</p>
  <div id='cmslot'></div><div id='cmtrip'></div>` : '';
async function cmLoad() { const { data, error } = await sb.rpc('company_map'); if (error || !data) return; CM.d = data; CM.at = Date.now(); cmDraw() }
function cmMount() {
  const s = $('cmslot'); if (!s) return;
  if (!CM.el) { CM.el = document.createElement('div'); CM.el.className = 'ncim comap'; CM.el.setAttribute('role', 'region'); CM.el.setAttribute('aria-label', 'Mapa ng mga technician at customer') }
  s.appendChild(CM.el);
  if (!CM.map) CM.map = osm(CM.el, 12); else CM.map.invalidateSize();
  cmDraw(); if (Date.now() - CM.at > 20e3) cmLoad();
  clearInterval(CM.t); CM.t = setInterval(() => { if (VIEW == 'co' && CM.el.isConnected && !document.hidden) cmLoad() }, 30e3);
}
const mago = x => { const m = x ? Math.max(0, Math.round((Date.now() - tms(x)) / 6e4)) : null; return m == null ? '' : m < 1 ? 'ngayon lang' : m < 60 ? m + ' min ang nakalipas' : m < 1440 ? Math.round(m / 60) + ' oras ang nakalipas' : Math.round(m / 1440) + ' araw ang nakalipas' };
const cmIcon = (t, on) => window.L.divIcon({ className: 'cmav' + (on ? '' : ' off'), html: t.avatar ? `<img src="${esc(purl(t.avatar))}" alt="">` : `<b>${esc(ini(t.name))}</b>`, iconSize: [40, 40], iconAnchor: [20, 20] });
// Lokasyon ng technician sa card ng endorsement na tinanggap o papunta na (company). Iisang maliit na mapa bawat card, ginagamit ulit sa bawat render.
const ENLM = {}; let ENT = null;
async function enLocs() {
  const S = [...document.querySelectorAll('[data-enloc]')]; if (!S.length || !window.L) return;
  if (Date.now() - CM.at > 20e3) { const { data } = await sb.rpc('company_map'); if (data) { CM.d = data; CM.at = Date.now() } }
  const T = (CM.d && CM.d.techs) || [];
  S.forEach(s => {
    const e = ENS.find(x => x.id == +s.dataset.enloc), t = e && T.find(x => x.id == e.tech_id), tx = s.querySelector('small'); if (!e || !tx) return;
    if (!t || t.lat == null) { tx.textContent = `Hindi pa alam ang lokasyon ni ${(t && t.name) || 'technician'}. Lalabas ito kapag bukas ang CoolFix app niya.`; return }
    const cu = e.cust_lat != null ? { lat: e.cust_lat, lng: e.cust_lng } : null, km = cu ? hv(t, cu) : null;
    tx.innerHTML = `📍 Lokasyon ni <b>${esc(t.name)}</b>${t.loc_at ? ': ' + mago(t.loc_at) : ''}${km != null ? ` · ${km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km'} mula sa customer` : ''} · <a href='https://www.google.com/maps/search/?api=1&query=${t.lat},${t.lng}' target='_blank' rel='noopener'>Buksan sa Google Maps</a>`;
    let o = ENLM[e.id]; if (!o) { const el = document.createElement('div'); el.className = 'ncim enlm'; s.appendChild(el); o = ENLM[e.id] = { el, map: osm(el, 15) }; o.mk = window.L.marker([t.lat, t.lng], { icon: cmIcon(t, true), title: t.name }).addTo(o.map); if (cu) o.cm = window.L.marker([cu.lat, cu.lng], { icon: window.L.divIcon({ className: 'cmcu', iconSize: [18, 18] }), title: e.cust_name }).addTo(o.map).bindTooltip(esc(e.cust_name)) } else s.appendChild(o.el);
    o.mk.setLatLng([t.lat, t.lng]); setTimeout(() => { o.map.invalidateSize(); if (cu) o.map.fitBounds([[t.lat, t.lng], [cu.lat, cu.lng]], { padding: [30, 30], maxZoom: 16 }); else o.map.setView([t.lat, t.lng], o.map.getZoom()) }, 50);  // pagkatapos ma-layout ang card
  });
  clearInterval(ENT); ENT = setInterval(() => { if (VIEW == 'en' && document.querySelector('[data-enloc]') && !document.hidden) { CM.at = 0; enLocs() } }, 30e3);
}
function cmKill() { clearInterval(ENT); Object.keys(ENLM).forEach(k => { ENLM[k].map.remove(); delete ENLM[k] }); clearInterval(CM.t); if (CM.map) CM.map.remove(); Object.assign(CM, { el: null, map: null, lay: [], d: null, at: 0, t: null, fit: false }) }
function cmDraw() {
  const d = CM.d, m = CM.map, L = window.L; if (!d || !m) return;
  CM.lay.forEach(x => x.remove()); CM.lay = [];
  const add = x => { CM.lay.push(x.addTo(m)); return x }, pts = [], tk = {}, dot = c => L.divIcon({ className: c, iconSize: [18, 18] });
  d.near.forEach(p => add(L.circleMarker([p.lat, p.lng], { radius: Math.min(14, 5 + p.n), color: '#8DBBFF', weight: 1, fillOpacity: .3 })).bindTooltip(esc(ncLbl(p))));
  // Pin ng technician: profile picture niya (o initials), berde ang gilid kapag Online o may ginagawang job.
  const busy = id => d.trips.some(b => b.tech_id == id && b.status != 'Bago') || ENS.some(e => e.tech_id == id && ['Tinanggap', 'Papunta na'].includes(e.status));
  d.techs.forEach(t => { if (t.lat == null) return; tk[t.id] = t; pts.push([t.lat, t.lng]); const on = t.online || busy(t.id);
    add(L.marker([t.lat, t.lng], { icon: cmIcon(t, on), title: t.name, zIndexOffset: 500 }))
      .bindTooltip(`<b>${esc(t.name)}</b> · ${t.online ? 'Online' : 'Offline'}${busy(t.id) ? ' · may ginagawang job' : ''}${t.loc_at ? '<br>Lokasyon: ' + mago(t.loc_at) : ''}`) });
  d.trips.forEach(b => {
    if (b.lat == null) return; const t = tk[b.tech_id]; pts.push([b.lat, b.lng]);
    add(L.marker([b.lat, b.lng], { icon: dot('cmcu'), title: b.cust_name })).bindTooltip(`${esc(b.code)} · ${esc(b.cust_name)}<br>${esc(b.status)}${t ? ' · ' + esc(t.name) : ''}`);
    if (t && b.status == 'Papunta na') add(L.polyline([[t.lat, t.lng], [b.lat, b.lng]], { color: '#5AA5F5', weight: 3, dashArray: '6 6' }));
  });
  if (pts.length && !CM.fit) { CM.fit = true; m.fitBounds(pts, { padding: [30, 30], maxZoom: 14 }) }
  const on = d.techs.filter(t => t.online).length, nn = d.near.reduce((a, p) => a + p.n, 0), n = $('cmn'), tl = $('cmtrip');
  if (n) n.textContent = `${on} online · ${d.trips.length} aktibong booking · ${nn} customer na malapit`;
  if (tl) tl.innerHTML = d.trips.map(b => { const t = tk[b.tech_id] || d.techs.find(x => x.id == b.tech_id) || {}, km = t.lat != null && b.lat != null ? hv(t, b) : null;
    return `<div class='row'><span><b>${esc(b.code)}</b> · ${esc(t.name || '')} → ${esc(b.cust_name)}<br><small class='mute'>${esc(b.address || '')}</small></span><span><span class='pill ${b.status == 'Papunta na' ? 'ok' : 'wt'}'>${esc(b.status)}</span>${km != null ? `<br><small class='mute'>${km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km'} ang layo</small>` : ''}</span></div>` }).join('');
}
function coAccount() {
  VIEW = "me"; const u = USER, c = CO.company, row = (a, b) => `<div class='row'><span class='mute'>${a}</span><span>${esc(b)}</span></div>`;
  A.innerHTML = `<div class='panel au'><h2>Account</h2>${coLogoBox(c)}${row('Company', c.name)}${row('Status', (CST[c.status] || CST.sinusuri)[0])}${c.reg_no ? row('DTI/SEC no.', c.reg_no) : ''}${c.addr ? row('Address', c.addr) : ''}${row('May-ari', u.name)}${row('Email', u.email || '')}${u.phone ? row('Cellphone', u.phone) : ''}${coProfBox(c)}${pushBox()}<button class='btn alt' id='pl'>Mag-log out</button></div>`;
  $('pl').onclick = () => $('lo').click(); bindPush(); bindCoProf();
}
// Technician: company na kinabibilangan (Account page)
function techCoBox() {
  const u = USER; if (u.role != 'technician') return '';
  const st = u.company_name ? (u.company_id ? (u.company_ok ? `<span class='pill ok'>Kumpirmado</span>` : `<span class='pill wt'>Hinihintay ang company</span>`) : `<span class='pill'>Hindi naka-register</span>`) : '';
  return `<div class='ged' id='tcb'><div class='rph'><b>Company</b>${st}</div><p class='mute' style='margin:4px 0;font-size:14px'>${u.company_name ? esc(u.company_name) : 'Solo ka. Kung under ka ng company, piliin ito para makita ka nila sa dashboard nila.'}</p>
  <details><summary class='mute' style='cursor:pointer;font-size:14px'>${u.company_name ? 'Palitan o alisin' : 'Pumili ng company'}</summary><label>Company<select id='f_ci'></select></label><div id='cnb' hidden><label>Pangalan ng company<input id='f_cn' maxlength='80'></label></div><div class='cact'><button class='btn' id='tcs' type='button'>I-save</button>${u.company_name ? `<button class='btn alt' id='tcx' type='button'>Solo na ako</button>` : ''}</div><p class='err' id='tce' role='alert'></p></details></div>`;
}
function bindTechCo() {
  if (!$('tcb')) return;
  COID = USER.company_id || ''; if (!COLD) { COLD = true; sb.rpc("company_list").then(({ data }) => { COS = data || []; coOpts() }) } coOpts();
  $('f_ci').onchange = e => { COID = e.target.value; $('cnb').hidden = COID != 'other' };
  const save = async (cid, nm) => { const { error } = await sb.rpc('set_my_company', { cid, cname: nm }); if (error) { $('tce').textContent = 'Hindi na-save: ' + error.message; return } const { data } = await sb.rpc('my_profile'); if (data) USER = { ...USER, ...(Array.isArray(data) ? data[0] : data) }; const y = scrollY; profile(); scrollTo(0, y) };
  $('tcs').onclick = () => { const v = $('f_ci').value; if (!v) { $('tce').textContent = 'Pumili ng company.'; return } if (v == 'other' && $('f_cn').value.trim().length < 2) { $('tce').textContent = 'Ilagay ang pangalan ng company.'; return } save(v == 'other' ? null : v, v == 'other' ? $('f_cn').value.trim() : '') };
  if ($('tcx')) $('tcx').onclick = () => save(null, '');
}
// Admin: pag-apruba ng company
function admCp() {
  const techs = id => PROFILES.filter(u => u.role == 'technician' && u.company_id == id), own = id => PROFILES.find(u => u.id == id) || {};
  const pri = s => s == 'sinusuri' ? 0 : s == 'aprubado' ? 1 : 2, L = [...COMPS].sort((a, b) => pri(a.status) - pri(b.status));
  const free = PROFILES.filter(u => u.role == 'technician' && u.company_name && !u.company_id);
  A.innerHTML = `<div class='panel au wide'><h2>Mga company</h2><p class='mute' style='margin:0 0 8px'>Aprubahan ang totoong negosyo para lumabas ito sa sign-up ng technician. Makikita ng company ang mga technician nila (pagkatapos nilang kumpirmahin) at ang mga natapos na trabaho.</p>
  ${L.length ? `<div class='tw'><table class='cotab'><thead><tr><th>Company</th><th>May-ari</th><th>DTI/SEC no.</th><th>Technician</th><th>Status</th><th></th></tr></thead><tbody>${L.map(c => { const o = own(c.id), T = techs(c.id); return `<tr><td><span class='coh'>${c.logo ? `<img class='colg sm' src='${esc(purl(c.logo))}' alt=''>` : ''}<b>${esc(c.name)}</b></span><br><small class='mute'>${esc(c.addr || '')} · ${dstr(tms(c.created_at))}</small>${coSocLinks(c)}${(c.permits || []).map(x => `<br><small><a href='#' data-pf='${esc(x.path)}' target='_blank' rel='noopener'>${esc(PMK[x.k] || x.name)}</a> ${pmPill(x)}</small>`).join('')}</td><td>${esc(o.name || '')}<br><small class='mute'>${esc(o.phone || '')}${o.email ? ' · ' + esc(o.email) : ''}</small></td><td>${esc(c.reg_no || '—')}</td><td>${T.filter(u => u.company_ok).length} kumpirmado${T.some(u => !u.company_ok) ? `<br><small class='mute'>${T.filter(u => !u.company_ok).length} hinihintay</small>` : ''}</td><td>${cpill(c.status)}${c.note ? `<br><small class='mute'>${esc(c.note)}</small>` : ''}</td><td><div class='cact'>${c.status != 'aprubado' ? `<button class='chip' data-cps='${esc(c.id)}' data-st='aprubado'>Aprubahan</button>` : ''}${c.status != 'tinanggihan' ? `<button class='chip' data-cps='${esc(c.id)}' data-st='tinanggihan'>Tanggihan</button>` : ''}</div></td></tr>` }).join('')}</tbody></table></div>` : `<p class='mute'>Wala pang nag-register na company.</p>`}
  ${free.length ? `<h3 style='margin:18px 0 4px'>Company na hindi pa naka-register</h3><p class='mute' style='margin:0 0 4px;font-size:13px'>Isinulat ng technician ang company nila pero wala pa ito sa CoolFix.</p>${free.map(u => `<div class='row'><span>${esc(u.name)}</span><span class='mute'>${esc(u.company_name)}</span></div>`).join('')}` : ''}
  <p class='err' id='cpe' role='alert'></p></div>`;
  A.querySelectorAll('[data-cps]').forEach(b => b.onclick = async () => {
    const st = b.dataset.st, note = '';
    b.disabled = true; const { error } = await sb.from('companies').update({ status: st, note }).eq('id', b.dataset.cps);
    if (error) { b.disabled = false; $('cpe').textContent = 'Hindi na-save: ' + error.message; return }
    await loadComps(); tabsBar(); admCp();
  });
  signFiles('tech-docs', '[data-pf]', 'pf');
}
// ---------- Company profile at invite link (093_company_profile.sql) ----------
// Invite link: coollfix.com/?join=CODE. Naka-pili na ang company sa sign-up ng technician; ang company pa rin ang nagkukumpirma.
var JOIN = null, CSED = false;
const joinUrl = c => location.origin + location.pathname + '?join=' + c;
const joinBanner = () => `<div class='note wty coh'>${JOIN.logo ? `<img class='colg' src='${esc(purl(JOIN.logo))}' alt=''>` : ''}<span>Inimbitahan ka ng <b>${esc(JOIN.name)}</b> na sumali bilang technician nila. Naka-pili na ang company nila sa ibaba, at kukumpirmahin ka nila pagka-sign up mo.</span></div>`;
{ const q = new URLSearchParams(location.search), c = q.get('join'); if (c && /^[a-z0-9]{6,12}$/i.test(c)) { localStorage.setItem('cf_join', c.toLowerCase()); q.delete('join'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash) } }
(async () => {
  const c = localStorage.getItem('cf_join'); if (!c || !sb.rpc) return;
  const { data, error } = await sb.rpc('company_by_code', { c }); if (error) return;
  const x = Array.isArray(data) ? data[0] : data;
  if (!x) { localStorage.removeItem('cf_join'); return }   // sarado, pinalitan o hindi aprubado ang link
  JOIN = x; if (USER) return;
  mode = 'signup'; role = 'technician'; UNDER = true; COID = x.id; if (VIEW == 'auth') authView();
})();
function coJoinBox(c) {
  if (!c.join_code) return '';
  return `<div class='jb' id='cjb'><div class='rph'><b>Invite link para sa mga technician mo</b>${c.join_open ? `<span class='pill ok'>Bukas</span>` : `<span class='pill'>Sarado</span>`}</div>
  <p class='mute' style='margin:4px 0 8px;font-size:14px'>Ipadala ito sa GC o i-post. Pag nag-sign up ang technician gamit ang link, naka-pili na ang <b>${esc(c.name)}</b>. Ikaw pa rin ang magkukumpirma sa kanila.</p>
  ${c.join_open ? `<div class='jlink'><input id='cjl' readonly value='${esc(joinUrl(c.join_code))}' aria-label='Invite link'><button class='btn' id='cjc' type='button'>Kopyahin</button>${navigator.share ? `<button class='btn alt' id='cjs' type='button'>I-share</button>` : ''}</div>` : `<p class='mute' style='font-size:14px'>Sarado ang link. Hindi ito magagamit hangga't hindi mo binubuksan ulit.</p>`}
  <div class='cact'><button class='chip' id='cjo' type='button'>${c.join_open ? 'Isara ang link' : 'Buksan ang link'}</button><button class='chip' id='cjn' type='button'>Gumawa ng bagong link</button></div><small class='mute'>Kapag gumawa ng bago, hindi na gagana ang lumang link.</small><p class='err' id='cje' role='alert'></p></div>`;
}
function bindJoin() {
  if (!$('cjb')) return; const c = CO.company;
  if ($('cjc')) $('cjc').onclick = async () => { try { await navigator.clipboard.writeText($('cjl').value); $('cjc').textContent = 'Nakopya na' } catch (e) { $('cjl').select(); $('cje').textContent = 'Hindi makopya. Pindutin nang matagal ang link para kopyahin.' } };
  if ($('cjs')) $('cjs').onclick = () => navigator.share({ title: c.name, text: cfT(`Sumali bilang technician ng ${c.name} sa CoolFix`), url: $('cjl').value }).catch(() => { });
  const set = async (open, fresh) => {
    if (fresh && !confirm('Gumawa ng bagong link? Hindi na gagana ang lumang link na naipadala mo na.')) return;
    const { data, error } = await sb.rpc('company_join', { p_open: open, p_new: fresh });
    if (error) { $('cje').textContent = 'Hindi na-save: ' + error.message; return }
    Object.assign(CO.company, data); coDash();
  };
  $('cjo').onclick = () => set(!c.join_open, false);
  $('cjn').onclick = () => set(true, true);
}
// Permits: nasa pribadong tech-docs/<company id>/permit-...; company at admin lang ang makakakita.
const PMK = { dti_sec: 'DTI o SEC registration', mayor: "Mayor's / Business Permit", bir: 'BIR Certificate of Registration (2303)', brgy: 'Barangay Clearance', iba: 'Iba pa' };
const pmDays = x => { if (!x.exp) return null; const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((new Date(x.exp + 'T00:00:00') - t) / 864e5) };  // 0 = ngayong araw, negatibo = expired
const pmDate = d => new Date(d + 'T00:00:00').toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
const pmPill = x => { const d = pmDays(x); return d == null ? `<span class='pill'>Walang expiry</span>` : d < 0 ? `<span class='pill no'>Expired na</span>` : d <= 30 ? `<span class='pill wt'>${d ? `Mag-e-expire sa ${d} araw` : 'Mag-e-expire ngayon'}</span>` : `<span class='pill ok'>Hanggang ${pmDate(x.exp)}</span>` };
const coSocLinks = c => { const so = c.socials || {}, ks = COSOC.filter(k => so[k]); return ks.length ? `<div class='cosoc'>${ks.map(k => `<a href='${esc(so[k])}' target='_blank' rel='noopener' title='${socD(k).n}: ${esc(socShow(k, so[k]))}' class='soci' style='background:${socD(k).c}'>${socIcon(k, 16)}</a>`).join('')}</div>` : '' };
async function coSave(upd) {
  const c = CO.company;
  const { data, error } = await sb.rpc('company_save', { p_logo: 'logo' in upd ? upd.logo : c.logo || null, p_socials: upd.socials || c.socials || {}, p_permits: upd.permits || c.permits || [] });
  if (error) return error.message;
  CO.company = { ...c, ...upd, ...(data || {}) }; return '';
}
function coLogoBox(c) {
  return `<div class='pbox'><label class='pav' title='Palitan ang logo'>${c.logo ? `<img class='av xl colgx' src='${esc(purl(c.logo))}' alt='Logo ng ${esc(c.name)}'>` : `<div class='av xl'>${esc(ini(c.name))}</div>`}<input type='file' id='clf' accept='image/*' hidden></label>
  <div style='min-width:0'><b>Logo ng company</b><small class='mute' style='display:block'>Lalabas sa dashboard mo at sa invite link ng mga technician mo.</small><div class='pact'><label class='chip' for='clf'>${c.logo ? 'Palitan' : 'Mag-upload ng logo'}</label>${c.logo ? `<button class='chip' id='clx' type='button'>Alisin</button>` : ''}</div><p class='err' id='cle' role='alert'></p></div></div>`;
}
function coProfBox(c) {
  const so = c.socials || {}, has = COSOC.some(k => so[k]), P = c.permits || [];
  const form = `<div class='socf'>${COSOC.map(k => `<label class='socr'><span class='soci' style='background:${socD(k).c}'>${socIcon(k)}</span><span class='socl'>${socD(k).n}<input id='cso-${k}' value='${esc(so[k] ? socShow(k, so[k]) : '')}' placeholder='${socD(k).ph}' autocomplete='off' inputmode='${k == 'wa' || k == 'vb' ? 'tel' : 'text'}'></span></label>`).join('')}<p class='err' id='csoe' role='alert'></p><button class='btn' id='csos' type='button'>I-save ang social media</button>${has ? `<button class='btn alt' id='csox' type='button'>Huwag na</button>` : ''}</div>`;
  const view = `<div class='socv'>${COSOC.filter(k => so[k]).map(k => `<a class='socb' href='${esc(so[k])}' target='_blank' rel='noopener' style='--sc:${socD(k).c}'><span class='soci' style='background:${socD(k).c}'>${socIcon(k)}</span><span><b>${socD(k).n}</b><small>${esc(socShow(k, so[k]))}</small></span></a>`).join('')}</div><button class='chip' id='csoed' type='button'>Baguhin</button>`;
  return `<div class='jb'><h3 style='margin:0 0 2px;font-size:16px'>Social media ng company</h3><p class='mute' style='margin:0 0 6px;font-size:13px'>Facebook page, TikTok, Instagram, Viber, WhatsApp at Telegram. Lahat ay hindi kailangan; ilagay lang ang meron kayo.</p>${has && !CSED ? view : form}</div>
  <div class='jb'><h3 style='margin:0 0 2px;font-size:16px'>Permits at business documents</h3><p class='mute' style='margin:0 0 6px;font-size:13px'>Ikaw at ang CoolFix admin lang ang makakakita ng mga file. Sinusuri ito ng CoolFix para sa <b>Verified</b> badge ng company mo.</p>
  ${P.map((x, i) => `<div class='row'><span><b>${esc(PMK[x.k] || 'Permit')}</b><br><small class='mute'>${esc(x.name || '')}</small></span><span class='cact' style='justify-content:flex-end'>${pmPill(x)}<a class='chip' href='#' data-pf='${esc(x.path)}' target='_blank' rel='noopener'>Tingnan</a><button class='chip' data-pmx='${i}' type='button'>Alisin</button></span></div>`).join('') || `<p class='mute' style='font-size:14px'>Wala pang na-upload.</p>`}
  <details ${P.length ? '' : 'open'}><summary class='mute' style='cursor:pointer;font-size:14px;margin-top:6px'>Mag-upload ng permit</summary>
  <label>Uri<select id='cpk'>${Object.keys(PMK).map(k => `<option value='${k}'>${PMK[k]}</option>`).join('')}</select></label>
  <label>Expiry date (kung meron)<input type='date' id='cpx'></label>
  <label class='fl'>File (JPG, PNG o PDF, hanggang 5 MB)<input type='file' id='cpf' accept='image/jpeg,image/png,application/pdf'></label>
  <button class='btn' id='cpu' type='button'>I-upload</button></details><p class='err' id='cpe' role='alert'></p></div>`;
}
function bindCoProf() {
  const again = () => { const y = scrollY; coAccount(); scrollTo(0, y) }, c = CO.company;
  $('clf').onchange = async () => {
    const f = $('clf').files[0]; if (!f) return; $('cle').textContent = 'Ina-upload…';
    const r = await upPic(f, 512, false); if (r.e) { $('cle').textContent = r.e; return }
    const old = c.logo, e = await coSave({ logo: r.path }); if (e) { rmPics([r.path]); $('cle').textContent = 'Hindi na-save: ' + e; return }
    rmPics([old]); again();
  };
  if ($('clx')) $('clx').onclick = async () => { const old = c.logo, e = await coSave({ logo: null }); if (e) { $('cle').textContent = 'Hindi na-save: ' + e; return } rmPics([old]); again() };
  if ($('csoed')) $('csoed').onclick = () => { CSED = true; again() };
  if ($('csox')) $('csox').onclick = () => { CSED = false; again() };
  if ($('csos')) $('csos').onclick = async () => {
    const out = {}, bad = [];
    COSOC.forEach(k => { const v = socD(k).norm($('cso-' + k).value); if (v === null) bad.push(socD(k).n); else if (v) out[k] = v });
    if (bad.length) { $('csoe').textContent = `Pakitingnan ang ${bad.join(', ')}. Number na 09XXXXXXXXX ang Viber at WhatsApp; @username ang TikTok, Instagram at Telegram; link o username ng page ang Facebook.`; return }
    busy('csos', true); const e = await coSave({ socials: out }); busy('csos', false);
    if (e) { $('csoe').textContent = 'Hindi na-save: ' + e; return }
    CSED = false; again();
  };
  $('cpu').onclick = async () => {
    const f = $('cpf').files[0], k = $('cpk').value, exp = $('cpx').value;
    if (!f) { $('cpe').textContent = 'Pumili ng file ng permit.'; return }
    if (!idOk(f)) { $('cpe').textContent = 'JPG, PNG o PDF lang, hanggang 5 MB.'; return }
    if ((c.permits || []).length >= 20) { $('cpe').textContent = 'Hanggang 20 permit lang. Alisin muna ang luma.'; return }
    busy('cpu', true); $('cpe').textContent = '';
    let blob = f, type = f.type, ext = type == 'application/pdf' ? 'pdf' : type == 'image/png' ? 'png' : 'jpg';
    if (/^image\//.test(type)) { try { blob = await shrink(f, 1600, false); type = 'image/jpeg'; ext = 'jpg' } catch (e) { blob = f } }
    const path = `${USER.id}/permit-${Date.now().toString(36)}.${ext}`;
    const up = await sb.storage.from('tech-docs').upload(path, blob, { contentType: type });
    if (up.error) { busy('cpu', false); $('cpe').textContent = 'Hindi na-upload: ' + up.error.message; return }
    const e = await coSave({ permits: [...(c.permits || []), { k, path, name: (f.name || 'permit').slice(0, 80), type, exp: exp || '', at: new Date().toISOString() }] });
    busy('cpu', false);
    if (e) { sb.storage.from('tech-docs').remove([path]).then(() => { }, () => { }); $('cpe').textContent = 'Hindi na-save: ' + e; return }
    again();
  };
  A.querySelectorAll('[data-pmx]').forEach(b => b.onclick = async () => {
    const P = [...(c.permits || [])], [x] = P.splice(+b.dataset.pmx, 1);
    if (!confirm(`Alisin ang ${PMK[x.k] || 'permit'}?`)) return;
    b.disabled = true; const e = await coSave({ permits: P });
    if (e) { b.disabled = false; $('cpe').textContent = 'Hindi na-save: ' + e; return }
    sb.storage.from('tech-docs').remove([x.path]).then(() => { }, () => { }); again();
  });
  signFiles('tech-docs', '[data-pf]', 'pf');
}
// ---------- Rate guide ng company (094_company_rates.sql) ----------
// Iisang listahan, hanggang ±50% ng presyo ng CoolFix (Metro Manila). Walang laman = presyo ng CoolFix.
var COR = {}, RTQ = '';
const baseMM = (c, n) => { const e = (CATM || CAT).find(x => x.k == c); if (!e) return null; for (const g of e.g || []) for (const s of g[1] || []) if (s[0] == n && typeof s[1] == 'number') return s[1]; return null };
const rtRange = b => [Math.round(b * 0.5), Math.round(b * 1.5)];
const coRate = (r, c, n) => { const v = r && r[c] && r[c][n], b = baseMM(c, n); if (typeof v != 'number' || b == null) return null; const [lo, hi] = rtRange(b); return v >= lo && v <= hi ? v : null };
// Presyo sa cart: presyo ng company kapag nasa booking screen ng technician na may rate guide ang company.
const cpOf = x => { const r = VIEW == 'pick' && sel && COR[sel.id]; const v = r ? coRate(r.rates, x.c, x.n) : null; return v == null ? x.p : v };
function loadTechRates(t) {
  if (!t || COR[t.id] !== undefined || !sb.rpc) return; COR[t.id] = null;
  sb.rpc('tech_rates', { t: t.id }).then(({ data }) => { if (!data || !data.rates) return; COR[t.id] = data; if (VIEW == 'pick' && sel && sel.id == t.id) pick(t, AUTO == t.id) }, () => { });
}
function coRates() {
  VIEW = "rt"; const c = CO.company, R = c.rates || {}, q = RTQ.trim().toLowerCase();
  const cats = (CATM || CAT).filter(e => !isSoon(e));
  const row = (e, s) => { const b = s[1]; if (typeof b != 'number') return ''; const [lo, hi] = rtRange(b), v = R[e.k] && R[e.k][s[0]];
    return `<div class='rtr'><span><b>${esc(s[0])}</b><small class='mute'>CoolFix: ${fmt(b)} · puwede ${fmt(lo)}–${fmt(hi)}</small></span><input type='number' inputmode='numeric' min='${lo}' max='${hi}' step='1' data-rk='${esc(e.k)}' data-rn='${esc(s[0])}' data-lo='${lo}' data-hi='${hi}' value='${typeof v == 'number' ? v : ''}' placeholder='${b}' aria-label='Presyo ng ${esc(s[0])}'></div>` };
  const n = Object.values(R).reduce((k, o) => k + Object.keys(o).length, 0);
  A.innerHTML = `<div class='panel au wide'><h2>Rate guide</h2><p class='mute' style='margin:0 0 8px;font-size:14px'>Ilagay ang presyo ng ${esc(c.name)} para sa bawat serbisyo. Ito ang makikita at babayaran ng customer kapag nag-book sa kumpirmadong technician mo. Iwanang blangko para gamitin ang presyo ng CoolFix. Puwede hanggang 50% mas mababa o mas mataas sa presyo ng CoolFix, pareho sa Metro Manila at Probinsya.</p>
  ${c.status != 'aprubado' ? `<p class='note'>Magagamit ang rate guide kapag naaprubahan na ng CoolFix ang company mo.</p>` : ''}
  <p class='mute' style='font-size:13px'>${n ? `${n} serbisyo ang may sariling presyo.` : 'Presyo ng CoolFix pa ang gamit sa lahat ng serbisyo.'}</p>
  <label>Hanapin ang serbisyo<input id='rtq' value='${esc(RTQ)}' placeholder='hal. split type, repair'></label>
  <div id='rtl'>${cats.map(e => { const gs = (e.g || []).map(g => { const rs = (g[1] || []).filter(s => !q || (e.t + ' ' + g[0] + ' ' + s[0]).toLowerCase().includes(q)).map(s => row(e, s)).join(''); return rs ? `<p class='gh' style='margin:8px 0 2px'>${esc(g[0])}</p>${rs}` : '' }).join('');
    return gs ? `<details class='rtc' ${q || (R[e.k] && Object.keys(R[e.k]).length) ? 'open' : ''}><summary><b>${esc(e.t)}</b>${R[e.k] && Object.keys(R[e.k]).length ? ` <span class='pill ok'>${Object.keys(R[e.k]).length} binago</span>` : ''}</summary>${gs}</details>` : '' }).join('') || `<p class='mute'>Walang serbisyong tugma.</p>`}</div>
  <p class='err' id='rte' role='alert'></p><div class='cact'><button class='btn' id='rts' type='button'>I-save ang rate guide</button>${n ? `<button class='btn alt' id='rtx' type='button'>Ibalik lahat sa presyo ng CoolFix</button>` : ''}</div></div>`;
  $('rtq').oninput = e => { RTQ = e.target.value; const p = e.target.selectionStart; coRates(); const i = $('rtq'); i.focus(); i.setSelectionRange(p, p) };
  const save = async out => {
    busy('rts', true); const { data, error } = await sb.rpc('company_rates_save', { p: out }); busy('rts', false);
    if (error) { $('rte').textContent = 'Hindi na-save: ' + error.message; return }
    CO.company.rates = data || out; coRates(); $('rte').textContent = ''; A.querySelector('#rtl').insertAdjacentHTML('beforebegin', `<p class='note wty' role='status'>Na-save ang rate guide.</p>`);
  };
  $('rts').onclick = () => {
    const out = JSON.parse(JSON.stringify(R)), bad = [];
    A.querySelectorAll('[data-rk]').forEach(i => { const k = i.dataset.rk, nm = i.dataset.rn, v = i.value.trim();
      if (!v) { if (out[k]) { delete out[k][nm]; if (!Object.keys(out[k]).length) delete out[k] } return }
      const x = Number(v); if (!Number.isInteger(x) || x < +i.dataset.lo || x > +i.dataset.hi) { bad.push(`${nm} (${fmt(+i.dataset.lo)}–${fmt(+i.dataset.hi)})`); return }
      (out[k] = out[k] || {})[nm] = x });
    if (bad.length) { $('rte').textContent = 'Labas sa puwedeng presyo: ' + bad.slice(0, 3).join(', ') + (bad.length > 3 ? ` at ${bad.length - 3} pa` : '') + '. Buong numero lang.'; return }
    save(out);
  };
  if ($('rtx')) $('rtx').onclick = () => { if (confirm('Ibalik sa presyo ng CoolFix ang lahat ng serbisyo?')) save({}) };
}
// ---------- Job orders at report ng bawat technician ng company (095_company_jobs.sql) ----------
var JOF = { pre: 'month', from: '', to: '', tech: '', st: '' }, JOBS = null, JOBK = '', JOE = '';
const JOST = { Bago: 'wt', Tinanggap: 'wt', 'Papunta na': 'wt', 'Dumating na': 'wt', Natapos: 'ok', Kinansela: 'no', Tinanggihan: 'no' };
const joSvc = j => j.final_amt ?? j.amt ?? 0, joTot = j => joSvc(j) + (j.booking_fee || 0) - (j.discount || 0);
const joAct = s => ['Bago', 'Tinanggap', 'Papunta na', 'Dumating na'].includes(s);
const ymd = d => d.toLocaleDateString('en-CA');
function joRange() {
  const n = new Date(), d0 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  if (JOF.pre == 'week') { const s = new Date(d0); s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); return [s, new Date(d0.getTime() + 864e5)] }
  if (JOF.pre == 'last') return [new Date(n.getFullYear(), n.getMonth() - 1, 1), new Date(n.getFullYear(), n.getMonth(), 1)];
  if (JOF.pre == 'custom' && JOF.from && JOF.to) { const a = new Date(JOF.from + 'T00:00:00'), b = new Date(JOF.to + 'T00:00:00'); b.setDate(b.getDate() + 1); return [a, b] }
  return [new Date(n.getFullYear(), n.getMonth(), 1), new Date(d0.getTime() + 864e5)];
}
async function loadJobs(force) {
  const [a, b] = joRange(), k = a.toISOString() + b.toISOString(); if (!force && JOBK == k && JOBS) return;
  if (b <= a) { JOBS = []; JOE = 'Mas maaga dapat ang "Mula" kaysa sa "Hanggang".'; JOBK = k; return }
  const { data, error } = await sb.rpc('company_jobs', { p_from: a.toISOString(), p_to: b.toISOString() });
  JOE = error ? 'Hindi ma-load: ' + error.message : ''; JOBS = data || []; JOBK = k;
}
const joBar = () => { const T = (CO.techs || []).filter(t => t.ok); return `<div class='chips' id='jop'>${[['week', 'Ngayong linggo'], ['month', 'Ngayong buwan'], ['last', 'Nakaraang buwan'], ['custom', 'Pumili ng petsa']].map(([k, l]) => `<button class='chip' data-jp='${k}' aria-pressed='${JOF.pre == k}'>${l}</button>`).join('')}</div>
  ${JOF.pre == 'custom' ? `<div class='row2'><label>Mula<input type='date' id='jof' value='${esc(JOF.from)}'></label><label>Hanggang<input type='date' id='jot' value='${esc(JOF.to)}'></label></div>` : ''}
  ${VIEW == 'jo' ? `<div class='row2'><label>Technician<select id='jotc'><option value=''>Lahat</option>${T.map(t => `<option value='${esc(t.id)}' ${JOF.tech == t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label><label>Status<select id='jost'><option value=''>Lahat</option>${['aktibo', 'Natapos', 'Kinansela', 'Tinanggihan'].map(s => `<option value='${s}' ${JOF.st == s ? 'selected' : ''}>${s == 'aktibo' ? 'Ginagawa pa' : s}</option>`).join('')}</select></label></div>` : ''}${JOE ? `<p class='err' role='alert'>${esc(JOE)}</p>` : ''}` };
function bindJoBar(again) {
  A.querySelectorAll('[data-jp]').forEach(b => b.onclick = async () => { JOF.pre = b.dataset.jp; if (JOF.pre == 'custom' && !JOF.from) { const [x, y] = joRange(); JOF.from = ymd(x); JOF.to = ymd(new Date(y - 864e5)) } await loadJobs(); again() });
  const dt = async () => { JOF.from = $('jof').value; JOF.to = $('jot').value; if (JOF.from && JOF.to) { await loadJobs(); again() } };
  if ($('jof')) { $('jof').onchange = dt; $('jot').onchange = dt }
  if ($('jotc')) $('jotc').onchange = e => { JOF.tech = e.target.value; again() };
  if ($('jost')) $('jost').onchange = e => { JOF.st = e.target.value; again() };
}
async function coJobs() {
  VIEW = 'jo'; if (!JOBS) { A.innerHTML = `<div class='panel au wide'><p class='mute'>Naglo-load…</p></div>`; await loadJobs(); if (VIEW != 'jo') return }
  const L = (JOBS || []).filter(j => (!JOF.tech || j.tech_id == JOF.tech) && (!JOF.st || (JOF.st == 'aktibo' ? joAct(j.status) : j.status == JOF.st)));
  A.innerHTML = `<div class='panel au wide'><h2>Job orders</h2><p class='mute' style='margin:0 0 8px;font-size:14px'>Lahat ng booking ng mga technician mo, kasama ang detalye ng customer. I-download ang job order para i-print o ibigay sa technician.</p>${joBar()}
  <p class='mute' style='font-size:13px'>${L.length} job order · ${fmt(L.filter(j => j.status == 'Natapos').reduce((n, j) => n + joTot(j), 0))} na natapos na singil</p>
  ${L.map(j => `<div class='jb jo'><div class='rph'><b>${esc(j.code)}</b><span class='pill ${JOST[j.status] || ''}'>${esc(j.status)}</span></div>
   <small class='mute'>${dstr(tms(j.created_at))}${j.sched_at ? ' · schedule ' + dabs(j.sched_at) : ''}${j.warranty ? ' · Warranty' : ''}</small>
   <p style='margin:4px 0'>${esc(j.svc)}</p>
   ${j.co_hold && j.status == 'Bago' ? `<div class='note' style='margin:6px 0'><b>📥 Sa company dumating ang booking na ito.</b> Hindi pa ito nakikita ng technician. Piliin kung sino ang pupunta, tapos ipasa.<div class='row2' style='margin-top:6px'><select id='jft-${esc(j.id)}' aria-label='Technician na pupunta'>${(CO.techs || []).filter(t => t.ok).map(t => `<option value='${esc(t.id)}' ${t.id == j.tech_id ? 'selected' : ''}>${esc(t.name)}${t.online ? ' · online' : ''}</option>`).join('')}</select><button class='btn' data-jofw='${esc(j.id)}' type='button'>Ipasa sa technician</button></div></div>` : `<div class='row'><span class='mute'>Technician</span><span>${esc(j.tech_name || '')}</span></div>`}
   <div class='row'><span class='mute'>Customer</span><span>${esc(j.cust_name || '')}${j.cust_phone ? ` · <a href='tel:${esc(j.cust_phone)}'>${esc(j.cust_phone)}</a>` : ''}</span></div>
   <div class='row'><span class='mute'>Address</span><span>${esc(j.address || '')}</span></div>
   <div class='row'><span class='mute'>Total</span><b>${fmt(joTot(j))}</b></div>
   <div class='cact'><button class='chip' data-jopdf='${esc(j.id)}'>Job order (PDF)</button>${joAct(j.status) && !j.co_hold ? `<button class='chip' data-joen='${esc(j.id)}'>I-endorse sa technician</button>` : ''}</div></div>`).join('') || `<p class='mute'>Walang job order sa panahong ito.</p>`}<p class='err' id='joe' role='alert'></p></div>`;
  bindJoBar(coJobs);
  A.querySelectorAll('[data-joen]').forEach(b => b.onclick = () => { ENPRE = +b.dataset.joen; TAB = 'en'; show(); scrollTo(0, 0) });
  A.querySelectorAll('[data-jofw]').forEach(b => b.onclick = async () => {
    const id = b.dataset.jofw, t = $('jft-' + id).value; b.disabled = true; b.textContent = 'Ipinapasa…';
    const { error } = await sb.rpc('company_forward', { p_id: +id, p_tech: t });
    if (error) { b.disabled = false; b.textContent = 'Ipasa sa technician'; $('joe').textContent = 'Hindi naipasa: ' + error.message; $('joe').scrollIntoView({ block: 'center' }); return }
    await loadJobs(true); const y = scrollY; coJobs(); scrollTo(0, y);
  });
  A.querySelectorAll('[data-jopdf]').forEach(b => b.onclick = async () => { b.disabled = true; const e = await joPdf(JOBS.find(j => String(j.id) == b.dataset.jopdf)); b.disabled = false; if (e) $('joe').textContent = e });
}
async function joPdf(j) {
  if (!j) return 'Wala ang job order na ito.'; if (!await loadPDF()) return 'Hindi ma-load ang PDF maker. Subukan ulit.';
  const c = CO.company, { jsPDF } = window.jspdf, d = new jsPDF({ unit: 'mm', format: 'a4' }), P = n => 'PHP ' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ink = [12, 35, 112], mute = [90, 107, 154], L = 15, R = 195, dt = x => x ? new Date(x).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '-';
  const logo = c.logo ? await imgData(purl(c.logo)) : null; let x0 = L; if (logo) { try { d.addImage(logo, 'JPEG', L, 12, 18, 18); x0 = L + 22 } catch (e) { } }
  d.setTextColor(...ink); d.setFont('helvetica', 'bold'); d.setFontSize(16); d.text(String(c.name || ''), x0, 20);
  d.setFont('helvetica', 'normal'); d.setFontSize(9); d.setTextColor(...mute); d.text([c.addr, c.reg_no ? 'Reg. no. ' + c.reg_no : ''].filter(Boolean).join(' · ') || ' ', x0, 26);
  d.setTextColor(...ink); d.setFont('helvetica', 'bold'); d.setFontSize(14); d.text('JOB ORDER', R, 19, { align: 'right' });
  d.setFont('helvetica', 'normal'); d.setFontSize(9); d.setTextColor(...mute); d.text('JO No. ' + j.code, R, 25, { align: 'right' }); d.text('Status: ' + j.status, R, 30, { align: 'right' });
  d.setDrawColor(211, 222, 242); d.setLineWidth(.4); d.line(L, 35, R, 35);
  let y = 43; const kv = (a, b) => { const v = d.splitTextToSize(String(b || '-'), R - L - 40); d.setFontSize(10); d.setTextColor(...mute); d.text(a, L, y); d.setTextColor(...ink); d.text(v, L + 38, y); y += 6 * v.length };
  const sec = t => { y += 2; d.setFont('helvetica', 'bold'); d.setFontSize(11); d.setTextColor(...ink); d.text(t, L, y); d.setFont('helvetica', 'normal'); y += 7 };
  sec('Detalye'); kv('Petsa ng booking', dt(j.created_at)); kv('Schedule', j.sched_at ? dt(j.sched_at) : 'Ngayon / ASAP'); if (j.done_at) kv('Natapos', dt(j.done_at)); kv('Technician', j.tech_name);
  sec('Customer'); kv('Pangalan', j.cust_name); kv('Cellphone', j.cust_phone); kv('Address', j.address); kv('Lugar', ({ bahay: 'Bahay', condo: 'Condo', subdivision: 'Subdivision', commercial: 'Commercial' })[j.site] || j.site); if (j.cust_note) kv('Note ng customer', j.cust_note);
  sec('Serbisyo'); String(j.svc || '').split('; ').forEach(s => { const v = d.splitTextToSize('• ' + s, R - L); d.setFontSize(10); d.setTextColor(...ink); d.text(v, L, y); y += 5.5 * v.length });
  y += 2; sec('Singil'); kv('Serbisyo', P(joSvc(j))); if (j.booking_fee) kv('Booking fee', P(j.booking_fee)); if (j.discount) kv('Discount', '-' + P(j.discount)); d.setFont('helvetica', 'bold'); kv('Kabuuan', P(joTot(j))); d.setFont('helvetica', 'normal');
  y = Math.max(y + 20, 240); d.setDrawColor(...mute); [[L, 'Pirma ng customer'], [R - 70, 'Pirma ng technician']].forEach(([x, t]) => { d.line(x, y, x + 70, y); d.setFontSize(9); d.setTextColor(...mute); d.text(t, x, y + 5) });
  d.setFontSize(8); d.text('Ginawa sa CoolFix · coollfix.com · ' + new Date().toLocaleString('en-PH'), L, 287);
  d.save(`Job-Order-${j.code}.pdf`); return '';
}
// ---------- Endorsement ng customer: company → technician (106_company_endorse.sql) ----------
// ENS: mga endorsement na nakikita ng naka-log in (company: lahat ng ginawa nila; technician: para sa kanila mula sa company nila).
// Hindi nito inililipat ang booking; detalye lang ng customer at trabaho para sa technician na pupunta.
var ENS = [], ENPRE = null, ENF = null, ENPIN = null;  // ENPIN: pin ng customer ng inquiry sa form (110)
const ENST = { Bago: 'wt', Tinanggap: 'wt', 'Papunta na': 'wt', Natapos: 'ok', 'Hindi kaya': 'no', Binawi: 'no' };
const enOpen = s => ['Bago', 'Tinanggap', 'Papunta na'].includes(s);
const enWhen = x => new Date(x).toLocaleString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
// May eksaktong pin (galing sa booking, 109): direksyon papunta roon. Inquiry: hanapin ang address.
const enMap = e => e.cust_lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${e.cust_lat},${e.cust_lng}` : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(e.address || '');
const enTech = id => ((CO && CO.techs) || []).find(t => t.id == id) || {};
async function loadEn() { if (!USER || !(USER.role == 'company' || (USER.role == 'technician' && USER.company_id))) { ENS = []; return } const { data, error } = await sb.from('endorsements').select('*').order('created_at', { ascending: false }).limit(200); if (error) console.error('endorsements', error); else ENS = data || [] }
function enUpsert(r) { const i = ENS.findIndex(x => x.id == r.id), o = i >= 0 ? ENS[i] : null; if (i >= 0) ENS[i] = r; else ENS.unshift(r); return o }
// Realtime: bagong endorsement para sa technician, o sagot ng technician para sa company.
function onEn(r) {
  if (!r || !r.id || !USER) return; const o = enUpsert(r);
  if (USER.role == 'technician' && r.tech_id == USER.id) {
    if (!o && r.status == 'Bago') { toast({ t: 'Endorsement mula sa ' + (USER.company_name || 'company mo'), s: r.cust_name + ' · ' + r.svc, en: r.id }); nag('job') }
    else if (o && o.status != r.status && r.status == 'Binawi') toast({ t: 'Binawi ng company ang endorsement ' + r.code, s: r.cust_name + ' · hindi mo na kailangang puntahan', en: r.id });
  } else if (USER.role == 'company' && o && o.status != r.status && r.status != 'Binawi') toast({ t: enMsg(r), s: r.code + ' · ' + r.cust_name + (r.tech_note ? ' · ' + r.tech_note : ''), en: r.id });
  if (USER.role == 'technician') syncWatch(); bell(); tabsBar(); if (VIEW == 'dash') { const y = scrollY; techDash(); scrollTo(0, y) } else if (VIEW == 'ten') { const y = scrollY; techEn(); scrollTo(0, y) } else if (VIEW == 'en') enList();
}
const enMsg = e => { const n = first(USER.role == 'company' ? enTech(e.tech_id).name || 'ang technician' : USER.name); return { Tinanggap: `Tinanggap ni ${n} ang endorsement`, 'Papunta na': `Papunta na si ${n} kay ${first(e.cust_name)}`, Natapos: `Tapos na ang trabaho ni ${n}`, 'Hindi kaya': `Hindi kaya ni ${n} ang endorsement` }[e.status] || '' };
function enNotifs() {
  const L = [];
  ENS.forEach(e => {
    if (USER.role == 'technician') { L.push({ en: e.id, ts: tms(e.created_at), k: 'Bago', t: 'Endorsement mula sa ' + (USER.company_name || 'company mo'), s: e.cust_name + ' · ' + e.svc }); if (e.status == 'Binawi') L.push({ en: e.id, ts: tms(e.updated_at), k: 'Kinansela', t: 'Binawi ng company ang endorsement ' + e.code, s: e.cust_name }) }
    else if (USER.role == 'company' && e.status != 'Bago' && e.status != 'Binawi') L.push({ en: e.id, ts: tms(e.updated_at), k: e.status == 'Natapos' ? 'Natapos' : e.status == 'Hindi kaya' ? 'Kinansela' : 'Tinanggap', t: enMsg(e), s: e.code + ' · ' + e.cust_name + (e.tech_note ? ' · ' + e.tech_note : '') });
  });
  return L;
}
function enGo(id) { const c = $('en-' + id); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1500) } }
// Card ng isang endorsement (pareho sa company at technician; iba lang ang mga button).
function enCard(e, me) {
  const co = USER.role == 'company', t = co ? enTech(e.tech_id) : null;
  return `<div class='jb en' id='en-${e.id}'><div class='rph'><b>${esc(e.code)}${e.source == 'booking' ? ` <small class='mute'>· galing sa booking</small>` : ''}</b><span class='pill ${ENST[e.status] || ''}'>${esc(e.status)}</span></div>
  <small class='mute'>Endorse noong ${enWhen(e.created_at)}${co ? ' · kay ' + esc(t.name || 'technician') : ''}</small>
  <p style='margin:6px 0 4px'><b>${esc(e.svc)}</b></p>
  ${e.sched_at ? `<p class='when'>${esc(enWhen(e.sched_at))}</p>` : `<p class='mute' style='margin:0 0 4px;font-size:13px'>Walang schedule: tawagan muna ang customer</p>`}
  <div class='row'><span class='mute'>Customer</span><span><b>${esc(e.cust_name)}</b></span></div>
  ${e.cust_phone ? `<div class='row'><span class='mute'>Cellphone</span><span><a href='tel:${esc(e.cust_phone.replace(/[^0-9+]/g, ''))}'>${esc(e.cust_phone)}</a></span></div>` : ''}
  <div class='row'><span class='mute'>Address</span><span>${esc(e.address)}${me && enOpen(e.status) ? `<br><a href='${esc(enMap(e))}' target='_blank' rel='noopener'>${e.cust_lat != null ? 'Direksyon papunta sa customer' : 'Buksan sa mapa'}</a>` : ''}</span></div>
  ${e.note ? `<p class='note' style='margin:6px 0'>Note ng company: ${esc(e.note)}</p>` : ''}
  ${e.status == 'Hindi kaya' && e.tech_note ? `<p class='note' style='margin:6px 0'>Dahilan ng technician: ${esc(e.tech_note)}</p>` : ''}
  ${me && e.booking_id && enOpen(e.status) ? `<button class='btn alt' data-enm='${e.id}'>💬 I-message ang customer sa CoolFix</button>` : ''}
  ${me && e.status == 'Bago' ? `<button class='btn' data-ens='Tinanggap' data-en='${e.id}'>Tanggapin</button>` : ''}
  ${me && ['Bago', 'Tinanggap'].includes(e.status) ? `<button class='btn${e.status == 'Bago' ? ' alt' : ''}' data-ens='Papunta na' data-en='${e.id}'>Papunta na ako</button>` : ''}
  ${me && e.status == 'Papunta na' ? `<button class='btn' data-ens='Natapos' data-en='${e.id}'>Tapos na ang trabaho</button>` : ''}
  ${me && enOpen(e.status) ? `<details class='qf'><summary>Hindi mo kaya? Ibalik sa company</summary><label>Dahilan (makikita ng company)<input id='enx-${e.id}' maxlength='300' placeholder='hal. May ibang job ako sa oras na iyan'></label><button class='btn alt' data-enx='${e.id}'>Ibalik sa company</button></details>` : ''}
  ${co && ['Tinanggap', 'Papunta na'].includes(e.status) ? `<div class='enloc' data-enloc='${e.id}'><small class='mute'>Kinukuha ang lokasyon ng technician…</small></div>` : ''}
  ${co ? `<div class='cact'>${enOpen(e.status) ? `<button class='chip' data-enc='${e.id}'>Bawiin</button>` : ''}${['Hindi kaya', 'Binawi'].includes(e.status) ? `<button class='chip' data-enr='${e.id}'>I-endorse sa iba</button>` : ''}</div>` : ''}</div>`;
}
const enMine = () => !!(USER && USER.role == 'technician' && USER.company_id && USER.company_ok);
const enNew = () => enMine() ? ENS.filter(e => e.tech_id == USER.id && e.status == 'Bago').length : 0;
// Paalala sa Dashboard kapag may bagong endorsement; nasa sariling tab na "Endorsement" ang buong listahan.
const enDashNote = () => enNew() ? `<div class="note olm"><span><b>May ${enNew() == 1 ? 'bagong endorsement' : enNew() + ' bagong endorsement'}</b> mula sa ${esc(USER.company_name)}.</span><button class="chip" type="button" data-goen>Tingnan</button></div>` : '';
function techEn() {
  VIEW = 'ten'; A.innerHTML = `<div class="panel au">${enBox()}<p class="err" id="ene" role="alert"></p></div>`; bindEn();
}
// Technician: tab na "Endorsement" (mga customer mula sa company nila).
function enBox() {
  const u = USER; if (u.role != 'technician' || !u.company_id || !u.company_ok) return '';
  const O = ENS.filter(e => e.tech_id == u.id && enOpen(e.status)), D = ENS.filter(e => e.tech_id == u.id && !enOpen(e.status)).slice(0, 5);
  return `<h2 style="margin:0 0 4px">Endorsement${O.length ? ` <i class="badge">${O.length}</i>` : ''}</h2><p class="mute" style="margin:0 0 6px;font-size:13px">Mga customer na ipinasa sa iyo ng <b>${esc(u.company_name)}</b>. Tawagan ang customer, pumunta, at i-update ang status para makita ng company mo.</p>
  ${O.length ? O.map(e => enCard(e, true)).join('') : `<p class="mute">Wala pang endorsement. Lalabas dito kapag may customer na ipinasa sa iyo ang company mo.</p>`}
  ${D.length ? `<details><summary class="mute" style="cursor:pointer;font-size:14px">Mga nakaraang endorsement (${D.length})</summary>${D.map(e => enCard(e, false)).join('')}</details>` : ''}`;
}
function bindEn() {
  const go = async (b, st, note) => { b.disabled = true; const { error } = await sb.rpc('tech_endorse_set', { p_id: +b.dataset.en || +b.dataset.enx, p_status: st, p_note: note || '' }); if (error) { b.disabled = false; $('ene').textContent = 'Hindi na-save: ' + error.message; $('ene').scrollIntoView({ block: 'center' }); return } await loadEn(); syncWatch(); const y = scrollY; techEn(); scrollTo(0, y) };
  A.querySelectorAll('[data-ens]').forEach(b => b.onclick = () => { go(b, b.dataset.ens); if (b.dataset.ens == 'Papunta na') { const e = ENS.find(x => x.id == +b.dataset.en); if (e) window.open(enMap(e), '_blank', 'noopener') } });
  // Chat sa customer ng booking (108_endorse_chat.sql)
  A.querySelectorAll('[data-enm]').forEach(b => b.onclick = async () => { b.disabled = true; const { data, error } = await sb.rpc('endorse_chat', { p_id: +b.dataset.enm }); if (error || !data) { b.disabled = false; $('ene').textContent = 'Hindi mabuksan ang chat: ' + (error ? error.message : 'subukan ulit'); return } await loadConvs(); CUR = data; TAB = 'chat'; show() });
  A.querySelectorAll('[data-enx]').forEach(b => b.onclick = () => { const w = $('enx-' + b.dataset.enx).value.trim(); if (w.length < 3) { $('ene').textContent = 'Ilagay ang dahilan kung bakit hindi mo kaya.'; return } go(b, 'Hindi kaya', w) });
}
// Company: tab na "Endorse". Form para ipasa ang customer (inquiry o booking) sa technician, at listahan ng mga naipasa.
async function coEndorse() {
  VIEW = 'en'; if (!JOBS) { A.innerHTML = `<div class='panel au wide'><p class='mute'>Naglo-load…</p></div>`; await Promise.all([loadJobs(), loadEn()]); if (VIEW != 'en') return }
  const T = CO.techs.filter(t => t.ok && t.acct_status != 'banned'), B = (JOBS || []).filter(j => joAct(j.status)), f = ENF || {};
  if (ENPRE) { const j = B.find(x => x.id == ENPRE); if (j) Object.assign(f, { bk: j.id, name: j.cust_name, phone: j.cust_phone, addr: j.address, svc: j.svc, at: j.sched_at, note: j.cust_note }); ENPRE = null }
  const loc = x => x ? new Date(new Date(x).getTime() - new Date(x).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
  A.innerHTML = `<div class='panel au wide'><h2>I-endorse ang customer</h2><p class='mute' style='margin:0 0 8px;font-size:14px'>May nag-inquire sa company mo (tawag, Facebook, walk-in) o nag-book sa isa sa mga technician mo? Ipasa ang detalye ng customer sa technician na pupunta. Makakatanggap siya ng notification at makikita niya ito sa <b>Endorsements</b> ng dashboard niya.</p>
  ${T.length ? `<div class='jb' id='enfm'>
   <label>Technician na pupunta<select id='en_t'><option value=''>Piliin ang technician</option>${T.map(t => `<option value='${esc(t.id)}' ${f.tech == t.id ? 'selected' : ''}>${esc(t.name)} · ${t.online ? 'Online' : 'Offline'}${t.active ? ' · ' + t.active + ' ginagawa' : ''}</option>`).join('')}</select></label>
   <label>Galing saan ang customer?<select id='en_b'><option value=''>Inquiry (tawag, Facebook, walk-in)</option>${B.map(j => `<option value='${esc(j.id)}' ${f.bk == j.id ? 'selected' : ''}>Booking ${esc(j.code)} · ${esc(j.cust_name)} · ${esc(j.status)}</option>`).join('')}</select></label>
   <label>Pangalan ng customer<input id='en_n' maxlength='80' value='${esc(f.name || '')}' autocomplete='off'></label>
   <label>Cellphone ng customer<input id='en_p' maxlength='20' inputmode='tel' value='${esc(f.phone || '')}' placeholder='09XX XXX XXXX' autocomplete='off'></label>
   <label>Address<input id='en_a' maxlength='300' value='${esc(f.addr || '')}' placeholder='Bahay no., kalye, barangay, lungsod' autocomplete='off'></label>
   ${canPin() ? `<div class='supin' id='enpin' ${f.bk ? 'hidden' : ''}><button class='chip adb' type='button' id='enpb'>${PIN_ICO}${ENPIN ? 'Ilipat ang pin sa mapa' : 'I-pin sa mapa ang lugar ng customer'}</button>
    <div class='supm' id='supm' role='button' tabindex='0' aria-label='Pin ng customer sa mapa. Pindutin para ilipat.' ${ENPIN ? '' : 'hidden'}><div id='supmm'></div></div>
    <small class='mute' id='enpt' style='display:block'>${ENPIN ? '✓ Naka-pin. Eksakto ang direksyon ng technician papunta rito.' : 'Opsyonal pero mas mabuti: para eksakto ang direksyon ng technician kapag papunta na siya.'}</small></div>` : ''}
   <label>Serbisyo o problema<textarea id='en_s' maxlength='500' rows='2' placeholder='hal. Aircon cleaning, 2 split type 1.5 HP'>${esc(f.svc || '')}</textarea></label>
   <label>Schedule (opsyonal)<input type='datetime-local' id='en_d' value='${loc(f.at)}'></label>
   <label>Note para sa technician (opsyonal)<input id='en_o' maxlength='500' value='${esc(f.note || '')}' placeholder='hal. Sa gate, hanapin si Aling Nena'></label>
   <button class='btn' id='en_go' type='button'>I-endorse sa technician</button><p class='err' id='ene' role='alert'></p></div>` : `<p class='note'>Wala ka pang kumpirmadong technician. Kumpirmahin muna sila sa <b>Dashboard</b> bago mag-endorse.</p>`}
  <div class='rph' style='margin-top:18px'><h3 style='margin:0'>Mga naipasang customer</h3><span class='mute' id='enn' style='font-size:13px'></span></div><div id='enl'></div></div>`;
  ENF = null; enList();
  if (!$('en_go')) return;
  if ($('enpb')) { const pk = () => addressPicker(ENPIN || C, v => { if (!v) return; ENPIN = { lat: v.lat, lng: v.lng }; if (!$('en_a').value.trim()) $('en_a').value = v.text; $('enpb').innerHTML = PIN_ICO + 'Ilipat ang pin sa mapa'; $('enpt').textContent = '✓ Naka-pin. Eksakto ang direksyon ng technician papunta rito.'; $('supm').hidden = false; $('supmm').replaceWith(Object.assign(document.createElement('div'), { id: 'supmm' })); pinPreview(ENPIN) }, ENPIN ? '' : $('en_a').value.trim());
    $('enpb').onclick = pk; $('supm').onclick = pk; if (ENPIN) pinPreview(ENPIN) }
  $('enfm').oninput = () => { $('ene').textContent = '' };
  $('en_b').onchange = e => { const j = B.find(x => String(x.id) == e.target.value); if ($('enpin')) $('enpin').hidden = !!j; if (!j) return; $('en_n').value = j.cust_name || ''; $('en_p').value = j.cust_phone || ''; $('en_a').value = j.address || ''; $('en_s').value = j.svc || ''; $('en_d').value = loc(j.sched_at); $('en_o').value = j.cust_note || '' };
  $('en_go').onclick = async () => {
    const v = id => $(id).value.trim(), t = v('en_t'), d = v('en_d'), er = $('ene');
    if (!t) { er.textContent = 'Piliin ang technician na pupunta.'; return }
    if (v('en_n').length < 2) { er.textContent = 'Ilagay ang pangalan ng customer.'; return }
    if (v('en_p') && !/^\+?[0-9 ()-]{7,20}$/.test(v('en_p'))) { er.textContent = 'Mali ang cellphone number.'; return }
    if (v('en_a').length < 5) { er.textContent = 'Ilagay ang address ng customer.'; return }
    if (v('en_s').length < 2) { er.textContent = 'Ilagay ang serbisyo o problema.'; return }
    $('en_go').disabled = true; er.textContent = '';
    const { data, error } = await sb.rpc('company_endorse', { p_tech: t, p_booking: v('en_b') ? +v('en_b') : null, p_name: v('en_n'), p_phone: v('en_p'), p_addr: v('en_a'), p_svc: v('en_s'), p_sched: d ? new Date(d).toISOString() : null, p_note: v('en_o') });
    if (error) { $('en_go').disabled = false; er.textContent = 'Hindi naipasa: ' + error.message; return }
    let pw = '';
    if (data && !data.booking_id && ENPIN) { const r = await sb.rpc('company_endorse_pin', { p_id: data.id, p_lat: ENPIN.lat, p_lng: ENPIN.lng }); if (r.error) pw = ' Hindi na-save ang pin: ' + r.error.message; else Object.assign(data, { cust_lat: ENPIN.lat, cust_lng: ENPIN.lng }) }
    ENPIN = null; if (data) enUpsert(data); coEndorse();
    $('enfm').insertAdjacentHTML('beforebegin', `<p class='note wty' role='status'>Naipasa na kay <b>${esc(enTech(t).name || 'technician')}</b> ang customer na si <b>${esc(data ? data.cust_name : '')}</b>${data ? ' (' + esc(data.code) + ')' : ''}. Makakatanggap siya ng notification.${esc(pw)}</p>`);
  };
}
// Listahan lang ang nire-render ulit (hal. sa realtime) para hindi mabura ang tina-type sa form.
function enList() {
  const l = $('enl'); if (!l) return; const L = ENS.filter(e => e.company_id == USER.id);
  $('enn').textContent = L.length ? `${L.filter(e => enOpen(e.status)).length} bukas · ${L.length} lahat` : '';
  l.innerHTML = L.length ? L.map(e => enCard(e, false)).join('') : `<p class='mute'>Wala pang naipasang customer.</p>`; enLocs();
  l.querySelectorAll('[data-enc]').forEach(b => b.onclick = async () => { const e = ENS.find(x => x.id == +b.dataset.enc); if (!confirm(`Bawiin ang ${e.code}? Sasabihan si ${enTech(e.tech_id).name || 'ang technician'} na hindi na niya kailangang puntahan si ${e.cust_name}.`)) return; b.disabled = true; const { error } = await sb.rpc('company_endorse_cancel', { p_id: e.id }); if (error) { b.disabled = false; $('enn').textContent = 'Hindi nabawi: ' + error.message; return } await loadEn(); enList() });
  l.querySelectorAll('[data-enr]').forEach(b => b.onclick = () => { const e = ENS.find(x => x.id == +b.dataset.enr); ENPIN = !e.booking_id && e.cust_lat != null ? { lat: e.cust_lat, lng: e.cust_lng } : null; ENF = { bk: e.booking_id, name: e.cust_name, phone: e.cust_phone, addr: e.address, svc: e.svc, at: e.sched_at, note: e.note }; coEndorse(); scrollTo(0, 0) });
}
function trRows() {
  const T = (CO.techs || []).filter(t => t.ok), J = JOBS || [];
  return T.map(t => { const M = J.filter(j => j.tech_id == t.id), D = M.filter(j => j.status == 'Natapos'), r = D.filter(j => j.rating);
    return { t, all: M.length, done: D.length, act: M.filter(j => joAct(j.status)).length, cx: M.filter(j => ['Kinansela', 'Tinanggihan'].includes(j.status)).length,
      gross: D.reduce((n, j) => n + joTot(j), 0), comm: D.reduce((n, j) => n + (j.commission || 0), 0), rating: r.length ? Math.round(r.reduce((n, j) => n + j.rating, 0) / r.length * 10) / 10 : null } });
}
async function coReport() {
  VIEW = 'tr'; if (!JOBS) { A.innerHTML = `<div class='panel au wide'><p class='mute'>Naglo-load…</p></div>`; await loadJobs(); if (VIEW != 'tr') return }
  const Rw = trRows(), S = k => Rw.reduce((n, x) => n + x[k], 0), [a, b] = joRange();
  A.innerHTML = `<div class='panel au wide'><h2>Report ng bawat technician</h2><p class='mute' style='margin:0 0 8px;font-size:14px'>${dabs(a)} hanggang ${dabs(new Date(b - 864e5))}. Kasama lang ang mga booking mula nang kinumpirma mo ang technician.</p>${joBar()}
  <div class='stats'><div><b>${S('all')}</b><small>Lahat ng booking</small></div><div><b>${S('done')}</b><small>Natapos</small></div><div><b>${S('cx')}</b><small>Kinansela o tinanggihan</small></div><div><b>${fmt(S('gross'))}</b><small>Natapos na singil</small></div></div>
  ${Rw.length ? `<div class='tw'><table class='cotab'><thead><tr><th>Technician</th><th>Booking</th><th>Natapos</th><th>Ginagawa</th><th>Kinansela</th><th>Natapos na singil</th><th>Fee ng CoolFix</th><th>Rating</th></tr></thead><tbody>${Rw.map(x => `<tr><td><b>${esc(x.t.name)}</b></td><td>${x.all}</td><td>${x.done}</td><td>${x.act}</td><td>${x.cx}</td><td>${fmt(x.gross)}</td><td>${fmt(x.comm)}</td><td>${x.rating ? '★ ' + x.rating : '—'}</td></tr>`).join('')}<tr><td><b>Kabuuan</b></td><td><b>${S('all')}</b></td><td><b>${S('done')}</b></td><td><b>${S('act')}</b></td><td><b>${S('cx')}</b></td><td><b>${fmt(S('gross'))}</b></td><td><b>${fmt(S('comm'))}</b></td><td></td></tr></tbody></table></div>` : `<p class='mute'>Wala pang kumpirmadong technician.</p>`}
  <button class='btn' id='trx' type='button'>I-download sa Excel</button></div>`;
  bindJoBar(coReport);
  $('trx').onclick = () => {
    const d = x => x ? new Date(x) : '', Rw2 = trRows(), J = JOBS || [];
    const blob = xlsx([['Report kada technician', ['Technician', 'Lahat ng booking', 'Natapos', 'Ginagawa', 'Kinansela/Tinanggihan', 'Natapos na singil (₱)', 'Fee ng CoolFix (₱)', 'Average rating'], Rw2.map(x => [x.t.name, x.all, x.done, x.act, x.cx, x.gross, x.comm, x.rating ?? ''])],
      ['Job orders', ['JO No.', 'Petsa', 'Schedule', 'Natapos', 'Status', 'Technician', 'Customer', 'Cellphone', 'Address', 'Serbisyo', 'Bayad sa serbisyo (₱)', 'Booking fee (₱)', 'Discount (₱)', 'Total (₱)', 'Fee ng CoolFix (₱)', 'Rating'],
        J.map(j => [j.code, d(j.created_at), d(j.sched_at), d(j.done_at), j.status, j.tech_name || '', j.cust_name || '', j.cust_phone || '', j.address || '', j.svc || '', joSvc(j), j.booking_fee || 0, j.discount || 0, joTot(j), j.commission ?? '', j.rating ?? ''])]]);
    const el = document.createElement('a'); el.href = URL.createObjectURL(blob); el.download = `${(CO.company.name || 'Company').replace(/[^\w-]+/g, '-')}-report-${ymd(a)}.xlsx`; document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(el.href), 5000);
  };
}
// ---------- Admin revisions (046_admin_revisions.sql) ----------
// Metro Manila vs Probinsya na presyo, ban/pause/delete ng technician, cashbond, VRV/VRF quotation,
// booking monitor, refresh at Excel download ng lahat ng report.
var PVTRY = false, TXR = 0, TXK = [], TOPON = true, RMDAY = true, AREMIT = null, SUPEM = '', SUPFB = '', CATM = null, CATP = null, RG = 'mm', SVR = 'mm', CBON = false, CBMIN = 2000, CBS = [], RFQ = [], ARFAT = 0, ARFT = null, BKP = 1, VQF = 'bukas';
// Balangkas ng NCR (lat, lng). Kapareho ng cf_region() sa 046.
var NCR = [[14.780, 121.030], [14.780, 121.060], [14.770, 121.080], [14.750, 121.090], [14.730, 121.100], [14.700, 121.110], [14.670, 121.130], [14.640, 121.130], [14.620, 121.110], [14.600, 121.105], [14.580, 121.110], [14.560, 121.110], [14.540, 121.105], [14.510, 121.100], [14.480, 121.070], [14.450, 121.060], [14.420, 121.055], [14.380, 121.065], [14.355, 121.050], [14.360, 121.020], [14.400, 120.990], [14.420, 120.980], [14.440, 120.975], [14.460, 120.960], [14.475, 120.965], [14.500, 120.975], [14.535, 120.975], [14.570, 120.975], [14.620, 120.955], [14.650, 120.935], [14.670, 120.915], [14.720, 120.930], [14.745, 120.950], [14.760, 120.970], [14.765, 121.000]];
var PROVRX = /\b(cavite|rizal|bulacan|laguna|batangas|pampanga|bataan|tarlac|nueva ecija|zambales|quezon province|pangasinan|cebu|davao|iloilo|bacolod|negros|bohol|leyte|samar|palawan|mindoro|albay|camarines|sorsogon|isabela|cagayan|benguet|baguio|ilocos|la union|aurora|marinduque|romblon|masbate|antique|capiz|aklan|zamboanga|misamis|bukidnon|lanao|cotabato|sultan kudarat|sarangani|agusan|surigao|basilan|sulu|tawi)\b/;
// Ang naka-save na pin ng customer, kung ang address na gamit ay ang naka-save na address.
const homePin = ad => USER && USER.role == 'customer' && USER.addr && String(ad || '').trim() == USER.addr.trim() ? myPin() : null;
function rgOf(addr, la, ln) {
  const a = String(addr || '').toLowerCase();
  if (/(metro manila|\bncr\b|national capital region)/.test(a)) return 'mm';
  if (la != null && ln != null) { let ins = false; for (let i = 0, j = NCR.length - 1; i < NCR.length; j = i++) { const [yi, xi] = NCR[i], [yj, xj] = NCR[j]; if ((yi > la) != (yj > la) && ln < (xj - xi) * (la - yi) / (yj - yi) + xi) ins = !ins } return ins ? 'mm' : 'prov' }
  return PROVRX.test(a) ? 'prov' : 'mm';
}
const RGN = { mm: 'Metro Manila', prov: 'Probinsya' };
// Customer: aling listahan ng presyo ang makikita (ayon sa pin o address). Admin: laging Metro Manila ang CAT.
function useRegion() {
  if (!CATM) CATM = CAT;
  if (!USER || USER.role != 'customer') { CAT = CATM; return }
  const ad = ($('ad') && $('ad').value) || USER.addr || '', hp = homePin(ad), p = hp || (CK ? C : myPin());
  const r = rgOf(ad, p && p.lat, p && p.lng), was = RG; RG = r; CAT = r == 'prov' ? (CATP || CATM) : CATM;
  if (was != r && typeof CART != 'undefined' && CART.length) CART = CART.filter(y => { const c = CAT.find(k => k.k == y.c); return c && c.g.some(g => g[1].some(x => x[0] == y.n)) });
  if (was != r && cat) cat = CAT.find(k => k.k == cat.k) || null;
}
const rgLine = () => `<p class="mute rgl" style="font-size:13px;margin:2px 0 6px">📍 Presyo para sa <b>${RGN[RG]}</b>. Ayon ito sa ${USER && USER.addr && myPin() ? 'address mo' : 'lokasyon mo'}.${USER && USER.role == 'customer' && (LF || GM) ? ` <button type="button" class="linkb" data-rgad>${USER.addr ? 'Palitan ang address' : 'Ilagay ang address mo'}</button>` : ''}</p>`;
const dtm = t => t ? new Date(t).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

// ----- Lokasyon ng technician (Luzon / Visayas / Mindanao at city), para sa admin -----
// Galing sa address na tinype at sa pin. Pin muna para sa island group; address para sa city.
var LCITY = (() => {
  const L = 'L', V = 'V', M = 'M', o = {};
  // [pangalan, group, kailangan ng "city" (kapareho ng probinsya o karaniwang salita), mga alias]
  [['Caloocan', L], ['Las Piñas', L, 0, ['las pinas']], ['Makati', L], ['Malabon', L], ['Mandaluyong', L], ['Manila', L, 0, ['(?<!metro )manila(?! bay)', 'maynila'], 1], ['Marikina', L], ['Muntinlupa', L], ['Navotas', L], ['Parañaque', L, 0, ['paranaque']], ['Pasay', L], ['Pasig', L], ['Quezon City', L, 1, ['qc']], ['San Juan', L, 1], ['Taguig', L], ['Valenzuela', L], ['Pateros', L],
   ['Baguio', L], ['Tabuk', L], ['Alaminos', L], ['Batac', L], ['Candon', L], ['Dagupan', L], ['Laoag', L], ['San Carlos', L, 1], ['San Fernando', L, 1], ['Urdaneta', L], ['Vigan', L],
   ['Cauayan', L], ['Ilagan', L], ['Santiago', L, 1], ['Tuguegarao', L],
   ['Angeles', L], ['Balanga', L], ['Cabanatuan', L], ['Gapan', L], ['Mabalacat', L], ['Malolos', L], ['Meycauayan', L], ['Muñoz', L, 1, ['munoz']], ['Olongapo', L], ['Palayan', L], ['San Jose del Monte', L, 0, ['sjdm']], ['San Jose', L, 1], ['Tarlac City', L, 1], ['Baliwag', L, 0, ['baliuag']],
   ['Antipolo', L], ['Bacoor', L], ['Batangas City', L, 1], ['Biñan', L, 0, ['binan']], ['Cabuyao', L], ['Calamba', L], ['Calaca', L], ['Carmona', L], ['Cavite City', L, 1], ['Dasmariñas', L, 0, ['dasmarinas', 'dasma']], ['General Trias', L, 0, ['gen trias', 'gentri']], ['Imus', L], ['Lipa', L], ['Lucena', L], ['San Pablo', L, 1], ['San Pedro', L, 1], ['Santa Rosa', L, 0, ['sta rosa', 'sta. rosa']], ['Santo Tomas', L, 1], ['Tagaytay', L], ['Tanauan', L], ['Tayabas', L], ['Trece Martires', L],
   ['Calapan', L], ['Puerto Princesa', L], ['Iriga', L], ['Legazpi', L, 0, ['legaspi']], ['Ligao', L], ['Masbate City', L, 1], ['Naga', L, 1], ['Sorsogon City', L, 1], ['Tabaco', L],
   ['Bacolod', V], ['Bago City', V, 1], ['Cadiz', V], ['Escalante', V], ['Himamaylan', V], ['Iloilo City', V, 1], ['Kabankalan', V], ['La Carlota', V], ['Passi', V], ['Roxas City', V, 1], ['Sagay', V], ['Silay', V], ['Sipalay', V], ['Talisay', V], ['Victorias', V],
   ['Bais', V], ['Bayawan', V], ['Bogo', V], ['Canlaon', V], ['Carcar', V], ['Cebu City', V, 1], ['Danao', V], ['Dumaguete', V], ['Guihulngan', V], ['Lapu-Lapu', V, 0, ['lapulapu', 'lapu lapu']], ['Mandaue', V], ['Tagbilaran', V], ['Tanjay', V], ['Toledo', V],
   ['Baybay City', V, 1], ['Borongan', V], ['Calbayog', V], ['Catbalogan', V], ['Maasin', V], ['Ormoc', V], ['Tacloban', V],
   ['Dapitan', M], ['Dipolog', M], ['Isabela City', M, 1], ['Pagadian', M], ['Zamboanga City', M, 1],
   ['Cagayan de Oro', M, 0, ['cdo']], ['El Salvador', M], ['Gingoog', M], ['Iligan', M], ['Malaybalay', M], ['Oroquieta', M], ['Ozamiz', M, 0, ['ozamis']], ['Tangub', M], ['Valencia City', M, 1],
   ['Davao City', M, 1], ['Digos', M], ['Mati', M], ['Panabo', M], ['Samal', M], ['Tagum', M],
   ['General Santos', M, 0, ['gensan', 'gen santos']], ['Kidapawan', M], ['Koronadal', M], ['Tacurong', M], ['Cotabato City', M, 1],
   ['Bayugan', M], ['Bislig', M], ['Butuan', M], ['Cabadbaran', M], ['Surigao City', M, 1], ['Tandag', M], ['Lamitan', M], ['Marawi', M]].forEach(([n, g, c, al, raw]) => {
    const b = n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ city$/, '');
    o[n] = { g, rx: [...(raw ? [] : [c ? `${b} city|city of ${b}` : b]), ...(al || [])].map(s => raw ? s : s.replace(/[.]/g, '\\.')).join('|') };
  });
  return o;
})();
var LPROV = { L: 'metro manila|ncr|national capital region|abra|apayao|benguet|ifugao|kalinga|mountain province|ilocos|la union|pangasinan|batanes|cagayan(?! de oro)|isabela(?! city)|nueva vizcaya|quirino|aurora|bataan|bulacan|nueva ecija|pampanga|tarlac|zambales|batangas|cavite|laguna|quezon province|rizal|marinduque|mindoro|palawan|romblon|albay|camarines|catanduanes|masbate|sorsogon|luzon', V: 'aklan|antique|capiz|guimaras|iloilo|negros|cebu|bohol|siquijor|biliran|leyte|samar|visayas|panay', M: 'zamboanga|misamis|bukidnon|camiguin|lanao|davao|cotabato|sarangani|sultan kudarat|agusan|surigao|dinagat|basilan|sulu|tawi|maguindanao|mindanao|soccsksargen|caraga|barmm' };
var IGN = { L: 'Luzon', V: 'Visayas', M: 'Mindanao', '': 'Hindi alam' };
// Island group ayon sa pin (tantiya lang ang mga hangganan).
function igPin(la, ln) {
  if (la == null || ln == null || !(la > 4 && la < 22 && ln > 116 && ln < 127.5)) return '';
  if ((la < 9 && ln > 121.8) || (la < 7.3 && ln > 119.2) || (la < 9.95 && ln > 125.2) || (la > 8.9 && la < 9.3 && ln > 124.5 && ln < 124.9)) return 'M';
  if (la >= 11.8 && la <= 12.95 && ln >= 123 && ln <= 124.2) return 'L'; // Masbate
  if (la >= 12 && la <= 12.85 && ln >= 121.9 && ln <= 122.7) return 'L'; // Romblon
  if (la >= 9 && la < 12.7 && ln >= 121.8) return 'V';
  return 'L';
}
const lnorm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function locOf(u) {
  if (!u) return { g: '', c: '' };
  if (u._loc && u._loc.k == (u.addr || '') + '|' + u.lat + '|' + u.lng) return u._loc;
  const a = lnorm(u.addr), last = (rx) => { let m, at = -1; const r = new RegExp(`\\b(?:${rx})\\b`, 'g'); while ((m = r.exec(a))) at = m.index + m[0].length; return at };
  let c = '', ca = -1; for (const n in LCITY) { const p = last(LCITY[n].rx); if (p > ca || (p == ca && p >= 0 && n.length > c.length)) { ca = p; c = n } }
  if (ca < 0) c = '';
  let pg = '', pa = -1; for (const g in LPROV) { const p = last(LPROV[g]); if (p > pa) { pa = p; pg = g } }
  // Walang kilalang city: kunin ang bayan bago ang probinsya sa address (hal. "Taytay, Rizal").
  if (!c && u.addr) {
    const P = String(u.addr).split(',').map(s => s.trim()).filter(s => s && !/^(philippines|pilipinas|ph)\b[\s\d]*$/i.test(s) && !/^\d{3,5}$/.test(s));
    const isProv = s => Object.values(LPROV).some(rx => new RegExp(`^(?:${rx})(?: province)?$`).test(lnorm(s).replace(/^province of /, '')));
    const isStreet = s => /^(#|\d|blk|block|lot|ph\b|phase|purok|sitio|zone|brgy|barangay|bgy|unit|bldg|street|st\.?\b)|\b(st|street|ave|avenue|road|rd|subd|subdivision|village|homes|compound)\b\.?/i.test(s);
    for (let i = P.length - 1; i >= 0; i--) { if (isProv(P[i])) continue; if (!isStreet(P[i])) c = P[i].replace(new RegExp(`\\s+(?:${Object.values(LPROV).join('|')})(?: province)?$`, 'i'), '').replace(/\s+/g, ' ').replace(/\b\w/g, x => x.toUpperCase()); break }
  }
  const g = igPin(u.lat, u.lng) || (pa > ca ? pg : '') || (c && LCITY[c] ? LCITY[c].g : '') || pg;
  return u._loc = { g, c, k: (u.addr || '') + '|' + u.lat + '|' + u.lng };
}


// ----- Reset ng bilang ng transaction (#1) -----
// Hindi binubura ang booking. Ang tx_reset_at (ms) ang simula ng bilang sa Overview, Transactions, Technicians at Customers.
// tx_reset_keep: mga technician na hindi isinama sa reset (buo pa rin ang bilang ng mga booking nila).
const RTX = () => TXR ? TX.filter(x => x.ts >= TXR || TXK.includes(String(x.tech_id))) : TX;
function resetCard() {
  const kn = TXK.map(id => (PROFILES.find(p => p.id == id) || {}).name).filter(Boolean);
  const T = PROFILES.filter(u => u.role == 'technician').sort((a, b) => String(a.name).localeCompare(b.name)), nb = id => TX.filter(x => x.tech_id == id).length;
  return `<section class='card' id='rstc' style='margin:0 0 12px'><div class='ch'><h3>I-reset ang transaction sa zero</h3>${TXR ? `<span class='pill wt'>Naka-reset</span>` : ''}</div><p class='mute' style='margin:0 0 8px;font-size:13px'>${TXR ? `Naka-reset noong <b>${dtm(TXR)}</b>. Ang mga booking mula noon lang ang binibilang sa Overview, Transactions, Technicians at Customers.${kn.length ? ` Hindi kasama sa reset (buo pa rin ang bilang): <b>${kn.map(esc).join(', ')}</b>.` : ''}` : 'Babalik sa ₱0 ang kabuuang bayad, kita ng CoolFix at bilang ng booking sa Overview, Transactions, Technicians at Customers.'} Hindi nabubura ang mga booking, resibo at history ng customer at technician, at kasama pa rin ang lahat sa Excel report.</p>
  <p class='gh' style='margin:8px 0 4px'>Lagyan ng check ang technician na <b>hindi isasama</b> sa reset (mananatili ang bilang nila)</p>
  ${T.length ? `<label class='ck' style='font-weight:700'><input type='checkbox' id='rsall'> Piliin lahat (${T.length})</label><input id='rsq' type='search' placeholder='Hanapin ang technician' aria-label='Hanapin ang technician' style='margin:4px 0'><div id='rsl' style='max-height:280px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:4px 10px'>${T.map(u => `<label class='ck' data-rsn='${esc(String(u.name || '').toLowerCase())}'><input type='checkbox' data-rsk='${esc(u.id)}' ${TXK.includes(String(u.id)) ? 'checked' : ''}> ${esc(u.name || 'Technician')} <small class='mute'>· ${nb(u.id)} booking</small></label>`).join('')}</div><p class='mute' id='rsn' style='font-size:13px;margin:4px 0 8px'></p>` : `<p class='mute'>Wala pang technician.</p>`}
  <div id='rsbox'></div><div class='row2' id='rsbtn'><button class='btn danger' id='rsgo'>${TXR ? 'I-reset ulit sa zero' : 'I-reset sa zero'}</button><button class='btn alt' id='rsun' ${TXR ? '' : 'disabled title="Wala pang reset na ia-undo"'}>I-undo ang reset</button></div>${TXR ? '' : `<p class='mute' style='font-size:12px;margin:4px 0 0'>Magagamit ang Undo pagkatapos mag-reset.</p>`}<p class='err' id='rse' role='alert'></p></section>`;
}
function bindReset() {
  const e = $('rse'), done = async (v, keep, b) => { busy(b, true); const er = await saveSetting('tx_reset_keep', keep) || await saveSetting('tx_reset_at', v); busy(b, false); if (er) return e.textContent = 'Hindi na-save: ' + er.message; TXR = v; TXK = keep; admTx() };
  const ks = () => [...A.querySelectorAll('[data-rsk]')], sel = () => ks().filter(x => x.checked).map(x => x.dataset.rsk);
  const sync = () => { const c = sel().length; if ($('rsall')) { $('rsall').checked = c > 0 && c == ks().length; $('rsall').indeterminate = c > 0 && c < ks().length } if ($('rsn')) $('rsn').textContent = c ? `${c} technician ang hindi isasama sa reset.` : 'Lahat ng technician ay isasama sa reset.' };
  ks().forEach(x => x.onchange = sync); sync();
  if ($('rsall')) $('rsall').onchange = ev => { ks().forEach(x => { if (!x.closest('label').hidden) x.checked = ev.target.checked }); sync() };
  if ($('rsq')) $('rsq').oninput = ev => { const q = ev.target.value.toLowerCase().trim(); A.querySelectorAll('[data-rsn]').forEach(l => l.hidden = q && !l.dataset.rsn.includes(q)) };
  $('rsgo').onclick = () => {
    $('rsbtn').hidden = true; const c = sel().length;
    $('rsbox').innerHTML = `<p class='note'><b>I-reset sa zero ang transaction totals?</b> Magsisimula ulit sa ₱0 ang bilang mula ngayon${c ? `, maliban sa ${c} technician na naka-check` : ' para sa lahat ng technician'}. Pwede itong i-undo.</p><label>I-type ang <b>RESET</b> para ituloy<input id='rsc' autocomplete='off'></label><div class='row2'><button class='btn danger' id='rsok'>I-reset na</button><button class='btn alt' id='rsx'>Huwag</button></div>`;
    $('rsx').onclick = () => { $('rsbox').innerHTML = ''; $('rsbtn').hidden = false; e.textContent = '' }; $('rsc').oninput = () => { e.textContent = '' }; $('rsc').focus();
    $('rsok').onclick = () => $('rsc').value.trim().toUpperCase() != 'RESET' ? e.textContent = 'I-type ang RESET.' : done(Date.now(), sel(), 'rsok');
  };
  $('rsun').onclick = () => TXR && done(0, [], 'rsun');
}


// ----- Ban / delete ng customer (#12) -----
function cuBox(id) { const box = $('cubox'); box.hidden = false; box.dataset.for = id; setTimeout(() => box.scrollIntoView({ block: 'center', behavior: 'smooth' }), 0); return box }
function custAcct(id, st) {
  const u = PROFILES.find(x => x.id == id); if (!u || !$('cubox')) return; const box = cuBox(id), ban = st == 'banned';
  box.innerHTML = `<p class='note'><b>${ban ? 'I-ban' : 'Ibalik (unban)'} si ${esc(u.name)}?</b> ${ban ? 'Hindi na siya makakapag-log in at makakapag-book. Hindi rin siya makakagawa ng bagong account gamit ang parehong email o cellphone.' : 'Makakapag-log in at makakapag-book ulit siya.'}</p>${ban ? `<label>Dahilan (para sa admin)<input data-cn maxlength='300' placeholder='hal. Paulit-ulit na fake booking'></label>` : ''}<div class='cact'><button class='btn ${ban ? 'danger' : ''}' data-cok>${ban ? 'I-ban' : 'Ibalik'}</button><button class='btn alt' data-cx>Huwag</button></div><p class='err' role='alert'></p>`;
  box.querySelector('[data-cx]').onclick = () => { box.hidden = true; box.innerHTML = '' };
  const ok = box.querySelector('[data-cok]');
  ok.onclick = async () => {
    const n = ((box.querySelector('[data-cn]') || {}).value || '').trim(), er = box.querySelector('.err');
    if (ban && n.length < 3) return er.textContent = 'Ilagay ang dahilan.';
    ok.disabled = true; const { error } = await sb.rpc('admin_set_cust_acct', { t: id, st, note: n });
    if (error) { ok.disabled = false; return er.textContent = 'Hindi na-save: ' + error.message }
    Object.assign(u, { acct_status: st, acct_note: ban ? n : '' }); admCu();
    $('cumsg').innerHTML = `<p class='note wty' role='status'>${ban ? 'Na-ban' : 'Naibalik'} na si ${esc(u.name)}.</p>`;
  };
}
// May aktibong booking: may babala, at kinakansela muna ang mga ito bago burahin (122_admin_delete_cust_active.sql).
function custDel(id) {
  const u = PROFILES.find(x => x.id == id); if (!u || !$('cubox')) return; const box = cuBox(id);
  const AB = TX.filter(x => x.customer_id == id && ACTIVE.includes(x.st)), act = AB.length, nb = TX.filter(x => x.customer_id == id).length;
  const lbl = act ? 'Kanselahin ang booking at burahin' : 'Burahin ang account';
  box.innerHTML = `${act ? `<div class='note' data-act><b>May ${act} aktibong booking pa si ${esc(u.name)}.</b> Kapag itinuloy mo, makakansela ${act > 1 ? 'ang mga ito' : 'ito'} at aabisuhan ang technician:<ul style='margin:6px 0 0;padding-left:20px'>${AB.map(x => `<li>${esc(x.code || '')} · ${esc(x.svc || '')} · ${esc(x.tech || 'Wala pang technician')} · <b>${esc(x.st)}</b></li>`).join('')}</ul></div>` : ''}<p class='note'><b>Burahin ang account ni ${esc(u.name)}?</b> Mabubura ang login at personal na impormasyon niya (${esc(u.email || '')}). ${nb ? `Maiiwan ang ${nb} booking sa history para sa technician at resibo, pero "Binurang account" na ang nakalagay na pangalan. ` : ''}Hindi na ito maibabalik. ${u.acct_status == 'banned' ? 'Naka-ban siya, kaya hindi pa rin siya makakagawa ng bagong account gamit ang parehong email o cellphone.' : 'Kung ayaw mo siyang makabalik, i-ban muna bago burahin.'}</p><label>I-type ang <b>BURAHIN</b> para ituloy<input data-dc autocomplete='off'></label><div class='cact'><button class='btn danger' data-dok>${lbl}</button><button class='btn alt' data-cx>Huwag</button></div><p class='err' role='alert'></p>`;
  box.querySelector('[data-cx]').onclick = () => { box.hidden = true; box.innerHTML = '' };
  const ok = box.querySelector('[data-dok]');
  ok.onclick = async () => {
    const er = box.querySelector('.err'); if (box.querySelector('[data-dc]').value.trim().toUpperCase() != 'BURAHIN') return er.textContent = 'I-type ang BURAHIN.';
    ok.disabled = true; ok.textContent = 'Binubura…';
    const { error } = await sb.rpc('admin_delete_customer', act ? { t: id, p_cancel: true } : { t: id });
    if (error) {
      // May booking na pumasok pagkatapos buksan ang page: i-load ulit para makita muna ng admin ang babala.
      if (!act && /aktibong booking/i.test(error.message)) { await loadTX(); if (TX.some(x => x.customer_id == id && ACTIVE.includes(x.st))) return custDel(id) }
      ok.disabled = false; ok.textContent = lbl;
      return er.textContent = 'Hindi nabura: ' + (act && error.code == 'PGRST202' ? 'patakbuhin muna sa Supabase ang 122_admin_delete_cust_active.sql.' : error.message);
    }
    await loadProfiles(); if (act) await loadTX(); admCu();
    $('cumsg').innerHTML = `<p class='note wty' role='status'>Nabura na ang account ni ${esc(u.name)}${act ? ` at nakansela ang ${act} aktibong booking` : ''}.</p>`;
  };
}

// ----- Account status ng technician (ban / pause) -----
const AST = { active: ['Active', 'ok'], paused: ['Paused', 'wt'], banned: ['Banned', 'no'] };
const apill = s => { const d = AST[s || 'active'] || AST.active; return `<span class='pill ${d[1]}'>${d[0]}</span>` };
function acctAct(id, st) {
  const u = PROFILES.find(x => x.id == id), box = $('acbox'); if (!u || !box) return; box.dataset.for = id; setTimeout(() => box.scrollIntoView({ block: 'center', behavior: 'smooth' }), 0);
  const T = { banned: ['I-ban', 'para sa may ginawang hindi maganda sa CoolFix. Hindi na siya makakapag-online o makakagawa ng bagong account gamit ang parehong pangalan, email, cellphone, ID o certificate.'], paused: ['I-pause', 'para sa kulang pa ang requirements. Hindi muna siya makakapag-online hanggang ibalik mo.'], active: ['Ibalik (reactivate)', 'Makakapag-online at makaka-book ulit siya.'] }[st];
  box.hidden = false;
  box.innerHTML = `<p class='note'><b>${T[0]} si ${esc(u.name)}?</b> ${T[1]}${st == 'active' ? '' : ` Makikita niya: "Para sa reactivation, ${SUPEM ? 'mag-email sa ' + esc(SUPEM) + ' o ' : ''}mag-message sa Facebook page ng CoolFix."`}</p>${st == 'active' ? '' : `<label>Dahilan (para sa admin at technician)<input data-an maxlength='300' placeholder='${st == 'banned' ? 'hal. Nanloko ng customer' : 'hal. Kulang ang NBI clearance'}'></label>`}<div class='cact'><button class='btn ${st == 'active' ? '' : 'danger'}' data-aok>${T[0]}</button><button class='btn alt' data-ax>Huwag</button></div><p class='err' role='alert'></p>`;
  box.querySelector('[data-ax]').onclick = () => { box.hidden = true; box.innerHTML = '' };
  const ok = box.querySelector('[data-aok]');
  ok.onclick = async () => {
    const n = (box.querySelector('[data-an]') || {}).value || '', er = box.querySelector('.err');
    if (st != 'active' && n.trim().length < 3) return er.textContent = 'Ilagay ang dahilan.';
    ok.disabled = true; const { error } = await sb.rpc('admin_set_acct', { t: id, st, note: n.trim() });
    if (error) { ok.disabled = false; return er.textContent = 'Hindi na-save: ' + error.message }
    Object.assign(u, { acct_status: st, acct_note: st == 'active' ? '' : n.trim(), online: st == 'active' ? u.online : false }); admTc();
    $('tcmsg').innerHTML = `<p class='note wty' role='status'>${st == 'active' ? `Aktibo na ulit si ${esc(u.name)}.` : `${st == 'banned' ? 'Na-ban' : 'Naka-pause'} na si ${esc(u.name)}.`}</p>`;
  };
}
function delTech2(id) {
  const u = PROFILES.find(x => x.id == id), box = $('acbox'); if (!u || !box) return; box.dataset.for = id; setTimeout(() => box.scrollIntoView({ block: 'center', behavior: 'smooth' }), 0);
  const act = TX.filter(x => x.tech_id == id && ACTIVE.includes(x.st)).length, nb = TX.filter(x => x.tech_id == id).length;
  box.hidden = false;
  box.innerHTML = act ? `<p class='note'>May ${act} aktibong booking pa si ${esc(u.name)}. Hintaying matapos o ma-cancel muna bago burahin.</p><button class='chip' data-ax>Isara</button>`
    : `<p class='note'><b>Burahin ang account ni ${esc(u.name)}?</b> Mabubura ang login, profile, wallet at mga dokumento niya (${esc(u.email || '')}). ${nb ? `Maiiwan ang ${nb} booking sa history (nakalagay pa rin ang pangalan niya). ` : ''}Hindi na ito maibabalik. ${u.acct_status == 'banned' ? 'Naka-ban siya, kaya hindi pa rin siya makakagawa ng bagong account.' : 'Kung ayaw mo siyang makabalik, i-ban muna bago burahin.'}</p><label>I-type ang <b>BURAHIN</b> para ituloy<input data-dc autocomplete='off'></label><div class='cact'><button class='btn danger' data-dok>Burahin ang account</button><button class='btn alt' data-ax>Huwag</button></div><p class='err' role='alert'></p>`;
  box.querySelector('[data-ax]').onclick = () => { box.hidden = true; box.innerHTML = '' };
  const ok = box.querySelector('[data-dok]'); if (!ok) return;
  ok.onclick = async () => {
    const er = box.querySelector('.err'); if (box.querySelector('[data-dc]').value.trim().toUpperCase() != 'BURAHIN') return er.textContent = 'I-type ang BURAHIN.';
    ok.disabled = true; ok.textContent = 'Binubura…';
    const st = sb.storage.from('tech-docs'); let ps = [];
    if (st.list) { const { data } = await st.list(id, { limit: 100 }); ps = (data || []).filter(f => f.name).map(f => id + '/' + f.name) }
    ps.push(...Object.values(u.docs || {}).map(d => d && d.path).filter(Boolean)); ps = [...new Set(ps)];
    if (ps.length && st.remove) await st.remove(ps).catch(() => { });
    const { error } = await sb.rpc('admin_delete_tech', { t: id });
    if (error) { ok.disabled = false; ok.textContent = 'Burahin ang account'; return er.textContent = 'Hindi nabura: ' + error.message }
    PROFILES = PROFILES.filter(x => x.id != id); TECHS = TECHS.filter(x => x.id != id); TX.forEach(x => { if (x.tech_id == id) x.tech_id = null }); tabsBar(); admTc();
    $('tcmsg').innerHTML = `<p class='note wty' role='status'>Nabura na ang account ni ${esc(u.name)}.</p>`;
  };
}

// ----- Remittance ngayon (admin_remit_list mula sa 050; null kapag wala pa sa database) -----
async function loadARemit() { if (!sb.rpc) return; const { data, error } = await sb.rpc('admin_remit_list'); AREMIT = error ? null : (data || []) }
function remitCard() {
  if (!AREMIT) return ''; const E = x => esc(String(x ?? '')), L = AREMIT.filter(r => (r.owed || 0) > 0).sort((a, b) => b.owed - a.owed);
  return `<section class='card' id='rmc'><div class='ch'><h3>Remittance ngayon (20% ng gawa)</h3><span class='mute'>${L.length} may utang</span></div><p class='mute' style='margin:0 0 8px;font-size:13px'>Kailangang makapag-remit ang technician bago matapos ang araw, kung hindi ay wala siyang matatanggap na booking bukas. Kapag nagbayad siya, i-credit sa "Magdagdag ng pera sa wallet" sa itaas o aprubahan ang top-up niya.</p>
  ${L.length ? `<div class='tw'><table><thead><tr><th>Technician</th><th>Cellphone</th><th>Dapat i-remit</th><th>Sa gawa ngayon</th><th>Wallet</th><th></th></tr></thead><tbody>${L.map(r => `<tr><td>${E(r.name)}</td><td>${E(r.phone || '')}</td><td><b class='neg'>${fmt(r.owed)}</b></td><td>${fmt(r.today_due || 0)}</td><td>${fmt(r.balance || 0)}</td><td><button class='chip' data-adj='${E(r.tech_id)}'>Na-remit na</button></td></tr>`).join('')}</tbody></table></div>` : `<p class='mute' style='margin:0'>Lahat ng technician ay bayad na ngayong araw.</p>`}</section>`;
}
// ----- On/off ng top-up ng technician (047_topup_switch.sql) -----
const topOffNote = () => `<div class="note" id="topoff"><b>Naka-off muna ang top-up sa app.</b> Para sa remittance o load ng wallet, magbayad nang direkta sa CoolFix (cash, GCash o bank transfer) at ipadala ang resibo. Ang admin ang maglalagay nito sa wallet mo at makikita mo ito sa "Mga galaw ng wallet".${SUPEM || SUPFB ? ` Makipag-ugnayan: ${SUPEM ? esc(SUPEM) : ''}${SUPEM && SUPFB ? ' o ' : ''}${SUPFB ? `<a href="${esc(SUPFB)}" target="_blank" rel="noopener">Facebook page ng CoolFix</a>` : ''}.` : ''}</div>`;
const remSwCard = () => `<section class='card wact ${RMDAY ? 'on' : ''}' id='rmsw'><div><h3>Araw-araw na remit (ON/OFF)</h3><p class='mute' style='margin:4px 0 0'>${RMDAY ? `<span class='pill ok'>ACTIVE</span> Hindi makakapag-online o tatanggap ng job ang technician na may utang na commission mula sa mga nakaraang araw hangga't hindi nagre-remit.` : `<span class='pill no'>NAKA-OFF</span> Pwedeng mag-online at tumanggap ng job kahit may utang pa. Nasa wallet pa rin ang utang nila.`}</p>${RMDAY ? '' : `<p class='mute' style='margin:4px 0 0;font-size:12px'>Kapag in-activate, maa-offline sa loob ng 5 minuto ang technician na may utang mula sa mga nakaraang araw.</p>`}<p class='err' id='rmne' role='alert'></p></div><button class='btn ${RMDAY ? 'alt' : ''}' id='rmon' aria-pressed='${RMDAY}'>${RMDAY ? 'I-off' : 'I-activate'}</button></section>`;
const topSwCard = () => `<section class='card wact ${TOPON ? 'on' : ''}' id='tpsw'><div><h3>Top-up ng wallet ng technician (ON/OFF)</h3><p class='mute' style='margin:4px 0 0'>${TOPON ? `<span class='pill ok'>ACTIVE</span> Pwedeng mag-top up ang technician (QR/resibo o online).` : `<span class='pill no'>NAKA-OFF</span> Hindi makakapag-top up ang technician. Ikaw ang maglalagay ng load at magre-record ng remittance gamit ang "Magdagdag ng pera sa wallet" sa ibaba.`}</p><p class='err' id='tpne' role='alert'></p></div><button class='btn ${TOPON ? 'alt' : ''}' id='tpon' aria-pressed='${TOPON}'>${TOPON ? 'I-off' : 'I-activate'}</button></section>`;
// ----- Cashbond -----
async function loadCB() { const { data } = await sb.from('cashbonds').select('*').order('created_at', { ascending: false }).limit(1000); CBS = data || [] }
const cbBal = id => CBS.filter(x => x.tech_id == id).reduce((n, x) => n + x.amt, 0);
function cashbondCard() {
  const T = PROFILES.filter(u => u.role == 'technician').sort((a, b) => cbBal(a.id) - cbBal(b.id)), E = x => esc(String(x ?? ''));
  return `<section class='card wact ${CBON ? 'on' : ''}' id='cbc'><div style='flex:1'><h3>Cashbond ng technician (${fmt(CBMIN)})</h3><p class='mute' style='margin:4px 0 0'>${CBON ? `<span class='pill ok'>ACTIVE</span> Kailangan may ${fmt(CBMIN)} na cashbond bago makapag-online at ma-book.` : `<span class='pill no'>NAKA-OFF</span> Hindi pa kailangan ng cashbond. Pwede nang i-record ang cashbond ng bawat technician habang naka-off.`}</p>
  <p class='mute' style='margin:4px 0 0;font-size:13px'>Para ito sa backjob na hindi pinuntahan ng technician: ibawas dito ang gastos ng CoolFix sa pagpapadala ng ibang technician.</p>
  <label class='prow' style='max-width:360px'><span>Minimum na cashbond</span><span>₱ <input type='number' id='cbmin' min='0' max='100000' step='100' value='${CBMIN}'></span></label>
  <p class='err' id='cbe' role='alert'></p><div class='row2'><button class='btn ${CBON ? 'alt' : ''}' id='cbon' aria-pressed='${CBON}'>${CBON ? 'I-off ang cashbond' : 'I-activate ang cashbond'}</button><button class='btn alt' id='cbms'>I-save ang minimum</button></div>
  <details style='margin-top:10px'><summary><b>Cashbond ng bawat technician</b> (${T.filter(u => cbBal(u.id) >= CBMIN).length} / ${T.length} kumpleto)</summary>
  ${T.length ? T.map(u => `<div class='li'><div class='av'>${esc(ini(u.name))}</div><div><b>${E(u.name)}</b><small>${cbBal(u.id) >= CBMIN ? `<span class='pill ok'>Kumpleto</span>` : `<span class='pill no'>Kulang ${fmt(CBMIN - cbBal(u.id))}</span>`}</small></div><div class='km'>${fmt(cbBal(u.id))}<small><button class='chip' data-cb='${E(u.id)}'>+ / −</button></small></div></div><div id='cbx-${E(u.id)}' hidden></div>`).join('') : `<p class='mute'>Wala pang technician.</p>`}
  ${CBS.length ? `<p class='gh'>Mga huling galaw ng cashbond</p>${CBS.slice(0, 10).map(x => `<div class='li'><div><b>${E((PROFILES.find(p => p.id == x.tech_id) || {}).name || 'Technician')}</b><small>${E(x.note)} · ${dtm(x.created_at)}</small></div><div class='km'><span class='${x.amt < 0 ? 'neg' : 'pos'}'>${x.amt < 0 ? '−' : '+'}${fmt(Math.abs(x.amt))}</span></div></div>`).join('')}` : ''}</details></div></section>`;
}
function bindCashbond() {
  if (!$('cbc')) return;
  $('cbon').onclick = async () => { const v = !CBON; busy('cbon', true); const er = await saveSetting('cashbond_on', v); busy('cbon', false); if (er) return $('cbe').textContent = 'Hindi na-save: ' + er.message; CBON = v; admWl() };
  $('cbms').onclick = async () => { const v = Math.round(+$('cbmin').value); if (!(v >= 0 && v <= 100000)) return $('cbe').textContent = '₱0 hanggang ₱100,000 lang.'; const er = await saveSetting('cashbond_min', v); if (er) return $('cbe').textContent = 'Hindi na-save: ' + er.message; CBMIN = v; admWl() };
  A.querySelectorAll('[data-cb]').forEach(b => b.onclick = () => {
    const id = b.dataset.cb, box = $('cbx-' + id); box.hidden = !box.hidden; if (box.hidden) return;
    box.innerHTML = `<div class='irow'><input type='number' data-cba inputmode='numeric' min='1' max='100000' placeholder='Halaga (₱)'><input data-cbn maxlength='200' placeholder='Note (hal. Cash deposit, o Backjob CF-1234)'></div><div class='row2'><button class='btn' data-cbp>Idagdag</button><button class='btn alt' data-cbm>Ibawas</button></div><p class='err' role='alert'></p>`;
    const go = async neg => { const a = Math.round(+box.querySelector('[data-cba]').value), n = box.querySelector('[data-cbn]').value.trim(), er = box.querySelector('.err'); if (!(a > 0 && a <= 100000)) return er.textContent = 'Ilagay ang halaga.'; const { error } = await sb.rpc('admin_cashbond', { t: id, a: neg ? -a : a, why: n || (neg ? 'Bawas sa cashbond' : 'Cashbond deposit') }); if (error) return er.textContent = 'Hindi na-save: ' + error.message; await loadCB(); admWl(); const d = $('cbc').querySelector('details'); if (d) d.open = true };
    box.querySelector('[data-cbp]').onclick = () => go(false); box.querySelector('[data-cbm]').onclick = () => go(true);
  });
}
// Lahat ng top-up na may petsa at oras.
function topupLog() {
  const nm = id => (PROFILES.find(p => p.id == id) || {}).name || 'Technician', E = x => esc(String(x ?? ''));
  return `<section class='card' id='tplog'><div class='ch'><h3>Lahat ng top-up (petsa at oras)</h3><span class='mute'>${TOPS.length}</span></div><div class='tw'><table><thead><tr><th>Petsa</th><th>Oras</th><th>Technician</th><th>Halaga</th><th>Paraan</th><th>Ref</th><th>Status</th><th>Nasuri noong</th></tr></thead><tbody>${TOPS.map(x => `<tr><td>${new Date(x.created_at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}</td><td>${new Date(x.created_at).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })}</td><td>${E(nm(x.tech_id))}</td><td>${fmt(x.amt)}</td><td>${E(TMTH[x.method] || x.method)}${x.paid_with ? ' (' + E(TMTH[x.paid_with] || x.paid_with) + ')' : ''}</td><td>${E(x.ref || '—')}</td><td>${tpill(x.status)}</td><td>${x.reviewed_at ? dtm(x.reviewed_at) : '—'}</td></tr>`).join('') || `<tr><td colspan='8' class='mute'>Wala pang top-up.</td></tr>`}</tbody></table></div></section>`;
}

// ----- VRV/VRF request for quotation -----
async function loadRFQ() { const { data } = await sb.from('rfq').select('*').order('created_at', { ascending: false }).limit(300); RFQ = data || [] }
const RFS = { bago: ['Bago', 'wt'], nakita: ['Nakita na', ''], 'na-quote': ['May quotation na', 'ok'], sarado: ['Sarado', 'no'] };
const rfpill = s => { const d = RFS[s] || RFS.bago; return `<span class='pill ${d[1]}'>${d[0]}</span>` };
const rfqNew = () => RFQ.filter(x => x.status == 'bago').length;
function admVq() {
  VIEW = 'admin'; const E = x => esc(String(x ?? '')), F = [['bukas', 'Bukas'], ['bago', 'Bago'], ['na-quote', 'May quotation'], ['sarado', 'Sarado'], ['lahat', 'Lahat']];
  const L = RFQ.filter(x => VQF == 'lahat' ? 1 : VQF == 'bukas' ? x.status != 'sarado' : x.status == VQF), n = rfqNew();
  A.innerHTML = `<div class='panel au wide'><h2>VRV/VRF quotation requests ${n ? `<span class='pill wt'>${n} bago</span>` : ''}</h2><p class='mute' style='margin:0 0 8px'>Mula sa customer na nangangailangan ng VRV/VRF o commercial aircon. Tawagan o i-message sila, tapos ilagay dito ang quotation. Makikita ito ng customer at makakatanggap siya ng notification.</p>
  <div class='chips'>${F.map(([k, l]) => `<button class='chip' aria-pressed='${VQF == k}' data-vf='${k}'>${l}${k == 'bago' && n ? ` (${n})` : ''}</button>`).join('')}</div>
  ${L.length ? L.map(x => { const cu = PROFILES.find(p => p.id == x.customer_id) || {}; return `<div class='jb rfq' id='rq-${x.id}'><div class='rph'><b>#${x.id} · ${E(x.kind)} · ${E(x.cust_name || cu.name)}</b>${rfpill(x.status)}</div><small class='mute'>${dtm(x.created_at)}${x.updated_at != x.created_at ? ' · update ' + dtm(x.updated_at) : ''}</small>
   <p style='margin:6px 0;white-space:pre-wrap'>${uTxt(x.details)}</p><p class='mute' style='margin:0;font-size:14px'>📞 ${E(x.phone || cu.phone || '—')}${cu.email ? ' · ✉️ ' + E(cu.email) : ''}<br>📍 ${E(x.address || '—')}${x.lat != null ? ` · <a href='https://www.google.com/maps?q=${x.lat},${x.lng}' target='_blank' rel='noopener'>Mapa</a>` : ''}</p>
   <div class='irow' style='margin-top:8px'><label style='flex:1 1 140px'>Quotation (₱)<input type='number' min='0' data-qa='${x.id}' value='${x.quote_amt ?? ''}' placeholder='hal. 350000'></label><label style='flex:3 1 220px'>Sagot sa customer<input data-qn='${x.id}' maxlength='2000' value='${E(x.admin_note)}' placeholder='hal. Site visit sa Lunes 10 AM'></label></div>
   <p class='err' data-qe='${x.id}' role='alert'></p><div class='row2'>${x.status == 'bago' ? `<button class='btn alt' data-qs='${x.id}:nakita'>Nakita na</button>` : ''}<button class='btn' data-qs='${x.id}:na-quote'>I-send ang quotation</button><button class='btn alt' data-qs='${x.id}:sarado'>Isara</button></div></div>` }).join('') : `<p class='mute'>Walang request dito.</p>`}</div>`;
  A.querySelectorAll('[data-vf]').forEach(b => b.onclick = () => { VQF = b.dataset.vf; admVq() });
  A.querySelectorAll('[data-qs]').forEach(b => b.onclick = async () => {
    const [id, st] = b.dataset.qs.split(':'), e = A.querySelector(`[data-qe='${id}']`), qv = A.querySelector(`[data-qa='${id}']`).value, note = A.querySelector(`[data-qn='${id}']`).value.trim();
    const qa = qv === '' ? null : Math.round(+qv);
    if (st == 'na-quote' && !(qa >= 0) && !note) return e.textContent = 'Ilagay ang quotation o sagot sa customer.';
    b.disabled = true; const { data, error } = await sb.from('rfq').update({ status: st, quote_amt: qa, admin_note: note }).eq('id', +id).select().single(); b.disabled = false;
    if (error) return e.textContent = 'Hindi na-save: ' + error.message;
    const i = RFQ.findIndex(x => x.id == +id); if (i >= 0) RFQ[i] = data; tabsBar(); admVq();
  });
}
// Customer: form ng request for quotation.
async function rfqView() {
  VIEW = 'rfq'; const E = x => esc(String(x ?? '')); await loadRFQ(); if (VIEW != 'rfq') return;
  const mine = RFQ.filter(x => x.customer_id == USER.id);
  $("panel").innerHTML = `<button class="chip" id="rfbk">← Bumalik</button><h2 style="margin:10px 0 2px">VRV/VRF at commercial aircon</h2><p class="mute" style="margin:0 0 8px;font-size:14px">Para sa VRV/VRF, chiller at malalaking commercial aircon, magpapadala ang CoolFix ng quotation pagkatapos suriin ang kailangan mo. Libre ang request.</p>
  <label>Uri<select id="rfk"><option>VRV/VRF</option><option>Chiller</option><option>Iba pang commercial</option></select></label>
  <label>Ano ang kailangan mo?<textarea id="rfd" rows="4" maxlength="2000" placeholder="hal. Installation ng VRF para sa 3-palapag na opisina, 12 indoor units. O kaya: repair ng Daikin VRV, ayaw lumamig ang 2 indoor unit."></textarea></label>
  <label>Address ng site<input id="rfa" maxlength="300" value="${E(USER.addr || '')}"></label>
  <label>Cellphone<input id="rfp" inputmode="tel" maxlength="20" value="${E(USER.phone || '')}"></label>
  <p class="err" id="rfe" role="alert"></p><button class="btn" id="rfs">Ipadala sa CoolFix</button>
  ${mine.length ? `<h3 style="margin:18px 0 4px">Mga request mo</h3>${mine.map(x => `<div class="jb rpt"><div class="rph"><b>${E(x.kind)} · #${x.id}</b>${rfpill(x.status)}</div><small class="mute">${dtm(x.created_at)}</small><p style="margin:6px 0;white-space:pre-wrap">${uTxt(x.details)}</p>${x.quote_amt != null || x.admin_note ? `<div class="note"><b>Sagot ng CoolFix:</b> ${x.quote_amt != null ? 'Quotation ' + fmt(x.quote_amt) + '. ' : ''}${uTxt(x.admin_note)}</div>` : `<p class="mute" style="font-size:13px;margin:0">Tatawagan o ime-message ka ng CoolFix.</p>`}</div>`).join('')}` : ''}`;
  $("rfbk").onclick = () => home();
  $("rfs").onclick = async () => {
    const d = $("rfd").value.trim(), a = $("rfa").value.trim(), ph = normPhone($("rfp").value), e = $("rfe");
    if (d.length < 10) return e.textContent = 'Ilarawan ang kailangan mo (kahit isang pangungusap).';
    if (a.length < 5) return e.textContent = 'Ilagay ang address ng site.';
    if (ph.length != 11) return e.textContent = 'Ilagay ang tamang cellphone number.';
    busy('rfs', true); const { error } = await sb.from('rfq').insert({ customer_id: USER.id, kind: $("rfk").value, details: d, address: a, phone: ph, ...(CK ? { lat: C.lat, lng: C.lng } : {}) }).select().single(); busy('rfs', false);
    if (error) return e.textContent = 'Hindi naipadala: ' + error.message;
    await rfqView(); $("panel").insertAdjacentHTML('afterbegin', `<p class="note wty" role="status">Naipadala na sa CoolFix ang request mo. Tatawagan o ime-message ka namin para sa quotation.</p>`);
  };
}

// ----- Booking monitor: ongoing, natapos at kinansela -----
function admBk() {
  VIEW = 'admin'; const DAY = 864e5, t0 = new Date(); t0.setHours(0, 0, 0, 0); const st = BKP ? t0.getTime() - (BKP - 1) * DAY : 0, E = x => esc(String(x ?? ''));
  const P = id => PROFILES.find(p => p.id == id) || {}, ON = TX.filter(x => ACTIVE.includes(x.st)).sort((a, b) => b.ts - a.ts);
  const inP = TX.filter(x => tms(x.updated_at || x.created_at) >= st), DN = inP.filter(x => x.st == 'Natapos').sort((a, b) => tms(b.done_at || b.updated_at) - tms(a.done_at || a.updated_at)), CN = inP.filter(x => ['Kinansela', 'Tinanggihan'].includes(x.st)).sort((a, b) => tms(b.updated_at) - tms(a.updated_at));
  const who = (id, n) => `${E(n || P(id).name || '—')}${P(id).phone ? `<small class='mute' style='display:block'>${E(P(id).phone)}</small>` : ''}`;
  const row = x => `<tr><td>${E(x.code)}</td><td>${who(x.customer_id, x.cust)}</td><td>${who(x.tech_id, x.tech)}</td><td>${E(x.svc)}</td><td>${E(x.sched_at ? dabs(x.sched_at) + ' · ' + tlabel(x.sched_at) : x.sched || '—')}</td><td><span class='pill ${x.st == 'Natapos' ? 'ok' : ['Kinansela', 'Tinanggihan'].includes(x.st) ? 'no' : 'wt'}'>${E(x.st)}</span></td><td>${dtm(x.updated_at || x.created_at)}</td><td>${fmt(gross(x))}</td></tr>`;
  const tbl = (L, em) => `<div class='tw'><table><thead><tr><th>ID</th><th>Customer</th><th>Technician</th><th>Serbisyo</th><th>Schedule</th><th>Status</th><th>Huling update</th><th>Bayad</th></tr></thead><tbody>${L.map(row).join('') || `<tr><td colspan='8' class='mute'>${em}</td></tr>`}</tbody></table></div>`;
  const busyT = [...new Set(ON.map(x => x.tech_id))].filter(Boolean), busyC = [...new Set(ON.map(x => x.customer_id))];
  A.innerHTML = `<div class='panel au wide'><h2>Status ng mga booking</h2><p class='mute' style='margin:0 0 8px'>Sino ang technician at customer na may ongoing na booking, at alin ang natapos o na-cancel.</p>
  <div class='kpis'><div class='kpi'><small>Ongoing ngayon</small><b>${ON.length}</b><span>${busyT.length} technician · ${busyC.length} customer</span></div><div class='kpi'><small>Natapos</small><b>${DN.length}</b><span>${BKP ? (BKP == 1 ? 'ngayong araw' : `huling ${BKP} araw`) : 'lahat'}</span></div><div class='kpi'><small>Kinansela / tinanggihan</small><b>${CN.length}</b><span>${BKP ? (BKP == 1 ? 'ngayong araw' : `huling ${BKP} araw`) : 'lahat'}</span></div></div>
  <section class='card'><div class='ch'><h3>🟡 Ongoing (${ON.length})</h3><span class='mute'>Bago, Tinanggap, Papunta na, Dumating na</span></div>${tbl(ON, 'Walang ongoing na booking ngayon.')}</section>
  <div class='chips' role='group' aria-label='Period'>${[[1, 'Ngayon'], [7, '7 araw'], [30, '30 araw'], [0, 'Lahat']].map(([n, l]) => `<button class='chip' aria-pressed='${BKP == n}' data-bp='${n}'>${l}</button>`).join('')}</div>
  <section class='card'><div class='ch'><h3>✅ Natapos (${DN.length})</h3></div>${tbl(DN, 'Walang natapos sa period na ito.')}</section>
  <section class='card'><div class='ch'><h3>❌ Kinansela o tinanggihan (${CN.length})</h3></div>${tbl(CN, 'Walang na-cancel sa period na ito.')}</section></div>`;
  A.querySelectorAll('[data-bp]').forEach(b => b.onclick = () => { BKP = +b.dataset.bp; admBk() });
}

// ----- Refresh at Excel -----
async function admReload() {
  await Promise.all([loadTX(), loadProfiles(), loadTechs(), loadTopups(), loadReports(), loadSR(), loadCerts(), loadRFQ(), loadCB(), loadARemit(), loadSettings()]);
  ARFAT = Date.now();
}
function admBar() {
  if (!A.firstElementChild || $('admbar')) return;
  A.firstElementChild.insertAdjacentHTML('afterbegin', `<div class='admbar' id='admbar'><button class='chip' id='arf' type='button'>⟳ I-refresh</button><button class='chip' id='axl' type='button'>⬇ Download Excel (lahat ng report)</button><button class='chip' id='amf' type='button'>🔒 Two-step login</button><small class='mute' id='arft'>${ARFAT ? 'Na-refresh ' + new Date(ARFAT).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', second: '2-digit' }) : ''}</small></div>`);
  $('arf').onclick = async () => { const b = $('arf'); b.disabled = true; b.textContent = 'Nire-refresh…'; await admReload(); tabsBar(); adminView() };
  $('amf').onclick = mfaView;
  $('axl').onclick = async () => { const b = $('axl'); b.disabled = true; b.textContent = 'Ginagawa ang Excel…'; try { await admExcel() } catch (e) { alertNote2('Hindi nagawa ang Excel: ' + esc(e.message || e)) } b.disabled = false; b.textContent = '⬇ Download Excel (lahat ng report)' };
}
// Auto-refresh kada 60 segundo habang bukas ang admin (hindi habang may tina-type).
function admAuto() {
  clearInterval(ARFT); ARFT = setInterval(async () => {
    if (!USER || USER.role != 'admin' || document.hidden) return;
    await admReload(); tabsBar();
    const f = document.activeElement, typing = f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName);
    if (VIEW == 'admin' && !typing && ['ov', 'bk', 'tx', 'tt', 'cu', 'vq'].includes(TAB)) adminView(); else if ($('arft')) $('arft').textContent = 'Na-refresh ' + new Date(ARFAT).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  }, 60000);
}
async function fetchAll(t, ord = 'created_at') {
  let out = []; for (let i = 0; i < 100; i++) { let q = sb.from(t).select('*').order(ord, { ascending: true }); if (q.range) q = q.range(i * 1000, i * 1000 + 999); const { data, error } = await q; if (error) throw error; out = out.concat(data || []); if (!q.range || !data || data.length < 1000) break } return out;
}
async function admExcel() {
  const [B, TP, RQ] = await Promise.all([fetchAll('bookings').then(x => x.map(normTx)), fetchAll('topups'), fetchAll('rfq').catch(() => RFQ)]);
  const P = id => PROFILES.find(p => p.id == id) || {}, d = t => t ? new Date(t) : '', bal = id => (WALS.find(w => w.tech_id == id) || {}).balance || 0;
  const days = {}; B.forEach(x => { const k = new Date(x.ts).toLocaleDateString('en-CA'), o = days[k] = days[k] || [k, 0, 0, 0, 0, 0, 0]; o[1]++; if (x.st == 'Natapos') { o[2]++; o[4] += gross(x); o[5] += comm(x) + (x.booking_fee || 0); o[6] += gross(x) - comm(x) } else if (['Kinansela', 'Tinanggihan'].includes(x.st)) o[3]++ });
  const TS = PROFILES.filter(u => u.role == 'technician'), CS = PROFILES.filter(u => u.role == 'customer');
  const S = [
    ['Buod kada araw', ['Petsa', 'Booking', 'Natapos', 'Kinansela/Tinanggihan', 'Kabuuang bayad (₱)', 'Kita ng CoolFix (₱)', 'Kita ng technician (₱)'], Object.values(days).sort((a, b) => a[0] < b[0] ? 1 : -1)],
    ['Bookings', ['ID', 'Ginawa', 'Schedule', 'Natapos noong', 'Status', 'Customer', 'Cellphone ng customer', 'Technician', 'Serbisyo', 'Address', 'Presyo (rehiyon)', 'Bayad sa serbisyo (₱)', 'Booking fee (₱)', 'Discount (₱)', 'Commission % ', 'Fee ng CoolFix (₱)', 'Tax, Service Receipt (₱)', 'Cancellation fee (₱)', 'Rating'],
      B.map(x => [x.code, d(x.created_at), x.sched_at ? d(x.sched_at) : (x.sched || ''), d(x.done_at), x.st, x.cust, P(x.customer_id).phone || '', x.tech, x.svc, x.address, RGN[x.region] || 'Metro Manila', gross(x), x.booking_fee || 0, x.discount || 0, x.rate ?? '', x.st == 'Natapos' ? comm(x) : '', x.tax_amt || '', x.cancel_fee || x.cancel_due || '', x.rating ?? ''])],
    ['Technicians', ['Pangalan', 'Cellphone', 'Email', 'Address', 'Account', 'Dahilan', 'Dokumento', 'Online', 'Natapos', 'Kinansela', 'Kabuuang bayad (₱)', 'Fee ng CoolFix (₱)', 'Wallet (₱)', 'Cashbond (₱)', 'Nag-sign up'],
      TS.map(u => { const J = B.filter(x => x.tech_id == u.id), D = J.filter(x => x.st == 'Natapos'); return [u.name, u.phone || '', u.email || '', u.addr || '', (AST[u.acct_status || 'active'] || AST.active)[0], u.acct_note || '', u.doc_status || '', u.online ? 'Oo' : 'Hindi', D.length, J.filter(x => ['Kinansela', 'Tinanggihan'].includes(x.st)).length, D.reduce((n, x) => n + gross(x), 0), D.reduce((n, x) => n + comm(x), 0), bal(u.id), cbBal(u.id), d(u.created_at)] })],
    ['Customers', ['Pangalan', 'Cellphone', 'Email', 'Address', 'Booking', 'Natapos', 'Kabuuang ginastos (₱)', 'Nag-sign up'],
      CS.map(u => { const J = B.filter(x => x.customer_id == u.id), D = J.filter(x => x.st == 'Natapos'); return [u.name, u.phone || '', u.email || '', u.addr || '', J.length, D.length, D.reduce((n, x) => n + gross(x), 0), d(u.created_at)] })],
    ['Top-ups', ['Petsa at oras', 'Technician', 'Halaga (₱)', 'Paraan', 'Ref', 'Status', 'Note', 'Nasuri noong'], TP.map(x => [d(x.created_at), P(x.tech_id).name || '', x.amt, TMTH[x.method] || x.method, x.ref || '', x.status, x.note || '', d(x.reviewed_at)])],
    ['VRV-VRF requests', ['#', 'Petsa', 'Customer', 'Cellphone', 'Uri', 'Detalye', 'Address', 'Status', 'Quotation (₱)', 'Sagot'], RQ.map(x => [x.id, d(x.created_at), x.cust_name, x.phone, x.kind, x.details, x.address, (RFS[x.status] || RFS.bago)[0], x.quote_amt ?? '', x.admin_note])],
    ['Reports', ['Code', 'Petsa', 'Uri', 'Kategorya', 'Nag-report', 'Status', 'Detalye', 'Sagot ng admin'], REPS.map(x => [x.code, d(x.created_at), x.kind == 'incident' ? 'Incident' : 'Report', x.cat || '', P(x.reporter_id).name || '', RPS[x.status] || x.status, x.body || '', x.admin_note || ''])],
    ['Cashbond', ['Petsa', 'Technician', 'Halaga (₱)', 'Note'], CBS.map(x => [d(x.created_at), P(x.tech_id).name || '', x.amt, x.note])]
  ];
  const blob = xlsx(S.map(([n, h, R]) => [window.T.exact(n), h.map(window.T.exact), R.map(x => x.map(window.T.exact))])), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `CoolFix-reports-${new Date().toLocaleDateString('en-CA')}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return S;
}
// Maliit na .xlsx writer (walang library): inline strings, petsa bilang Excel date, bold na header.
function xlsx(sheets) {
  const X = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const col = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26) } return s };
  const cell = (v, r, c, h) => { const ref = col(c) + r; if (v instanceof Date) return isNaN(v) ? `<c r="${ref}"/>` : `<c r="${ref}" s="2"><v>${(v.getTime() - v.getTimezoneOffset() * 6e4) / 864e5 + 25569}</v></c>`; if (typeof v == 'number' && isFinite(v)) return `<c r="${ref}"${h ? ' s="1"' : ''}><v>${v}</v></c>`; if (v === '' || v == null) return ''; return `<c r="${ref}" t="inlineStr"${h ? ' s="1"' : ''}><is><t xml:space="preserve">${X(v)}</t></is></c>` };
  const files = { '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${X(s[0].slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd h:mm AM/PM"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` };
  sheets.forEach(([, h, rows], i) => {
    const w = h.map((x, c) => Math.min(60, Math.max(String(x).length, ...rows.slice(0, 300).map(r => r[c] instanceof Date ? 18 : String(r[c] ?? '').length)) + 2));
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${w.map((x, c) => `<col min="${c + 1}" max="${c + 1}" width="${x}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${h.map((v, c) => cell(v, 1, c, 1)).join('')}</row>${rows.map((r, ri) => `<row r="${ri + 2}">${r.map((v, c) => cell(v, ri + 2, c)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  });
  return new Blob([zipStore(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
// ZIP na walang compression (store), sapat para sa .xlsx.
function zipStore(files) {
  const enc = new TextEncoder(), T = zipStore.T || (zipStore.T = [...Array(256)].map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 }));
  const crc = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0 };
  const parts = [], cen = []; let off = 0;
  const hdr = (n, f) => { const b = new DataView(new ArrayBuffer(n)); f(b); return new Uint8Array(b.buffer) };
  for (const [name, txt] of Object.entries(files)) {
    const nm = enc.encode(name), data = enc.encode(txt), c = crc(data);
    const lh = hdr(30, v => { v.setUint32(0, 0x04034b50, 1); v.setUint16(4, 20, 1); v.setUint16(6, 0x0800, 1); v.setUint16(8, 0, 1); v.setUint32(14, c, 1); v.setUint32(18, data.length, 1); v.setUint32(22, data.length, 1); v.setUint16(26, nm.length, 1) });
    parts.push(lh, nm, data);
    cen.push(hdr(46, v => { v.setUint32(0, 0x02014b50, 1); v.setUint16(4, 20, 1); v.setUint16(6, 20, 1); v.setUint16(8, 0x0800, 1); v.setUint32(16, c, 1); v.setUint32(20, data.length, 1); v.setUint32(24, data.length, 1); v.setUint16(28, nm.length, 1); v.setUint32(42, off, 1) }), nm);
    off += 30 + nm.length + data.length;
  }
  const cs = cen.reduce((n, x) => n + x.length, 0), n = Object.keys(files).length;
  parts.push(...cen, hdr(22, v => { v.setUint32(0, 0x06054b50, 1); v.setUint16(8, n, 1); v.setUint16(10, n, 1); v.setUint32(12, cs, 1); v.setUint32(16, off, 1) }));
  return new Blob(parts);
}

let CO_OPEN = false; // #1: gawing true kapag bukas na ang sign-up ng Company / Business owner
const idOk = f => !f || (/^(image\/(jpeg|png)|application\/pdf)$/.test(f.type) && f.size <= 5242880);
// #20: required ang mobile number (sinusuri sa doSignup). Opsyonal ang Valid ID.
function custSignupErr() {
  const f = $("f_cid")?.files?.[0];
  if (!idOk(f)) return "Valid ID: JPG, PNG o PDF lang, hanggang 5 MB.";
  return "";
}
// Valid ID ng customer (opsyonal): nasa tech-docs/<id>/, at sa profiles.docs.cid. Admin lang ang nakakakita.
async function uploadCustId(f) {
  let blob = f, type = f.type, ext = type == 'application/pdf' ? 'pdf' : type == 'image/png' ? 'png' : 'jpg';
  if (/^image\//.test(type)) { try { blob = await shrink(f, 1600, false); type = 'image/jpeg'; ext = 'jpg' } catch (e) { blob = f } }
  const path = `${USER.id}/cid-${Date.now()}.${ext}`;
  const { error } = await sb.storage.from('tech-docs').upload(path, blob, { upsert: true, contentType: type });
  if (error) return 'Hindi na-upload ang ID: ' + error.message;
  const docs = { ...(USER.docs || {}), cid: { path, name: f.name || 'id', type, at: new Date().toISOString() } };
  const r = await sb.from('profiles').update({ docs }).eq('id', USER.id).select('id').single();
  if (r.error) return 'Hindi na-save ang ID: ' + r.error.message;
  USER.docs = docs; return '';
}
// #7: Nakalimutan ang email. Hinahanap gamit ang mobile number; bahagi lang ng email ang ipinapakita.
function forgotEmailView() {
  VIEW = "auth"; A.hidden = false; $("app").hidden = true;
  A.innerHTML = `<div class="panel au"><h2>Nakalimutan ang email?</h2><p class="mute">Ilagay ang mobile number na ginamit mo sa CoolFix account. Ipapakita namin ang bahagi ng email mo para maalala mo ito.</p>
  <label>Mobile number<input id="fe_p" type="tel" inputmode="numeric" placeholder="09171234567" maxlength="16" autocomplete="tel"></label>
  <p class="err" id="er" role="alert"></p><div id="fe_r" role="status"></div>
  <button class="btn" id="fe_go">Hanapin ang email ko</button><button class="btn alt" id="fe_pw">Nakalimutan din ang password</button><button class="btn alt" id="fe_bk">Bumalik sa log in</button>
  <p class="mute" style="font-size:13px">Hindi pa rin maalala o napalitan na ang number mo? Makipag-ugnayan sa CoolFix support (nasa <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a> ang contact) o mag-message sa Facebook page ng CoolFix.</p></div>`;
  $("fe_bk").onclick = $("fe_pw").onclick = () => { mode = "login"; err = ""; authView("Ilagay ang buong email mo, tapos pindutin ang <b>Nakalimutan ang password?</b> para makatanggap ng link sa pagpapalit ng password.") };
  $("fe_p").onkeydown = e => { if (e.key == "Enter") $("fe_go").click() };
  $("fe_go").onclick = async () => {
    const ph = normPhone($("fe_p").value); if (!/^09\d{9}$/.test(ph)) { $("er").textContent = "Mali ang mobile number. Hal. 09171234567."; return }
    $("er").textContent = ""; busy("fe_go", true); const { data, error } = await sb.rpc("find_login_email", { p: ph }); busy("fe_go", false);
    if (error) { $("er").textContent = error.message; return }
    const L = (data || []).map(x => typeof x == 'object' && x ? x.find_login_email : x).filter(Boolean);
    $("fe_r").innerHTML = L.length ? `<div class="note wty"><b>Nakita ang account mo:</b>${L.map(x => `<div class="fem">${esc(x)}</div>`).join('')}<span style="font-size:13px">Ito ang email na gamitin sa pag-log in. Kung hindi mo rin maalala ang password, pindutin ang "Nakalimutan din ang password".</span></div>` : `<p class="note">Walang account na may ganitong mobile number. Subukan ang ibang number na ginamit mo.</p>`;
  };
}
// #7: Account ng customer: Valid ID, palit ng number/password/email at pagbura ng account.
function custAcctBox() {
  const id = USER.docs && USER.docs.cid;
  return `<section class="cacct" id="cacct"><h3>Valid ID</h3>
  <label class="fl">Valid ID (hindi kailangan)<small class="${id ? 'okt' : 'mute'}">${id ? '✓ Naka-upload na. Pumili lang ng bago kung papalitan.' : 'JPG, PNG o PDF, hanggang 5 MB. Admin lang ng CoolFix ang makakakita nito.'}</small><input type="file" id="ccid" accept="image/jpeg,image/png,application/pdf"></label>
  <p class="err" id="cae" role="alert"></p><p class="note" id="cam" role="status" hidden></p></section>
  ${acctBox()}
  <details class="acct jb" id="cdel"><summary>Burahin ang account ko</summary><p class="mute" style="font-size:14px;margin:6px 0">Mabubura ang pangalan, cellphone, address, ID at login mo, at hindi na ito maibabalik. Maiiwan lang ang record ng mga dating booking at bayad, para sa technician at ayon sa batas. Kailangang walang aktibong booking.</p><label>I-type ang <b>BURAHIN</b> para kumpirmahin<input id="cdx" autocomplete="off" autocapitalize="characters"></label><p class="err" id="cde" role="alert"></p><button class="btn danger" id="cdb" type="button">Burahin ang account ko</button></details>`;
}
function bindCustAcct(re) {
  if (!$('cacct')) return; bindAcct();
  const say = (e, ok) => { $('cae').textContent = e || ''; const m = $('cam'); m.hidden = !ok; m.innerHTML = ok || '' };
  $('ccid').onchange = async () => { const f = $('ccid').files[0]; if (!f) return; say(); if (!idOk(f)) return say('JPG, PNG o PDF lang, hanggang 5 MB.'); const e = await uploadCustId(f); if (e) return say(e); re() };
  $('cdb').onclick = async () => {
    if ($('cdx').value.trim().toUpperCase() != 'BURAHIN') { $('cde').textContent = 'I-type ang BURAHIN para kumpirmahin.'; return }
    busy('cdb', true); $('cdb').textContent = 'Binubura…';
    const { error } = await sb.rpc('delete_my_account');
    if (error) { busy('cdb', false); $('cdb').textContent = 'Burahin ang account ko'; $('cde').textContent = 'Hindi nabura: ' + error.message; return }
    await sb.auth.signOut().catch(() => { }); USER = null; mode = 'login'; err = '';
    authView('Nabura na ang account mo. Salamat sa paggamit ng CoolFix.');
  };
}
// #5: Paalala sa ladder (hagdan) kapag mataas ang aircon.
const ladOC = () => OC.find(o => /ladder|hagdan/i.test(o.n) && o.k == 'fixed');
function ladNote() {
  const l = ladOC();
  return `<p class="note park ladn"><b>🪜 Walang hagdan (ladder) sa bahay?</b><br>Kung mataas ang puwesto ng aircon at walang hagdan, ${l && !l.a ? `i-check ang <b>${esc(l.n)}</b> (+${fmt(l.p)}) sa itaas para magdala ang technician,` : 'i-add ang ladder sa serbisyo,'} o sabihan ang technician sa chat bago siya pumunta.</p>`;
}
// #15: Cancellation fee kapag tinanggap na ng technician ang booking.
const cxFeeOf = b => b.warranty_of ? 0 : ['Tinanggap', 'Papunta na'].includes(b.st) ? CXFEE : 0;
const cxDue = () => USER ? TX.filter(x => x.customer_id == USER.id && x.st == 'Kinansela' && x.cancel_fee > 0 && !x.cancel_paid_by).reduce((n, x) => n + x.cancel_fee, 0) : 0;
function cxBox(b) {
  if (!["Bago", "Tinanggap", "Papunta na"].includes(b.st)) return b.st == 'Kinansela' && b.cancel_fee ? `<p class="note">Cancellation fee: <b>${fmt(b.cancel_fee)}</b>. ${b.cancel_paid_by ? 'Kasama na ito sa bayad ng susunod mong booking.' : 'Idadagdag ito sa bayad ng susunod mong booking.'}</p>` : '';
  const f = cxFeeOf(b);
  return `<button class="btn alt cxb" id="cx">Kanselahin ang booking <small>${f ? `Cancellation fee: ${fmt(f)}` : 'Libre pa ang pag-cancel'}</small></button><div id="cxc" hidden class="note cxc"><b>Sigurado ka bang kakanselahin ang booking?</b><br>${f ? `Tinanggap na ito ng technician, kaya may <b>cancellation fee na ${fmt(f)}</b>. Idadagdag ito sa bayad ng susunod mong booking at mapupunta sa technician.` : 'Wala pang tumatanggap na technician, kaya walang bayad ang pag-cancel.'}<div class="row2" style="margin-top:8px"><button class="btn danger" id="cxy">Oo, kanselahin${f ? ` (${fmt(f)})` : ''}</button><button class="btn alt" id="cxn">Huwag</button></div></div>`;
}
function bindCx(b) {
  if (!$("cx")) return;
  $("cx").onclick = () => { $("cxc").hidden = false; $("cx").hidden = true };
  $("cxn").onclick = () => { $("cxc").hidden = true; $("cx").hidden = false };
  $("cxy").onclick = async () => { busy("cxy", true); const r = await setStatus(b.id, 'Kinansela'); busy("cxy", false); if (r) $("te").textContent = r };
}
// #19: Palitan ang petsa at oras ng booking (habang Bago o Tinanggap).
let RSOK = null;
function reschedBox(b) {
  if (!['Bago', 'Tinanggap'].includes(b.st) || b.warranty_of) return '';
  return `${RSOK == b.id ? `<p class="note wty" role="status">Napalitan na ang schedule: <b>${esc(bWhen(b))}</b>. Sinabihan na ang technician.</p>` : ''}<button class="btn alt" id="rsd" type="button">📅 Palitan ang petsa at oras</button><div id="rsx" hidden class="rsx"></div>`;
}
function bindResched(b) {
  if (!$("rsd")) return;
  const own = b.sched_at ? new Date(b.sched_at).getTime() : 0;
  let BUSY = [], SK = dkey(b.sched_at ? new Date(b.sched_at) : new Date()), ST = null;
  const dayOff = d => !slotsOf(dkey(d)).some(m => slotOk(m, BUSY));
  const draw = () => {
    const x = $("rsx"); if (!x) return; const sl = slotsOf(SK);
    x.innerHTML = `<p class="gh" style="margin-top:0">Pumili ng bagong petsa at oras</p>${calGrid(SK, d => ({ off: dayOff(d) }))}<p class="mute" style="margin:8px 0 4px;font-size:14px">${dlabel(kdate(SK))}</p><div class="slots">${sl.map(m => `<button type="button" class="chip" data-rt="${m}" aria-pressed="${ST == m}" ${slotOk(m, BUSY) ? '' : 'disabled'}>${tlabel(m)}</button>`).join('')}</div>${sl.some(m => slotOk(m, BUSY)) ? '' : `<p class="mute" style="font-size:13px;margin:4px 0 0">Walang bakanteng oras sa araw na ito. Pumili ng ibang petsa.</p>`}<p class="err" id="rse" role="alert"></p><div class="row2"><button class="btn" id="rss" type="button" ${ST ? '' : 'disabled'}>${ST ? 'I-save: ' + esc(schedLabel(ST)) : 'Pumili ng oras'}</button><button class="btn alt" id="rsc" type="button">Isara</button></div><p class="mute" style="font-size:13px;margin:6px 0 0">Sasabihan namin ${b.st == 'Bago' ? 'ang technician' : 'si ' + esc(first(b.tech_name))} tungkol sa bagong schedule.</p>`;
    x.querySelectorAll("[data-day]").forEach(d => d.onclick = () => { SK = d.dataset.day; ST = slotsOf(SK).find(m => slotOk(m, BUSY)) || null; draw() });
    x.querySelectorAll("[data-rt]").forEach(d => d.onclick = () => { ST = +d.dataset.rt; draw() });
    $("rsc").onclick = () => { x.hidden = true; $("rsd").hidden = false };
    $("rss").onclick = async () => {
      if (!ST) return; busy("rss", true);
      const { data, error } = await sb.rpc("resched_booking", { bid: b.id, at: new Date(ST).toISOString() });
      if (error) { busy("rss", false); $("rse").textContent = "Hindi napalitan: " + error.message; return }
      const row = Array.isArray(data) ? data[0] : data; RSOK = b.id; TRACK = upsertTx(row && row.id ? row : { ...b, sched_at: new Date(ST).toISOString(), status: b.st }); trackView();
    };
  };
  $("rsd").onclick = () => { $("rsd").hidden = true; $("rsx").hidden = false; draw(); if (sb.rpc) sb.rpc("tech_busy", { t: b.tech_id }).then(({ data }) => { BUSY = (data || []).map(x => new Date(typeof x == 'object' && x ? x.tech_busy : x).getTime()).filter(x => x && x != own); if (ST && !slotOk(ST, BUSY)) ST = null; draw() }) };
}
// #26 Service Receipt: tinanggal ang checkbox (068). May resibo (PDF) ang bawat natapos na booking.
// #9: Top-up gamit ang QR code ng CoolFix (GCash, Maya, GoTyme Bank, BDO). Default: img/pay/; papalitan kapag nag-upload ang admin.
const PAYM = ['gcash', 'maya', 'gotyme', 'bdo'], PAYN = { gcash: 'GCash', maya: 'Maya', gotyme: 'GoTyme Bank', bdo: 'BDO' };
const QRDEF = { gcash: 'img/pay/gcash.jpg', maya: 'img/pay/maya.jpg', gotyme: 'img/pay/gotyme.jpg', bdo: 'img/pay/bdo.jpg' };
const qrOf = m => TOPUP[m] && TOPUP[m].qr || QRDEF[m] || '';
function qrBox() {
  const M = PAYM;
  return `<div class="qrw"><p class="gh" style="margin-top:0">I-scan ang QR code ng CoolFix</p><div class="qrg">${M.map(m => { const q = qrOf(m), t = TOPUP[m] || {}; return `<figure class="qrc">${q ? `<a href="${esc(q)}" target="_blank" rel="noopener" title="Buksan nang malaki"><img src="${esc(q)}" alt="QR code ng ${PAYN[m]} ng CoolFix" loading="lazy"></a>` : `<div class="qrph" role="img" aria-label="Wala pang QR code ng ${PAYN[m]}"><span>QR</span><small>Ilalagay pa ng CoolFix</small></div>`}<figcaption><b>${PAYN[m]}</b>${t.number ? `<small>${esc(t.number)}</small>` : ''}${t.name ? `<small>${esc(t.name)}</small>` : ''}${q ? `<a class="chip" href="${esc(q)}" download="CoolFix-${m}-QR.jpg" target="_blank" rel="noopener">I-save ang QR</a>` : ''}</figcaption></figure>` }).join('')}</div><p class="mute" style="font-size:13px;margin:6px 0 0">Buksan ang GCash, Maya, GoTyme o BDO app (o kahit anong bank app na may InstaPay), piliin ang <b>Scan QR</b> (o i-upload ang na-save na QR), at ipadala ang halaga. Pagkatapos, ilagay sa ibaba ang reference number at screenshot ng resibo.</p></div>`;
}
// Admin: QR code at account ng GCash at BDO, at cancellation fee.
function qrAdmCard() {
  const E = x => esc(String(x ?? ''));
  return `<section class='card' id='qradm'><div class='ch'><h3>QR code ng top-up (GCash, Maya, GoTyme, BDO)</h3></div><p class='mute' style='margin:0 0 8px;font-size:13px'>Ito ang makikita at isa-scan ng technician kapag mag-top up.</p>
  <div class='qrg'>${PAYM.map(m => `<figure class='qrc'>${qrOf(m) ? `<img src='${E(qrOf(m))}' alt='QR ng ${PAYN[m]}'>` : `<div class='qrph'><span>QR</span><small>Wala pa</small></div>`}<figcaption><b>${PAYN[m]}</b><label class='chip'>Palitan ang QR<input type='file' data-qru='${m}' accept='image/png,image/jpeg' hidden></label>${TOPUP[m] && TOPUP[m].qr ? `<button class='chip del' data-qrx='${m}' type='button'>Ibalik ang dati</button>` : ''}</figcaption></figure>`).join('')}</div>
  ${['gotyme', 'bdo'].map(m => `<div class='row2'><label style='flex:1'>${PAYN[m]} account number (opsyonal)<input id='n_${m}' inputmode='numeric' value='${E(TOPUP[m] && TOPUP[m].number)}' placeholder='hal. 001234567890'></label><label style='flex:1'>Account name<input id='a_${m}' value='${E(TOPUP[m] && TOPUP[m].name)}' placeholder='hal. CoolFix'></label></div>`).join('')}
  <p class='gh'>Bayad ng customer</p>
  <label class='prow'><span>Cancellation fee kapag tinanggap na ng technician (₱)</span><span><input type='number' id='cxf' min='0' max='5000' step='1' value='${CXFEE}'></span></label>
  <p class='mute' id='qre' role='status'></p><button class='btn' id='qrs' type='button'>I-save</button></section>`;
}
function bindQrAdm(re) {
  const box = $('qradm'); if (!box) return; const e = $('qre'), say = (t, bad) => { e.className = bad ? 'err' : 'mute'; e.textContent = t };
  const put = async ti => { const er = await saveSetting('topup_info', ti); if (er) { say('Hindi na-save: ' + (er.message || er), true); return false } TOPUP = ti; return true };
  box.querySelectorAll('[data-qru]').forEach(i => i.onchange = async () => {
    const f = i.files[0], m = i.dataset.qru; if (!f) return;
    if (!/^image\/(png|jpeg)$/.test(f.type) || f.size > 3145728) return say('PNG o JPG lang, hanggang 3 MB.', true);
    say('Ina-upload…'); const path = `${USER.id}/qr-${m}-${Date.now()}.${f.type == 'image/png' ? 'png' : 'jpg'}`;
    const up = await sb.storage.from(AVB).upload(path, f, { upsert: true, contentType: f.type, cacheControl: '31536000' });
    if (up.error) return say('Hindi na-upload: ' + up.error.message, true);
    if (await put({ ...TOPUP, [m]: { ...(TOPUP[m] || {}), qr: purl(path) } })) re();
  });
  box.querySelectorAll('[data-qrx]').forEach(b => b.onclick = async () => { const m = b.dataset.qrx, o = { ...(TOPUP[m] || {}) }; delete o.qr; if (await put({ ...TOPUP, [m]: o })) re() });
  $('qrs').onclick = async () => {
    const cf = Math.round(Number($('cxf').value)), num = m => $('n_' + m).value.replace(/[\s-]/g, '');
    if (!(cf >= 0 && cf <= 5000)) return say('Ayusin ang mga numero.', true);
    for (const m of ['gotyme', 'bdo']) if (num(m) && !/^\d{10,16}$/.test(num(m))) return say(`Mali ang ${PAYN[m]} account number (10 hanggang 16 na numero).`, true);
    const er = await saveSetting('cancel_fee', cf);
    if (er) return say('Hindi na-save: ' + (er.message || er), true);
    CXFEE = cf; if (!await put({ ...TOPUP, gotyme: { ...(TOPUP.gotyme || {}), number: num('gotyme'), name: $('a_gotyme').value.trim() }, bdo: { ...(TOPUP.bdo || {}), number: num('bdo'), name: $('a_bdo').value.trim() } })) return;
    say('Na-save na.');
  };
}

// ---------- Notes na may paalala (116_notes.sql): technician at company ----------
// Naglalagay ng note para sa naka-schedule na gawa (petsa at oras). Dalawang paalala: 1 araw bago at 3 oras bago.
// Kahit sarado ang app, ang server (cron) ang nagpapadala ng push. Habang bukas ang app, lumalabas din sa bell at pop-up.
var NOTES = [], NTE = null, NTT = null, NTSEEN = {};
const ntOn = () => !!(USER && (USER.role == 'technician' || USER.role == 'company'));
const NT_D = 864e5, NT_3H = 3 * 3600e3;
const ntMNL = { timeZone: 'Asia/Manila' };
const ntWhen = x => new Date(x).toLocaleString('en-PH', { ...ntMNL, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const ntDay = x => new Date(tms(x) + 8 * 3600e3).toISOString().slice(0, 10);   // YYYY-MM-DD sa oras ng Pilipinas
const ntHM = x => new Date(tms(x) + 8 * 3600e3).toISOString().slice(11, 16);
const ntLeft = x => { const m = Math.round((tms(x) - Date.now()) / 6e4); if (m < 0) return 'nakalipas na'; if (m < 60) return `${m} minuto na lang`; if (m < 1440) return `${Math.floor(m / 60)} oras${m % 60 ? ' ' + (m % 60) + ' min' : ''} na lang`; const d = Math.round(m / 1440); return d == 1 ? 'bukas' : `${d} araw pa` };
async function loadNotes() { if (!ntOn()) { NOTES = []; return } const { data, error } = await sb.from('notes').select('*').eq('user_id', USER.id).order('due_at', { ascending: true }).limit(500); if (error) console.error('notes', error); else NOTES = data || []; ntTimer() }
// Mga paalalang dapat nang lumabas (pareho ang patakaran sa server: 1 araw kung nailagay nang mas maaga sa 20 oras; 3 oras kung mas maaga sa 2 oras).
function ntNotifs() {
  if (!ntOn()) return []; const now = Date.now(), L = [];
  NOTES.filter(n => !n.done && tms(n.due_at) > now - NT_3H).forEach(n => {
    const due = tms(n.due_at), set = tms(n.set_at || n.created_at), s = ntWhen(n.due_at) + (n.body ? ' · ' + n.body.slice(0, 80) : '');
    if (now >= due - NT_D && set <= due - 20 * 3600e3 && now < due - NT_3H) L.push({ nt: n.id, ts: due - NT_D, k: 'Tinanggap', t: 'Paalala: bukas na · ' + n.title, s, key: 'nt1-' + n.id + '-' + due });
    if (now >= due - NT_3H && set <= due - 2 * 3600e3) L.push({ nt: n.id, ts: due - NT_3H, k: 'Tinanggap', t: 'Paalala: 3 oras na lang · ' + n.title, s, key: 'nt2-' + n.id + '-' + due });
  });
  return L;
}
// Bawat 30 segundo habang bukas ang app: kapag may bagong paalala, pop-up at tunog.
function ntTimer() {
  if (NTT) { clearInterval(NTT); NTT = null } if (!ntOn()) return;
  ntNotifs().forEach(n => NTSEEN[n.key] = 1);
  NTT = setInterval(() => {
    if (!ntOn()) { clearInterval(NTT); NTT = null; return }
    const F = ntNotifs().filter(n => !NTSEEN[n.key]); if (!F.length) return;
    F.forEach(n => NTSEEN[n.key] = 1); const n = F[F.length - 1];
    toast(n); bell();
    try { navigator.vibrate && navigator.vibrate([150, 80, 150]) } catch (e) { }
    try { if (!PUSHED && "Notification" in window && Notification.permission == "granted" && document.hidden) new Notification(cfT(n.t), { body: cfT(n.s), icon: "img/logo.png", tag: "nt" + n.nt }) } catch (e) { }
    if (VIEW == 'nt') notesView();
  }, 30e3);
}
function ntCard(n) {
  const due = tms(n.due_at), past = due < Date.now(), r1 = due - NT_D, r2 = due - NT_3H, set = tms(n.set_at || n.created_at);
  const rem = n.done ? '' : `<small class='mute ntr'>🔔 Paalala: ${set <= due - 20 * 3600e3 ? `${Date.now() >= r1 ? '✓ ' : ''}1 araw bago (${ntWhen(r1)})` : '<s>1 araw bago</s> (wala na, malapit na)'} · ${set <= due - 2 * 3600e3 ? `${Date.now() >= r2 ? '✓ ' : ''}3 oras bago (${ntWhen(r2)})` : '<s>3 oras bago</s> (wala na, malapit na)'}</small>`;
  return `<div class='jb nt${n.done ? ' ntdone' : ''}' id='nt-${n.id}'><div class='rph'><b>${uTxt(n.title)}</b><span class='pill ${n.done ? 'ok' : past ? 'no' : 'wt'}'>${n.done ? 'Tapos na' : past ? 'Nakalipas na' : esc(ntLeft(n.due_at))}</span></div>
  <p class='when' style='margin:4px 0'>📅 ${esc(ntWhen(n.due_at))}</p>
  ${n.body ? `<p style='margin:4px 0;white-space:pre-wrap'>${esc(n.body)}</p>` : ''}${rem}
  <div class='cact'>${n.done ? `<button class='chip' data-ntu='${n.id}'>Ibalik</button>` : `<button class='chip' data-ntd='${n.id}'>✓ Tapos na</button><button class='chip' data-nte='${n.id}'>I-edit</button>`}<button class='chip' data-ntx='${n.id}'>Burahin</button></div></div>`;
}
function notesView() {
  VIEW = 'nt'; const e = NTE ? NOTES.find(x => x.id == NTE) : null; if (NTE && !e) NTE = null;
  const now = Date.now(), O = NOTES.filter(n => !n.done && tms(n.due_at) >= now - NT_3H).sort((a, b) => tms(a.due_at) - tms(b.due_at));
  const D = NOTES.filter(n => n.done || tms(n.due_at) < now - NT_3H).sort((a, b) => tms(b.due_at) - tms(a.due_at)).slice(0, 30);
  const d0 = e ? ntDay(e.due_at) : ntDay(now + NT_D), t0 = e ? ntHM(e.due_at) : '09:00';
  A.innerHTML = `<div class='panel au${USER.role == 'company' ? ' wide' : ''}'><h2 style='margin:0 0 4px'>Notes</h2>
  <p class='mute' style='margin:0 0 8px;font-size:14px'>Ilagay dito ang mga naka-schedule mong gawa. May notification ka nang dalawang beses: <b>1 araw bago</b> at <b>3 oras bago</b> ang oras na pinili mo.</p>
  ${pushBox('Para tumunog ang phone mo sa paalala ng notes mo, kahit sarado ang app.')}
  <div class='jb' id='ntfm'><b>${e ? 'I-edit ang note' : 'Bagong note'}</b>
  <label>Ano ang gagawin<input id='nt_t' maxlength='120' value='${esc(e ? e.title : '')}' placeholder='hal. Cleaning sa bahay ni Aling Nena'></label>
  <label>Detalye (opsyonal)<textarea id='nt_b' maxlength='1000' rows='3' placeholder='hal. 2 unit split type, 12 Mabini St, tawagan muna sa 0917…'>${esc(e ? e.body : '')}</textarea></label>
  <div class='row2 ntdt'><label style='flex:1'>Petsa<span class='ntin'><input type='date' id='nt_d' value='${d0}' min='${ntDay(now)}'><button class='chip' type='button' id='nt_cal' aria-label='Buksan ang kalendaryo'>📅</button></span></label>
  <label style='flex:1'>Oras<span class='ntin'><input type='time' id='nt_h' value='${t0}'><button class='chip' type='button' id='nt_clk' aria-label='Pumili ng oras'>🕒</button></span></label></div>
  <p class='err' id='nte' role='alert'></p>
  <button class='btn' id='nt_go'>${e ? 'I-save ang pagbabago' : 'I-save ang note'}</button>${e ? `<button class='chip' id='nt_cx' style='margin-top:8px'>Huwag na</button>` : ''}</div>
  <h2 style='margin:18px 0 4px'>Mga paparating${O.length ? ` <i class='badge'>${O.length}</i>` : ''}</h2>
  ${O.length ? O.map(ntCard).join('') : `<p class='mute'>Wala ka pang naka-schedule. Ilagay sa itaas ang susunod mong gawa.</p>`}
  ${D.length ? `<details style='margin-top:12px'><summary class='mute' style='cursor:pointer;font-size:14px'>Tapos na at nakalipas (${D.length})</summary>${D.map(ntCard).join('')}</details>` : ''}</div>`;
  bindPush();
  const pick = i => { try { $(i).showPicker() } catch (x) { $(i).focus() } };
  $('nt_cal').onclick = () => pick('nt_d'); $('nt_clk').onclick = () => pick('nt_h');
  if ($('nt_cx')) $('nt_cx').onclick = () => { NTE = null; notesView() };
  $('nt_go').onclick = async () => {
    const t = $('nt_t').value.trim(), bd = $('nt_b').value.trim(), dd = $('nt_d').value, hh = $('nt_h').value, er = $('nte'); er.textContent = '';
    if (!t) { er.textContent = 'Ilagay kung ano ang gagawin.'; return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dd)) { er.textContent = 'Pumili ng petsa (pindutin ang 📅).'; return }
    if (!/^\d{2}:\d{2}/.test(hh)) { er.textContent = 'Pumili ng oras (pindutin ang 🕒).'; return }
    const due = new Date(`${dd}T${hh.slice(0, 5)}:00+08:00`);
    if (isNaN(due) || due.getTime() < Date.now() + 6e4) { er.textContent = 'Nakalipas na ang petsa at oras na iyan. Pumili ng mas huli.'; return }
    const b = $('nt_go'); b.disabled = true;
    const row = { title: t, body: bd, due_at: due.toISOString() };
    const { error } = e ? await sb.from('notes').update(row).eq('id', e.id) : await sb.from('notes').insert({ ...row, user_id: USER.id });
    if (error) { b.disabled = false; er.textContent = 'Hindi na-save: ' + error.message; return }
    NTE = null; await loadNotes(); notesView(); bell();
    const n = tms(due) - Date.now();
    alertNote2(`Na-save ang note para sa <b>${esc(ntWhen(due))}</b>. ${n > 20 * 3600e3 ? 'Ipapaalala namin 1 araw bago at 3 oras bago.' : n > 2 * 3600e3 ? 'Malapit na ito, kaya ang paalala 3 oras bago na lang ang matatanggap mo.' : 'Malapit na ito, kaya wala nang paalala.'}`);
  };
  const upd = async (id, o) => { const { error } = await sb.from('notes').update(o).eq('id', id); if (error) { $('nte').textContent = 'Hindi na-save: ' + error.message; return } await loadNotes(); const y = scrollY; notesView(); scrollTo(0, y); bell() };
  A.querySelectorAll('[data-ntd]').forEach(b => b.onclick = () => { b.disabled = true; upd(+b.dataset.ntd, { done: true }) });
  A.querySelectorAll('[data-ntu]').forEach(b => b.onclick = () => { b.disabled = true; upd(+b.dataset.ntu, { done: false }) });
  A.querySelectorAll('[data-nte]').forEach(b => b.onclick = () => { NTE = +b.dataset.nte; notesView(); $('ntfm').scrollIntoView({ behavior: 'smooth', block: 'start' }) });
  A.querySelectorAll('[data-ntx]').forEach(b => b.onclick = async () => {
    const n = NOTES.find(x => x.id == +b.dataset.ntx); if (!n || !confirm(`Burahin ang note na "${n.title}"?`)) return;
    b.disabled = true; const { error } = await sb.from('notes').delete().eq('id', n.id); if (error) { b.disabled = false; $('nte').textContent = 'Hindi nabura: ' + error.message; return }
    if (NTE == n.id) NTE = null; await loadNotes(); const y = scrollY; notesView(); scrollTo(0, y); bell();
  });
}
function ntGo(id) { const c = $('nt-' + id); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1500) } }

(async () => {
  if (RECOVERY) return;
  const { data } = await sb.auth.getSession(); clearAuthHash();
  if (data.session) start(data.session); else if (needTerms()) termsView(); else authView();
})();
