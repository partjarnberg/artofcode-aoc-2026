import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
import main


class T(unittest.TestCase):
    def test_part1(self):
        s = "A is at 0,0\nB is +4,-2 from A\nC is at 10,10\nSHOVEL is between B and C\nQ is at 1,1\n"
        self.assertEqual(main.part1(s), "7,4")

    def test_chain(self):
        s = "SHOVEL is +1,+1 from X\nX is between A and B\nA is at 2,2\nB is at 4,6\n"
        self.assertEqual(main.part1(s), "4,5")

    def test_duplicate_names(self):
        s = "X is between P and Q\nX is at 5,6\nP is at 1,1\n"
        self.assertEqual(main.part2(s), "5,6")

    def test_reverse(self):
        s = "A is +1,+2 from X\nA is at 3,3\n"
        self.assertEqual(main.part2(s), "2,1")

    def test_reverse_mid(self):
        s = "M is at 4,4\nM is between A and X\nA is at 2,2\n"
        self.assertEqual(main.part2(s), "6,6")

    def test_coupled_unknowns(self):
        s = ("X is between P and Q\nP is +2,+0 from Q\nX is +1,+1 from R\n"
             "R is at 9,9\nQ is +0,+0 from Q2\nQ2 is at 8,8\n")
        self.assertEqual(main.part2(s), "10,10")

    def test_unresolvable(self):
        with self.assertRaises(ValueError):
            main.part2("X is +1,+1 from Y\n")


if __name__ == "__main__":
    unittest.main()
