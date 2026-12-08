---
name: java
description: Implement the selected Advent of Code agent solution in Java 25 with GraalVM, plain javac and dependency-free tests.
---

# Java

Use Java 25 and the standard library. Docker provides GraalVM JDK 25; this runner uses the JVM, not native-image compilation.

- Write `src/App.java` with `public static void main(String[] args)`. Accept mandatory `--part 1` or `--part 2`, read UTF-8 stdin and print exactly one answer line. Make parsing and each solver independently callable from tests.
- Keep classes in the default package, with `.java` files directly under `src/` and `tests/`. The host compiles them with `javac`; do not add Gradle, Maven, downloaded libraries or build scripts.
- Write `tests/AppTest.java` with a `main` method that runs real checks and throws `AssertionError` on failure. The runner enables assertions with `-ea`. Count the checks actually executed and, only after they all pass, print `Passed N tests.` with a positive integer in place of `N`. Do not catch assertion failures or print success before checks finish. You can put test helpers in additional Java files in `tests/`.
- Use your own small synthetic inputs, boundary cases and regression tests for part 1. Do not copy private input or the puzzle's examples into published tests.
- Prefer readable Java: records for meaningful value objects, switch expressions for alternatives and streams for natural transformations. Use loops when they express the algorithm more clearly. Avoid frameworks or classes that only forward calls.
- Use `long` for potentially large counts, sums and products; use `BigInteger` when the puzzle requires it. Consider overflow before multiplication, not only when storing the result.

The host generates the Dockerfile, compiles the code and runs `AppTest` during the image build. Your README should use `docker build -f days/NN/agent/Dockerfile -t advent-dayNN-agent .` from the repository root, then `docker run --rm -i advent-dayNN-agent --part 1 < /path/to/private/input.txt` (and `--part 2`).
