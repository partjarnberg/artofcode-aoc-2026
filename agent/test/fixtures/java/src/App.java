import java.nio.charset.StandardCharsets;
import java.util.Arrays;

public class App {
    static long solve(int part, String input) {
        return Arrays.stream(input.trim().split("\\s+")).mapToLong(Long::parseLong).sum() * part;
    }

    public static void main(String[] args) throws Exception {
        String input = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        System.out.println(solve(Integer.parseInt(args[1]), input));
    }
}
