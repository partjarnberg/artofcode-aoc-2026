import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;

public class App {
    static final int U = 1, D = 2, L = 4, R = 8;
    static final String SHAPES = "|-F7LJ";
    static final int[] DIRS = {U | D, L | R, D | R, D | L, U | R, U | L};
    static final long[] COST = {2, 3, 5, 7, 11, 13};
    static final int[] DR = {-1, 1, 0, 0};
    static final int[] DC = {0, 0, -1, 1};
    static final int[] DBIT = {U, D, L, R};
    static final int[] OPP = {D, U, R, L};

    public static void main(String[] args) throws Exception {
        int part = 0;
        for (int i = 0; i + 1 < args.length; i++) if (args[i].equals("--part")) part = Integer.parseInt(args[i + 1]);
        if (part != 1 && part != 2) { System.err.println("Usage: --part 1|2"); System.exit(2); }
        String in = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        List<String> g = parse(in);
        final int p = part;
        long[] out = new long[1];
        Thread t = new Thread(null, () -> out[0] = p == 1 ? solvePart1(g) : solvePart2(g), "main2", 1L << 30);
        t.start();
        t.join();
        System.out.println(out[0]);
    }

    static List<String> parse(String s) {
        List<String> rows = new ArrayList<>();
        for (String line : s.split("\\r?\\n")) if (!line.isBlank()) rows.add(line.strip());
        return rows;
    }

    /** Grid of candidate masks (bit per shape); wall cells are 0. */
    static final class Board {
        final int h, w;
        final boolean[] wall;
        Board(List<String> g) {
            h = g.size();
            w = g.get(0).length();
            wall = new boolean[h * w];
            for (int r = 0; r < h; r++)
                for (int k = 0; k < w; k++) wall[r * w + k] = g.get(r).charAt(k) == '#';
        }
        int[] initial(List<String> g) {
            int[] c = new int[h * w];
            for (int r = 0; r < h; r++)
                for (int k = 0; k < w; k++) {
                    char ch = g.get(r).charAt(k);
                    c[r * w + k] = ch == '#' ? 0 : ch == '.' ? 63 : 1 << SHAPES.indexOf(ch);
                }
            return c;
        }

        /** Arc-consistency propagation. Returns false on contradiction. */
        boolean propagate(int[] c, ArrayDeque<Integer> queue) {
            while (!queue.isEmpty()) {
                int idx = queue.poll();
                if (wall[idx]) continue;
                int r = idx / w, k = idx % w;
                int cur = c[idx], nxt = cur;
                for (int s = 0; s < 6; s++) {
                    if ((cur >> s & 1) == 0) continue;
                    boolean ok = true;
                    for (int d = 0; d < 4 && ok; d++) {
                        int nr = r + DR[d], nc = k + DC[d];
                        boolean out = nr < 0 || nc < 0 || nr >= h || nc >= w;
                        boolean wl = out || wall[nr * w + nc];
                        int nm = wl ? 0 : c[nr * w + nc];
                        boolean canConn = false, canNot = wl;
                        for (int t = 0; t < 6; t++) {
                            if ((nm >> t & 1) == 0) continue;
                            if ((DIRS[t] & OPP[d]) != 0) canConn = true; else canNot = true;
                        }
                        boolean has = (DIRS[s] & DBIT[d]) != 0;
                        if (has ? !canConn : !canNot) ok = false;
                    }
                    if (!ok) nxt &= ~(1 << s);
                }
                if (nxt == 0) return false;
                if (nxt != cur) {
                    c[idx] = nxt;
                    queue.add(idx);
                    for (int d = 0; d < 4; d++) {
                        int nr = r + DR[d], nc = k + DC[d];
                        if (nr >= 0 && nc >= 0 && nr < h && nc < w) queue.add(nr * w + nc);
                    }
                }
            }
            return true;
        }

        int open() {
            int n = 0;
            for (boolean b : wall) if (!b) n++;
            return n;
        }

        /** False if determined cells already form a closed loop shorter than all cells. */
        boolean noPrematureLoop(int[] c, int total) {
            boolean[] seen = new boolean[c.length];
            for (int start = 0; start < c.length; start++) {
                if (wall[start] || seen[start] || Integer.bitCount(c[start]) != 1) continue;
                int cur = start, dir = firstDir(c[start]), len = 0;
                while (true) {
                    seen[cur] = true;
                    len++;
                    int nr = cur / w + DR[dir], nc = cur % w + DC[dir];
                    int nx = nr * w + nc;
                    if (nx == start) {
                        if (len < total) return false;
                        break;
                    }
                    if (seen[nx] || Integer.bitCount(c[nx]) != 1) break;
                    int bits = DIRS[Integer.numberOfTrailingZeros(c[nx])] & ~OPP[dir];
                    dir = indexOfBit(bits);
                    cur = nx;
                }
            }
            return true;
        }

        static int firstDir(int mask) {
            return indexOfBit(DIRS[Integer.numberOfTrailingZeros(mask)] & -DIRS[Integer.numberOfTrailingZeros(mask)]);
        }

        static int indexOfBit(int b) {
            for (int d = 0; d < 4; d++) if (DBIT[d] == b) return d;
            throw new IllegalStateException();
        }

        int[] search(int[] c, int total) {
            if (!noPrematureLoop(c, total)) return null;
            int best = -1, bestCount = 7;
            for (int i = 0; i < c.length; i++) {
                if (wall[i]) continue;
                int bc = Integer.bitCount(c[i]);
                if (bc > 1 && bc < bestCount) { best = i; bestCount = bc; }
            }
            if (best < 0) return c;
            for (int s = 0; s < 6; s++) {
                if ((c[best] >> s & 1) == 0) continue;
                int[] copy = c.clone();
                copy[best] = 1 << s;
                ArrayDeque<Integer> q = new ArrayDeque<>();
                q.add(best);
                int r = best / w, k = best % w;
                for (int d = 0; d < 4; d++) {
                    int nr = r + DR[d], nc = k + DC[d];
                    if (nr >= 0 && nc >= 0 && nr < h && nc < w) q.add(nr * w + nc);
                }
                if (!propagate(copy, q)) continue;
                int[] res = search(copy, total);
                if (res != null) return res;
            }
            return null;
        }

        long score(int[] c) {
            long sum = 0;
            for (int i = 0; i < c.length; i++)
                if (Integer.bitCount(c[i]) == 1)
                    sum += COST[Integer.numberOfTrailingZeros(c[i])] * (1L + i / w + 1000L * (i % w));
            return sum;
        }

        ArrayDeque<Integer> all() {
            ArrayDeque<Integer> q = new ArrayDeque<>();
            for (int i = 0; i < wall.length; i++) q.add(i);
            return q;
        }
    }

    static long solvePart1(List<String> g) {
        Board b = new Board(g);
        int[] c = b.initial(g);
        b.propagate(c, b.all());
        return b.score(c);
    }

    static long solvePart2(List<String> g) {
        Board b = new Board(g);
        int[] c = b.initial(g);
        if (!b.propagate(c, b.all())) throw new IllegalStateException("no solution");
        int[] res = b.search(c, b.open());
        if (res == null) throw new IllegalStateException("no solution");
        return b.score(res);
    }
}
