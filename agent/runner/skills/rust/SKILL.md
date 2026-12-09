---
name: rust
description: Implement the selected Advent of Code agent solution in Rust (2024 edition) with plain rustc, built-in unit tests and a stdin CLI.
---

# Rust

Use Rust **1.100.1** (2024 edition) and the standard library (`std`). Do not add `Cargo.toml`, external crates or build scripts; the host compiles directly with `rustc`.

## Structure & CLI

- Write `src/main.rs` as the crate root (`rustc --edition=2024 src/main.rs`). Keep `main()` thin: parse mandatory `--part 1` or `--part 2` from `std::env::args()`, read all of UTF-8 `std::io::stdin()`, dispatch to the solver and print exactly one answer line.
- Expose public parsing and solver entry points (`pub fn parse(...)`, `pub fn solve_part1(...)`, `pub fn solve_part2(...)` or methods on a domain struct) so tests can call them directly without invoking the CLI.
- Additional modules may live in `src/` and be declared with `mod ...;` from `src/main.rs`.

## Code Style & Idiomatic Rust

- **Model the domain with structs and enums:** Define small value types (`#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)] struct Point { x: i64, y: i64 }`) with clear helper methods (or `std::ops::{Add, Sub}`) and enums for directions, tokens and states instead of raw `(i64, i64)` tuples or stringly-typed flags.
- **Keep ownership simple:** Prefer `Copy` value structs, slices (`&[T]`, `&str`) and indices/IDs (`usize`, `u32`, `i64`) over self-referential lifetimes, `Rc<RefCell<...>>` or `unsafe`. Never use `unsafe`.
- **Balance iterators and loops:** Use iterator chains (`.map()`, `.filter()`, `.collect()`) for clean data transformations and parsing, and plain `for`/`while let` loops for stateful algorithms like BFS (`while let Some(node) = queue.pop_front()`), DFS and simulations. Avoid deeply nested combinator chains with side effects.
- **Pick the right `std::collections`:** Use `VecDeque` for FIFO BFS queues, `HashMap`/`HashSet` (or `Vec` indexing when node IDs are dense `0..N`) for graphs and visited sets, and `BinaryHeap` (with `std::cmp::Reverse` for min-heaps) for Dijkstra/A*.
- **Handle errors and invariants cleanly:** Return `Result<T, String>` (or `Option<T>`) at parsing boundaries, and fail fast with descriptive `expect("...")` or `panic!("...")` messages if puzzle invariants are violated rather than returning sentinel values like `-1`.
- **Prevent integer overflow:** Use `i64` / `u64` (or `i128` when needed) for coordinates, counts, sums and products; only use `usize` for collection indexing.

## Testing

- Write `tests/solution_tests.rs` (included via `#[cfg(test)] #[path = "../tests/solution_tests.rs"] mod solution_tests;` at the bottom of `src/main.rs`) with real `#[test]` functions using `assert_eq!` / `assert!`.
- The host compiles and runs `rustc --edition=2024 --test src/main.rs -o test_runner && ./test_runner` and requires at least one passing test, with no `#[ignore]` attributes.
- Test your own small synthetic cases, boundary conditions and part 1 regressions when implementing part 2. Never embed private input or copied puzzle examples in published tests.

## Docker & README

The host generates the Dockerfile, runs the test binary during image build and compiles the optimized solver (`rustc --edition=2024 -O src/main.rs`). Your README should use `docker build -f days/NN/agent/Dockerfile -t advent-dayNN-agent .` from the repository root, then `docker run --rm -i advent-dayNN-agent --part 1 < /path/to/private/input.txt` (and `--part 2`).