# Hugo testing branch

The default branch still serves the existing site. Only a push to `master` can publish a release. The testing branch and pull requests run a read-only job and retain a downloadable, tested static build for 30 days. The generated files contain production canonical URLs. Keep previews private to avoid duplicate indexing.

## Reproduce the checks

Run these commands from the repository root on Linux with Hugo 0.170.1, Git and Python 3.12 installed. The browser tests use a temporary loopback fixture. Never point the load test at GitHub Pages.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r tests/requirements.txt
python -m playwright install --with-deps --only-shell chromium
hugo --minify --cleanDestinationDir --panicOnWarning
python -m unittest discover -s tests -v
timeout 60 python tests/load.py
```

For manual checks, run `hugo server --disableLiveReload` and visit the local address Hugo prints. The content security policy blocks the live reload connection. Use the default production build for SEO assertions. When opening a production artifact locally, the absolute canonical links and Hugo alias refreshes use the production host.

## Acceptance checks and observations

- Hugo produced a warning-free build. The tests check headings, metadata, JSON-LD, images, local targets, URL fragments, XML feeds, the sitemap, robots.txt, CNAME and the Google verification file. All published content pages have one H1. Drafts and explicit future author opt-outs retain indexing safeguards. Empty writing sections have a way back to the writing overview and stay outside the sitemap.
- The guide now uses `/writing/docs/memory-analysis-guide/`. Both underscore URLs have Hugo canonical and meta refresh aliases. These are HTML redirects. GitHub Pages does not configure per-path HTTP 301s here. Update links you control after publishing. The missing wizard PNG was absent from the repository, so the guide explains the flow in text and links to the project.
- The public DumpScope source and README links returned 404 because the repository is private. The site now points visitors to the contact section. Authorized readers retain the installation commands. If the repository becomes public, replace `privateSource` with `repo`, update the copy and change the private-link regression test. GitHub profile and uv documentation responded successfully. LinkedIn returned 999 to an automated request, so confirm that profile manually.
- Chromium exercised key layouts at 320, 390, 768, 1024 and 1440 CSS pixels. The project showcase stacks when it cannot fit vertically. The menu and writing panel support Escape and focus return. The writing filter uses a 120 ms debounce, a clear action and an announced empty state. Reduced motion bypasses the counter, transitions and scroll effects. Native history restoration remains in charge of scroll position.
- The first-visit counter sits below the header for 560 ms while the page is usable. Navigation no longer replays a header entrance or a full-page crossfade. Initial content uses eager images and below-the-fold screenshots load lazily. Hugo serves responsive WebP images while retaining original source assets in Git. Social preview JPEGs and the Apple touch PNG remain compatible with their consumers.
- The generated tree measured 2,718,226 bytes on the original branch and 1,314,670 bytes here. These sizes cover the whole build.
- The ASCII hands reuse prepainted glyphs and only repaint changed cells. The edge fade is computed once per grid size. The animation pauses when the artwork fades out and resumes on return. The browser test checks both directions.
- Three local headless Chromium comparisons at 1440 × 900 used two-second samples of requestAnimationFrame intervals, beginning 1.2 seconds after load with the pointer over the hand. The 95th-percentile interval was 50–67 ms on commit `60c74f6` and 17 ms in the updated build. These are browser frame intervals. Idle lighting updates at a lower rate. This local observation does not predict every device or replace [Core Web Vitals](https://web.dev/articles/vitals) field data.
- One local run simulated 50 clients making 20 GETs each across ten routes. All 1,000 returned nonempty 200 responses. The 95th percentile was 73.4 ms and the maximum was 80.7 ms. No timeout or deadlock appeared. The figures describe Python's local HTTP fixture and exclude public network and CDN costs. The script emits JSON, uses a five-second socket timeout and runs under a CI deadline.

## Security findings and limits

1. The previous theme initializer needed an executable inline script. It now uses a fingerprinted file with an integrity attribute. A [meta CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP) limits resource origins and blocks inline scripts, objects, forms, frames and connections. The browser test confirms that a benign inline marker is blocked. A response-header policy would additionally allow framing restrictions via frame-ancestors. The site cannot set that HTTP header from HTML.
2. A damaged JavaScript file left the old mobile menu hidden. A local integrity failure simulation now confirms that navigation remains visible. Tests also cover denied browser storage and disabled JavaScript.
3. The filter treats input as text. Tests check that markup-like input creates no HTML. Keep secrets out of public files and client code. These targeted checks are not a penetration test.
4. HTTPS enforcement is already enabled in [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https). Public responses advertised 600 seconds of caching and gzip in our check. GitHub controls CDN delivery, Brotli negotiation, cache lifetimes, edge throttling and response headers. Fingerprints keep asset revisions distinct.
5. There is no application server, API, database, login, payment, upload or mutation form. Redis, API pagination and latency traces, worker queues, CSRF tokens, Argon2, RBAC, SQL controls, refresh tokens, replication, migrations and autoscaling have no corresponding runtime here. No React runtime, fake loading screens, transaction toasts or undo actions were introduced. Reassess these if an interactive service is added.

## Release and recovery

1. Review the branch artifact and the [workflow](../.github/workflows/hugo.yml). The deploy job is guarded by the event and exact branch. Failed tests block publishing. Use the latest master commit and confirm that the previous Pages build succeeded.
2. After merge, a master push publishes the tested artifact. The guard checks the exact deployed SHA. A confirmed errored Pages build restores the previous tree with a new commit. It refuses to replace a newer head or act on an unknown build status. The rollback path was exercised against a disposable Git remote. It has not run against production.
3. For a timeout, missed deployment or content regression, check the latest Pages job, compare the live canonical URL and sitemap, and revert the offending source commit through review. If the Pages build itself is stuck on an error, restore the last good artifact to gh-pages through a reviewed commit first. Confirm that the CNAME and Google verification file survive and that HTTPS is enforced. The workflow guard requires a successful previous build before another release.
4. The hourly [uptime workflow](../.github/workflows/uptime.yml) becomes scheduled on the default branch. It checks the HTTPS site, sitemap and robots.txt with timeouts and retries. Failures appear in GitHub Actions. Configure Actions notifications for the responsible account. No external alerts or telemetry vendor were connected. Git history retains the sources and previous deployments. The 30-day build artifacts supplement this history and are not independent disaster recovery storage.
