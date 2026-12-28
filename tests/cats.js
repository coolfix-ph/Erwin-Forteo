// Nasa loob ng dropdown ang mga serbisyo sa home: buksan muna ito bago pumili.
const openCats = async p => { if (await p.isVisible("#ddb") && await p.getAttribute("#ddb", "aria-expanded") == "false") await p.click("#ddb") };
const pickCat = async (p, sel) => { await openCats(p); await p.click(sel) };
module.exports = { openCats, pickCat };
