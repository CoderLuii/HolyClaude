import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


HELPER = Path(__file__).resolve().parents[1] / "scripts/migrate-pi-profile.py"
LEGACY = "azure-openai-responses"


class PiMigration(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.source = self.root / "source"
        self.source.mkdir()
        self.destination = self.root / "destination"

    def invoke(self, *flags, destination=None):
        return subprocess.run(
            [sys.executable, HELPER, self.source, destination or self.destination, *flags],
            capture_output=True, text=True, check=False,
        )

    def test_copy_keeps_original_secrets_protocol_and_unrelated_bytes(self):
        auth = self.source / "auth.json"
        original = json.dumps({LEGACY: {"type": "api_key", "key": "fixture-private"}})
        auth.write_text(original)
        auth.chmod(0o600)
        (self.source / "models.json").write_text(json.dumps({
            "providers": {LEGACY: {"models": [{"id": "custom", "api": LEGACY}]}}
        }))
        blob = b"\x00\xff" + LEGACY.encode()
        (self.source / "extension-backup").write_bytes(blob)
        self.assertEqual(self.invoke().returncode, 0)
        self.assertFalse(self.destination.exists())
        result = self.invoke("--apply")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn("fixture-private", result.stdout + result.stderr)
        self.assertEqual(auth.read_text(), original)
        copied_auth = self.destination / "auth.json"
        self.assertEqual(copied_auth.stat().st_mode, auth.stat().st_mode)
        self.assertEqual(json.loads(copied_auth.read_bytes())["azure"]["key"], "fixture-private")
        models = json.loads((self.destination / "models.json").read_bytes())
        self.assertEqual(models["providers"]["azure"]["models"][0]["api"], LEGACY)
        self.assertEqual((self.destination / "extension-backup").read_bytes(), blob)
        self.assertNotEqual(self.invoke("--apply").returncode, 0)

    def test_refuses_ambiguous_profiles_before_publication(self):
        for name, content in [
            ("auth.json", '{"azure":{},"azure-openai-responses":{}}'),
            ("auth.json", '{"azure":{},"azure":{}}'),
            ("settings.json", '{"enabledModels":"azure/*"}'),
            ("settings.json", '{"packages":["npm:custom"]}'),
            ("sessions/old.jsonl", '{"type":"session","version":2}\n'),
            ("sessions/bad.jsonl", '{"type":"model_change"}\n'),
            ("extensions/custom.js", "export default () => {};"),
        ]:
            with self.subTest(file=name, content=content):
                path = self.source / name
                path.parent.mkdir(exist_ok=True)
                path.write_text(content)
                self.assertNotEqual(self.invoke("--apply").returncode, 0)
                self.assertFalse(self.destination.exists())
                self.assertEqual(path.read_text(), content)
                path.unlink()

    def test_refuses_nested_destination_and_cross_file_provider_collisions(self):
        nested = self.source / "new"
        self.assertNotEqual(self.invoke("--apply", destination=nested).returncode, 0)
        self.assertFalse(nested.exists())
        (self.source / "settings.json").write_text('{"defaultProvider":"azure"}')
        (self.source / "auth.json").write_text(json.dumps({LEGACY: {}}))
        self.assertNotEqual(self.invoke("--apply").returncode, 0)
        self.assertFalse(self.destination.exists())

    def test_copies_provider_scoped_compaction_limits(self):
        settings = {"compaction": {"modelOverrides": {
            LEGACY + "/custom": {"reserveTokens": 12345},
            "openai/other": {"keepRecentTokens": 4321},
        }}}
        path = self.source / "settings.json"
        original = json.dumps(settings)
        path.write_text(original)
        result = self.invoke("--apply")
        self.assertEqual(result.returncode, 0, result.stderr)
        copied = json.loads((self.destination / "settings.json").read_bytes())
        self.assertEqual(copied["compaction"]["modelOverrides"], {
            "azure/custom": {"reserveTokens": 12345},
            "openai/other": {"keepRecentTokens": 4321},
        })
        self.assertEqual(path.read_text(), original)

    def test_refuses_mixed_identities_in_compaction_and_usage(self):
        (self.source / "auth.json").write_text(json.dumps({LEGACY: {}}))
        for name, content in [
            ("settings.json", json.dumps({"compaction": {"modelOverrides": {
                "azure/custom": {"reserveTokens": 12345}}}})),
            ("sessions/mixed.jsonl", '{"type":"session","version":3}\n'
             '{"type":"usage","provider":"azure","model":"custom"}\n'),
        ]:
            with self.subTest(file=name):
                path = self.source / name
                path.parent.mkdir(exist_ok=True)
                path.write_text(content)
                self.assertNotEqual(self.invoke("--apply").returncode, 0)
                self.assertFalse(self.destination.exists())
                self.assertEqual(path.read_text(), content)
                path.unlink()

    @unittest.skipIf(os.name == "nt", "Windows symlink privilege varies")
    def test_refuses_links_and_special_files(self):
        path = self.source / "foreign"
        path.symlink_to(self.root / "absent")
        self.assertNotEqual(self.invoke("--apply").returncode, 0)
        path.unlink()
        os.mkfifo(path)
        self.assertNotEqual(self.invoke("--apply").returncode, 0)
        self.assertFalse(self.destination.exists())


if __name__ == "__main__":
    unittest.main()
