import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.stream.Stream;

import static java.util.Collections.reverseOrder;
import static java.util.Map.Entry.comparingByValue;

public class App {
    long solvePart1(final Stream<String> lines) {
        final Map<Integer, Integer> idOccurrences = new HashMap<>();
        lines.forEach(s -> idOccurrences.merge(Integer.parseInt(s), 1, Integer::sum));
        return idOccurrences.entrySet().stream().sorted(reverseOrder(comparingByValue())).limit(3).mapToLong(Map.Entry::getKey).reduce((a, b) -> a * b).orElseThrow();
    }

    long solvePart2(final Stream<String> lines) {
        final Map<Integer, Integer> idOccurrences = new HashMap<>();
        lines.forEach(s -> idOccurrences.merge(Integer.parseInt(s), 1, Integer::sum));
        return idOccurrences.entrySet().stream().sorted(comparingByValue()).limit(3).mapToLong(Map.Entry::getKey).reduce((a, b) -> a * b).orElseThrow();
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
