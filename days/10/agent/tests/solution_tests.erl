-module(solution_tests).
-include_lib("eunit/include/eunit.hrl").

single_test() ->
    [G] = solution:parse(<<"#####\n#@.S#\n#####\n">>),
    ?assertEqual(2, solution:region_cost(G)).

assignment_test() ->
    [G] = solution:parse(<<"#####\n#@@S#\n#..S#\n#####\n">>),
    ?assertEqual(4, solution:region_cost(G)).

product_test() ->
    In = <<"#####\n#@.S#\n#####\n\n######\n#@..S#\n######\n">>,
    ?assertEqual(6, solution:solve_part1(solution:parse(In))).

bcast_single_test() ->
    [G] = solution:parse(<<"#####\n#@.S#\n#####\n">>),
    ?assertEqual(2, solution:broadcast_cost(G)).

bcast_wall_test() ->
    [G] = solution:parse(<<"#####\n#@S.#\n#.@S#\n#####\n">>),
    ?assertEqual(1, solution:broadcast_cost(G)).

bcast_follow_test() ->
    %% robots in a row move together without overlapping
    [G] = solution:parse(<<"######\n#@@SS#\n######\n">>),
    ?assertEqual(2, solution:broadcast_cost(G)).

bcast_product_test() ->
    In = <<"#####\n#@.S#\n#####\n\n#####\n#@.S#\n#####\n">>,
    ?assertEqual(4, solution:solve_part2(solution:parse(In))).
