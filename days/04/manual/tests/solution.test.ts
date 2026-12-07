import assert from "node:assert/strict";
import test from "node:test";
import { solvePart1, solvePart2 } from "../src/solution.js";

test("part 1", () => {
    assert.equal(solvePart1(["?"]), 1);
    assert.equal(solvePart1(["???"]), 1);
    assert.equal(solvePart1(["rro??"]), 3);
});
