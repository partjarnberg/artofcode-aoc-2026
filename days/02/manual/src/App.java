import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;

import static java.util.Comparator.comparingLong;

public class App {
    static Map<Character, Integer> WAYPOINTS = Map.of(
            'r', 0,
            'o', 1,
            'y', 2,
            'g', 3,
            'b', 4,
            'v', 5);

    static long calculateDistanceBetween(final Integer posA, final Integer posB) {
        return posA < posB ? posB - posA : posA > posB ? WAYPOINTS.size() - posA + posB : WAYPOINTS.size();
    }

    long solvePart1(final Stream<String> lines) {
        final AtomicInteger currentPosition = new AtomicInteger(0);
        return lines.findFirst().orElseThrow().chars().mapToObj(c -> (char) c).mapToLong(c -> {
            final int nextPosition = WAYPOINTS.get(c);
            try {
                return calculateDistanceBetween(currentPosition.get(), nextPosition);
            } finally {
                currentPosition.set(nextPosition);
            }
        }).sum();
    }

    long solvePart2(final Stream<String> lines) {
        final AtomicInteger currentPosition = new AtomicInteger(0);
        return lines.findFirst().orElseThrow().chars().mapToObj(c -> (char) c)
                .sorted(comparingLong(value -> calculateDistanceBetween(currentPosition.get(), WAYPOINTS.get(value))).reversed())
                .mapToLong(c -> {
                    final int nextPosition = WAYPOINTS.get(c);
                    try {
                        return calculateDistanceBetween(currentPosition.get(), nextPosition);
                    } finally {
                        currentPosition.set(nextPosition);
                    }
                }).sum();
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
