import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.stream.Stream;

import static java.lang.Long.parseLong;
import static java.lang.Long.toOctalString;
import static java.util.Arrays.stream;
import static java.util.stream.Collectors.joining;

public class App {

    static class MicroWave {
        private String number;

        MicroWave () {
            this("0");
        }

        MicroWave(final String number) {
            this.number = number;
        }

        void push(final String button) {
            switch (button) {
                case "[oct]" -> number = toOctalString(getNumber());
                case "[bksp]" -> {
                    if (number.length() <= 1) {
                        number = "0";
                    } else {
                        number = number.substring(0, number.length() - 1);
                    }
                }
                case String text when text.matches("\\[[0-9]+]") -> {
                    final String factor = text.substring(1, text.length() - 1);
                    if (number.equals("0")) {
                        number = factor;
                    } else {
                        number += factor;
                    }
                }
                case String text when text.matches("\\[\\*[0-9]+]") -> {
                    final String factor = text.substring(2, text.length() - 1);
                    number = Long.toString(getNumber() * parseLong(factor));
                }
                case String text when text.matches("\\[/[0-9]+]") -> {
                    final String factor = text.substring(2, text.length() - 1);
                    number = Long.toString(Math.floorDiv(getNumber(), parseLong(factor)));
                }
                case String text when text.matches("\\[[0-9]+->[0-9]+]") -> {
                    final String[] parts = text.substring(1, text.length() - 1).split("->");
                    final String from = parts[0],  to = parts[1];
                    number = number.replace(from, to);
                }
                default -> throw new IllegalArgumentException(
                        "Unknown instruction: " + button
                );
            }
        }

        Long getNumber() {
            return parseLong(number);
        }

        String getDisplay() {
            return number;
        }
    }

    long solvePart1(final Stream<String> lines) {
        final List<String> buttons = stream(lines.collect(joining()).split(" ")).toList();

        final Stream<List<String>> singles = buttons.stream().map(List::of);

        final Stream<List<String>> pairs = buttons.stream()
                .flatMap(first -> buttons.stream()
                        .map(second -> List.of(first, second)));

        final Stream<List<String>> triples = buttons.stream()
                .flatMap(first -> buttons.stream()
                        .flatMap(second -> buttons.stream()
                                .map(third -> List.of(first, second, third))));

        final List<List<String>> combinations = Stream.of(singles, pairs, triples)
                .flatMap(stream -> stream)
                .toList();

        return combinations.stream().mapToLong(buttonPresses -> {
            final MicroWave microWave = new MicroWave();
            buttonPresses.forEach(microWave::push);
            return microWave.getNumber();
        }).distinct().sum();
    }

    long solvePart2(final Stream<String> lines) {
        final List<String> buttons = stream(lines.collect(joining()).split(" ")).toList();

        final TreeSet<String> visited = new TreeSet<>();
        final Queue<String> queue = new LinkedList<>();
        visited.add("0");
        queue.add("0");

        do {
            final String display = queue.poll();
            buttons.forEach(button -> {
                final MicroWave microWave = new MicroWave(display);
                microWave.push(button);
                final String nextDisplay = microWave.getDisplay();
                if(nextDisplay.length() <= 4 && visited.add(nextDisplay)) {
                    queue.add(nextDisplay);
                }
            });
        } while (!queue.isEmpty());

        return visited.stream().mapToLong(Long::parseLong).sum();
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
