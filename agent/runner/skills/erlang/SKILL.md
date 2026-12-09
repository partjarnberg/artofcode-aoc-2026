---
name: erlang
description: Implement the selected Advent of Code agent solution in Erlang/OTP 29 using pure functions, EUnit and a stdin CLI.
---

# Erlang

Use Erlang/OTP 29 and its standard library, including EUnit. Do not add Hex packages, rebar3 or build scripts.

## Structure & CLI

- Write `src/solution.erl` with `-module(solution).` and exported `main/0`, plus exported `parse/1`, `solve_part1/1` and `solve_part2/1` (or equivalent) so tests can call parsing and each solver directly.
- Keep `main/0` thin: match `init:get_plain_arguments()` against `["--part", "1"]` or `["--part", "2"]`, read all of stdin until `eof`, dispatch to the solver and print exactly one answer line with `io:format`.
- Put `.erl` files directly under `src/` and `tests/`, with matching lowercase module and file names. The host compiles them with `erlc` and starts `erl -noshell -pa ... -s solution main -s init stop -extra --part N`.

## Code Style & Idiomatic OTP 29

- **Model data clearly:** Use `{X, Y}` tuples for simple coordinates and pairs, and maps (`#{...}`) for graphs, grids and structured domain state with 3+ fields. Add `-type` and `-spec` annotations on exported and key internal functions to document data shapes.
- **Flatten control flow:** Prefer pattern matching in function heads and `maybe ... ?= ... end` expressions over deeply nested `case` ladders. Let invalid inputs or broken puzzle invariants crash fast with descriptive function/case clauses rather than returning sentinel values like `-1` or `undefined`.
- **Use modern stdlib modules:**
    - Use the `sets` and `gb_sets` modules with the modern map-backed API (`sets:new([{version, 2}])` or OTP's default v2 sets) for visited tracking, and `queue` for FIFO BFS queues (never simulate a queue with `Acc ++ [Item]`).
    - Use map comprehensions (`#{K => V || ...}`), list comprehensions and `lists:foldl/3` for clean transformations.
- **Keep recursion clean and fast:** Use tail recursion with explicit accumulators for graph traversals, simulations and loops; prepend (`[Item | Acc]`) and `lists:reverse/1` when order matters.
- **Parse cleanly with binaries:** Prefer `binary:split/3` (with `[global, trim_all]`) and `binary_to_integer/1` at the parsing boundary, converting immediately into clean domain terms (integers, tuples, maps). Never call `list_to_atom/1` or `binary_to_atom/1` on puzzle input.
- **Stay sequential and pure:** Avoid spawning processes, ETS tables or the process dictionary unless a puzzle truly requires it—pure functions over immutable data are clearer and faster on a single-CPU runner with limited memory. (Note: Erlang integers already have arbitrary precision, so overflow handling is not needed.)

## Testing

- Write `tests/solution_tests.erl` with `-include_lib("eunit/include/eunit.hrl").` and real `_test/0` functions or `_test_/0` generators using `?assertEqual` / `?assertMatch`.
- The runner calls `eunit:test(solution_tests, [verbose])` and requires at least one successful test, with no skipped or cancelled tests. Additional helpers may live in other modules; invoke their tests from `solution_tests`.
- Test your own small synthetic cases and boundary conditions. Retain part 1 tests while implementing part 2. Never embed private input or copied puzzle examples in published tests.

## Docker & README

The host generates a Dockerfile that compiles modules and runs EUnit. Your README should use `docker build -f days/NN/agent/Dockerfile -t advent-dayNN-agent .` from the repository root, then `docker run --rm -i advent-dayNN-agent --part 1 < /path/to/private/input.txt` (and `--part 2`).