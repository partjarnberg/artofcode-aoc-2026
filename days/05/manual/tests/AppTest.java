import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

public class AppTest {
    @Test
    void testMicroWave() {
        App.MicroWave microWave = new App.MicroWave();
        assertEquals(0L, microWave.getDisplayAsDigits());
        assertEquals("0", microWave.getDisplay());
    }

    @Test
    void testMicroWaveWithFaultyDisplay() {
        App.MicroWave microWave = new App.MicroWave("osd");
        assertEquals("osd", microWave.getDisplay());
        assertThrows(NumberFormatException.class, microWave::getDisplayAsDigits);
    }

    @Test
    void testMicroWaveWithCustomDisplay() {
        App.MicroWave microWave = new App.MicroWave("0303");
        assertEquals("0303", microWave.getDisplay());
        assertEquals(303L, microWave.getDisplayAsDigits());

        microWave.push("[0->9]");
        assertEquals("9393", microWave.getDisplay());
        assertEquals(9393L, microWave.getDisplayAsDigits());
    }
}
