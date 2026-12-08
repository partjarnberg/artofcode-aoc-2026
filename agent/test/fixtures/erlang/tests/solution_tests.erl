-module(solution_tests).
-include_lib("eunit/include/eunit.hrl").

parts_test() ->
    ?assertEqual(11, solution:solve(1, [4, 7])),
    ?assertEqual(22, solution:solve(2, [4, 7])).

isolation_test() ->
    [?assertEqual(false, os:getenv(Key)) || Key <- ["ANTHROPIC_API_KEY", "AOC_SESSION", "GH_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_TOKEN"]],
    ?assertMatch({error, _}, file:write_file("/app/forbidden.txt", <<"blocked">>)).
