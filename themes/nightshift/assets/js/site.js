// Site behaviour, no dependencies. The "js" class is added only after controls bind. Without JS the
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
      if (e.key === "Escape" && nav.classList.contains("is-open")) { e.preventDefault(); set(false); btn.focus(); }
    });
    matchMedia("(min-width: 760px)").addEventListener("change", function (m) { if (m.matches) set(false); });
  }

  /* ---------- Writing: page filter, pages menu, outline that follows the reader ---------- */
  var filter = document.querySelector("[data-book-filter]");
  var pagesBtn = document.querySelector("[data-book-menu]");
  if (filter && pagesBtn) {
    var side = document.getElementById("book-side");
    var links = side.querySelectorAll("[data-book-nav] li");
    var groups = side.querySelectorAll(".book-group");
    var empty = side.querySelector("[data-book-none]");
    var mobile = matchMedia("(max-width: 899px)");
    var timer;

    function togglePages(open) {
      side.classList.toggle("is-open", open);
      pagesBtn.setAttribute("aria-expanded", String(open));
      if (open) filter.focus();
    }
    function applyFilter() {
      var q = filter.value.trim().toLowerCase(), shown = 0;
      links.forEach(function (li) {
        li.hidden = !li.textContent.toLowerCase().includes(q);
        if (!li.hidden) shown++;
      });
      groups.forEach(function (group) {
        group.hidden = !group.nextElementSibling.querySelector("li:not([hidden])");
      });
      empty.hidden = shown > 0;
    }

    pagesBtn.addEventListener("click", function () {
      togglePages(!side.classList.contains("is-open"));
    });
    mobile.addEventListener("change", function () { togglePages(false); });
    filter.addEventListener("input", function () {
      clearTimeout(timer);
      if (filter.value) timer = setTimeout(applyFilter, 120);
      else applyFilter();
    });
    document.addEventListener("keydown", function (e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === "/" && !e.target.closest("input,textarea,select,[contenteditable]")) {
        e.preventDefault();
        if (mobile.matches) togglePages(true);
        else filter.focus();
      }
      if (e.key !== "Escape" || nav.classList.contains("is-open")) return;
      if (document.activeElement === filter && filter.value) {
        e.preventDefault();
        clearTimeout(timer);
        filter.value = "";
        applyFilter();
      } else if (side.classList.contains("is-open")) {
        togglePages(false);
        pagesBtn.focus();
      }
    });
  }
  var toc = document.querySelector("[data-book-toc]");
  if (toc && "IntersectionObserver" in window) {
    var tocLinks = {};
    toc.querySelectorAll("a[href^='#']").forEach(function (a) { tocLinks[decodeURIComponent(a.hash.slice(1))] = a; });
    var heads = document.querySelectorAll(".book-prose :is(h2, h3)[id]");
    var mark = function (id) {
      Object.keys(tocLinks).forEach(function (k) { tocLinks[k].setAttribute("aria-current", k === id ? "location" : "false"); });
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

  root.classList.add("js");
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
  // Stack cards when a short viewport would clip their links.
  var wide = matchMedia("(min-width: 900px) and (min-height: 760px)");
  if (!pin && !bg && !say) return;
  var dist = 0;
  var clamp = function (v) { return Math.min(1, Math.max(0, v)); };
  var topH = function () { return document.querySelector(".top").offsetHeight; };

  function measure() {
    if (!pin) return;
    pin.classList.toggle("pin-on", wide.matches);
    if (!wide.matches) { dist = 0; pin.style.height = ""; track.style.transform = ""; return; }
    if (track.offsetHeight + count.offsetHeight + 24 > innerHeight - topH()) {
      pin.classList.remove("pin-on");
      pin.style.height = "";
      track.style.transform = "";
      dist = 0;
      return;
    }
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
    if (bg) { bg.style.transform = "translate3d(0," + scrollY * 0.2 + "px,0)"; bg.style.opacity = clamp(1 - scrollY / (vh * 0.55)); }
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
  addEventListener("pageshow", onScroll);

  // Keyboard: tabbing into a card scrolls the page so the track brings it into view
  if (track) track.addEventListener("focusin", function (e) {
    if (!wide.matches || !dist) return;
    var card = e.target.closest(".card");
    if (!card) return;
    var x = Math.min(dist, Math.max(0, card.offsetLeft - parseFloat(getComputedStyle(track).paddingLeft)));
    scrollTo(0, pin.getBoundingClientRect().top + scrollY - topH() + x);
  });
})();
