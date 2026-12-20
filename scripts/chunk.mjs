#!/usr/bin/env node
// 批量翻译辅助：把范围内的上游文件切成按行对齐的片段并登记分组，译完再拼装回仓库。
//   node scripts/chunk.mjs --plan [--only <路径>] [--sha <commit>] [--soft 10000] [--hard 18000] [--per-agent 55000]
//   node scripts/chunk.mjs --assemble [--sha <commit>] [--force]
// --only 只处理一个文件（同步时翻译新增的大文件用）；--sha 指定上游 commit，默认取 sync.json 里的

import fs from "node:fs";
import path from "node:path";
import { ROOT, readSync, scopeFiles, upstreamText, splitLines, fenceMap, frontmatterEnd, lineStates, checkPair, ensureDir, ensureCommit } from "./lib.mjs";
import { printResult } from "./report.mjs";

const SRC = path.join(ROOT, ".work", "src");
const OUT = path.join(ROOT, ".work", "out");
const PLAN = path.join(ROOT, ".work", "plan.json");

const args = process.argv.slice(2);
const has = (name) => args.includes(name);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i === -1 ? dflt : Number(args[i + 1]);
};

const isBlank = (l) => /^\s*$/.test(l);
const isHeading = (l) => /^#{1,6}\s/.test(l);
const sum = (arr) => arr.reduce((a, b) => a + b, 0);

// 把一个文件切成若干片段。片段边界优先落在空行或标题前，不切进代码块和 frontmatter；
// 单个代码块超过 hard 时才允许硬切（forced）。
function chunkFile(lines, soft, hard) {
  const n = lines.length;
  const len = lines.map((l) => Buffer.byteLength(l) + 1);
  const total = sum(len);
  if (total <= soft) return [{ start: 1, end: n, bytes: total, forced: false }];
  const { inside } = fenceMap(lines);
  const fmEnd = frontmatterEnd(lines);
  const ok = (j) => j > fmEnd && !inside[j];
  const good = (j) => ok(j) && (isBlank(lines[j - 1]) || isHeading(lines[j]));
  const out = [];
  let start = 0;
  while (start < n) {
    let i = start;
    let size = 0;
    let lastGood = -1;
    let lastOk = -1;
    for (;;) {
      if (i > start && size + len[i] > hard) break;
      size += len[i];
      i++;
      if (i >= n) break;
      if (size >= soft && good(i)) break;
      if (good(i)) lastGood = i;
      if (ok(i)) lastOk = i;
    }
    let end = i;
    let forced = false;
    if (end < n && !good(end)) {
      const sizeAt = (j) => sum(len.slice(start, j));
      if (lastGood > start && sizeAt(lastGood) >= soft * 0.6) end = lastGood;
      else if (!ok(end)) {
        if (lastOk > start) end = lastOk;
        else forced = true;
      }
    }
    const rest = sum(len.slice(end));
    if (rest > 0 && rest < 1500 && end > start + 1) end = n; // 末尾零头并入上一片段
    out.push({ start: start + 1, end, bytes: sum(len.slice(start, end)), forced });
    start = end;
  }
  return out;
}

function plan() {
  const sha = has("--sha") ? args[args.indexOf("--sha") + 1] : readSync().sha;
  const only = has("--only") ? args[args.indexOf("--only") + 1] : null;
  const soft = flag("--soft", 10000);
  const hard = flag("--hard", 18000);
  const perAgent = flag("--per-agent", 55000);
  ensureCommit(sha);
  const all = scopeFiles(sha);
  const files = only ? all.filter((f) => f === only) : all;
  if (!files.length) {
    console.log(`× ${only} 不在翻译范围内（上游 ${sha.slice(0, 7)}）。新增的文件要用 --sha 指定包含它的 commit`);
    process.exit(1);
  }
  fs.rmSync(SRC, { recursive: true, force: true });
  fs.mkdirSync(SRC, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });
  const chunks = [];
  for (const file of files) {
    const lines = splitLines(upstreamText(sha, file));
    for (const c of chunkFile(lines, soft, hard)) {
      const id = `C${String(chunks.length + 1).padStart(3, "0")}`;
      const text = `${lines.slice(c.start - 1, c.end).join("\n")}\n`;
      fs.writeFileSync(path.join(SRC, `${id}.md`), text);
      chunks.push({ id, file, start: c.start, end: c.end, bytes: Buffer.byteLength(text), forced: c.forced });
    }
  }
  // 分组：体量不大的文件整份交给同一组，保证一个文件里的术语一致；大文件按字节预算切给多组
  const byFile = new Map();
  for (const c of chunks) {
    if (!byFile.has(c.file)) byFile.set(c.file, []);
    byFile.get(c.file).push(c);
  }
  const agents = [];
  let cur = null;
  const newGroup = () => {
    cur = { id: `A${String(agents.length + 1).padStart(2, "0")}`, chunks: [], bytes: 0 };
    agents.push(cur);
  };
  for (const list of byFile.values()) {
    const fileBytes = sum(list.map((c) => c.bytes));
    const whole = fileBytes <= perAgent * 1.6;
    if (whole && (!cur || cur.bytes + fileBytes > perAgent * 1.15)) newGroup();
    for (const c of list) {
      if (!whole && (!cur || cur.bytes + c.bytes > perAgent)) newGroup();
      cur.chunks.push(c.id);
      cur.bytes += c.bytes;
    }
  }
  fs.writeFileSync(PLAN, JSON.stringify({ sha, soft, hard, chunks, agents }, null, 2));
  console.log(`已切出 ${chunks.length} 个片段，覆盖 ${files.length} 个文件，共 ${(sum(chunks.map((c) => c.bytes)) / 1024).toFixed(0)} KB`);
  console.log(`硬切（代码块内部）的片段：${chunks.filter((c) => c.forced).map((c) => c.id).join(", ") || "无"}`);
  console.log(`分成 ${agents.length} 组：`);
  for (const a of agents) {
    const list = a.chunks.map((id) => chunks.find((c) => c.id === id));
    const fileSet = new Set(list.map((c) => c.file));
    const first = list[0].file;
    const last = list[list.length - 1].file;
    const range = first === last ? first : `${first} … ${last}`;
    console.log(`  ${a.id}  ${(a.bytes / 1024).toFixed(0).padStart(3)} KB  ${String(list.length).padStart(2)} 片  ${fileSet.size} 个文件  ${range}`);
  }
}

function assemble(force) {
  const data = JSON.parse(fs.readFileSync(PLAN, "utf8"));
  const sha = has("--sha") ? args[args.indexOf("--sha") + 1] : readSync().sha;
  ensureCommit(sha);
  if (data.sha !== sha) {
    console.log(`× .work/plan.json 对应的上游 commit 与 sync.json 不一致`);
    process.exit(1);
  }
  const byFile = new Map();
  for (const c of data.chunks) {
    if (!byFile.has(c.file)) byFile.set(c.file, []);
    byFile.get(c.file).push(c);
  }
  let failed = 0;
  let written = 0;
  for (const [file, list] of byFile) {
    const all = splitLines(upstreamText(sha, file));
    const states = lineStates(all);
    const texts = [];
    let bad = false;
    for (const c of list) {
      const outPath = path.join(OUT, `${c.id}.md`);
      if (!fs.existsSync(outPath)) {
        console.log(`× ${c.id} ${file} L${c.start}-${c.end} — 缺少译文文件`);
        bad = true;
        continue;
      }
      const zh = splitLines(fs.readFileSync(outPath, "utf8").replace(/\r\n/g, "\n"));
      const r = checkPair(all.slice(c.start - 1, c.end), zh, { fromFile: file, sha, states: states.slice(c.start - 1, c.end), raw: true });
      if (r.problems.length && !force) {
        printResult(c.id, `${file} L${c.start}-${c.end}`, { problems: r.problems, warnings: [] });
        bad = true;
        continue;
      }
      texts.push(zh.join("\n"));
    }
    if (bad) {
      failed++;
      continue;
    }
    let text = `${texts.join("\n")}\n`;
    if (!upstreamText(sha, file).endsWith("\n")) text = text.replace(/\n$/, "");
    ensureDir(file);
    fs.writeFileSync(path.join(ROOT, file), text);
    written++;
  }
  console.log(`\n拼装完成：写入 ${written} 个文件，${failed} 个文件因片段未通过而跳过`);
  console.log("下一步：node scripts/postprocess.mjs && node scripts/check-translation.mjs");
  process.exit(failed ? 1 : 0);
}

if (has("--plan")) plan();
else if (has("--assemble")) assemble(has("--force"));
else {
  console.log("用法：node scripts/chunk.mjs --plan | --assemble [--force]");
  process.exit(2);
}
