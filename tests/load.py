"""Exercise the local QA fixture only. Never send concurrent traffic to the public site."""
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from math import ceil
import json
from threading import Barrier
from time import perf_counter
from urllib.parse import urlsplit

from local_site import site

USERS = 50
ROUTES = ["/", "/projects/", "/about/", "/writing/", "/projects/dumpscope/",
          "/projects/umat/", "/writing/docs/memory-analysis-guide/", "/sitemap.xml",
          "/robots.txt", "/index.xml"]


def run():
    ready = Barrier(USERS, timeout=15)
    with site() as url:
        port = urlsplit(url).port

        def visit(n):
            ready.wait()
            for i in range(20):
                path = ROUTES[(n + i) % len(ROUTES)]
                conn = HTTPConnection("127.0.0.1", port, timeout=5)
                start = perf_counter()
                try:
                    conn.request("GET", path)
                    res = conn.getresponse()
                    ok = res.status == 200 and bool(res.read())
                except OSError:
                    ok = False
                finally:
                    conn.close()
                yield (perf_counter()-start)*1000, ok

        start = perf_counter()
        with ThreadPoolExecutor(USERS) as pool:
            batches = pool.map(lambda n: list(visit(n)), range(USERS))
            results = [entry for batch in batches for entry in batch]
    times = sorted(t for t, _ in results)
    failed = sum(not good for _, good in results)
    print(json.dumps(dict(users=USERS, requests=len(times), failed=failed,
                          seconds=round(perf_counter()-start, 2),
                          p95_ms=round(times[ceil(len(times)*.95)-1], 1),
                          max_ms=round(times[-1], 1))))
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    run()
