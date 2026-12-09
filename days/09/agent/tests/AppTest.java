public class AppTest {
    static int n = 0;

    static void eq(long expected, long actual) {
        if (expected != actual) throw new AssertionError(expected + " != " + actual);
        n++;
    }

    static void fails(Runnable r) {
        try {
            r.run();
        } catch (RuntimeException expected) {
            n++;
            return;
        }
        throw new AssertionError("expected exception");
    }

    static long p1(String s) { return App.solvePart1(App.parse(s)); }
    static long p2(String s) { return App.solvePart2(App.parse(s)); }

    public static void main(String[] args) {
        eq(20060, p1("..\n..\n"));
        eq(0, p1("#\n"));
        eq(20060, p1("F7\nLJ\n"));
        eq(20060, p1("F7\r\nLJ\r\n\r\n")); // CRLF and trailing blank lines
        long ring = 5 * 1 + 3 * 1001 + 7 * 2001 + 2 * 2 + 2 * 2002 + 11 * 3 + 3 * 1003 + 13 * 2003;
        eq(ring, p1("...\n.#.\n...\n"));
        eq(ring, p2("...\n.#.\n...\n"));
        // fixed shape cells constrain neighbours
        eq(ring, p1("F..\n.#.\n...\n"));
        // 2x4: only a single loop covers everything
        eq(5 + 3 * 1001 + 3 * 2001 + 7 * 3001 + 11 * 2 + 3 * 1002 + 3 * 2002 + 13 * 3002, p2("....\n....\n"));
        // 4x4 open grid: a full loop exists and every cell gets a shape
        eq(1, p2("....\n....\n....\n....\n") > 0 ? 1 : 0);
        // regression: part 1 must not reject a premature loop that part 2 rejects
        // 2x2 blocks separated by a wall column cannot form a single loop
        fails(() -> p2("..#..\n..#..\n"));
        // invalid input
        fails(() -> App.parse("..\n.\n"));
        fails(() -> App.parse("x\n"));
        fails(() -> App.parse("\n"));
        // shape table invariants
        for (var s : Shape.ALL) eq(2, Integer.bitCount(s.dirs));
        eq(63, Shape.ALL_MASK);
        System.out.println("Passed " + n + " tests.");
    }
}
