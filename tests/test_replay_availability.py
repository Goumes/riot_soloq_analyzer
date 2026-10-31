"""Replay permissions follow the client's states, including terminal failures."""

import unittest

from riot_companion.replay_policy import availability


class ReplayPolicyTests(unittest.TestCase):
    def test_only_confirmed_client_actions_are_permitted(self):
        config = {"isReplaysEnabled": True}
        cases = {
            "download": (True, False, False),
            "retryDownload": (True, False, False),
            "watch": (False, True, False),
            "checking": (False, False, True),
            "found": (False, False, True),
            "downloading": (False, False, True),
            "missingOrExpired": (False, False, False),
            "incompatible": (False, False, False),
            "lost": (False, False, False),
            "unsupported": (False, False, False),
            "error": (False, False, False),
            "futureState": (False, False, False),
        }
        for state, expected in cases.items():
            with self.subTest(state=state):
                result = availability(state, None, config)
                self.assertEqual(
                    tuple(result[key] for key in ("can_download", "can_watch", "should_poll")),
                    expected,
                )

    def test_expiry_and_client_conditions_override_apparently_available_state(self):
        expired = availability("download", "REPLAY_EXPIRED", {"isReplaysEnabled": True})
        self.assertFalse(expired["can_download"])
        self.assertEqual(expired["availability"], "expired")
        for config in (
            {},
            {"isReplaysEnabled": False},
            {
                "isReplaysEnabled": True,
                "isReplaysForMatchHistoryEnabled": False,
            },
            {"isReplaysEnabled": True, "isPatching": True},
        ):
            with self.subTest(config=config):
                self.assertFalse(availability("download", None, config)["can_download"])
        for flag in ("isPlayingGame", "isPlayingReplay", "isInTournament"):
            with self.subTest(flag=flag):
                config = {"isReplaysEnabled": True, flag: True}
                self.assertFalse(availability("watch", None, config)["can_watch"])
                self.assertTrue(availability("download", None, config)["can_download"])

    def test_terminal_reasons_are_not_hidden_by_temporary_client_conditions(self):
        result = availability("missingOrExpired", None, {"isPatching": True})
        self.assertEqual(result["availability"], "expired")
        self.assertFalse(result["should_poll"])
