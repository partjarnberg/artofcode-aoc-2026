public class AppTest {
    static int n = 0;
    static void eq(long a, long b) { if (a != b) throw new AssertionError(a + " != " + b); n++; }

    public static void main(String[] args) {
        eq(App.solvePart1(App.parse("..\n..\n")), 20060);
        eq(App.solvePart1(App.parse("#\n")), 0);
        eq(App.solvePart1(App.parse("F7\nLJ\n")), 20060);
        long ring = 5 * 1 + 3 * 1001 + 7 * 2001 + 2 * 2 + 2 * 2002 + 11 * 3 + 3 * 1003 + 13 * 2003;
        eq(App.solvePart1(App.parse("...\n.#.\n...\n")), ring);
        eq(App.solvePart2(App.parse("...\n.#.\n...\n")), ring);
        // 2x4: only a single loop covers everything
        eq(App.solvePart2(App.parse("....\n....\n")), 5 + 3 * 1001 + 3 * 2001 + 7 * 3001 + 11 * 2 + 3 * 1002 + 3 * 2002 + 13 * 3002);
        // 4x4 open grid: result must be one loop; compare to rows count check via score sanity
        eq(App.solvePart2(App.parse("....\n....\n....\n....\n")) > 0 ? 1 : 0, 1);
        System.out.println("Passed " + n + " tests.");
    }
}
