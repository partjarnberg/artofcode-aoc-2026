---
name: zig
description: Implement the selected Advent of Code agent solution in Zig using the standard library, explicit allocators, built-in zig test and a stdin CLI.
---

# Zig

Use Zig **0.15.2** and `std`. Do not add `build.zig`, `build.zig.zon`, external packages or C dependencies; the host invokes `zig build-exe` and `zig test` directly.

## Structure & CLI

- Write `src/main.zig` with `pub fn main() !void`. Keep `main` thin: parse mandatory `--part 1` or `--part 2` via `std.process.argsAlloc`, read stdin with `std.fs.File.stdin().readToEndAlloc(allocator, max_bytes)`, dispatch to the solver and write exactly one answer line with `std.fs.File.stdout().writeAll(...)`. These APIs match the pinned compiler version.
- Expose `pub fn parse(...)`, `pub fn solvePart1(...)` and `pub fn solvePart2(...)` (accepting an `std.mem.Allocator`) so unit tests can call parsing and both solvers directly with `std.testing.allocator`.
- Put any helper files under `src/` and import them with `@import("...")`.

## Code Style & Idiomatic Zig

- **Manage memory explicitly and cleanly:** Accept `allocator: std.mem.Allocator` in functions that allocate. Pair allocations with `defer` / `errdefer` immediately, or use an `std.heap.ArenaAllocator` inside top-level solver calls when scratch structures share a single lifetime—making sure all memory is freed when `std.testing.allocator` checks for leaks in tests.
- **Model the domain with structs and tagged unions:** Define clear structs (e.g. `const Point = struct { x: i64, y: i64, pub fn plus(...) ... };`) and `union(enum)` / `enum` types with exhaustive `switch` expressions rather than raw arrays or magic integer codes.
- **Pick the right `std` containers:** Use `std.ArrayList` for dynamic lists and layer-by-layer BFS (or a ring buffer / index cursor over an `ArrayList` for FIFO queues), `std.AutoHashMap` for integer/struct keys, `std.StringHashMap` for slice keys and `std.PriorityQueue` for weighted searches.
- **Parse cleanly with `std.mem` and `std.fmt`:** Prefer zero-allocation iterators (`std.mem.tokenizeScalar`, `std.mem.splitScalar`, `std.mem.trim`) and `std.fmt.parseInt` at the parsing boundary.
- **Use Zig's error unions:** Propagate errors with `!` and `try`, and return explicit error values (e.g. `error.InvalidInput`, `error.NoUniqueOrientation`) instead of sentinel values like `-1` or unreachable undefined state.
- **Prevent numeric overflow:** Zig traps on integer overflow in safe modes (`Debug` / `ReleaseSafe`). Use `i64` / `u64` (or `i128`) for puzzle math, coordinates and accumulators, and reserve `usize` strictly for slice indices and lengths.

## Testing

- Write `tests/solution_tests.zig` importing the named module with `const solution = @import("solution");`. The host supplies `--dep solution -Mroot=tests/solution_tests.zig -Msolution=src/main.zig`; do not import `../src/main.zig` across module roots. Write tests using `test "..." { ... }` blocks and `std.testing.expectEqual` / `std.testing.expectEqualStrings`.
- Always pass `std.testing.allocator` into parsing and solver functions during tests so leak detection runs automatically.
- The host runs `zig test` during the Docker build and requires at least one passing test, with no `error.SkipZigTest`. Use your own small synthetic inputs, boundary cases and part 1 regression tests; never embed private input or copied puzzle examples.

## Docker & README

The host generates the Dockerfile, runs `zig test` during image build and compiles the binary with `zig build-exe src/main.zig -OReleaseFast`. Your README should use `docker build -f days/NN/agent/Dockerfile -t advent-dayNN-agent .` from the repository root, then `docker run --rm -i advent-dayNN-agent --part 1 < /path/to/private/input.txt` (and `--part 2`).