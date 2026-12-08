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
    "tests/test_solution.py": String.raw`import os
import unittest
from src.main import solve

class SolutionTest(unittest.TestCase):
    def test_parts(self):
        self.assertEqual(solve(1, [4, 7]), 11)
        self.assertEqual(solve(2, [4, 7]), 22)

    def test_isolation(self):
        self.assertEqual(os.getuid(), 65532)
        for key in ('ANTHROPIC_API_KEY', 'AOC_SESSION', 'GH_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN'):
            self.assertNotIn(key, os.environ)
        with self.assertRaises(OSError):
            open('/app/forbidden.txt', 'w')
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
    "tests/AppTest.java": String.raw`import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class AppTest {
    public static void main(String[] args) throws Exception {
        assert App.solve(1, "4 7") == 11;
        assert App.solve(2, "4 7") == 22;
        for (String key : new String[]{"ANTHROPIC_API_KEY", "AOC_SESSION", "GH_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_TOKEN"}) {
            assert System.getenv(key) == null;
        }
        try {
            Files.writeString(Path.of("/app/forbidden.txt"), "blocked");
            throw new AssertionError("Workspace must be read only");
        } catch (IOException expected) {
            System.out.println("Passed 7 tests.");
        }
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

isolation_test() ->
    [?assertEqual(false, os:getenv(Key)) || Key <- ["ANTHROPIC_API_KEY", "AOC_SESSION", "GH_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_TOKEN"]],
    ?assertMatch({error, _}, file:write_file("/app/forbidden.txt", <<"blocked">>)).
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
