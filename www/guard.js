// CoolFix: proteksyon laban sa clickjacking. Hindi pwedeng i-embed ang CoolFix sa iframe ng ibang site.
// Hiwalay na file ito (hindi inline) para gumana sa Content-Security-Policy ng index.html.
if (window.top !== window.self) {
  try { window.top.location.replace(window.self.location.href) } catch (e) { document.documentElement.style.display = "none" }
}
