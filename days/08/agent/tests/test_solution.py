import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
from main import password, password_fast, solve1, solve2


class T(unittest.TestCase):
    def test_small(self):
        self.assertEqual(password("abc", 1, 4), "abca")
        self.assertEqual(password("abc", 4, 2), "ac")

    def test_parse(self):
        self.assertEqual(solve1("Seed: abc\nPassword start: 1\nPassword length: 4\n"), "abca")

    def test_fast_matches_slow(self):
        for seed in ("abcde", "smqnhbjc", "xy"):
            for start in (1, 3, 40, 500, 2000):
                self.assertEqual(password_fast(seed, start, 30), password(seed, start, 30))

    def test_part2_runs(self):
        r = solve2("Seed: abcde\nPassword start: 60\nPassword length: 8\n")
        self.assertEqual(len(r), 8)


if __name__ == "__main__":
    unittest.main()
