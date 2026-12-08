import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  lstat,
  realpath,
  rm,
} from "node:fs/promises";
import path from "node:path";
import { languages, dockerfile } from "./languages.mjs";

export function allowedFile(name, language = languages.python) {
  return name === "README.md" || language.sourcePattern.test(name);
}
export async function safePath(root, name, language = languages.python) {
  if (!allowedFile(name, language))
    throw new Error(
      `Only README.md and ${language.name} source/test files are allowed.`,
    );
  let current = root;
  for (const segment of name.split("/")) {
    current = path.join(current, segment);
    const stat = await lstat(current).catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    if (stat?.isSymbolicLink()) throw new Error("Symlinks are not allowed.");
  }
  return current;
}
export async function listFiles(
  root,
  language = languages.python,
  prefix = "",
) {
  const result = [];
  for (const entry of await readdir(path.join(root, prefix), {
    withFileTypes: true,
  }).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return [];
  })) {
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) throw new Error("Symlinks are not allowed.");
    if (entry.isDirectory())
      result.push(...(await listFiles(root, language, name)));
    else if (allowedFile(name, language)) result.push(name);
    else throw new Error(`Unexpected generated file: ${name}`);
  }
  return result.sort();
}
export async function readSource(root, name, language = languages.python) {
  return readFile(await safePath(root, name, language), "utf8");
}
export async function writeSource(
  root,
  name,
  content,
  language = languages.python,
) {
  if (Buffer.byteLength(content) > 100000 || content.includes("\0"))
    throw new Error("File must be UTF-8 text, at most 100 kB.");
  const file = await safePath(root, name, language);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}
export function checkPrivacy(content, privateTexts) {
  if (
    /-----BEGIN .*PRIVATE KEY-----|\b(?:sk-ant-|ghp_|github_pat_)[A-Za-z0-9_-]{10,}/.test(
      content,
    )
  )
    throw new Error("secret_in_output");
  // Refuse verbatim long fragments, even when the file is named like source or a test.
  for (const text of privateTexts.filter(Boolean)) {
    if (text.length >= 12 && content.includes(text.trim()))
      throw new Error("private_material_in_output");
    for (let i = 0; i + 80 <= text.length; i += 40)
      if (content.includes(text.slice(i, i + 80)))
        throw new Error("private_material_in_output");
  }
}
export async function exportSolution({
  source,
  target,
  parts,
  metadata,
  privateTexts,
  language = languages.python,
}) {
  const files = await listFiles(source, language);
  if (files.length > 38)
    throw new Error("Too many files for the analysis contract.");
  if (!files.includes(language.entryFile) || !files.includes("README.md"))
    throw new Error("Missing source or README.");
  let total = 0;
  // Validate ALL files before copying any file into the publish tree.
  const contents = [];
  for (const name of files) {
    const text = await readSource(source, name, language);
    total += Buffer.byteLength(text);
    checkPrivacy(text, privateTexts);
    if (Buffer.byteLength(text) > 100000 || total > 1_000_000)
      throw new Error("Output exceeds analysis limits.");
    contents.push([name, text]);
  }
  for (const [name, text] of contents) {
    const file = path.join(target, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
  }
  const json = (value) => JSON.stringify(value, null, 2) + "\n";
  await writeFile(path.join(target, "run.json"), json(metadata));
  // Explicit parts prevent a partially completed run from claiming support for part 2.
  if (parts.length < 2)
    await writeFile(path.join(target, "solution.json"), json({ parts }));
  else await rm(path.join(target, "solution.json"), { force: true });
  const day = path.basename(path.dirname(target));
  await writeFile(path.join(target, "Dockerfile"), dockerfile(language, day));
}
