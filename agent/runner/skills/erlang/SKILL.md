---
name: erlang
description: Implement the selected Advent of Code agent solution in Erlang/OTP 29 using pure functions, EUnit and a stdin CLI.
---

# Erlang

Use Erlang/OTP 29 and its standard library, including EUnit. Do not add Hex packages, rebar3 or build scripts.

- Write `src/solution.erl` with `-module(solution).` and exported `main/0`. Read `init:get_plain_arguments()` as `["--part", "1"]` or `["--part", "2"]`. Read stdin until `eof`; output exactly one answer line with `io:format`. Keep parsing and solving in callable functions separate from `main/0`.
- Put `.erl` files directly under `src/` and `tests/`, with matching lowercase module and file names. The host compiles them with `erlc` and starts `erl -noshell -pa ... -s solution main -s init stop -extra --part N`.
- Write `tests/solution_tests.erl` with `-include_lib("eunit/include/eunit.hrl").` and real `_test/0` functions or `_test_/0` generators. The runner calls `eunit:test(solution_tests, [verbose])` and requires at least one successful test, with no skipped or cancelled tests. Additional helpers may live in other modules; invoke their tests from `solution_tests`.
- Test your own small synthetic cases and boundary conditions. Retain part 1 tests while implementing part 2. Never embed private input or copied puzzle examples in published tests.
- Prefer pattern matching, immutable state, maps and clear recursive functions. Use tail recursion for long traversals. Avoid repeated `Acc ++ [Item]`; prepend and reverse when accumulating lists.
- Choose charlists or binaries deliberately and convert at parsing boundaries. Do not create atoms from arbitrary input. Erlang integers have arbitrary precision.
- Processes are useful for independent concurrent work, but most puzzles are easier to follow as pure functions. The runner has one CPU and limited memory.

The host generates a Dockerfile that compiles modules and runs EUnit. Your README should use `docker build -f days/NN/agent/Dockerfile -t advent-dayNN-agent .` from the repository root, then `docker run --rm -i advent-dayNN-agent --part 1 < /path/to/private/input.txt` (and `--part 2`).
