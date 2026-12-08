package model;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static java.lang.Long.parseLong;

public sealed interface Instruction {
    record Append(String digits) implements Instruction {}
    record Multiply(long factor) implements Instruction {}
    record Divide(long divisor) implements Instruction {}
    record Replace(String from, String to) implements Instruction {}
    record Octal() implements Instruction {}
    record Backspace() implements Instruction {}

    Pattern APPEND = Pattern.compile("\\[([0-9]+)]");
    Pattern MULTIPLY = Pattern.compile("\\[\\*([0-9]+)]");
    Pattern DIVIDE = Pattern.compile("\\[/([0-9]+)]");
    Pattern REPLACE = Pattern.compile("\\[([0-9]+)->([0-9]+)]");

    static Instruction parseInstruction(String button) {
        final Matcher multiply = MULTIPLY.matcher(button);
        if (multiply.matches()) return new Multiply(parseLong(multiply.group(1)));

        final Matcher divide = DIVIDE.matcher(button);
        if (divide.matches()) return new Divide(parseLong(divide.group(1)));

        final Matcher replace = REPLACE.matcher(button);
        if (replace.matches()) return new Replace(replace.group(1), replace.group(2));

        final Matcher append = APPEND.matcher(button);
        if (append.matches()) return new Append(append.group(1));

        if ("[oct]".equals(button)) return new Octal();
        if ("[bksp]".equals(button)) return new Backspace();

        throw new IllegalArgumentException("Unknown instruction: " + button);
    }
}
