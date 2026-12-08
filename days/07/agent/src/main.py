import argparse
import re
import sys
from fractions import Fraction

ZERO = Fraction(0)


def parse(text):
    """Returnerar linjära ekvationer (koefficienter, konstant) med sum(c*v)+konst = 0.

    Samma namn kan förekomma flera gånger; varje rad är en ekvation.
    """
    eqs = []

    def add(terms, const):
        co = {}
        for v, c in terms:
            co[v] = co.get(v, ZERO) + c
        co = {v: c for v, c in co.items() if c != 0}
        eqs.append((co, (Fraction(const[0]), Fraction(const[1]))))

    for line in text.splitlines():
        line = line.strip()
        m = re.fullmatch(r"(\w+) is at ([-+]?\d+),([-+]?\d+)", line)
        if m:
            add([(m[1], 1)], (-int(m[2]), -int(m[3])))
            continue
        m = re.fullmatch(r"(\w+) is ([-+]?\d+),([-+]?\d+) from (\w+)", line)
        if m:
            add([(m[1], 1), (m[4], -1)], (-int(m[2]), -int(m[3])))
            continue
        m = re.fullmatch(r"(\w+) is between (\w+) and (\w+)", line)
        if m:
            add([(m[1], 2), (m[2], -1), (m[3], -1)], (0, 0))
    return eqs


def resolve(eqs, name):
    """Gauss-eliminering med Fraction. Returnerar (x, y) eller None."""
    solved = {}  # var -> (coeffs, const): var = sum(c*v) + const

    def reduce(co, const):
        co = dict(co)
        cx, cy = const
        while True:
            hit = [v for v in co if v in solved]
            if not hit:
                return co, (cx, cy)
            v = hit[0]
            c = co.pop(v)
            sco, (sx, sy) = solved[v]
            for w, k in sco.items():
                nv = co.get(w, ZERO) + c * k
                if nv == 0:
                    co.pop(w, None)
                else:
                    co[w] = nv
            cx += c * sx
            cy += c * sy

    for co, const in eqs:
        co, (cx, cy) = reduce(co, const)
        if not co:
            continue
        v = next(iter(co))
        c = co.pop(v)
        # c*v + rest + const = 0  ->  v = -(rest + const)/c
        solved[v] = ({w: -k / c for w, k in co.items()}, (-cx / c, -cy / c))

    if name not in solved:
        return None
    co, (x, y) = reduce({name: Fraction(1)}, (ZERO, ZERO))
    if co:
        return None
    return x, y


def fmt(v):
    return str(v.numerator) if v.denominator == 1 else str(float(v))


def locate(text, name):
    p = resolve(parse(text), name)
    if p is None:
        raise ValueError(f"{name} cannot be resolved")
    return f"{fmt(p[0])},{fmt(p[1])}"


def part1(text):
    return locate(text, "SHOVEL")


def part2(text):
    return locate(text, "X")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--part", type=int, required=True, choices=[1, 2])
    a = ap.parse_args()
    text = sys.stdin.read()
    print(part1(text) if a.part == 1 else part2(text))


if __name__ == "__main__":
    main()
