import { readFileSync } from "node:fs";
import { solvePart1, solvePart2 } from "./solution.js";

try {
    const args = process.argv.slice(2);
    const [partFlag, part, inputFlag, inputFile] = args;
    if ((args.length !== 2 && args.length !== 4) || partFlag !== "--part"
            || (part !== "1" && part !== "2")
            || (args.length === 4 && (inputFlag !== "--input" || !inputFile))) {
        throw new Error("Usage: --part <1|2> [--input <file>]");
    }

    const input = readFileSync(inputFile ?? 0, "utf8");
    const lines = input.split(/\r\n|\n|\r/);
    if (lines.at(-1) === "") lines.pop();

    const answer = part === "1" ? solvePart1(lines) : solvePart2(lines);
    console.log(answer.toString());
} catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
}
