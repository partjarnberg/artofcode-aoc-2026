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
import static java.util.List.of;
import static java.util.stream.Collectors.joining;

public class App {

    static class MicroWave {
        private String display;

        MicroWave () {
            this("0");
        }

        MicroWave(final String display) {
            this.display = display;
        }

        void push(final String button) {
            switch (button) {
                case "[oct]" -> display = toOctalString(getDisplayAsDigits());
                case "[bksp]" -> {
                    if (display.length() <= 1)
                        display = "0";
                    else
                        display = display.substring(0, display.length() - 1);
                }
                case String text when text.matches("\\[[0-9]+]") -> {
                    final String factor = text.substring(1, text.length() - 1);
                    display = display.equals("0") ? factor : display + factor;
                }
                case String text when text.matches("\\[\\*[0-9]+]") -> {
                    final String factor = text.substring(2, text.length() - 1);
                    display = Long.toString(getDisplayAsDigits() * parseLong(factor));
                }
                case String text when text.matches("\\[/[0-9]+]") -> {
                    final String factor = text.substring(2, text.length() - 1);
                    display = Long.toString(Math.floorDiv(getDisplayAsDigits(), parseLong(factor)));
                }
                case String text when text.matches("\\[[0-9]+->[0-9]+]") -> {
                    final String[] parts = text.substring(1, text.length() - 1).split("->");
                    final String from = parts[0],  to = parts[1];
                    display = display.replace(from, to);
                }
                default -> throw new IllegalArgumentException(
                        "Unknown instruction: " + button
                );
            }
        }

        Long getDisplayAsDigits() {
            return parseLong(display);
        }

        String getDisplay() {
            return display;
        }
    }

    long solvePart1(final Stream<String> lines) {
        final List<String> buttons = stream(lines.collect(joining()).split(" ")).toList();

        final Stream<List<String>> singles = buttons.stream().map(List::of);

        final Stream<List<String>> pairs = buttons.stream()
                .flatMap(first -> buttons.stream()
                        .map(second -> of(first, second)));

        final Stream<List<String>> triples = buttons.stream()
                .flatMap(first -> buttons.stream()
                        .flatMap(second -> buttons.stream()
                                .map(third -> of(first, second, third))));

        final List<List<String>> combinations = Stream.of(singles, pairs, triples)
                .flatMap(stream -> stream)
                .toList();

        return combinations.stream().mapToLong(buttonPresses -> {
            final MicroWave microWave = new MicroWave();
            buttonPresses.forEach(microWave::push);
            return microWave.getDisplayAsDigits();
        }).distinct().sum();
    }

    long solvePart2(final Stream<String> lines) {
        final List<String> buttons = stream(lines.collect(joining()).split(" ")).toList();

        final TreeSet<String> visited = new TreeSet<>(of("0"));
        final Queue<String> queue = new LinkedList<>(of("0"));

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
