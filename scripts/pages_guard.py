"""Guard a master deployment. Restore only an explicitly failed Pages build."""
import json
import os
import subprocess
import sys
import time


def git(*args, cwd="."):
    return subprocess.check_output(["git", *args], cwd=cwd, timeout=30, text=True).strip()


def decision(expected, build):
    if build["commit"] != expected:
        return "wait"
    return {"built": "ok", "errored": "restore"}.get(build["status"], "wait")


def restore(previous, failed, repo="."):
    # Append a recovery commit. Concurrent changes also cause a non-fast-forward rejection.
    head = git("ls-remote", "origin", "refs/heads/gh-pages", cwd=repo).split()[0]
    if head != failed or git("rev-parse", failed + "^", cwd=repo) != previous:
        raise RuntimeError("Unexpected Pages history. Refusing to replace another release.")
    tree = git("rev-parse", previous + "^{tree}", cwd=repo)
    commit = git("commit-tree", tree, "-p", failed, "-m", "Restore last successful Pages build", cwd=repo)
    git("push", "origin", commit + ":refs/heads/gh-pages", cwd=repo)


def main(previous):
    if os.environ.get("GITHUB_REF") != "refs/heads/master" or os.environ.get("GITHUB_EVENT_NAME") != "push":
        raise SystemExit("Guard runs on master pushes only")
    git("fetch", "origin", "gh-pages")
    current = git("rev-parse", "FETCH_HEAD")
    if previous == current:
        return
    if git("rev-parse", current + "^") != previous or os.environ["GITHUB_SHA"] not in git("log", "-1", "--format=%B", current):
        raise SystemExit("Unrecognized release. Check Pages manually.")
    for delay in (3, 6, 12, 24, 30, 30, 30, 30):
        time.sleep(delay)
        result = subprocess.check_output(["gh", "api", "repos/{owner}/{repo}/pages/builds/latest"], timeout=15)
        action = decision(current, json.loads(result))
        print(json.dumps({"release": current, "action": action}), flush=True)
        if action == "ok":
            return
        if action == "restore":
            restore(previous, current)
            raise SystemExit("Build failed. Recovery commit pushed. Verify the new Pages run.")
    raise SystemExit("Pages status uncertain. No automatic change made.")


if __name__ == "__main__":
    main(sys.argv[1])
