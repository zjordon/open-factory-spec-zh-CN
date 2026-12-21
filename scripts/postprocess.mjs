#!/usr/bin/env node
// 后处理：翻译完成后对中文版文件做的机械加工，可以重复执行。
//   1. 覆写：把 config/overrides.json 里登记的行整行替换或移除
//   2. 链接：指向仓库里没有的上游文件和目录的相对链接，改指上游仓库
//   3. 锚点：给被链接引用的标题补上原来的锚点；上游写错的锚点按 config/anchor-fixes.json 改正
//   4. 资源：把引用到的图片和原样收录的文件从上游拷进仓库，与上游不一致的一律覆盖
// 用法：node scripts/postprocess.mjs [文件路径...]   不带参数时处理全部范围内的文件

import fs from "node:fs";
import path from "node:path";
import {
  ROOT,
  ASSET_EXT,
  isAbsolute,
  readSync,
  readScopeConfig,
  scopeFiles,
  verbatimFiles,
  lsTreeModes,
  indexMode,
  gitHere,
  listRepoFiles,
  lsTree,
  upstreamText,
  upstreamBlob,
  splitLines,
  readZh,
  overrideRanges,
  anchorPlan,
  analyze,
  splitTarget,
  resolveRepoPath,
  rewriteLine,
  ensureAnchors,
  ensureDir,
  fenceMap,
  carriedFlags,
  globToRegExp,
} from "./lib.mjs";

const same = (file, sha) => fs.existsSync(path.join(ROOT, file)) && fs.readFileSync(path.join(ROOT, file)).equals(upstreamBlob(sha, file));

function main(targets) {
  const sha = readSync().sha;
  const all = scopeFiles(sha);
  const files = targets.length ? targets : all;
  const tree = lsTree(sha);
  const { required } = anchorPlan(sha, all);
  const assets = new Set();
  let changedFiles = 0;
  let links = 0;
  let anchors = 0;
  let stale = 0;
  let failed = false;

  // 原样收录的文件先拷进来：缺失的补上，与上游不一致的覆盖。正文的相对链接要以它们已经存在为前提
  const verbatim = verbatimFiles(sha);
  const fixed = verbatim.filter((p) => !same(p, sha));
  for (const p of fixed) {
    ensureDir(p);
    fs.writeFileSync(path.join(ROOT, p), upstreamBlob(sha, p));
  }
  // 可执行位：Windows 上写文件和 git add 都不记录它，上游标了可执行的原样收录文件用 git update-index 补上
  const modes = lsTreeModes(sha);
  let chmod = 0;
  for (const p of verbatim) {
    if (modes.get(p) !== "100755" || indexMode(p) === "100755") continue;
    try {
      gitHere(["update-index", "--add", "--chmod=+x", p]);
      chmod++;
    } catch {
      console.log(`  注 ${p} — 没能设置可执行位（这个目录不是 git 仓库，或索引被别的程序占用）`);
    }
  }

  for (const file of files) {
    const text = readZh(file);
    if (text === null) {
      console.log(`× ${file} — 没有译文`);
      failed = true;
      continue;
    }
    const src = splitLines(upstreamText(sha, file));
    const zh = splitLines(text);
    if (zh.length !== src.length) {
      console.log(`× ${file} — 译文 ${zh.length} 行，上游 ${src.length} 行，行数不一致，已跳过`);
      failed = true;
      continue;
    }
    const { indices, reports } = overrideRanges(file, src);
    const need = required.get(file) ?? new Map();
    const { inside } = fenceMap(src);
    // 跨行代码的续行，上游和译文各自判断
    const srcCarried = carriedFlags(src);
    const zhCarried = carriedFlags(zh);
    let fileLinks = 0;
    let fileAnchors = 0;
    let fileStale = 0;
    const collect = (t) => {
      if (!t || isAbsolute(t)) return;
      const { p } = splitTarget(t);
      if (!p) return;
      const full = resolveRepoPath(file, p);
      if (ASSET_EXT.test(full) && tree.has(full)) assets.add(full);
    };
    const out = zh.map((line, i) => {
      if (indices.has(i)) return indices.get(i);
      if (inside[i]) return line; // 代码块里不动
      let l = rewriteLine(file, line, sha, zhCarried[i]);
      if (l !== line) fileLinks++;
      if (need.has(i)) {
        const withAnchor = ensureAnchors(l, need.get(i));
        if (withAnchor !== l) fileAnchors++;
        l = withAnchor;
      }
      // 上游没有、现在也不再需要的显式锚点（标题编号变化后留下的）去掉
      const srcIds = new Set(analyze(src[i], srcCarried[i]).ids);
      const kept = need.get(i) ?? new Set();
      const fresh = l.replace(/<a id="([^"]+)"><\/a>/g, (m, id) => (srcIds.has(id) || kept.has(id) ? m : ""));
      if (fresh !== l) {
        l = fresh;
        fileStale++;
      }
      const a = analyze(l, zhCarried[i]);
      for (const t of a.targets) collect(t);
      for (const [, v] of a.attrs) collect(v);
      return l;
    });
    links += fileLinks;
    anchors += fileAnchors;
    stale += fileStale;
    // 文件末尾是否有换行跟随上游
    const result = `${out.join("\n")}${upstreamText(sha, file).endsWith("\n") ? "\n" : ""}`;
    if (result !== text) {
      ensureDir(file);
      fs.writeFileSync(path.join(ROOT, file), result);
      changedFiles++;
      console.log(`√ ${file} — 已处理（改写链接 ${fileLinks} 行，覆写 ${indices.size} 行，补锚点 ${fileAnchors} 处${fileStale ? `，清理失效锚点 ${fileStale} 处` : ""}）`);
    } else console.log(`- ${file} — 无变化`);
    for (const rep of reports) if (rep.problem) console.log(`  注 ${rep.note}：${rep.problem}`);
  }

  // 引用到的图片：缺失的补上，与上游不一致的覆盖；上游已删除的原样收录文件跟着删
  let copied = fixed.length;
  for (const p of assets) {
    if (!tree.has(p) || same(p, sha)) continue;
    ensureDir(p);
    fs.writeFileSync(path.join(ROOT, p), upstreamBlob(sha, p));
    copied++;
  }
  const verbatimGlobs = (readScopeConfig().verbatim ?? []).map(globToRegExp);
  let removed = 0;
  for (const p of listRepoFiles()) {
    if (!verbatimGlobs.some((r) => r.test(p)) || verbatim.includes(p) || all.includes(p)) continue;
    fs.rmSync(path.join(ROOT, p));
    removed++;
  }
  console.log(`\n后处理完成：改动 ${changedFiles} 个文件，改写链接 ${links} 行，补锚点 ${anchors} 处${stale ? `，清理失效锚点 ${stale} 处` : ""}，拷入资源 ${copied} 个（共引用 ${assets.size} 个，原样收录 ${verbatim.length} 个）${chmod ? `，设置可执行位 ${chmod} 个` : ""}${removed ? `，删除上游已移除的文件 ${removed} 个` : ""}`);
  if (failed) process.exit(1);
}

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) console.log("用法：node scripts/postprocess.mjs [文件路径...]");
else main(args);
