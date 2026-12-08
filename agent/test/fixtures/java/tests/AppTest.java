import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class AppTest {
    public static void main(String[] args) throws Exception {
        assert App.solve(1, "4 7") == 11;
        assert App.solve(2, "4 7") == 22;
        for (String key : new String[]{"ANTHROPIC_API_KEY", "AOC_SESSION", "GH_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_TOKEN"}) {
            assert System.getenv(key) == null;
        }
        try {
            Files.writeString(Path.of("/app/forbidden.txt"), "blocked");
            throw new AssertionError("Workspace must be read only");
        } catch (IOException expected) {
            System.out.println("Passed 7 tests.");
        }
    }
}
