import java.nio.charset.StandardCharsets;
import java.util.List;

public class App {
    /** Deep search recursion needs a large stack. */
    private static final long STACK_BYTES = 1L << 30;

    public static void main(String[] args) throws Exception {
        int part = parsePart(args);
        var input = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        var board = parse(input);
        long[] answer = new long[1];
        Throwable[] failure = new Throwable[1];
        var worker = new Thread(null, () -> {
            try {
                answer[0] = part == 1 ? solvePart1(board) : solvePart2(board);
            } catch (Throwable t) {
                failure[0] = t;
            }
        }, "solver", STACK_BYTES);
        worker.start();
        worker.join();
        if (failure[0] != null) throw new IllegalStateException(failure[0]);
        System.out.println(answer[0]);
    }

    private static int parsePart(String[] args) {
        for (int i = 0; i + 1 < args.length; i++) {
            if (args[i].equals("--part")) {
                int p = Integer.parseInt(args[i + 1]);
                if (p == 1 || p == 2) return p;
            }
        }
        System.err.println("Usage: --part 1|2");
        System.exit(2);
        return 0;
    }

    static Board parse(String input) {
        var rows = input.lines().filter(l -> !l.isBlank()).map(String::strip).toList();
        return Board.parse(rows);
    }

    static long solvePart1(Board board) {
        return board.solveByPropagation();
    }

    static long solvePart2(Board board) {
        return board.solveSingleLoop();
    }
}
