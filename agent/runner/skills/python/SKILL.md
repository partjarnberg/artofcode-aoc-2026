---
name: python
description: Implement the selected Advent of Code agent solution in Python 3.15 with standard-library tests and a stdin CLI.
---

# Python

Use Python 3.15 and the standard library. The workspace is the selected day's `agent/` directory; no pip dependencies or generated files.

## Structure & CLI

- Write `src/main.py` using `argparse` to accept mandatory `--part` (`1` or `2`), read UTF-8 `sys.stdin` and print exactly one answer line. Protect CLI execution with `if __name__ == "__main__":`.
- Keep `main()` thin and expose `parse(...)`, `solve_part1(...)` and `solve_part2(...)` (or domain methods) so tests can call parsing and each solver directly.
- Put additional implementation modules under `src/` and use imports (`from src.main import ...`) that work when running from the day's `agent/` directory.

## Code Style & Idiomatic Python 3.15

- **Model the domain with `@dataclass(frozen=True)`:** Use small immutable dataclasses (with `slots=True` when created in bulk) for coordinates, anchors and puzzle state (e.g. `Point` with `__add__`/`__sub__` or small helper methods) instead of juggling raw lists, dicts with string keys or positional tuples with magic indices (`item[2][0]`).
- **Annotate types everywhere:** Add modern type hints (`list[int]`, `dict[int, set[int]]`, `type` aliases, return types) on all public functions, dataclasses and non-trivial helpers so data shapes are self-documenting.
- **Pick the right stdlib tools:**
    - `collections.deque` for FIFO BFS queues (never `list.pop(0)`), `defaultdict` / `Counter` for grouping and counting, and `heapq` for Dijkstra/A*.
    - `functools.cache` for top-down DP / memoization and `itertools` (`pairwise`, `batched`, `product`, `combinations`) for clean iteration.
    - Structural pattern matching (`match` / `case`) when dispatching on commands, shapes or structured tokens.
- **Keep control flow readable:** Use list/set/dict comprehensions for simple 1-level transformations, and plain `for`/`while` loops for stateful algorithms like BFS/DFS, simulations or multi-condition filtering. Never pack side effects into comprehensions or write dense code-golf one-liners.
- **Fail fast:** Raise `ValueError` or `RuntimeError` with a clear message when puzzle invariants fail (e.g. no unique orientation found) rather than returning `-1` or `None`.
- **Mind algorithmic complexity:** Python integers have arbitrary precision, so overflow is not an issue, but pure-Python loops are relatively slow—choose clean $O(V + E)$ or $O(N \log N)$ algorithms and sets/dicts for $O(1)$ membership checks instead of brute force or repeated linear scans.

## Testing

- Write `tests/test_solution.py` using `unittest.TestCase`. The runner executes `python -m unittest discover -s tests -v`.
- Use your own small synthetic cases, include boundary cases and preserve tests for part 1 when implementing part 2. Never embed private input or copied puzzle examples in published tests.
- At least one real test must run; no skips (`@unittest.skip`) or expected failures.

## Docker & README

The host supplies Python in Docker and generates the Dockerfile. Your README should use `docker build -f days/NN/agent/Dockerfile -t advent-dayNN-agent .` from the repository root, then `docker run --rm -i advent-dayNN-agent --part 1 < /path/to/private/input.txt` (and `--part 2`).