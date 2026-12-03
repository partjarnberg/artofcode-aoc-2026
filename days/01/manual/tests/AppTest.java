import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.stream.Stream;

public class AppTest {

    static App app;
    static List<String> input;

    @BeforeAll
    static void setup() {
        app = new App();
        input = Stream.of(57, 57, 55, 57, 76, 78, 57, 45, 43, 78, 43, 76, 43, 78, 57, 45, 57, 76, 43, 43, 76).map(a -> Integer.toString(a)).toList();
    }

    @Test
    public void testPart1() {
        final App app = new App();
        long result = app.solvePart1(input.stream());
        Assertions.assertEquals(186276L, result);
    }

    @Test
    public void testPart2() {
        final App app = new App();
        long result = app.solvePart2(input.stream());
        Assertions.assertEquals(193050L, result);
    }
}
