import os
import unittest
from src.main import solve

class SolutionTest(unittest.TestCase):
    def test_parts(self):
        self.assertEqual(solve(1, [4, 7]), 11)
        self.assertEqual(solve(2, [4, 7]), 22)

    def test_isolation(self):
        self.assertEqual(os.getuid(), 65532)
        for key in ('ANTHROPIC_API_KEY', 'AOC_SESSION', 'GH_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN'):
            self.assertNotIn(key, os.environ)
        with self.assertRaises(OSError):
            open('/app/forbidden.txt', 'w')
