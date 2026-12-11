import json
import tempfile
import unittest
from pathlib import Path

from scripts.generate_resources import discover_resources


class DiscoverResourcesTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary_directory.name)
        self.resources = self.root / "resources"
        self.resources.mkdir()

    def tearDown(self):
        self.temporary_directory.cleanup()

    def make_file(self, relative_path, content=b"sample"):
        path = self.resources / relative_path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        return path

    def test_discovers_supported_files_with_encoded_urls_and_parent_categories(self):
        special_file = self.make_file("git-github/Quick start #1 & notes.md", b"notes")
        self.make_file("kubernetes/assignment 11.PDF")
        self.make_file("linux/scripts/setup.sh")

        found = discover_resources(self.resources, self.root)

        self.assertEqual(len(found), 3)
        by_title = {item["title"]: item for item in found}
        markdown = by_title["Quick start #1 & notes"]
        self.assertEqual(markdown["category"], "git-github")
        self.assertEqual(markdown["extension"], "md")
        self.assertEqual(markdown["url"], "resources/git-github/Quick%20start%20%231%20%26%20notes.md")
        self.assertEqual(markdown["size"], 5)
        self.assertEqual(by_title["assignment 11"]["category"], "kubernetes")
        self.assertEqual(by_title["setup"]["category"], "scripts")

    def test_ignores_hidden_and_unsupported_files(self):
        self.make_file("linux/.hidden.pdf")
        self.make_file("linux/visible.exe")
        self.make_file(".private/secret.json")
        self.make_file("linux/visible.yaml")

        found = discover_resources(self.resources, self.root)

        self.assertEqual([item["title"] for item in found], ["visible"])

    def test_empty_resources_directory_returns_empty_list(self):
        self.assertEqual(discover_resources(self.resources, self.root), [])

    def test_index_entries_are_json_serializable(self):
        self.make_file("docker/image list.json", b'{"ok": true}')
        found = discover_resources(self.resources, self.root)

        self.assertEqual(json.loads(json.dumps(found))[0]["category"], "docker")

    def test_skips_symlink_files(self):
        target = self.root / "outside.json"
        target.write_text("{}", encoding="utf-8")
        link = self.resources / "linux" / "outside.json"
        link.parent.mkdir(parents=True)
        try:
            link.symlink_to(target)
        except (OSError, NotImplementedError):
            self.skipTest("Symlink creation is not supported in this environment")

        self.assertEqual(discover_resources(self.resources, self.root), [])


if __name__ == "__main__":
    unittest.main()
