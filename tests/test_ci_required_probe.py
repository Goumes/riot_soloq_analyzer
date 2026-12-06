import unittest


class CIRequiredCheckProbe(unittest.TestCase):
    def test_failure_blocks_the_pull_request(self):
        self.fail("Synthetic failure for the required GitHub Actions check")
