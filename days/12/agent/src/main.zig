const std = @import("std");

const INF: i64 = 1 << 60;
// Portal indices: 0=L 1=T 2=R 3=B 4=SL(any left-edge door) 5=SR(any right-edge door)
const Matrix = [6][6]i64;
const L = 0;
const T = 1;
const R = 2;
const B = 3;
const SL = 4;
const SR = 5;

pub const Room = struct {
    tmpl: [][]const u8,
    map: [][]const u8,
};

pub const Workshop = struct {
    arena: std.heap.ArenaAllocator,
    rooms: [256]?Room,
    n: usize,

    pub fn deinit(self: *Workshop) void {
        self.arena.deinit();
    }
};

pub fn parse(allocator: std.mem.Allocator, input: []const u8) !Workshop {
    var ws = Workshop{ .arena = std.heap.ArenaAllocator.init(allocator), .rooms = [_]?Room{null} ** 256, .n = 0 };
    errdefer ws.arena.deinit();
    const a = ws.arena.allocator();
    var lines: std.ArrayList([]const u8) = .empty;
    var it = std.mem.splitScalar(u8, input, '\n');
    while (it.next()) |ln| try lines.append(a, std.mem.trimRight(u8, ln, "\r"));
    var i: usize = 0;
    while (i < lines.items.len) {
        const ln = lines.items[i];
        if (!std.mem.startsWith(u8, ln, "Room \"")) {
            i += 1;
            continue;
        }
        if (ln.len < 8) return error.InvalidInput;
        const name = ln[6];
        i += 1;
        var blocks: [2][][]const u8 = undefined;
        for (0..2) |b| {
            while (i < lines.items.len and lines.items[i].len == 0) i += 1;
            const start = i;
            while (i < lines.items.len and lines.items[i].len > 0) i += 1;
            blocks[b] = lines.items[start..i];
        }
        const n = blocks[0].len;
        if (n == 0 or blocks[1].len != n) return error.InvalidInput;
        for (blocks) |blk| for (blk) |r| if (r.len != n) return error.InvalidInput;
        if (ws.n != 0 and ws.n != n) return error.InvalidInput;
        ws.n = n;
        ws.rooms[name] = Room{ .tmpl = blocks[0], .map = blocks[1] };
    }
    if (ws.n == 0) return error.InvalidInput;
    return ws;
}

fn bfs(allocator: std.mem.Allocator, map: []const []const u8, sr: usize, sc: usize, dist: []i64) !void {
    const n = map.len;
    @memset(dist, INF);
    var q: std.ArrayList(usize) = .empty;
    defer q.deinit(allocator);
    dist[sr * n + sc] = 0;
    try q.append(allocator, sr * n + sc);
    var h: usize = 0;
    while (h < q.items.len) : (h += 1) {
        const cur = q.items[h];
        const r = cur / n;
        const c = cur % n;
        const d = dist[cur];
        const dr = [4]i64{ -1, 1, 0, 0 };
        const dc = [4]i64{ 0, 0, -1, 1 };
        for (0..4) |k| {
            const nr = @as(i64, @intCast(r)) + dr[k];
            const nc = @as(i64, @intCast(c)) + dc[k];
            if (nr < 0 or nc < 0 or nr >= n or nc >= n) continue;
            const idx = @as(usize, @intCast(nr)) * n + @as(usize, @intCast(nc));
            if (map[@intCast(nr)][@intCast(nc)] != '.' or dist[idx] != INF) continue;
            dist[idx] = d + 1;
            try q.append(allocator, idx);
        }
    }
}

fn baseMatrix(allocator: std.mem.Allocator, map: []const []const u8) !Matrix {
    const n = map.len;
    var cells: [4]usize = undefined;
    var cnt = [4]usize{ 0, 0, 0, 0 };
    for (0..n) |k| {
        if (map[k][0] == '.') {
            cells[L] = k * n;
            cnt[L] += 1;
        }
        if (map[0][k] == '.') {
            cells[T] = k;
            cnt[T] += 1;
        }
        if (map[k][n - 1] == '.') {
            cells[R] = k * n + n - 1;
            cnt[R] += 1;
        }
        if (map[n - 1][k] == '.') {
            cells[B] = (n - 1) * n + k;
            cnt[B] += 1;
        }
    }
    for (cnt) |c| if (c != 1) return error.InvalidInput;
    const dist = try allocator.alloc(i64, n * n);
    defer allocator.free(dist);
    var m: Matrix = undefined;
    for (&m) |*row| @memset(row, INF);
    for (0..4) |p| {
        try bfs(allocator, map, cells[p] / n, cells[p] % n, dist);
        for (0..4) |q| m[p][q] = dist[cells[q]];
    }
    for (0..4) |q| m[q][SR] = m[q][R];
    for (0..4) |q| m[SL][q] = m[L][q];
    m[SL][SR] = m[L][R];
    m[SL][SL] = 0;
    return m;
}

const Item = struct { d: i64, node: usize };
fn lessItem(_: void, x: Item, y: Item) std.math.Order {
    return std.math.order(x.d, y.d);
}

fn expand(allocator: std.mem.Allocator, tmpl: []const []const u8, cur: *const [256]?Matrix) !Matrix {
    const n = tmpl.len;
    const total = n * n * 6;
    const dist = try allocator.alloc(i64, total);
    defer allocator.free(dist);
    var m: Matrix = undefined;
    for (&m) |*row| @memset(row, INF);
    for (0..5) |src| {
        @memset(dist, INF);
        var pq = std.PriorityQueue(Item, void, lessItem).init(allocator, {});
        defer pq.deinit();
        var starts: std.ArrayList(usize) = .empty;
        defer starts.deinit(allocator);
        switch (src) {
            L => try starts.append(allocator, (n / 2 * n + 0) * 6 + L),
            T => try starts.append(allocator, (0 * n + n / 2) * 6 + T),
            R => try starts.append(allocator, (n / 2 * n + n - 1) * 6 + R),
            B => try starts.append(allocator, ((n - 1) * n + n / 2) * 6 + B),
            SL => for (0..n) |r| try starts.append(allocator, (r * n) * 6 + SL),
            else => unreachable,
        }
        for (starts.items) |s| {
            dist[s] = 0;
            try pq.add(.{ .d = 0, .node = s });
        }
        while (pq.removeOrNull()) |it| {
            if (it.d > dist[it.node]) continue;
            const cell = it.node / 6;
            const p = it.node % 6;
            const r = cell / n;
            const c = cell % n;
            const mat = cur[tmpl[r][c]] orelse return error.InvalidInput;
            if (p != SR) {
                for (0..6) |q| {
                    if (q == p or q == SL) continue;
                    const w = mat[p][q];
                    if (w >= INF) continue;
                    try relax(&pq, dist, cell * 6 + q, it.d + w);
                }
            }
            switch (p) {
                L => if (c > 0) try relax(&pq, dist, (cell - 1) * 6 + R, it.d + 1),
                R => if (c + 1 < n) try relax(&pq, dist, (cell + 1) * 6 + L, it.d + 1),
                T => if (r > 0) try relax(&pq, dist, (cell - n) * 6 + B, it.d + 1),
                B => if (r + 1 < n) try relax(&pq, dist, (cell + n) * 6 + T, it.d + 1),
                else => {},
            }
        }
        m[src][L] = dist[(n / 2 * n) * 6 + L];
        m[src][T] = dist[(n / 2) * 6 + T];
        m[src][R] = dist[(n / 2 * n + n - 1) * 6 + R];
        m[src][B] = dist[((n - 1) * n + n / 2) * 6 + B];
        var best: i64 = INF;
        for (0..n) |r| best = @min(best, dist[(r * n + n - 1) * 6 + SR]);
        m[src][SR] = best;
    }
    m[SL][SL] = 0;
    return m;
}

fn relax(pq: *std.PriorityQueue(Item, void, lessItem), dist: []i64, node: usize, d: i64) !void {
    if (d < dist[node]) {
        dist[node] = d;
        try pq.add(.{ .d = d, .node = node });
    }
}

pub fn solveLevels(allocator: std.mem.Allocator, input: []const u8, levels: usize) !i64 {
    var ws = try parse(allocator, input);
    defer ws.deinit();
    if (ws.n % 2 == 0) return error.InvalidInput;
    var cur: [256]?Matrix = [_]?Matrix{null} ** 256;
    for (0..256) |k| if (ws.rooms[k]) |room| {
        cur[k] = try baseMatrix(allocator, room.map);
    };
    var lvl: usize = 1;
    while (lvl < levels) : (lvl += 1) {
        var next: [256]?Matrix = [_]?Matrix{null} ** 256;
        for (0..256) |k| if (ws.rooms[k]) |room| {
            next[k] = try expand(allocator, room.tmpl, &cur);
        };
        cur = next;
    }
    const t = ws.rooms['T'] orelse return error.InvalidInput;
    const res = (try expand(allocator, t.tmpl, &cur))[SL][SR];
    if (res >= INF) return error.NoPath;
    return res;
}

/// Initial map plus eight expansions => T is a level-9 room.
pub fn solvePart1(allocator: std.mem.Allocator, input: []const u8) !i64 {
    return solveLevels(allocator, input, 9);
}

/// Part 2 text contains no further computation; the answer repeats part 1.
pub fn solvePart2(allocator: std.mem.Allocator, input: []const u8) !i64 {
    return solvePart1(allocator, input);
}

pub fn main() !void {
    const allocator = std.heap.page_allocator;
    const args = try std.process.argsAlloc(allocator);
    defer std.process.argsFree(allocator, args);
    var part: u8 = 0;
    var i: usize = 1;
    while (i + 1 < args.len) : (i += 1) {
        if (std.mem.eql(u8, args[i], "--part")) part = try std.fmt.parseInt(u8, args[i + 1], 10);
    }
    const input = try std.fs.File.stdin().readToEndAlloc(allocator, 1 << 24);
    defer allocator.free(input);
    const ans = switch (part) {
        1 => try solvePart1(allocator, input),
        2 => try solvePart2(allocator, input),
        else => return error.InvalidPart,
    };
    var buf: [64]u8 = undefined;
    const s = try std.fmt.bufPrint(&buf, "{d}\n", .{ans});
    try std.fs.File.stdout().writeAll(s);
}
