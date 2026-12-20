#!/usr/bin/env node
// 按行号把译文打到上游原文上：从上游原文出发，只替换补丁里列出的行，其余行保持原样。
// 适合由 agent 直接翻译体量不大的文件，以及同步时翻译新增的文件。每次都从上游原文重新生成，所以可以反复修改补丁。
//   node scripts/patch-lines.mjs <文件路径> <补丁文件> [--sha <commit>]
// 补丁里每个条目占三行：
//   @@ <行号>
//   <上游原文>
//   <译文>
// 上游原文用来防止行号错位，写全或只写开头都行：它必须是上游对应行的开头，对不上时整个补丁都不写入。
// 比较时忽略首尾空白、弯引号与直引号的差别。
// 注意：它生成的是整份文件，直接在译文里做的修改会被下一次运行覆盖。

import fs from "node:fs";
import path from "node:path";
import { ROOT, readSync, scopeFiles, upstreamText, splitLines, ensureCommit, ensureDir } from "./lib.mjs";

const args = process.argv.slice(2);
if (args.length < 2 || args.includes("--help") || args.includes("-h")) {
  console.log("用法：node scripts/patch-lines.mjs <文件路径> <补丁文件> [--sha <commit>]");
  process.exit(args.length < 2 ? 2 : 0);
}
const [file, patch] = args;
const sha = args.includes("--sha") ? args[args.indexOf("--sha") + 1] : readSync().sha;
ensureCommit(sha);
if (!scopeFiles(sha).includes(file)) {
  console.log(`× ${file} 不在翻译范围内（上游 ${sha.slice(0, 7)}）`);
  process.exit(1);
}

const text = upstreamText(sha, file);
const lines = splitLines(text);
const norm = (s) => s.normalize("NFC").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const raw = fs.readFileSync(patch, "utf8").replace(/\r\n/g, "\n").split("\n");
let applied = 0;
let bad = 0;
let shown = 0;
for (let i = 0; i < raw.length; ) {
  const head = raw[i];
  if (head.trim() === "") {
    i++;
    continue;
  }
  const fail = (msg, up) => {
    bad++;
    if (shown++ < 10) console.log(`× 补丁第 ${i + 1} 行：${msg}${up ? `\n  上游：${up.slice(0, 90)}` : ""}\n  补丁：${(raw[i + 1] ?? "").slice(0, 90)}`);
  };
  const n = /^@@ (\d+)$/.exec(head)?.[1];
  if (!n || raw[i + 1] === undefined || raw[i + 2] === undefined) {
    fail("条目应占三行：“@@ <行号>”、上游原文、译文");
    i++;
    continue;
  }
  const at = Number(n);
  if (at < 1 || at > lines.length) fail(`行号 ${at} 超出范围（上游共 ${lines.length} 行）`);
  else if (norm(raw[i + 1]).length < 8 || !norm(lines[at - 1]).startsWith(norm(raw[i + 1]))) fail(`第 ${at} 行与上游原文对不上`, lines[at - 1]);
  else if (lines[at - 1] !== raw[i + 2]) {
    lines[at - 1] = raw[i + 2];
    applied++;
  }
  i += 3;
}
if (bad) {
  console.log(`× ${path.basename(patch)}：${bad} 个条目有问题，没有写入 ${file}`);
  process.exit(1);
}
ensureDir(file);
fs.writeFileSync(path.join(ROOT, file), `${lines.join("\n")}${text.endsWith("\n") ? "\n" : ""}`);
console.log(`√ ${file}：替换 ${applied} 行（上游共 ${lines.length} 行）`);
console.log("下一步：node scripts/postprocess.mjs && node scripts/check-translation.mjs");
