import subprocess
import tempfile
import unittest
from pathlib import Path

from scripts.pages_guard import decision, restore


class ReleaseGuard(unittest.TestCase):
    def test_rollback_requires_exact_revision(self):
        self.assertEqual(decision("new", {"commit": "old", "status": "errored"}), "wait")
        self.assertEqual(decision("new", {"commit": "new", "status": "building"}), "wait")
        self.assertEqual(decision("new", {"commit": "new", "status": "built"}), "ok")
        self.assertEqual(decision("new", {"commit": "new", "status": "errored"}), "restore")

    def test_recovery_in_a_disposable_repository(self):
        with tempfile.TemporaryDirectory() as directory:
            repo = Path(directory)
            def git(*args):
                return subprocess.check_output(["git", *args], cwd=repo, text=True).strip()
            git("init", "-q", "-b", "gh-pages")
            git("config", "user.email", "test@example.invalid")
            git("config", "user.name", "Local test")
            git("config", "commit.gpgsign", "false")
            for text in ("good", "bad"):
                (repo / "index.html").write_text(text)
                git("add", "index.html")
                git("commit", "-qm", text)
            old, new = git("rev-parse", "HEAD^"), git("rev-parse", "HEAD")
            remote = repo / "remote.git"
            git("clone", "-q", "--bare", ".", str(remote))
            git("remote", "add", "origin", str(remote))
            restore(old, new, repo)
            def remote_git(*args):
                return git("--git-dir", str(remote), *args)
            self.assertEqual(remote_git("show", "gh-pages:index.html"), "good")
            self.assertEqual(remote_git("rev-parse", "gh-pages^"), new)
            with self.assertRaises(RuntimeError):
                restore(old, new, repo)
