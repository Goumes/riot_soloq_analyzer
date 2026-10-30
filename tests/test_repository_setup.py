from __future__ import annotations

import hashlib
import io
import platform
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import setup_repository as setup


class RepositorySetupTests(unittest.TestCase):
    def test_download_with_wrong_digest_is_rejected_before_installation_or_execution(self):
        archive = b"untrusted executable content"
        release = {
            "version": "test",
            "assets": {
                "linux-x64": {
                    "filename": "gitleaks.tar.gz",
                    "sha256": hashlib.sha256(b"").hexdigest(),
                }
            },
        }
        with (
            tempfile.TemporaryDirectory() as directory,
            patch.object(setup, "ROOT", Path(directory)),
            patch.object(setup, "RELEASE", release),
            patch.object(platform, "system", return_value="Linux"),
            patch.object(platform, "machine", return_value="x86_64"),
            patch.object(setup.urllib.request, "urlopen", return_value=io.BytesIO(archive)),
            patch.object(setup.subprocess, "check_output") as execute,
            patch.object(setup.tarfile, "open") as extract,
        ):
            with self.assertRaisesRegex(RuntimeError, "SHA-256"):
                setup.install_scanner()
            execute.assert_not_called()
            extract.assert_not_called()
            self.assertFalse((Path(directory) / ".tools").exists())

    def test_existing_custom_hooks_are_preserved_without_downloading(self):
        with (
            patch.object(setup, "git", return_value=str(setup.ROOT)) as git,
            patch.object(setup.subprocess, "run") as config,
            patch.object(setup, "install_scanner") as install,
        ):
            config.return_value.stdout = ".custom-hooks\n"
            with self.assertRaisesRegex(RuntimeError, "hooks personalizados"):
                setup.main()
            install.assert_not_called()
            self.assertEqual(git.call_count, 1)

    def test_verified_existing_scanner_is_reused_without_network(self):
        with tempfile.TemporaryDirectory() as directory:
            binary = (
                Path(directory) / ".tools" / f"gitleaks-{setup.RELEASE['version']}" / "gitleaks"
            )
            binary.parent.mkdir(parents=True)
            binary.write_bytes(b"placeholder; never executed in this test")
            with (
                patch.object(setup, "ROOT", Path(directory)),
                patch.object(platform, "system", return_value="Linux"),
                patch.object(platform, "machine", return_value="x86_64"),
                patch.object(
                    setup.subprocess, "check_output", return_value=setup.RELEASE["version"]
                ),
                patch.object(setup.urllib.request, "urlopen") as download,
            ):
                self.assertEqual(setup.install_scanner(), binary)
                download.assert_not_called()


if __name__ == "__main__":
    unittest.main()
