const std = @import("std");
const solution = @import("solution");

// 3x3 rooms; "T" is all-open straight corridors, template of all T.
const open_room =
    \\Room "T":
    \\
    \\TTT
    \\TTT
    \\TTT
    \\
    \\#.#
    \\...
    \\#.#
    \\
;

test "single level straight corridor" {
    // 3 rooms of width 3 side by side: path along middle row = 9 cells => 8 steps
    const r = try solution.solveLevels(std.testing.allocator, open_room, 1);
    try std.testing.expectEqual(@as(i64, 8), r);
}

test "two levels" {
    // 27 cells wide => 26 steps
    const r = try solution.solveLevels(std.testing.allocator, open_room, 2);
    try std.testing.expectEqual(@as(i64, 26), r);
}
