// Nasa loob ng dropdown ang mga serbisyo sa home: buksan muna ito bago pumili.
const openCats = async p => { if (await p.isVisible("#ddb") && await p.getAttribute("#ddb", "aria-expanded") == "false") await p.click("#ddb") };
const pickCat = async (p, sel) => { await openCats(p); await p.click(sel) };
// Resibo ("rcpt") at naka-save na technician ("savd"): dropdown din na nakasara muna.
const openFold = async (p, k, root = "#panel") => { const b = `${root} [data-fold="${k}"]`; if (await p.getAttribute(b, "aria-expanded") == "false") await p.click(b) };
module.exports = { openCats, pickCat, openFold };
