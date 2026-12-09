import { readFile } from "node:fs/promises";
import { config, validDay } from "@julstok/shared/rules";

const javaOptions = [
  "-XX:ActiveProcessorCount=1",
  "-XX:-UsePerfData",
  "-Xmx256m",
];
const compileJava =
    "mkdir -p /tmp/classes && javac -J-XX:ActiveProcessorCount=1 -J-Xmx256m -d /tmp/classes src/*.java tests/*.java";

const compileErlang =
    "mkdir -p /tmp/beam && erlc -o /tmp/beam src/*.erl tests/*.erl";
const erlangTests =
    "case eunit:test(solution_tests, [verbose]) of ok -> halt(0); _ -> halt(1) end.";

const rustFlags = "--edition=2024 -C codegen-units=1";
const compileRustTest = `rustc ${rustFlags} --test src/main.rs -o /build/test_runner`;
const compileRustBin = `rustc ${rustFlags} -O src/main.rs -o /build/solution`;

const zigCacheFlags =
    "--cache-dir /build/zig-cache --global-cache-dir /build/zig-global";
const zigTestArgs =
    "--dep solution -Mroot=tests/solution_tests.zig -Msolution=src/main.zig";

function stripFrontmatter(markdown) {
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n+/, "");
}

export const languages = {
  python: {
    name: "Python",
    image: config.runtimeImages.python,
    entryFile: "src/main.py",
    testFile: "tests/test_solution.py",
    sourcePattern: /^(src|tests)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.py$/,
    environment: ["PYTHONDONTWRITEBYTECODE=1", "PYTHONUNBUFFERED=1"],
    testCommand: ["python", "-m", "unittest", "discover", "-s", "tests", "-v"],
    runCommand: (part) => ["python", "src/main.py", "--part", String(part)],
    testsPassed: (output) =>
        /Ran [1-9]\d* tests?/.test(output) &&
        !/skipped|expected failures/i.test(output) &&
        /^OK\b/m.test(output),
    dockerBuild: ["RUN python -m unittest discover -s tests -v"],
    entrypoint: ["python", "src/main.py"],
  },
  java: {
    name: "Java",
    image: config.runtimeImages.java,
    entryFile: "src/App.java",
    testFile: "tests/AppTest.java",
    sourcePattern: /^(src|tests)\/[A-Za-z_][A-Za-z0-9_]*\.java$/,
    environment: [],
    testCommand: [
      "sh",
      "-ec",
      `${compileJava} && java ${javaOptions.join(" ")} -ea -cp /tmp/classes AppTest`,
    ],
    runCommand: (part) => [
      "sh",
      "-ec",
      `${compileJava} && exec java ${javaOptions.join(" ")} -cp /tmp/classes App --part "$1"`,
      "run-solution",
      String(part),
    ],
    testsPassed: (output) => /^Passed [1-9]\d* tests\.$/m.test(output),
    dockerBuild: [
      "RUN mkdir classes && javac -d classes src/*.java tests/*.java",
      `RUN java ${javaOptions.join(" ")} -ea -cp classes AppTest`,
    ],
    entrypoint: ["java", ...javaOptions, "-cp", "classes", "App"],
  },
  erlang: {
    name: "Erlang",
    image: config.runtimeImages.erlang,
    entryFile: "src/solution.erl",
    testFile: "tests/solution_tests.erl",
    sourcePattern: /^(src|tests)\/[a-z][a-z0-9_]*\.erl$/,
    environment: [
      "ERL_FLAGS=+S 1:1 +A 1",
      "ERL_CRASH_DUMP=/tmp/erl_crash.dump",
    ],
    testCommand: [
      "sh",
      "-ec",
      `${compileErlang} && erl -noshell -pa /tmp/beam -eval '${erlangTests}'`,
    ],
    runCommand: (part) => [
      "sh",
      "-ec",
      `${compileErlang} && exec erl -noshell -pa /tmp/beam -s solution main -s init stop -extra --part "$1"`,
      "run-solution",
      String(part),
    ],
    testsPassed: (output) =>
        /All [1-9]\d* tests passed\.|Test passed\./.test(output) &&
        !/skipped|cancelled/i.test(output),
    dockerBuild: [
      "RUN mkdir beam && erlc -o beam src/*.erl tests/*.erl",
      `RUN erl -noshell -pa beam -eval '${erlangTests}'`,
    ],
    entrypoint: [
      "erl",
      "-noshell",
      "-pa",
      "beam",
      "-s",
      "solution",
      "main",
      "-s",
      "init",
      "stop",
      "-extra",
    ],
  },
  rust: {
    name: "Rust",
    nativeBuild: true,
    image: config.runtimeImages.rust,
    entryFile: "src/main.rs",
    testFile: "tests/solution_tests.rs",
    sourcePattern: /^(src|tests)\/(?:[a-z][a-z0-9_]*\/)*[a-z][a-z0-9_]*\.rs$/,
    environment: ["RUST_BACKTRACE=1", "RAYON_NUM_THREADS=1"],
    testCommand: [
      "sh",
      "-ec",
      `${compileRustTest} && /build/test_runner --test-threads=1`,
    ],
    runCommand: (part) => [
      "sh",
      "-ec",
      `${compileRustBin} && exec /build/solution --part "$1"`,
      "run-solution",
      String(part),
    ],
    testsPassed: (output) =>
        /test result: ok\. [1-9]\d* passed; 0 failed; 0 ignored;/.test(output),
    dockerBuild: [
      `RUN ${compileRustTest} && /build/test_runner --test-threads=1 && rm -f /build/test_runner`,
      `RUN rustc ${rustFlags} -O src/main.rs -o /app/solution`,
    ],
    entrypoint: ["/app/solution"],
  },
  zig: {
    name: "Zig",
    nativeBuild: true,
    image: config.runtimeImages.zig,
    entryFile: "src/main.zig",
    testFile: "tests/solution_tests.zig",
    sourcePattern: /^(src|tests)\/(?:[a-z][a-z0-9_]*\/)*[a-z][a-z0-9_]*\.zig$/,
    environment: ["ZIG_LOCAL_CACHE_DIR=/build/zig-cache", "ZIG_GLOBAL_CACHE_DIR=/build/zig-global"],
    testCommand: [
      "sh",
      "-ec",
      `zig test -fsingle-threaded ${zigTestArgs} ${zigCacheFlags}`,
    ],
    runCommand: (part) => [
      "sh",
      "-ec",
      `zig build-exe -fsingle-threaded -OReleaseFast -Mroot=src/main.zig -femit-bin=/build/solution ${zigCacheFlags} && exec /build/solution --part "$1"`,
      "run-solution",
      String(part),
    ],
    testsPassed: (output) =>
        /^All [1-9]\d* tests passed\.$/m.test(output) && !/skipped|failed|leaked/i.test(output),
    dockerBuild: [
      `RUN zig test -fsingle-threaded ${zigTestArgs} ${zigCacheFlags} && rm -rf /build/zig-*`,
      `RUN zig build-exe -fsingle-threaded -OReleaseFast -Mroot=src/main.zig -femit-bin=/app/solution ${zigCacheFlags} && rm -rf /build/zig-*`,
    ],
    entrypoint: ["/app/solution"],
  },
};

export function languageForDay(day) {
  validDay(day);
  const id = config.languagesByDay[String(day)];
  if (!Object.hasOwn(languages, id))
    throw new Error(`Unsupported language for day ${day}: ${id}`);
  if (!languages[id].image) throw new Error(`Missing runtimeImages.${id}`);
  return { id, ...languages[id] };
}

export async function loadInstructions(language) {
  const sharedInstructions = await readFile(
      new URL("../instructions/solve.md", import.meta.url),
      "utf8",
  );
  const skill = await readFile(
      new URL(`../skills/${language.id}/SKILL.md`, import.meta.url),
      "utf8",
  );
  return `${sharedInstructions.trim()}\n\n## Selected language: ${language.name}\n\n${stripFrontmatter(skill).trim()}\n`;
}

export function dockerfile(language, day) {
  return [
    `FROM ${language.image}`,
    "USER root",
    ...(language.nativeBuild ? ["RUN mkdir -p /build"] : []),
    ...language.environment.map((variable) => {
      const separator = variable.indexOf("=");
      const name = variable.slice(0, separator);
      const value = variable.slice(separator + 1);
      return `ENV ${name}=${JSON.stringify(value)}`;
    }),
    "WORKDIR /app",
    `COPY days/${day}/agent/src/ ./src/`,
    `COPY days/${day}/agent/tests/ ./tests/`,
    ...language.dockerBuild,
    "USER 65532:65532",
    `ENTRYPOINT ${JSON.stringify(language.entrypoint)}`,
    "",
  ].join("\n");
}
