// Site behaviour, no dependencies. The "js" class is set in <head>; without JS the
// nav stays visible, every section is shown and the projects stack vertically.
(function () {
  var root = document.documentElement;
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Theme switch (the theme itself is applied in <head>) ---------- */
  var tbtn = document.querySelector("[data-theme-toggle]");
  if (tbtn) {
    var theme = function (t) {
      root.setAttribute("data-theme", t);
      tbtn.setAttribute("aria-checked", String(t === "light"));
      document.querySelector('meta[name="theme-color"]').setAttribute("content", t === "light" ? "#F3F1EA" : "#09090A");
    };
    theme(root.getAttribute("data-theme") || "dark");
    tbtn.addEventListener("click", function () {
      var t = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      theme(t);
      try { localStorage.setItem("theme", t); } catch (e) {}
    });
  }

  /* ---------- Mobile menu ---------- */
  var btn = document.querySelector("[data-menu]");
  var nav = document.getElementById("nav");
  if (btn && nav) {
    var set = function (open) {
      nav.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? "Close" : "Menu";
    };
    btn.addEventListener("click", function () { set(btn.getAttribute("aria-expanded") !== "true"); });
    nav.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) { set(false); btn.focus(); }
    });
    matchMedia("(min-width: 760px)").addEventListener("change", function (m) { if (m.matches) set(false); });
  }

  /* ---------- Writing: page filter, pages menu, outline that follows the reader ---------- */
  var filter = document.querySelector("[data-book-filter]");
  if (filter) {
    var links = document.querySelectorAll("[data-book-nav] li");
    filter.addEventListener("input", function () {
      var q = filter.value.trim().toLowerCase(), shown = 0;
      links.forEach(function (li) { var hit = li.textContent.toLowerCase().indexOf(q) > -1; li.hidden = !hit; shown += hit; });
      document.querySelectorAll("[data-book-nav] ul").forEach(function (ul) {
        var p = ul.previousElementSibling;
        if (p && p.classList.contains("book-group")) p.hidden = !ul.querySelector("li:not([hidden])");
      });
      document.querySelector("[data-book-none]").hidden = shown > 0;
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); filter.focus(); }
    });
  }
  var pagesBtn = document.querySelector("[data-book-menu]");
  if (pagesBtn) pagesBtn.addEventListener("click", function () {
    var open = pagesBtn.getAttribute("aria-expanded") !== "true";
    pagesBtn.setAttribute("aria-expanded", String(open));
    document.getElementById("book-side").classList.toggle("is-open", open);
  });
  var toc = document.querySelector("[data-book-toc]");
  if (toc && "IntersectionObserver" in window) {
    var tocLinks = {};
    toc.querySelectorAll("a[href^='#']").forEach(function (a) { tocLinks[decodeURIComponent(a.hash.slice(1))] = a; });
    var heads = document.querySelectorAll(".book-prose :is(h2, h3)[id]");
    var mark = function (id) {
      Object.keys(tocLinks).forEach(function (k) { tocLinks[k].toggleAttribute("aria-current", k === id); });
    };
    // The current section is the last heading that has passed the upper part of the viewport
    var spy = function () {
      var id = heads.length ? heads[0].id : "";
      heads.forEach(function (h) { if (h.getBoundingClientRect().top < innerHeight * 0.3) id = h.id; });
      mark(id);
    };
    addEventListener("scroll", spy, { passive: true });
    spy();
  }

  if (still || !("IntersectionObserver" in window)) return;

  /* ---------- Reveal sections as they enter ---------- */
  root.classList.add("rv-ready");
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    });
  }, { rootMargin: "0px 0px -10% 0px" });
  document.querySelectorAll("[data-rv]").forEach(function (el) { io.observe(el); });

  /* ---------- Scroll-linked moments ---------- */
  var say = document.querySelector("[data-say]");
  var words = say ? say.querySelectorAll(".w") : [];
  var bg = document.querySelector("[data-parallax]");
  var pin = document.querySelector("[data-pin]");
  var track = pin && pin.querySelector("[data-track]");
  var count = pin && pin.querySelector("[data-pin-i]");
  var cards = track ? track.children : [];
  var wide = matchMedia("(min-width: 900px)");
  var dist = 0;
  var clamp = function (v) { return Math.min(1, Math.max(0, v)); };
  var topH = function () { return document.querySelector(".top").offsetHeight; };

  function measure() {
    if (!pin) return;
    pin.classList.toggle("pin-on", wide.matches);
    if (!wide.matches) { pin.style.height = ""; track.style.transform = ""; return; }
    dist = Math.max(0, track.offsetWidth - root.clientWidth);
    pin.style.height = (innerHeight - topH() + dist) + "px";
  }

  function update() {
    var vh = innerHeight;
    if (words.length) {
      // The statement lights up word by word between 85% and 35% of the viewport
      var r = say.getBoundingClientRect();
      var p = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.5));
      var on = Math.round(p * words.length);
      for (var i = 0; i < words.length; i++) words[i].classList.toggle("on", i < on);
    }
    // The hero art drifts down a little and fades away over the first half screen of scrolling
    if (bg && scrollY < vh) { bg.style.transform = "translate3d(0," + scrollY * 0.2 + "px,0)"; bg.style.opacity = clamp(1 - scrollY / (vh * 0.55)); }
    if (pin && wide.matches && dist) {
      var q = clamp((topH() - pin.getBoundingClientRect().top) / dist);
      track.style.transform = "translate3d(" + -q * dist + "px,0,0)";
      count.textContent = String(Math.min(cards.length, 1 + Math.floor(q * cards.length))).padStart(2, "0");
    }
  }

  var queued = false;
  function onScroll() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; update(); });
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", function () { measure(); update(); });
  addEventListener("load", function () { measure(); update(); });
  measure(); update();

  // Keyboard: tabbing into a card scrolls the page so the track brings it into view
  if (track) track.addEventListener("focusin", function (e) {
    if (!wide.matches || !dist) return;
    var card = e.target.closest(".card");
    var x = Math.min(dist, Math.max(0, card.offsetLeft - parseFloat(getComputedStyle(track).paddingLeft)));
    scrollTo(0, pin.getBoundingClientRect().top + scrollY - topH() + x);
  });
})();
