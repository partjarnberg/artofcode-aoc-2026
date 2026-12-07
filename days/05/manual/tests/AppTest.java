import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

public class AppTest {
    @Test
    void testMicroWave() {
        App.MicroWave microWave = new App.MicroWave();
        assertEquals(0L, microWave.getNumber());
        assertEquals("0", microWave.getDisplay());
    }

    @Test
    void testMicroWaveWithFaultyDisplay() {
        App.MicroWave microWave = new App.MicroWave("osd");
        assertEquals("osd", microWave.getDisplay());
        assertThrows(NumberFormatException.class, microWave::getNumber);
    }

    @Test
    void testMicroWaveWithCustomDisplay() {
        App.MicroWave microWave = new App.MicroWave("0303");
        assertEquals("0303", microWave.getDisplay());
        assertEquals(303L, microWave.getNumber());

        microWave.push("[0->9]");
        assertEquals("9393", microWave.getDisplay());
        assertEquals(9393L, microWave.getNumber());
    }

    @Test
    @Disabled("Fyll i egna testdata och förväntat svar för del 2.")
    void testPart2() {
        fail("Ersätt med ett test av solvePart2.");
    }
}
