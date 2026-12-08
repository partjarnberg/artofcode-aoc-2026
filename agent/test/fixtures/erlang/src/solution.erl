-module(solution).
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
