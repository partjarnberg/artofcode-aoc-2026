function shortestBlockLength(pattern: string): number {
    if (!/^[roygbv?]+$/.test(pattern)) {
        throw new Error("Provided pattern contains invalid characters or is empty.");
    }

    const instructions = [...pattern];

    for (let length = 1; length <= pattern.length; length++) {
        const block = new Array<string | undefined>(length).fill(undefined);
        let matches = true;

        for (const [index, instruction] of instructions.entries()) {
            if (instruction === "?") continue;

            const position = index % length;
            const existingInstruction = block[position];

            if (existingInstruction !== undefined && existingInstruction !== instruction) {
                matches = false;
                break;
            }

            block[position] = instruction;
        }

        if (matches) return length;
    }

    throw new Error(
        `No repeating block with at most ${pattern.length} instructions matches the pattern.`
    );
}

export function solvePart1(lines: string[]): number | bigint {
    return lines.reduce((sum, line) => sum + shortestBlockLength(line), 0);
}

export function solvePart2(lines: string[]): number | bigint {
    return shortestBlockLength(lines.join(""));
}
