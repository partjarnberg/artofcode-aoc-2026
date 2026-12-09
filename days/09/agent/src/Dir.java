/** Grid direction with its bit flag and row/column delta. */
enum Dir {
    UP(1, -1, 0),
    DOWN(2, 1, 0),
    LEFT(4, 0, -1),
    RIGHT(8, 0, 1);

    static final Dir[] ALL = values();

    final int bit;
    final int dr;
    final int dc;

    Dir(int bit, int dr, int dc) {
        this.bit = bit;
        this.dr = dr;
        this.dc = dc;
    }

    Dir opposite() {
        return switch (this) {
            case UP -> DOWN;
            case DOWN -> UP;
            case LEFT -> RIGHT;
            case RIGHT -> LEFT;
        };
    }
}
