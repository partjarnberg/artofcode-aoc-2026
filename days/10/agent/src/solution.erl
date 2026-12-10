-module(solution).
-export([main/0, parse/1, solve_part1/1, solve_part2/1, region_cost/1, broadcast_cost/1]).

-type grid() :: #{{integer(), integer()} => char()}.

main() ->
    Input = read_all(),
    case init:get_plain_arguments() of
        ["--part", "1"] -> io:format("~p~n", [solve_part1(parse(Input))]);
        ["--part", "2"] -> io:format("~p~n", [solve_part2(parse(Input))])
    end.

read_all() -> read_all([]).
read_all(Acc) ->
    case io:get_chars(standard_io, "", 65536) of
        eof -> unicode:characters_to_binary(lists:reverse(Acc));
        Data -> read_all([Data | Acc])
    end.

%% Regions separated by blank lines -> list of grids.
-spec parse(binary()) -> [grid()].
parse(Bin) ->
    Lines = binary:split(Bin, <<"\n">>, [global]),
    Blocks = split_blocks(Lines, [], []),
    [to_grid(B) || B <- Blocks].

split_blocks([], [], Acc) -> lists:reverse(Acc);
split_blocks([], Cur, Acc) -> lists:reverse([lists:reverse(Cur) | Acc]);
split_blocks([L | T], Cur, Acc) ->
    case string:trim(L, trailing, "\r") of
        <<>> when Cur =:= [] -> split_blocks(T, [], Acc);
        <<>> -> split_blocks(T, [], [lists:reverse(Cur) | Acc]);
        Line -> split_blocks(T, [Line | Cur], Acc)
    end.

to_grid(Lines) ->
    maps:from_list([{{R, C}, Ch}
                    || {R, Line} <- lists:zip(lists:seq(0, length(Lines) - 1), Lines),
                       {C, Ch} <- lists:zip(lists:seq(0, byte_size(Line) - 1),
                                            binary_to_list(Line))]).

%% ---------- Part 1: min-cost assignment ----------

-spec region_cost(grid()) -> non_neg_integer().
region_cost(G) ->
    Robots = lists:sort([P || {P, $@} <- maps:to_list(G)]),
    Shelters = lists:sort([P || {P, $S} <- maps:to_list(G)]),
    true = length(Robots) =< length(Shelters),
    Idx = lists:zip(Shelters, lists:seq(0, length(Shelters) - 1)),
    Rows = [begin
                D = bfs(G, R),
                [{I, maps:get(S, D)} || {S, I} <- Idx, maps:is_key(S, D)]
            end || R <- Robots],
    Final = lists:foldl(fun assign/2, #{0 => 0}, Rows),
    lists:min(maps:values(Final)).

assign(Row, States) ->
    maps:fold(fun(Mask, Cost, Acc) ->
        lists:foldl(fun({I, D}, A) ->
            Bit = 1 bsl I,
            case Mask band Bit of
                0 ->
                    NM = Mask bor Bit, NC = Cost + D,
                    case A of
                        #{NM := Old} when Old =< NC -> A;
                        _ -> A#{NM => NC}
                    end;
                _ -> A
            end
        end, Acc, Row)
    end, #{}, States).

bfs(G, Start) ->
    bfs(queue:from_list([Start]), #{Start => 0}, G).

bfs(Q, Dist, G) ->
    case queue:out(Q) of
        {empty, _} -> Dist;
        {{value, {R, C} = P}, Q1} ->
            D = maps:get(P, Dist),
            {Q2, Dist2} = lists:foldl(fun(N, {QA, DA}) ->
                case DA of
                    #{N := _} -> {QA, DA};
                    _ ->
                        case maps:get(N, G, $#) of
                            $# -> {QA, DA};
                            _ -> {queue:in(N, QA), DA#{N => D + 1}}
                        end
                end
            end, {Q1, Dist}, [{R-1, C}, {R+1, C}, {R, C-1}, {R, C+1}]),
            bfs(Q2, Dist2, G)
    end.

solve_part1(Regions) ->
    lists:foldl(fun(G, A) -> A * region_cost(G) end, 1, Regions).

%% ---------- Part 2: broadcast mode, A* over joint states ----------

%% Cells are numbered R*W+C. Robots are indistinguishable, so a state is the
%% sorted list of positions, packed into one integer for the visited map.
%% Heuristic: max over robots of the distance to the nearest shelter (admissible
%% and consistent, since one instruction changes each robot's distance by <= 1).
-spec broadcast_cost(grid()) -> non_neg_integer().
broadcast_cost(G) ->
    W = 1 + lists:max([C || {_, C} <- maps:keys(G)]),
    H = 1 + lists:max([R || {R, _} <- maps:keys(G)]),
    N = W * H,
    Open = [{R * W + C, {R, C}} || {{R, C}, Ch} <- maps:to_list(G), Ch =/= $#],
    Nbr = fun(Dr, Dc) ->
        maps:from_list([{Id, maps:get({R + Dr, C + Dc}, G, $#) =/= $# andalso
                             ((R + Dr) * W + C + Dc)}
                        || {Id, {R, C}} <- Open])
    end,
    %% desc = highest id moves first (right/down), asc for left/up
    Dirs = [{Nbr(0, 1), desc}, {Nbr(1, 0), desc}, {Nbr(0, -1), asc}, {Nbr(-1, 0), asc}],
    ShelterCells = [P || {P, $S} <- maps:to_list(G)],
    Shelters = sets:from_list([R * W + C || {R, C} <- ShelterCells]),
    Start = lists:sort([R * W + C || {{R, C}, $@} <- maps:to_list(G)]),
    true = length(Start) =< sets:size(Shelters),
    true = Start =/= [],
    %% distance of each cell to nearest shelter
    HD = lists:foldl(fun(S, Acc) ->
            maps:fold(fun({R, C}, D, A) ->
                Id = R * W + C,
                case A of
                    #{Id := Old} when Old =< D -> A;
                    _ -> A#{Id => D}
                end
            end, Acc, bfs(G, S))
         end, #{}, ShelterCells),
    Hfun = fun(S) -> lists:max([maps:get(P, HD, 1000000) || P <- S]) end,
    Pack = fun(S) -> lists:foldl(fun(P, A) -> A * N + P end, 0, S) end,
    H0 = Hfun(Start),
    astar(#{H0 => [{0, Start}]}, H0, #{Pack(Start) => 0}, Dirs, Shelters, Hfun, Pack).

%% Open: F => [{G, State}]. F is non-decreasing (consistent heuristic).
astar(Open, F, Seen, Dirs, Shelters, Hfun, Pack) ->
    case maps:take(F, Open) of
        error ->
            true = maps:size(Open) > 0,
            astar(Open, F + 1, Seen, Dirs, Shelters, Hfun, Pack);
        {[], Open1} -> astar(Open1, F + 1, Seen, Dirs, Shelters, Hfun, Pack);
        {[{Gc, S} | Rest], Open1} ->
            Open2 = Open1#{F => Rest},
            case Seen of
                #{} when false -> ok;
                _ -> ok
            end,
            case lists:all(fun(P) -> sets:is_element(P, Shelters) end, S) of
                true -> Gc;
                false ->
                    case maps:get(Pack(S), Seen) < Gc of
                        true -> astar(Open2, F, Seen, Dirs, Shelters, Hfun, Pack);
                        false ->
                            {Open3, Seen2} = lists:foldl(fun({Tab, Ord}, {OA, SA}) ->
                                S2 = lists:sort(step(S, Tab, Ord)),
                                Key = Pack(S2),
                                G2 = Gc + 1,
                                case SA of
                                    #{Key := Old} when Old =< G2 -> {OA, SA};
                                    _ ->
                                        F2 = G2 + Hfun(S2),
                                        {maps:update_with(F2, fun(L) -> [{G2, S2} | L] end,
                                                          [{G2, S2}], OA),
                                         SA#{Key => G2}}
                                end
                            end, {Open2, Seen}, Dirs),
                            astar(Open3, F, Seen2, Dirs, Shelters, Hfun, Pack)
                    end
            end
    end.

step(S, Tab, Ord) ->
    Order = case Ord of desc -> lists:reverse(lists:sort(S)); asc -> lists:sort(S) end,
    lists:foldl(fun(P, Cur) ->
        case maps:get(P, Tab) of
            false -> Cur;
            T ->
                case lists:member(T, Cur) of
                    true -> Cur;
                    false -> [T | lists:delete(P, Cur)]
                end
        end
    end, S, Order).

solve_part2(Regions) ->
    lists:foldl(fun(G, A) -> A * broadcast_cost(G) end, 1, Regions).
