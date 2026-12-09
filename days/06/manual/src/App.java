import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.function.IntFunction;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static java.util.Arrays.stream;

public class App {
    record Point(int x, int y) {
        List<Point> orientations() {
            return List.of(
                    new Point( x,  y),
                    new Point(-x,  y),
                    new Point( x, -y),
                    new Point(-x, -y),
                    new Point( y,  x),
                    new Point(-y,  x),
                    new Point( y, -x),
                    new Point(-y, -x)
            );
        }

        Point plus(Point other) {
            return new Point(this.x + other.x, this.y + other.y);
        }

        Point minus(Point other) {
            return new Point(this.x - other.x, this.y - other.y);
        }
    }

    record Anchor(Point local, Point known) {}

    record LightGrid(Map<Integer, Set<Integer>> neighbors, int width) {
        LightGrid(final Map<Integer, Set<Integer>> neighbors) {
            this(neighbors, (int) Math.round(Math.sqrt(neighbors.size())));
        }

        static LightGrid parse(final Stream<String> lines) {
            var neighbors = new HashMap<Integer, Set<Integer>>();
            lines.forEach(line -> {
                var parts = line.split("-");
                int from = Integer.parseInt(parts[0]);
                stream(parts[1].split(",")).map(Integer::parseInt).forEach(to -> {
                    neighbors.computeIfAbsent(from, _ -> new HashSet<>()).add(to);
                    neighbors.computeIfAbsent(to, _ -> new HashSet<>()).add(from);
                });
            });
            return new LightGrid(neighbors);
        }

        int findCenter() {
            var edgeLights = neighbors.entrySet().stream()
                    .filter(e -> e.getValue().size() < 4)
                    .map(Map.Entry::getKey)
                    .toList();

            var queue = new ArrayDeque<>(edgeLights);
            var visited = new HashSet<>(edgeLights);

            int lastNode = -1;
            while (!queue.isEmpty()) {
                lastNode = queue.poll();
                queue.addAll(neighbors.get(lastNode).stream().filter(visited::add).toList());
            }

            return lastNode;
        }

        Point findCoordinates(final int targetId) {
            final int cornerA = neighbors.keySet().stream()
                    .filter(id -> neighbors.get(id).size() == 2)
                    .findFirst().orElseThrow();
            final Map<Integer, Integer> distanceFromCornerA = distanceFrom(cornerA);

            final int cornerB = neighbors.keySet().stream()
                    .filter(id -> neighbors.get(id).size() == 2 && distanceFromCornerA.get(id) == width - 1)
                    .findFirst().orElseThrow();
            final Map<Integer, Integer> distanceFromCornerB = distanceFrom(cornerB);

            final IntFunction<Point> localPoint = id -> {
                int dA = distanceFromCornerA.get(id);
                int dB = distanceFromCornerB.get(id);
                int u = (dA - dB + width - 1) / 2;
                int v = (dA + dB - width + 1) / 2;
                return new Point(u, v);
            };

            return solvePoint(
                    List.of(
                            new Anchor(localPoint.apply(1), new Point(47, 30)),
                            new Anchor(localPoint.apply(2), new Point(29, 59)),
                            new Anchor(localPoint.apply(3), new Point(56, 35))
                    ), localPoint.apply(targetId)
            );
        }

        Point solvePoint(final List<Anchor> anchors, final Point targetLocal) {
            var matches = IntStream.range(0, 8)
                    .mapToObj(dir -> {
                        var offsets = anchors.stream()
                                .map(a -> a.known().minus(a.local().orientations().get(dir)))
                                .distinct()
                                .toList();
                        return offsets.size() == 1
                                ? targetLocal.orientations().get(dir).plus(offsets.getFirst())
                                : null;
                    })
                    .filter(Objects::nonNull)
                    .toList();

            if (matches.size() != 1) {
                throw new IllegalStateException("Förväntade 1 matchning, hittade " + matches.size());
            }
            return matches.getFirst();
        }

        Map<Integer, Integer> distanceFrom(final int start) {
            var dist = new HashMap<Integer, Integer>();
            var queue = new ArrayDeque<Integer>();
            dist.put(start, 0);
            queue.add(start);

            while (!queue.isEmpty()) {
                int current = queue.poll();
                int nextDist = dist.get(current) + 1;
                for (int neighbor : neighbors.getOrDefault(current, Set.of())) {
                    if (dist.putIfAbsent(neighbor, nextDist) == null) {
                        queue.add(neighbor);
                    }
                }
            }
            return dist;
        }
    }

    int solvePart1(final Stream<String> lines) {
        return LightGrid.parse(lines).findCenter();
    }

    Point solvePart2(final Stream<String> lines) {
        return LightGrid.parse(lines).findCoordinates(2026);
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
