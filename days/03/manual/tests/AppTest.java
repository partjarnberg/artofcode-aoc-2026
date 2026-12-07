import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class AppTest {

    private final App app = new App();

    @Test
    public void testNoSquaresWhenCornerIsMissing() {
        List<String> input = List.of(
                "##",
                "#."
        );
        assertEquals(0L, app.solvePart1(input.stream()));
        assertEquals(0L, app.solvePart2(input.stream()));
    }

    @Test
    public void testSingleAxisAlignedSquare() {
        List<String> input = List.of(
                "##",
                "##"
        );
        assertEquals(1L, app.solvePart1(input.stream()));
        assertEquals(1L, app.solvePart2(input.stream()));
    }

    @Test
    public void testDiamondOnlyCountedInPart2() {
        List<String> input = List.of(
                ".#.",
                "#.#",
                ".#."
        );
        assertEquals(0L, app.solvePart1(input.stream()));
        assertEquals(1L, app.solvePart2(input.stream()));
    }

    @Test
    public void testTiltedSquareNot45Degrees() {
        List<String> input = List.of(
                ".#..",
                "...#",
                "#...",
                "..#."
        );
        assertEquals(0L, app.solvePart1(input.stream()));
        assertEquals(1L, app.solvePart2(input.stream()));
    }

    @Test
    public void testFull3x3Grid() {
        List<String> input = List.of(
                "###",
                "###",
                "###"
        );
        assertEquals(5L, app.solvePart1(input.stream()));
        assertEquals(6L, app.solvePart2(input.stream()));
    }

    @Test
    public void testRectangularGrid() {
        List<String> input = List.of(
                "####",
                "####"
        );
        assertEquals(3L, app.solvePart1(input.stream()));
        assertEquals(3L, app.solvePart2(input.stream()));
    }
}