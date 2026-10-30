import tempfile
import unittest
from pathlib import Path

from dotenv import dotenv_values

from scripts.configure_coach import configure


class CoachSetupTests(unittest.TestCase):
    def test_setup_preserves_existing_keys_and_reuses_pairing_secret(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / ".dev.vars"
            existing = 'RIOT_API_KEY="synthetic-riot"\nUNRELATED_SETTING="preserved"\n'
            path.write_text(existing)
            self.assertTrue(configure(path))
            first = dotenv_values(path)
            self.assertEqual(first["RIOT_API_KEY"], "synthetic-riot")
            self.assertEqual(first["UNRELATED_SETTING"], "preserved")
            self.assertNotIn("APP_ENCRYPTION_KEY", first)
            self.assertGreaterEqual(len(first["SOLOQ_COACH_BRIDGE_TOKEN"]), 32)
            self.assertFalse(configure(path))
            self.assertEqual(first, dotenv_values(path))

    def test_invalid_public_callback_does_not_mutate_configuration(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / ".dev.vars"
            path.write_text('RIOT_API_KEY="synthetic"\n')
            before = path.read_bytes()
            with self.assertRaises(ValueError):
                configure(path, app_url="http://untrusted.invalid:5173")
            self.assertEqual(path.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
