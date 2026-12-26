"""Regression checks on a clean, minified Hugo build."""
import base64
import hashlib
import json
import os
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote

from bs4 import BeautifulSoup

ROOT = Path(os.getenv("SITE_DIR", "public"))
BASE = "https://omnagdaa.xyz/"
GUIDE = "writing/docs/memory-analysis-guide/"


def parse(file):
    return BeautifulSoup(file.read_text(), "html.parser")


def local(url):
    path = ROOT / unquote(urlsplit(url).path).lstrip("/")
    return path / "index.html" if path.is_dir() else path


class Components(unittest.TestCase):
    def test_home_profile(self):
        page = parse(ROOT / "index.html")
        graph = json.loads(page.select_one('script[type="application/ld+json"]').string)["@graph"]
        nodes = {n["@type"]: n for n in graph}
        self.assertEqual(nodes["Person"]["alternateName"], "omnagdaa")
        self.assertEqual(nodes["WebSite"]["url"], BASE)
        self.assertEqual(nodes["ProfilePage"]["mainEntity"]["@id"], nodes["Person"]["@id"])

    def test_hero(self):
        img = parse(ROOT / "index.html").select_one(".avatar img")
        self.assertIn("srcset", img.attrs)
        self.assertEqual(img["fetchpriority"], "high")
        self.assertNotEqual(img.get("loading"), "lazy")

    def test_gallery(self):
        self.assertFalse(list(ROOT.glob("projects/*/*.png")))
        for img in parse(ROOT / "projects/dumpscope/index.html").select(".gallery img"):
            self.assertEqual(img["loading"], "lazy")
            self.assertGreaterEqual(len(img["srcset"].split(",")), 3)

    def test_aliases(self):
        for old in ["docs/memory_analysis_guide/", "writing/docs/memory_analysis_guide/"]:
            doc = parse(local(old))
            self.assertEqual(doc.select_one('link[rel=canonical]')["href"], BASE + GUIDE)
            self.assertIn(BASE + GUIDE, doc.select_one('meta[http-equiv=refresh]')["content"])


class PublishedSite(unittest.TestCase):
    def test_discovery(self):
        self.assertEqual((ROOT / "CNAME").read_text().strip(), "omnagdaa.xyz")
        self.assertIn("Sitemap: " + BASE + "sitemap.xml", (ROOT / "robots.txt").read_text())
        token = next(Path("static").glob("google*.html"))
        self.assertEqual((ROOT / token.name).read_bytes(), token.read_bytes())
        sitemap = ET.parse(ROOT / "sitemap.xml")
        urls = [e.text for e in sitemap.findall("./{*}url/{*}loc")]
        self.assertEqual(len(set(urls)), len(urls))
        self.assertIn(BASE + GUIDE, urls)
        self.assertIn(BASE + "projects/dumpscope/", urls)
        for loc in sitemap.iterfind(".//{*}loc"):
            self.assertTrue(loc.text.startswith(BASE) and local(loc.text).is_file(), loc.text)
        for file in ROOT.rglob("*.xml"):
            ET.parse(file)
            self.assertNotIn("omnagdaa.github.io", file.read_text())

    def test_pages(self):
        titles, descriptions = set(), set()
        for file in ROOT.rglob("index.html"):
            page = parse(file)
            if page.select_one('meta[http-equiv=refresh]'):
                continue
            with self.subTest(file=file):
                canonical = urljoin(BASE, str(file.relative_to(ROOT))[:-10])
                self.assertEqual([c["href"] for c in page.select('link[rel=canonical]')], [canonical])
                self.assertNotIn("noindex", page.select_one("meta[name=robots]")["content"])
                self.assertEqual(page.select_one('meta[property="og:url"]')["content"], canonical)
                self.assertTrue(local(page.select_one('meta[property="og:image"]')["content"]).is_file())
                self.assertNotIn(page.title.text, titles)
                titles.add(page.title.text)
                desc = page.select_one("meta[name=description]")["content"].strip()
                self.assertTrue(desc and desc not in descriptions)
                descriptions.add(desc)
                graph = json.loads(page.select_one('script[type="application/ld+json"]').string)["@graph"]
                self.assertTrue(any(n.get("url") == canonical for n in graph))
                self.assertNotIn("omnagdaa.github.io", str(page))
                self.assertEqual(len(page.select("h1")), 1)
                prev = 0
                for h in page.select("h1,h2,h3,h4,h5,h6"):
                    self.assertLessEqual(int(h.name[1]), prev + 1, h)
                    prev = int(h.name[1])
                self.assertFalse(page.select(".missing"))
                for img in page.select("img"):
                    self.assertTrue(img["alt"].strip() and img["height"] and img["width"])
                    self.assertTrue(img["src"].endswith(".webp"))

    def test_links_and_assets(self):
        for file in ROOT.rglob("*.html"):
            page = parse(file)
            base = urljoin(BASE, str(file.relative_to(ROOT)))
            for tag in page.select("[href],[src],[srcset]"):
                urls = [tag.get("href") or tag.get("src")]
                urls += [s.strip().split()[0] for s in tag.get("srcset","").split(",") if s.strip()]
                for url in urls:
                    target = urlsplit(urljoin(base, url))
                    self.assertIn(target.scheme, ("https", "mailto"), url)
                    if target.hostname != "omnagdaa.xyz":
                        continue
                    path = local(target.path)
                    self.assertTrue(path.is_file(), (file, url))
                    if target.fragment:
                        self.assertIsNotNone(parse(path).find(id=unquote(target.fragment)), (file, url))

    def test_defenses(self):
        for file in ROOT.rglob("*.html"):
            page = parse(file)
            if not page.main:
                continue
            with self.subTest(file=file):
                policy = page.select_one('meta[http-equiv="Content-Security-Policy" i]')
                self.assertIsNotNone(policy)
                for directive in ["default-src 'self'", "base-uri 'none'", "object-src 'none'", "form-action 'none'"]:
                    self.assertIn(directive, policy["content"])
                self.assertNotIn("unsafe-", policy["content"])
                self.assertFalse(page.select('[style],script:not([src]):not([type="application/ld+json"])'))
                for tag in page.select("script[src],link[rel=stylesheet]"):
                    data = local(tag.get("src") or tag["href"]).read_bytes()
                    self.assertEqual(tag["integrity"], "sha256-" + base64.b64encode(hashlib.sha256(data).digest()).decode())

    def test_private_repository(self):
        for path in ["projects/", "projects/dumpscope/"]:
            doc = parse(local(path))
            self.assertFalse(doc.select('a[href^="https://github.com/omnagdaa/dumpscope"]'))
            self.assertTrue(doc.select('main a[href="/#contact"]'))
            self.assertNotIn("codeRepository", str(doc))
