import json
import os
import unittest
from contextlib import ExitStack

from playwright.sync_api import sync_playwright, expect

from local_site import site


class Browser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.url = stack.enter_context(site())
        pw = stack.enter_context(sync_playwright())
        cls.browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        stack.callback(cls.browser.close)

    def setUp(self):
        self.page = self.browser.new_page(reduced_motion="reduce", viewport={"width": 360, "height": 780})
        self.addCleanup(self.page.close)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("console", lambda msg: self.errors.append(msg.text) if msg.type == "error" else None)
        self.page.set_default_timeout(3000)

    def tearDown(self):
        self.assertFalse(self.errors)

    def test_mobile_filter(self):
        p = self.page
        p.goto(self.url + "/writing/")
        p.keyboard.press("/")
        field = p.locator("[data-book-filter]")
        expect(field).to_be_focused()
        field.fill("no matches <b>text</b>")
        expect(p.locator("[data-book-none]")).to_be_visible()
        self.assertEqual(p.locator(".book-side b").count(), 0)
        field.fill("  MEMORY   ")
        expect(p.locator("[data-book-none]")).to_be_hidden()
        expect(p.locator(".book-link:visible")).to_have_count(1)
        p.keyboard.press("Escape")
        expect(field).to_have_value("")
        p.keyboard.press("Escape")
        expect(p.locator("[data-book-menu]")).to_be_focused()
        expect(field).to_be_hidden()

    def test_menu_theme_and_motion(self):
        p = self.page
        p.goto(self.url)
        expect(p.locator(".loader")).to_be_hidden()
        p.locator("[data-menu]").click()
        expect(p.locator("#nav")).to_be_visible()
        p.keyboard.press("Escape")
        expect(p.locator("[data-menu]")).to_be_focused()
        button = p.locator("[data-theme-toggle]")
        start = button.get_attribute("aria-checked")
        button.click()
        p.reload()
        self.assertNotEqual(start, button.get_attribute("aria-checked"))
        self.assertEqual(p.evaluate("document.getAnimations().length"), 0)

    def test_layout(self):
        p = self.page
        for route in ["/", "/projects/", "/projects/dumpscope/", "/writing/", "/about/"]:
            p.goto(self.url + route)
            p.evaluate("document.fonts.ready")
            for width in (320, 390, 768, 1024, 1440):
                p.set_viewport_size({"width": width, "height": 800})
                clipped = p.evaluate("""() => [...document.querySelectorAll('h1,h2,.sec-link,.mark,.nav a,.card-title,.avatar img,.book-title,.book-card')]
                  .filter(e => e.getBoundingClientRect().right > innerWidth+1 || e.getBoundingClientRect().left < -1 || e.scrollWidth>e.clientWidth+1 && e.clientWidth)
                  .map(e => e.className || e.tagName)""")
                with self.subTest(route=route, width=width):
                    self.assertFalse(clipped)

    def test_first_visit(self):
        p = self.page
        p.emulate_media(reduced_motion="no-preference")
        p.add_init_script("""window.stats={cls:0,lcp:0};
          new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.hadRecentInput) stats.cls+=e.value})).observe({type:'layout-shift', buffered:true});
          new PerformanceObserver(l=>stats.lcp=l.getEntries().at(-1).startTime).observe({type:'largest-contentful-paint', buffered:true});""")
        p.goto(self.url)
        p.wait_for_timeout(1000)
        self.assertTrue(p.evaluate("getComputedStyle(document.querySelector('.loader')).visibility==='hidden' || !document.querySelector('.loader').offsetHeight"))
        print(json.dumps(p.evaluate("window.stats")))
        p.set_viewport_size({"width": 1024, "height": 500})
        p.goto(self.url + "/projects/")
        expect(p.locator(".pin-on")).to_have_count(0)

    def test_storage_blocked(self):
        p = self.page
        p.add_init_script("""for (const key of ['localStorage','sessionStorage'])
          Object.defineProperty(window,key,{get(){throw new DOMException('Storage denied')}});""")
        p.goto(self.url)
        p.locator("[data-theme-toggle]").click()
        expect(p.locator("html")).to_have_attribute("data-theme", "dark")

    def test_no_javascript(self):
        p = self.browser.new_page(java_script_enabled=False, viewport={"width":320, "height":600})
        self.addCleanup(p.close)
        p.goto(self.url + "/writing/")
        expect(p.locator("#nav")).to_be_visible()
        expect(p.locator(".book-filter")).to_be_hidden()
        expect(p.locator(".book-link").last).to_be_visible()
        self.assertLessEqual(p.locator("#nav").bounding_box()["width"], 320)

    def test_script_failure(self):
        p = self.page
        p.route("**/js/site.min.*", lambda r: r.fulfill(status=200, content_type="text/javascript", body="// incomplete"))
        p.goto(self.url)
        # SRI should reject a damaged bundle without stranding mobile navigation.
        self.assertTrue(any("integrity" in msg for msg in self.errors), self.errors)
        self.errors = [msg for msg in self.errors if "integrity" not in msg]
        expect(p.locator("#nav")).to_be_visible(timeout=800)

    def test_csp(self):
        p = self.page
        p.goto(self.url + "/about/")
        blocked = p.evaluate("""() => new Promise(resolve => {
            document.addEventListener('securitypolicyviolation', e=>resolve(e.effectiveDirective), {once:true});
            const test = document.createElement('script');
            test.textContent = 'window.inlineRan=true';
            document.body.append(test);
            setTimeout(()=>resolve('none'),500);
        })""")
        self.assertEqual(blocked, "script-src-elem")
        self.assertFalse(p.evaluate("Boolean(window.inlineRan)"))
        self.errors = [msg for msg in self.errors if "Content Security Policy" not in msg]

    def test_home_animation_sleeps_and_resumes(self):
        p = self.page
        p.emulate_media(reduced_motion="no-preference")
        p.set_viewport_size({"width": 1440, "height": 900})
        p.add_init_script("""window.paintCount = 0;
            for (const op of ['drawImage', 'fillText']) {
                const original = CanvasRenderingContext2D.prototype[op];
                CanvasRenderingContext2D.prototype[op] = function(...args) {
                    if (this.canvas.isConnected) window.paintCount++;
                    return original.apply(this,args);
                };
            }""")
        p.goto(self.url)
        self.assertGreater(p.evaluate("window.paintCount"), 0)
        p.evaluate("scrollTo({top: innerHeight * .59, behavior:'instant'})")
        expect(p.locator(".hero-art")).to_have_css("opacity", "0")
        p.wait_for_timeout(120)
        paused = p.evaluate("window.paintCount")
        p.wait_for_timeout(300)
        self.assertEqual(p.evaluate("window.paintCount"), paused)
        p.evaluate("scrollTo({top: 0, behavior:'instant'})")
        expect(p.locator(".hero-art")).to_have_css("opacity", "1")
        p.wait_for_timeout(300)
        self.assertGreater(p.evaluate("window.paintCount"), paused)

    def test_direct_navigation(self):
        p = self.page
        p.emulate_media(reduced_motion="no-preference")
        p.goto(self.url + "/about/")
        self.assertEqual(p.locator(".top").evaluate("el => getComputedStyle(el).animationName"), "none")
        p.locator("[data-menu]").click()
        p.locator("#nav a[href='/writing/']").click()
        expect(p.locator("h1")).to_have_text("Writing")
        p.go_back()
        expect(p.locator("h1")).to_have_text("About")
