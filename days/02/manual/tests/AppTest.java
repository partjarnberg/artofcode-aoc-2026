import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class AppTest {
    @Test
    void testCalculateDistanceBetween() {
        assertEquals(6, App.calculateDistanceBetween(0, 0));
        assertEquals(5, App.calculateDistanceBetween(0, 5));
        assertEquals(4, App.calculateDistanceBetween(0, 4));
        assertEquals(3, App.calculateDistanceBetween(0, 3));
        assertEquals(2, App.calculateDistanceBetween(0, 2));
        assertEquals(1, App.calculateDistanceBetween(0, 1));

        assertEquals(5, App.calculateDistanceBetween(1, 0));
        assertEquals(6, App.calculateDistanceBetween(1, 1));
        assertEquals(1, App.calculateDistanceBetween(1, 2));
        assertEquals(2, App.calculateDistanceBetween(1, 3));
        assertEquals(3, App.calculateDistanceBetween(1, 4));
        assertEquals(4, App.calculateDistanceBetween(1, 5));

        assertEquals(4, App.calculateDistanceBetween(2, 0));
        assertEquals(5, App.calculateDistanceBetween(2, 1));
        assertEquals(6, App.calculateDistanceBetween(2, 2));
        assertEquals(1, App.calculateDistanceBetween(2, 3));
        assertEquals(2, App.calculateDistanceBetween(2, 4));
        assertEquals(3, App.calculateDistanceBetween(2, 5));

        assertEquals(3, App.calculateDistanceBetween(3, 0));
        assertEquals(4, App.calculateDistanceBetween(3, 1));
        assertEquals(5, App.calculateDistanceBetween(3, 2));
        assertEquals(6, App.calculateDistanceBetween(3, 3));
        assertEquals(1, App.calculateDistanceBetween(3, 4));
        assertEquals(2, App.calculateDistanceBetween(3, 5));

        assertEquals(2, App.calculateDistanceBetween(4, 0));
        assertEquals(3, App.calculateDistanceBetween(4, 1));
        assertEquals(4, App.calculateDistanceBetween(4, 2));
        assertEquals(5, App.calculateDistanceBetween(4, 3));
        assertEquals(6, App.calculateDistanceBetween(4, 4));
        assertEquals(1, App.calculateDistanceBetween(4, 5));

        assertEquals(1, App.calculateDistanceBetween(5, 0));
        assertEquals(2, App.calculateDistanceBetween(5, 1));
        assertEquals(3, App.calculateDistanceBetween(5, 2));
        assertEquals(4, App.calculateDistanceBetween(5, 3));
        assertEquals(5, App.calculateDistanceBetween(5, 4));
        assertEquals(6, App.calculateDistanceBetween(5, 5));
    }
}
