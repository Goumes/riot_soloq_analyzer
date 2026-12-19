import json
import unittest
from pathlib import Path

from coach_bridge.tools import validate_arguments


class PersonalProposalTest(unittest.TestCase):
    def test_proposal(self):
        path = Path(__file__).parents[1] / "web/tests/fixtures/personal-proposal.json"
        goal = json.loads(path.read_text(encoding="utf-8"))
        self.assertNotIn("review_after_games", validate_arguments("propose_goal", goal))
        measure = {
            "unit": "muertes",
            "reference": 3,
            "minimumGames": 2,
            "target": {"direction": "down", "threshold": 1},
            "rule": {"source": "metric", "metric": "deaths", "aggregate": "mean"},
        }
        goal["terms"]["measure"] = measure
        validate_arguments("save_training_plan", {"goals": [goal]})
        del goal["terms"]["question"]
        validate_arguments("propose_goal", goal)
        with self.assertRaises(ValueError):
            validate_arguments(
                "propose_goal",
                {**goal, "terms": {**goal["terms"], "measure": {**measure, "unit": "oro"}}},
            )
        measure["rule"]["aggregate"] = "proportion"
        with self.assertRaises(ValueError):
            validate_arguments("propose_goal", goal)
