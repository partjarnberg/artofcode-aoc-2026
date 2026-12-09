---
name: java
description: Implement the selected Advent of Code agent solution in Java 25 with GraalVM, plain javac and dependency-free tests.
---

# Java

Use Java 25 and the standard library. Docker provides GraalVM JDK 25; this runner uses the JVM, not native-image compilation.

## Structure & CLI

- Write `src/App.java` with `public static void main(String[] args)`. Keep `main` thin: parse mandatory `--part 1` or `--part 2`, read UTF-8 stdin, dispatch to the solver and print exactly one answer line.
- Make parsing and each solver independently callable from tests (for example `parse(...)`, `solvePart1(...)`, `solvePart2(...)`).
- Keep classes in the default package, with `.java` files directly under `src/` and `tests/`. The host compiles them with `javac`; do not add Gradle, Maven, downloaded libraries or build scripts.

## Code Style & Design

- **Model the domain with `record`s:** Use small value records for coordinates, states and pairs (e.g., `record Point(int x, int y)` with small behavior methods like `plus`, `minus`, `neighbors`) and a puzzle-model record or class that owns its `static parse(...)` factory and solver methods. Avoid dumping all logic into giant static methods or juggling parallel arrays/lists by index—group related values into a `record` instead.
- **Write idiomatic Java 25:** Use `var` when the type is obvious, unnamed variables (`_`) for unused lambda parameters (e.g. `computeIfAbsent(k, _ -> new HashSet<>())`), sequenced collection methods (`getFirst()`, `getLast()`), `List.of`/`Map.of`/`Set.of` and switch expressions.
- **Use streams for pure transformations, loops for stateful algorithms:** Prefer plain `for`/`while` loops for graph traversals (BFS/DFS), DP and simulations. Never mutate external state inside stream operations (e.g. no `visited::add` inside `.filter(...)`), and avoid convoluted `Optional` chains when a clear `if` or `for` is simpler.
- **Pick the right standard collections:** Use `ArrayDeque` for queues and stacks (never `LinkedList`), and `HashSet`/`HashMap` unless sorted order is actually required.
- **Fail fast and avoid magic values:** Validate invariants explicitly (e.g. throw `IllegalStateException` or `IllegalArgumentException` with a clear message if no unique solution is found) rather than returning `-1` or `null`.
- **Prevent numeric overflow:** Use `long` for potentially large counts, sums and products; use `BigInteger` when the puzzle requires it. Consider overflow before multiplication, not only when storing the result.
- **Keep it lean:** Split non-trivial logic into short, well-named helper methods, but avoid unnecessary abstractions, frameworks or wrapper classes that only forward calls.

## Testing

- Write `tests/AppTest.java` with a `main` method that runs real checks and throws `AssertionError` on failure. The runner enables assertions with `-ea`.
- Count the checks actually executed and, only after they all pass, print `Passed N tests.` with a positive integer in place of `N`. Do not catch assertion failures or print success before checks finish. You can put test helpers in additional Java files in `tests/`.
- Use your own small synthetic inputs, boundary cases and regression tests for part 1. Do not copy private input or the puzzle's examples into published tests.

## Docker & README

The host generates the Dockerfile, compiles the code and runs `AppTest` during the image build. Your README should use `docker build -f days/NN/agent/Dockerfile -t advent-dayNN-agent .` from the repository root, then `docker run --rm -i advent-dayNN-agent --part 1 < /path/to/private/input.txt` (and `--part 2`).