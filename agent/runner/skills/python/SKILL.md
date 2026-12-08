---
name: python
description: Implement the selected Advent of Code agent solution in Python 3.15 with standard-library tests and a stdin CLI.
---

# Python

Use Python 3.15 and the standard library. The workspace is the selected day's `agent/` directory.

- Write `src/main.py`. Accept the mandatory arguments `--part 1` or `--part 2`, read stdin, and print exactly one answer line. Keep parsing and solving callable independently of the CLI; protect CLI execution with `if __name__ == "__main__":`.
- Put additional implementation modules under `src/`. Use `src` imports that work from the repository's day directory. No pip dependencies or generated files.
- Write `tests/test_solution.py` using `unittest`. The runner executes `python -m unittest discover -s tests -v`. Use your own small synthetic cases, include boundary cases and preserve tests for part 1 when implementing part 2. At least one real test must run; no skips or expected failures.
- Prefer descriptive names and straightforward functions. Use comprehensions and standard-library collections when they clarify the algorithm; avoid compressed tricks for reducing line count.
- Python integers have arbitrary precision. Still choose an algorithm whose running time and memory fit the input, rather than relying on brute force.

The host supplies Python in Docker and generates the Dockerfile. Your README should use `docker build -f days/NN/agent/Dockerfile -t advent-dayNN-agent .` from the repository root, then `docker run --rm -i advent-dayNN-agent --part 1 < /path/to/private/input.txt` (and `--part 2`).
