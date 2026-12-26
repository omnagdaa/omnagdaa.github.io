(function (h) {
  // Theme before first paint: the visitor's choice, else their system setting
  var t;
  try { t = localStorage.getItem("theme"); } catch (e) {}
  if (t !== "light" && t !== "dark") t = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  h.setAttribute("data-theme", t);
  if (t === "light") document.querySelector('meta[name="theme-color"]').setAttribute("content", "#F3F1EA");
  // The counter intro plays once per visit, on the home page, unless motion is reduced.
  try {
    if (h.hasAttribute("data-home") && !sessionStorage.getItem("intro") && !matchMedia("(prefers-reduced-motion: reduce)").matches) h.classList.add("intro");
    sessionStorage.setItem("intro", "1");
  } catch (e) {}
})(document.documentElement);
