import json
import unittest
from pathlib import Path
from unittest.mock import patch

from coach_bridge.tools import call_tool, validate_arguments

FIXTURE_PATH = (
    Path(__file__).resolve().parents[1]
    / "web"
    / "tests"
    / "fixtures"
    / "coach-pattern-contract.json"
)


class CoachToolContractTests(unittest.TestCase):
    def test_bridge_accepts_an_integral_json_number_with_a_decimal_point(self):
        fixture = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
        arguments = json.loads(fixture["integralDecimalArguments"])
        self.assertIsInstance(arguments["limit"], float)
        self.assertEqual(validate_arguments(fixture["tool"], arguments), arguments)

    def test_pattern_tool_accepts_only_compatible_arguments(self):
        fixture = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
        for case in fixture["cases"]:
            with self.subTest(case=case["name"]):
                arguments = case["arguments"]
                if case["expectedExamples"] is None:
                    with self.assertRaises(ValueError):
                        validate_arguments(fixture["tool"], arguments)
                else:
                    self.assertEqual(validate_arguments(fixture["tool"], arguments), arguments)

    def test_bridge_constructs_the_callback_envelope(self):
        fixture = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
        arguments = fixture["cases"][0]["arguments"]
        request = {**fixture["request"], "name": fixture["tool"], "arguments": arguments}
        url = "http://127.0.0.1:5173/api/coach/tools"
        with patch("coach_bridge.tools.post_json", return_value={"result": {}}) as send:
            self.assertEqual(
                call_tool(
                    url,
                    "synthetic-token",
                    request["thread_id"],
                    fixture["tool"],
                    arguments,
                    request["run_id"],
                ),
                {},
            )
        send.assert_called_once_with(url, "synthetic-token", request)
