#!/usr/bin/env node
// 中文版校验：逐行对照上游原文，检查译文没有破坏结构；原样收录的文件必须与上游逐字节一致。
//   node scripts/check-translation.mjs              校验整个仓库
//   node scripts/check-translation.mjs C001 C002    只校验 .work 里这几个片段
//   node scripts/check-translation.mjs --chunks all

import fs from "node:fs";
import path from "node:path";
import {
  ROOT,
  ASSET_EXT,
  OWN_FILES,
  isAbsolute,
  forbidden,
  readJSON,
  readSync,
  readScopeConfig,
  readZh,
  scopeFiles,
  verbatimFiles,
  lsTreeModes,
  indexMode,
  listRepoFiles,
  lsTree,
  upstreamText,
  upstreamBlob,
  splitLines,
  lineStates,
  checkPair,
  overrideRanges,
  anchorPlan,
  analyze,
  splitTarget,
  resolveRepoPath,
  fenceMap,
  globToRegExp,
} from "./lib.mjs";
import { printResult } from "./report.mjs";

const args = process.argv.slice(2);
const sha = readSync().sha;
let totalProblems = 0;
let totalWarnings = 0;

function summary(unit) {
  console.log(`\n${unit}校验完成：问题 ${totalProblems} 个，疑似未翻译 ${totalWarnings} 处`);
  process.exit(totalProblems ? 1 : 0);
}

function chunkMode(ids) {
  const plan = readJSON(".work/plan.json");
  if (plan.sha !== sha) {
    console.log(`× .work/plan.json 对应的上游 commit（${plan.sha.slice(0, 7)}）与 sync.json（${sha.slice(0, 7)}）不一致，请重新执行 node scripts/chunk.mjs --plan`);
    process.exit(1);
  }
  for (const id of ids) {
    const c = plan.chunks.find((x) => x.id === id);
    if (!c) {
      console.log(`× ${id} 不在 .work/plan.json 里`);
      totalProblems++;
      continue;
    }
    const outPath = path.join(ROOT, ".work", "out", `${id}.md`);
    if (!fs.existsSync(outPath)) {
      console.log(`× ${id} ${c.file} L${c.start}-${c.end} — 缺少译文文件 .work/out/${id}.md`);
      totalProblems++;
      continue;
    }
    const all = splitLines(upstreamText(sha, c.file));
    const src = all.slice(c.start - 1, c.end);
    const zh = splitLines(fs.readFileSync(outPath, "utf8").replace(/\r\n/g, "\n"));
    const r = checkPair(src, zh, { fromFile: c.file, sha, states: lineStates(all).slice(c.start - 1, c.end), raw: true });
    totalProblems += r.problems.length;
    totalWarnings += r.warnings.length;
    printResult(id, `${c.file} L${c.start}-${c.end}`, r);
  }
  summary("片段");
}

function fullMode() {
  const files = scopeFiles(sha);
  const verbatim = verbatimFiles(sha);
  const scope = readScopeConfig();
  const { required, unmapped } = anchorPlan(sha, files);
  const repoFiles = listRepoFiles();
  const repoSet = new Set(repoFiles);
  const tree = lsTree(sha);

  for (const g of scope.never ?? []) {
    const re = globToRegExp(g);
    for (const f of repoFiles) {
      if (re.test(f)) {
        console.log(`× 约定不收录的文件出现在仓库里：${f}`);
        totalProblems++;
      }
    }
  }
  // 本仓库自己的文件（恰好与上游同名的不算违规）
  for (const f of repoFiles) {
    if (tree.has(f) && !files.includes(f) && !verbatim.includes(f) && !ASSET_EXT.test(f) && !OWN_FILES.has(f)) {
      console.log(`× 上游文件不在翻译范围内，却出现在仓库里：${f}`);
      totalProblems++;
    }
  }
  // 原样收录的文件：必须存在，并且与上游逐字节一致；上游已经删掉的，本地副本也要删
  for (const f of verbatim) {
    const full = path.join(ROOT, f);
    if (!fs.existsSync(full)) {
      console.log(`× ${f} — 原样收录的文件缺失，运行 node scripts/postprocess.mjs 补上`);
      totalProblems++;
    } else if (!fs.readFileSync(full).equals(upstreamBlob(sha, f))) {
      console.log(`× ${f} — 原样收录的文件与上游不一致`);
      totalProblems++;
    }
  }
  const verbatimGlobs = (scope.verbatim ?? []).map(globToRegExp);
  for (const f of repoFiles) {
    if (verbatimGlobs.some((r) => r.test(f)) && !verbatim.includes(f) && !files.includes(f)) {
      console.log(`× 上游已经没有这个文件，原样收录的副本要删掉：${f}`);
      totalProblems++;
    }
  }
  // 已入库的原样收录文件，可执行位也要与上游一致。Windows 上 git add 不记录可执行位，靠后处理里的 git update-index 补上
  const modes = lsTreeModes(sha);
  for (const f of verbatim) {
    const tracked = indexMode(f);
    if (tracked && tracked !== modes.get(f)) {
      console.log(`× ${f} — 可执行位与上游不一致（上游 ${modes.get(f)}，这里是 ${tracked}），运行 node scripts/postprocess.mjs 修正`);
      totalProblems++;
    }
  }
  for (const [needle, why] of forbidden()) {
    for (const f of repoFiles) {
      if (f.includes(needle)) {
        console.log(`× 仓库里有不应出现的文件（${why}）：${f}`);
        totalProblems++;
      }
    }
  }

  for (const file of files) {
    const srcText = upstreamText(sha, file);
    const src = splitLines(srcText);
    const text = readZh(file);
    if (text === null) {
      console.log(`× ${file} — 缺少译文`);
      totalProblems++;
      continue;
    }
    if (text.endsWith("\n") !== srcText.endsWith("\n")) {
      console.log(`× ${file} — 文件末尾${srcText.endsWith("\n") ? "应有" : "不应有"}换行，须与上游一致`);
      totalProblems++;
    }
    const zh = splitLines(text);
    const { indices, reports } = overrideRanges(file, src);
    for (const rep of reports) if (rep.problem) console.log(`注 ${file} — ${rep.note}：${rep.problem}`);

    const r = checkPair(src, zh, {
      fromFile: file,
      sha,
      states: lineStates(src),
      expected: indices,
      anchors: required.get(file),
    });
    totalProblems += r.problems.length;
    totalWarnings += r.warnings.length;
    printResult(file, `${zh.length} 行`, r);

    const joined = zh.join("\n");
    for (const [needle, why] of forbidden()) {
      if (joined.includes(needle)) {
        console.log(`  × ${file} 含有不应出现的内容（${why}）：${needle}`);
        totalProblems++;
      }
    }
    const { inside } = fenceMap(src);
    const missing = new Set();
    const broken = new Set();
    for (let i = 0; i < zh.length; i++) {
      if (inside[i] || indices.has(i)) continue;
      for (const t of analyze(zh[i]).targets) {
        if (!t || t.startsWith("#") || isAbsolute(t)) continue;
        const { p } = splitTarget(t);
        if (!p) continue;
        const full = resolveRepoPath(file, p).replace(/\/+$/, "");
        const hasDir = (set) => [...set].some((f) => f.startsWith(full + "/"));
        if (repoSet.has(full) || hasDir(repoSet)) continue;
        // 上游里有这个文件而仓库里没有，才是翻译的问题；上游自己就写错的链接原样保留
        (tree.has(full) || hasDir(tree.keys()) ? missing : broken).add(t);
      }
    }
    for (const t of missing) {
      console.log(`  × ${file} 引用的文件在仓库里不存在：${t}`);
      totalProblems++;
    }
    for (const t of broken) console.log(`  注 ${file} — 上游本身失效的相对链接，原样保留：${t}`);
  }

  for (const u of unmapped) console.log(`注 上游本身就失效的锚点链接，原样保留：${u.from} -> ${u.target}`);

  const license = readZh("LICENSE");
  if (license !== upstreamText(sha, "LICENSE")) {
    console.log("× LICENSE 必须与上游的 LICENSE 逐字一致（MIT 要求保留原始版权声明和许可声明）");
    totalProblems++;
  }
  summary("全仓库");
}

if (args.length) {
  const ids = args.includes("--chunks") ? (args.includes("all") ? readJSON(".work/plan.json").chunks.map((c) => c.id) : args.filter((a) => a !== "--chunks")) : args;
  chunkMode(ids);
} else fullMode();
