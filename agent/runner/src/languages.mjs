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
      !/skipped|expected failures/i.test(output),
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
};

export function languageForDay(day) {
  validDay(day);
  const id = config.languagesByDay[String(day)];
  if (!Object.hasOwn(languages, id))
    throw new Error(`Unsupported language for day ${day}: ${id}`);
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
  return `${sharedInstructions}\n\n## Selected language: ${language.name}\n\n${skill}`;
}

export function dockerfile(language, day) {
  return [
    `FROM ${language.image}`,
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
