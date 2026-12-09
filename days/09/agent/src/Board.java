import java.util.ArrayDeque;
import java.util.List;
import java.util.stream.IntStream;

/**
 * Pipe-loop puzzle board. Each open cell holds a bitmask of candidate {@link Shape}s;
 * walls ('#') have no shape. Candidates are narrowed by arc-consistency propagation.
 */
final class Board {
    private final int h;
    private final int w;
    private final boolean[] wall;
    private final int[] initial;

    private Board(int h, int w, boolean[] wall, int[] initial) {
        this.h = h;
        this.w = w;
        this.wall = wall;
        this.initial = initial;
    }

    static Board parse(List<String> rows) {
        if (rows.isEmpty()) throw new IllegalArgumentException("Empty grid");
        int h = rows.size(), w = rows.getFirst().length();
        var wall = new boolean[h * w];
        var cand = new int[h * w];
        for (int r = 0; r < h; r++) {
            var row = rows.get(r);
            if (row.length() != w) throw new IllegalArgumentException("Ragged grid at row " + r);
            for (int c = 0; c < w; c++) {
                char ch = row.charAt(c);
                wall[r * w + c] = ch == '#';
                cand[r * w + c] = ch == '#' ? 0 : Shape.maskOf(ch);
            }
        }
        return new Board(h, w, wall, cand);
    }

    /** Part 1: score of the cells whose shape is forced by propagation alone. */
    long solveByPropagation() {
        var c = initial.clone();
        propagate(c, allCells());
        return score(c);
    }

    /** Part 2: score of a full solution forming a single loop through all open cells. */
    long solveSingleLoop() {
        var c = initial.clone();
        if (!propagate(c, allCells())) throw new IllegalStateException("no solution");
        var res = search(c, openCount());
        if (res == null) throw new IllegalStateException("no solution");
        return score(res);
    }

    private boolean inside(int r, int c) {
        return r >= 0 && c >= 0 && r < h && c < w;
    }

    private ArrayDeque<Integer> allCells() {
        var q = new ArrayDeque<Integer>();
        for (int i = 0; i < wall.length; i++) q.add(i);
        return q;
    }

    private ArrayDeque<Integer> cellAndNeighbors(int idx) {
        var q = new ArrayDeque<Integer>();
        q.add(idx);
        enqueueNeighbors(q, idx);
        return q;
    }

    private void enqueueNeighbors(ArrayDeque<Integer> q, int idx) {
        int r = idx / w, c = idx % w;
        for (var d : Dir.ALL) if (inside(r + d.dr, c + d.dc)) q.add((r + d.dr) * w + c + d.dc);
    }

    /** Arc-consistency propagation. Returns false on contradiction. */
    private boolean propagate(int[] c, ArrayDeque<Integer> queue) {
        while (!queue.isEmpty()) {
            int idx = queue.poll();
            if (wall[idx]) continue;
            int cur = c[idx], next = cur;
            for (var s : Shape.ALL) {
                if ((cur & s.mask()) != 0 && !compatible(c, idx, s)) next &= ~s.mask();
            }
            if (next == 0) return false;
            if (next != cur) {
                c[idx] = next;
                queue.add(idx);
                enqueueNeighbors(queue, idx);
            }
        }
        return true;
    }

    /** Can shape s sit at idx given what each neighbour could still be? */
    private boolean compatible(int[] c, int idx, Shape s) {
        int r = idx / w, col = idx % w;
        for (var d : Dir.ALL) {
            int nr = r + d.dr, nc = col + d.dc;
            boolean blocked = !inside(nr, nc) || wall[nr * w + nc];
            int neighbor = blocked ? 0 : c[nr * w + nc];
            boolean canConnect = false, canStayApart = blocked;
            for (var t : Shape.ALL) {
                if ((neighbor & t.mask()) == 0) continue;
                if (t.connects(d.opposite())) canConnect = true; else canStayApart = true;
            }
            if (s.connects(d) ? !canConnect : !canStayApart) return false;
        }
        return true;
    }

    private int openCount() {
        return (int) IntStream.range(0, wall.length).filter(i -> !wall[i]).count();
    }

    /** False if determined cells already form a closed loop shorter than the number of open cells. */
    private boolean noPrematureLoop(int[] c, int total) {
        var seen = new boolean[c.length];
        for (int start = 0; start < c.length; start++) {
            if (wall[start] || seen[start] || Integer.bitCount(c[start]) != 1) continue;
            int cur = start, len = 0;
            var dir = firstDir(shapeAt(c, start));
            while (true) {
                seen[cur] = true;
                len++;
                int nx = (cur / w + dir.dr) * w + cur % w + dir.dc;
                if (nx == start) {
                    if (len < total) return false;
                    break;
                }
                if (seen[nx] || Integer.bitCount(c[nx]) != 1) break;
                dir = otherDir(shapeAt(c, nx), dir.opposite());
                cur = nx;
            }
        }
        return true;
    }

    private static Shape shapeAt(int[] c, int idx) {
        return Shape.ALL[Integer.numberOfTrailingZeros(c[idx])];
    }

    private static Dir firstDir(Shape s) {
        for (var d : Dir.ALL) if (s.connects(d)) return d;
        throw new IllegalStateException("Shape without directions");
    }

    private static Dir otherDir(Shape s, Dir entered) {
        for (var d : Dir.ALL) if (d != entered && s.connects(d)) return d;
        throw new IllegalStateException("Shape has no exit besides " + entered);
    }

    private int[] search(int[] c, int total) {
        if (!noPrematureLoop(c, total)) return null;
        int best = -1, bestCount = Shape.ALL.length + 1;
        for (int i = 0; i < c.length; i++) {
            if (wall[i]) continue;
            int bc = Integer.bitCount(c[i]);
            if (bc > 1 && bc < bestCount) { best = i; bestCount = bc; }
        }
        if (best < 0) return c;
        for (var s : Shape.ALL) {
            if ((c[best] & s.mask()) == 0) continue;
            var copy = c.clone();
            copy[best] = s.mask();
            if (!propagate(copy, cellAndNeighbors(best))) continue;
            var res = search(copy, total);
            if (res != null) return res;
        }
        return null;
    }

    private long score(int[] c) {
        long sum = 0;
        for (int i = 0; i < c.length; i++) {
            if (Integer.bitCount(c[i]) == 1) sum += shapeAt(c, i).cost * (1L + i / w + 1000L * (i % w));
        }
        return sum;
    }
}
