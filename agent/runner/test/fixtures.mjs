import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const fixtures = {
  python: {
    "src/main.py": String.raw`import sys

def solve(part, numbers):
    return sum(numbers) * part

if __name__ == "__main__":
    print(solve(int(sys.argv[2]), map(int, sys.stdin.read().split())))
`,
    "tests/test_solution.py": String.raw`import unittest
from src.main import solve

class SolutionTest(unittest.TestCase):
    def test_parts(self):
        self.assertEqual(solve(1, [4, 7]), 11)
        self.assertEqual(solve(2, [4, 7]), 22)

`,
  },
  java: {
    "src/App.java": String.raw`import java.nio.charset.StandardCharsets;
import java.util.Arrays;

public class App {
    static long solve(int part, String input) {
        return Arrays.stream(input.trim().split("\\s+")).mapToLong(Long::parseLong).sum() * part;
    }

    public static void main(String[] args) throws Exception {
        String input = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        System.out.println(solve(Integer.parseInt(args[1]), input));
    }
}
`,
    "tests/AppTest.java": String.raw`public class AppTest {
    public static void main(String[] args) {
        assert App.solve(1, "4 7") == 11;
        assert App.solve(2, "4 7") == 22;
        System.out.println("Passed 2 tests.");
    }
}
`,
  },
  erlang: {
    "src/solution.erl": String.raw`-module(solution).
-export([main/0, solve/2]).

solve(Part, Numbers) -> lists:sum(Numbers) * Part.

main() ->
    ["--part", Part] = init:get_plain_arguments(),
    Input = read_input([]),
    Numbers = [list_to_integer(Token) || Token <- string:lexemes(Input, " \n\r\t")],
    io:format("~B~n", [solve(list_to_integer(Part), Numbers)]).

read_input(Lines) ->
    case io:get_line("") of
        eof -> lists:flatten(lists:reverse(Lines));
        Line -> read_input([Line | Lines])
    end.
`,
    "tests/solution_tests.erl": String.raw`-module(solution_tests).
-include_lib("eunit/include/eunit.hrl").

parts_test() ->
    ?assertEqual(11, solution:solve(1, [4, 7])),
    ?assertEqual(22, solution:solve(2, [4, 7])).
`,
  },
  rust: {
    "src/main.rs": String.raw`use std::io::{self, Read};

pub fn solve(part: i64, input: &str) -> i64 {
    input.split_whitespace().map(|n| n.parse::<i64>().unwrap()).sum::<i64>() * part
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    assert_eq!(args[1], "--part");
    let mut input = String::new();
    io::stdin().read_to_string(&mut input).unwrap();
    println!("{}", solve(args[2].parse().unwrap(), &input));
}

#[cfg(test)]
#[path = "../tests/solution_tests.rs"]
mod solution_tests;
`,
    "tests/solution_tests.rs": String.raw`#[test]
fn both_parts() {
    assert_eq!(crate::solve(1, "4 7"), 11);
    assert_eq!(crate::solve(2, "4 7"), 22);
}
`,
  },
  zig: {
    "src/main.zig": String.raw`const std = @import("std");

pub fn solve(allocator: std.mem.Allocator, part: i64, input: []const u8) !i64 {
    _ = allocator;
    var numbers = std.mem.tokenizeAny(u8, input, " \n\r\t");
    var total: i64 = 0;
    while (numbers.next()) |number| total += try std.fmt.parseInt(i64, number, 10);
    return total * part;
}

pub fn main() !void {
    const allocator = std.heap.page_allocator;
    const args = try std.process.argsAlloc(allocator);
    defer std.process.argsFree(allocator, args);
    if (args.len != 3 or !std.mem.eql(u8, args[1], "--part")) return error.InvalidArguments;
    const input = try std.fs.File.stdin().readToEndAlloc(allocator, 1_000_000);
    defer allocator.free(input);
    const answer = try solve(allocator, try std.fmt.parseInt(i64, args[2], 10), input);
    var buffer: [64]u8 = undefined;
    const output = try std.fmt.bufPrint(&buffer, "{d}\n", .{answer});
    try std.fs.File.stdout().writeAll(output);
}
`,
    "tests/solution_tests.zig": String.raw`const std = @import("std");
const solution = @import("solution");

test "both parts" {
    try std.testing.expectEqual(@as(i64, 11), try solution.solve(std.testing.allocator, 1, "4 7"));
    try std.testing.expectEqual(@as(i64, 22), try solution.solve(std.testing.allocator, 2, "4 7"));
}
`,
  },
};

export async function writeFixture(root, language) {
  const files = {
    ...fixtures[language],
    "README.md": "Synthetic runtime fixture; no AoC material.\n",
  };
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
}
