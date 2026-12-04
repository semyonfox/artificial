import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { parse as parseSvelte } from "svelte/compiler";

// resolve the JavaScript parser through Svelte, which already depends on it
const { parse: parseJs } = createRequire(import.meta.resolve("svelte/compiler"))("acorn");
const baselinePath = "scripts/comment-baseline.json";
const skippedPath = /(^|\/)(?:migrations?|fixtures|__fixtures__|dist|build|coverage|\.idea|generated|__generated__|\.svelte-kit|node_modules|vendor|third_party|third-party)\/|\.(?:gen|min)\.[^.]+$/;
const sourcePath = /\.(?:[cm]?js|svelte|css|html|sh|ya?ml)$|(?:^|\/)(?:Dockerfile|\.gitattributes|\.gitignore|\.dockerignore)$|^\.githooks\/[^/.]+$/;
const generatedHeader = /^(?:\s*\/\/|\s*\/\*+|\s*<!--|\s*#)\s*(?:\*\s*)?(?:@generated\b|(?:auto[- ]?generated|do not edit)\b)/i;
const directive = /^(?:eslint-(?:disable|enable|env)\b|eslint\b|global[s]?\b|@ts-(?:expect-error|ignore|nocheck|check)\b|svelte-ignore\b|shellcheck\s|(?:syntax|escape|check)=|nolint\b|@?pragma\b|prettier-ignore\b|istanbul ignore\b|c8 ignore\b|@vite-ignore\b|@(?:jsx\w*|preserve|license)\b|#(?:region|endregion|__PURE__|__NO_SIDE_EFFECTS__|\s*sourceMappingURL)\b)/;
const list = process.argv.includes("--list");
const licence = /^(?:SPDX-License-Identifier:|(?:copyright\b|licensed under\b))/i;

function markupComments(node, comments) {
  if (!node || typeof node !== "object") return;
  if (node.type === "Comment") {
    comments.push({ start: node.start, end: node.end, value: node.data });
    return;
  }
  for (const child of Object.values(node)) markupComments(child, comments);
}

function readComments(path, source) {
  if (/\.[cm]?js$/.test(path)) {
    const comments = [];
    parseJs(source, {
      ecmaVersion: "latest",
      sourceType: path.endsWith(".cjs") ? "commonjs" : "module",
      onComment: comments,
    });
    return comments;
  }
  if (/\.(?:svelte|html)$/.test(path)) {
    const ast = parseSvelte(source, { modern: true });
    const comments = [...ast.comments, ...(ast.css?.comments ?? [])];
    markupComments(ast.fragment, comments);
    return comments;
  }
  if (path.endsWith(".css")) {
    const open = "<style>";
    const { css } = parseSvelte(open + source + "</style>", { modern: true });
    return css.comments.map(({ start, end, value }) =>
      ({ start: start - open.length, end: end - open.length, value }));
  }
  return [...source.matchAll(/^[\t ]*#(?!\!)([^\r\n]*)/gm)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    value: match[1],
  }));
}

const git = (args, input) => execFileSync("git", args, { input, encoding: "utf8" });
const paths = [...new Set(git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"]).split("\0"))]
  .filter((path) => sourcePath.test(path) && !skippedPath.test(path) && !path.endsWith("-lock.yaml"))
  .sort();
const attributes = git(
  ["check-attr", "-z", "--stdin", "linguist-generated", "linguist-vendored"],
  paths.map((path) => path + "\0").join(""),
).split("\0");
const excluded = new Set();
for (let index = 0; index + 2 < attributes.length; index += 3) {
  const [path, , value] = attributes.slice(index, index + 3);
  if (value === "set" || value === "true") excluded.add(path);
}

const counts = new Map();
for (const path of paths) {
  if (excluded.has(path)) continue;
  let source;
  try {
    if (!lstatSync(path).isFile()) continue;
    source = readFileSync(path, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") continue;
    throw error;
  }
  if (generatedHeader.test(source.replace(/^#![^\n]*\n/, ""))) continue;
  const comments = readComments(path, source).filter(({ start, value }) => {
    if (start === 0 && source.startsWith("#!")) return false;
    const body = value.trim().replace(/^[*!]\s*/, "");
    return !directive.test(body) && !licence.test(body)
      && !/^ADR-\d{4}(?:\s+[^\r\n]*)?$/.test(body);
  }).sort((left, right) => left.start - right.start);
  if (comments.length) counts.set(path, comments.length);
  if (list) {
    for (const { start, end, value } of comments) {
      const line = source.slice(0, start).split("\n").length;
      console.log(JSON.stringify({ path, line, start, end, value }));
    }
  }
}

if (!list) {
  const baseline = new Map(Object.entries(JSON.parse(readFileSync(baselinePath, "utf8"))));
  for (const path of new Set([...counts.keys(), ...baseline.keys()])) {
    const actual = counts.get(path) ?? 0;
    const allowed = baseline.get(path);
    if (counts.get(path) === allowed && (counts.has(path) || !baseline.has(path))) continue;
    console.error(`${path}: ${actual} comments, ${allowed ?? 0} in ${baselinePath}`);
    process.exitCode = 1;
  }
  if (process.exitCode) {
    console.error("Remove redundant comments. Update the baseline to match the remaining count and explain any increases in the PR.");
  }
}
