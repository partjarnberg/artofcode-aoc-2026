import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.Stream;
import static java.util.stream.IntStream.range;

public class App {

    record Forest(boolean[][] trees) {

        long countSquares() {
            return range(0, trees.length)
                    .flatMap(row -> range(0, trees[row].length)
                            .filter(col -> trees[row][col])
                            .flatMap(col -> range(col + 1, trees[row].length)
                                    .takeWhile(rightBoundCol -> row + (rightBoundCol - col) < trees.length)
                                    .filter(rightBoundCol -> {
                                        int bottomRow = row + (rightBoundCol - col);
                                        return trees[row][rightBoundCol]
                                                && trees[bottomRow][col]
                                                && trees[bottomRow][rightBoundCol];
                                    })))
                    .count();
        }

        long countRotatedSquares() {
            return range(0, trees.length)
                    .mapToLong(topRow -> range(0, trees[topRow].length)
                            .filter(topCol -> trees[topRow][topCol])
                            .mapToLong(topCol -> countSquaresFrom(topRow, topCol))
                            .sum())
                    .sum();
        }

        private long countSquaresFrom(int topRow, int topCol) {
            int maxRowStep = Math.min(topCol + 1, trees.length - topRow);
            return range(0, maxRowStep)
                    .flatMap(rowStep -> {
                        int maxColStep = Math.min(trees[topRow].length - topCol, trees.length - topRow - rowStep);
                        return range(1, maxColStep)
                                .filter(colStep -> hasRemainingCorners(topRow, topCol, rowStep, colStep));
                    })
                    .count();
        }

        private boolean hasRemainingCorners(int topRow, int topCol, int rowStep, int colStep) {
            return trees[topRow + rowStep][topCol + colStep]
                    && trees[topRow + colStep][topCol - rowStep]
                    && trees[topRow + rowStep + colStep][topCol + colStep - rowStep];
        }

        static Forest fromLines(final Stream<String> lines) {
            boolean[][] trees = lines
                    .map(line -> {
                        boolean[] row = new boolean[line.length()];
                        for (int col = 0; col < line.length(); col++) {
                            row[col] = line.charAt(col) == '#';
                        }
                        return row;
                    })
                    .toArray(boolean[][]::new);
            return new Forest(trees);
        }
    }

    long solvePart1(final Stream<String> lines) {
        return Forest.fromLines(lines).countSquares();
    }

    long solvePart2(final Stream<String> lines) {
        return Forest.fromLines(lines).countRotatedSquares();
    }

    static void main(final String[] args) throws IOException {
        if ((args.length != 2 && args.length != 4) || !"--part".equals(args[0])
                || !("1".equals(args[1]) || "2".equals(args[1]))
                || (args.length == 4 && !"--input".equals(args[2]))) {
            throw new IllegalArgumentException("Usage: --part <1|2> [--input <file>]");
        }
        final String part = args[1];
        final Path inputFile = args.length == 4 ? Path.of(args[3]) : null;
        try (final Stream<String> lines = inputFile != null
                ? Files.lines(inputFile)
                : new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8)).lines()) {
            System.out.println("2".equals(part) ? new App().solvePart2(lines) : new App().solvePart1(lines));
        }
    }
}
