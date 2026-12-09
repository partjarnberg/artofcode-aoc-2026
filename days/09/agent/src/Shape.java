/** A pipe shape: the set of directions it connects and its score weight. */
enum Shape {
    VERTICAL('|', Dir.UP.bit | Dir.DOWN.bit, 2),
    HORIZONTAL('-', Dir.LEFT.bit | Dir.RIGHT.bit, 3),
    F('F', Dir.DOWN.bit | Dir.RIGHT.bit, 5),
    SEVEN('7', Dir.DOWN.bit | Dir.LEFT.bit, 7),
    L('L', Dir.UP.bit | Dir.RIGHT.bit, 11),
    J('J', Dir.UP.bit | Dir.LEFT.bit, 13);

    static final Shape[] ALL = values();
    /** Candidate mask where every shape is possible. */
    static final int ALL_MASK = (1 << ALL.length) - 1;

    final char symbol;
    final int dirs;
    final long cost;

    Shape(char symbol, int dirs, long cost) {
        this.symbol = symbol;
        this.dirs = dirs;
        this.cost = cost;
    }

    boolean connects(Dir d) {
        return (dirs & d.bit) != 0;
    }

    int mask() {
        return 1 << ordinal();
    }

    /** Mask for an input character: '.' = any shape, otherwise the given shape. */
    static int maskOf(char ch) {
        if (ch == '.') return ALL_MASK;
        for (var s : ALL) if (s.symbol == ch) return s.mask();
        throw new IllegalArgumentException("Unknown cell character: " + ch);
    }
}
