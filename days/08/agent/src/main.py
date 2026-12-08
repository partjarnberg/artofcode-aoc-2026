import argparse
import re
import sys
from math import isqrt

OFFSET = 100000000000000


def parse(text):
    seed = re.search(r"Seed:\s*(\S+)", text).group(1)
    start = int(re.search(r"start:\s*(\d+)", text).group(1))
    length = int(re.search(r"length:\s*(\d+)", text).group(1))
    return seed, start, length


def password(seed, start, length):
    s = list(seed)
    need = start - 1 + length
    n = 1
    while len(s) < need:
        s.extend(reversed(s[n - 1:2 * n - 1]))
        n += 1
    return "".join(s[start - 1:start - 1 + length])


def letter_at(seed, p):
    """Letter at 1-indexed position p of the infinitely extended string."""
    l0 = len(seed)
    while p > l0:
        # smallest n with l0 + n(n+1)/2 >= p
        t = p - l0
        n = max(1, (isqrt(8 * t + 1) - 1) // 2)
        while n * (n + 1) // 2 < t:
            n += 1
        while n > 1 and (n - 1) * n // 2 >= t:
            n -= 1
        j = t - (n - 1) * n // 2
        p = 2 * n - j
    return seed[p - 1]


def password_fast(seed, start, length):
    return "".join(letter_at(seed, start + i) for i in range(length))


def solve1(text):
    return password(*parse(text))


def solve2(text):
    seed, start, length = parse(text)
    return password_fast(seed, start + OFFSET, length)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--part", type=int, required=True, choices=[1, 2])
    a = ap.parse_args()
    text = sys.stdin.read()
    print(solve1(text) if a.part == 1 else solve2(text))


if __name__ == "__main__":
    main()
