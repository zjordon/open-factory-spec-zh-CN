#!/usr/bin/env node
// 同步上游：找出两次 commit 之间、翻译范围内的变化。机械能改的直接改，剩下的列成待办。
//   node scripts/sync.mjs                      检测：旧 = sync.json 的 sha，新 = origin/main
//   node scripts/sync.mjs --new <sha>          指定新的 commit
//   node scripts/sync.mjs --apply              把机械可改的行写入译文，并写出 .work/sync-jobs.md
//   node scripts/sync.mjs --finish [--note …]  待办处理完后，更新 sync.json 与 SYNC.md，再跑后处理和校验
//   node scripts/sync.mjs --selftest <旧> <新>  用上游旧文本冒充译文，检验机械改写规则
// 上游的提交里，不少只是改数字、改链接（版本号、star 数、徽章时间戳）。这些改动不需要模型，按规则直接套到译文上。
// 原样收录的文件（schemas/）不需要翻译：收尾时后处理会用上游的新版本覆盖本地的。

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ROOT, readSync, scopeFiles, verbatimFiles, lsTree, upstreamText, splitLines, readZh, compareLines, carriedFlags, ensureCommit, git } from "./lib.mjs";

const WORK = path.join(ROOT, ".work");
const args = process.argv.slice(2);
const has = (n) => args.includes(n);
const val = (n) => {
  const i = args.indexOf(n);
  return i === -1 ? null : args[i + 1];
};

const TOKEN = /\d[\d,.]*[kKmM]?|https?:\/\/[^\s<>"'`)]+/g;
const skeleton = (s) => s.replace(TOKEN, "\u0000");
const occurrences = (hay, needle) => hay.split(needle).length - 1;
const ending = (sha, file) => (upstreamText(sha, file).endsWith("\n") ? "\n" : "");

// 上游一行从 old 变成 next：差异只在数字或 URL 里，并且这些片段在译文行里恰好出现一次时，可以直接套用。
// 译文行必须先与旧版结构对得上，套用后还必须与新版结构对得上，两关都过才算机械可改。
// 三个 carried 参数分别是上游旧行、译文行、上游新行是不是跨行代码的续行
function mechanical(old, next, zh, file, oldSha, newSha, oldCarried = false, zhCarried = false, nextCarried = false) {
  if (compareLines(old, zh, { fromFile: file, sha: oldSha, srcCarried: oldCarried, zhCarried }).length) return null;
  if (skeleton(old) !== skeleton(next)) return null;
  const a = old.match(TOKEN) ?? [];
  const b = next.match(TOKEN) ?? [];
  if (a.length !== b.length) return null;
  let out = zh;
  let kind = "number";
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (occurrences(out, a[i]) !== 1) return null;
    out = out.replace(a[i], () => b[i]);
    if (/^https?:/.test(a[i])) kind = "badge";
  }
  return compareLines(next, out, { fromFile: file, sha: newSha, srcCarried: nextCarried, zhCarried }).length ? null : { text: out, kind };
}

// 两个 commit 之间每个文件的变更块：a/b 是旧版起点和行数，c/d 是新版起点和行数
function diffHunks(oldSha, newSha, files) {
  const map = new Map();
  if (!files.length) return map;
  const out = git(["diff", "--unified=0", "--no-color", "--no-ext-diff", "--text", oldSha, newSha, "--", ...files]).toString("utf8");
  let current = null;
  for (const line of out.split("\n")) {
    const file = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
    if (file) {
      current = [];
      map.set(file[2], current);
      continue;
    }
    const h = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (h && current) {
      current.push({ a: Number(h[1]), b: h[2] === undefined ? 1 : Number(h[2]), c: Number(h[3]), d: h[4] === undefined ? 1 : Number(h[4]) });
    }
  }
  return map;
}

function latestMain() {
  git(["fetch", "--quiet", "--depth", "1", "origin", "main"]);
  return git(["rev-parse", "FETCH_HEAD"]).toString("utf8").trim();
}

// 原样收录的文件在两个 commit 之间的增删改，只需要报告，后处理会自动对齐
function verbatimChanges(oldSha, newSha) {
  const before = verbatimFiles(oldSha);
  const after = verbatimFiles(newSha);
  const oldTree = lsTree(oldSha);
  const newTree = lsTree(newSha);
  return {
    added: after.filter((f) => !oldTree.has(f)),
    removed: before.filter((f) => !newTree.has(f)),
    changed: [...diffHunks(oldSha, newSha, after.filter((f) => oldTree.has(f)))].filter(([, hs]) => hs.length).map(([f]) => f),
  };
}

// identity 为真时用上游旧文本冒充译文，只用来检验机械改写规则
function scan(oldSha, newSha, identity) {
  const oldFiles = scopeFiles(oldSha);
  const newFiles = scopeFiles(newSha);
  const result = {
    added: newFiles.filter((f) => !oldFiles.includes(f)),
    removed: oldFiles.filter((f) => !newFiles.includes(f)),
    files: [],
    jobs: [],
    stats: { badge: 0, number: 0 },
  };
  const hunks = diffHunks(oldSha, newSha, oldFiles.filter((f) => newFiles.includes(f)));
  for (const [file, hs] of hunks) {
    if (!hs.length) continue;
    const oldLines = splitLines(upstreamText(oldSha, file));
    const newLines = splitLines(upstreamText(newSha, file));
    const text = identity ? null : readZh(file);
    const zh = identity ? oldLines : text === null ? null : splitLines(text);
    if (!zh || zh.length !== oldLines.length) {
      result.jobs.push({ file, kind: "misaligned", zhLines: zh?.length ?? 0, upstreamLines: oldLines.length });
      continue;
    }
    const oldCarried = carriedFlags(oldLines);
    const newCarried = carriedFlags(newLines);
    const zhCarried = carriedFlags(zh);
    const out = [];
    let cursor = 0;
    let applied = 0;
    for (const h of hs) {
      // 本变更块在旧译文里的起点。插入块给的是“在第 a 行之后”，a 为 0 表示文件开头，所以这里要防负数
      const start = Math.max(cursor, h.a - 1);
      out.push(...zh.slice(cursor, start));
      cursor = start;
      if (h.b === h.d && h.b > 0) {
        for (let k = 0; k < h.b; k++) {
          const old = oldLines[h.a - 1 + k];
          const next = newLines[h.c - 1 + k];
          const line = zh[h.a - 1 + k];
          const m = mechanical(old, next, line, file, oldSha, newSha, oldCarried[h.a - 1 + k], zhCarried[h.a - 1 + k], newCarried[h.c - 1 + k]);
          if (m) {
            out.push(m.text);
            applied++;
            result.stats[m.kind]++;
          } else {
            out.push(line);
            result.jobs.push({ file, kind: "line", line: h.c + k, zhLine: h.a + k, old, zh: line, next });
          }
        }
      } else {
        out.push(...zh.slice(cursor, cursor + h.b));
        // 纯插入时 git 给的 a 是“在第 a 行之后插入”，a 为 0 表示插在文件开头
        result.jobs.push({
          file,
          kind: "range",
          insert: h.b === 0,
          after: h.b === 0 ? h.a : null,
          oldRange: h.b === 0 ? [h.a + 1, h.a] : [h.a, h.a + h.b - 1],
          newRange: [h.c, h.c + h.d - 1],
          zh: zh.slice(h.a - 1, h.a - 1 + h.b),
          next: newLines.slice(h.c - 1, h.c - 1 + h.d),
        });
      }
      cursor += h.b;
    }
    out.push(...zh.slice(cursor));
    result.files.push({ file, lines: out, applied });
  }
  return result;
}

function describe(j) {
  if (j.kind === "misaligned") return `译文有 ${j.zhLines} 行，上游旧版有 ${j.upstreamLines} 行，对不上，需要整篇对照`;
  if (j.kind === "insert" || (j.kind === "range" && j.insert)) return `在第 ${j.after} 行之后插入 ${j.next.length} 行新内容`;
  if (j.kind === "range" && j.next.length === 0) return `删除第 ${j.oldRange[0]}–${j.oldRange[1]} 行`;
  if (j.kind === "range") return `用上游第 ${j.newRange[0]}–${j.newRange[1]} 行替换译文第 ${j.oldRange[0]}–${j.oldRange[1]} 行`;
  return `上游第 ${j.line} 行（对应译文第 ${j.zhLine} 行）`;
}

function writeWorklist(r, oldSha, newSha) {
  fs.mkdirSync(WORK, { recursive: true });
  fs.writeFileSync(path.join(WORK, "sync-jobs.json"), JSON.stringify(r.jobs, null, 2));
  const md = [`# 同步待办：上游 ${oldSha.slice(0, 7)} → ${newSha.slice(0, 7)}`, ""];
  md.push(`机械可改的行已由脚本处理（共 ${r.stats.badge + r.stats.number} 行：链接 ${r.stats.badge}，数字 ${r.stats.number}）。下面是留给翻译的改动。`, "");
  if (r.added.length) md.push("## 新增文件（需要整篇翻译）", "", ...r.added.map((f) => `- ${f}`), "");
  if (r.removed.length) md.push("## 上游已移除的文件（删除对应译文）", "", ...r.removed.map((f) => `- ${f}`), "");
  md.push(`## 需要处理的改动（${r.jobs.length} 处）`, "", "同一文件里的改动已经按从下到上的顺序排好，依次处理即可，前面的插入和删除不会打乱后面的行号。", "");
  const byFile = new Map();
  for (const j of r.jobs) {
    if (!byFile.has(j.file)) byFile.set(j.file, []);
    byFile.get(j.file).push(j);
  }
  const position = (j) => (j.kind === "line" ? j.zhLine : j.insert ? j.after + 0.5 : j.oldRange[0]);
  for (const [file, list] of byFile) {
    list.sort((x, y) => position(y) - position(x));
    md.push(`### ${file}`, "");
    for (const j of list) {
      md.push(`- ${describe(j)}`);
      if (j.kind === "line") md.push(`  - 上游旧：${j.old}`, `  - 当前译文：${j.zh}`, `  - 上游新：${j.next}`);
      else if (j.kind === "range") {
        j.zh.forEach((l) => md.push(`  - 当前译文：${l}`));
        j.next.forEach((l) => md.push(`  - 上游新：${l}`));
      }
    }
    md.push("");
  }
  fs.writeFileSync(path.join(WORK, "sync-jobs.md"), `${md.join("\n")}\n`);
}

function detect(apply) {
  const oldSha = readSync().sha;
  const newSha = val("--new") ?? latestMain();
  ensureCommit(oldSha);
  ensureCommit(newSha);
  if (oldSha === newSha) {
    console.log(`已是最新：上游 main 仍是 ${newSha.slice(0, 7)}`);
    return null;
  }
  const r = scan(oldSha, newSha, false);
  const v = verbatimChanges(oldSha, newSha);
  console.log(`上游 ${oldSha.slice(0, 7)} → ${newSha.slice(0, 7)}`);
  console.log(`范围内变化的文件 ${r.files.length + r.jobs.filter((j) => j.kind === "misaligned").length} 个，新增 ${r.added.length} 个，移除 ${r.removed.length} 个`);
  console.log(`机械可改 ${r.stats.badge + r.stats.number} 行（链接 ${r.stats.badge}，数字 ${r.stats.number}）；需要处理 ${r.jobs.length} 处`);
  const n = v.added.length + v.removed.length + v.changed.length;
  if (n) {
    const parts = [];
    if (v.changed.length) parts.push(`更新 ${v.changed.length} 个`);
    if (v.added.length) parts.push(`新增 ${v.added.length} 个`);
    if (v.removed.length) parts.push(`移除 ${v.removed.length} 个`);
    console.log(`原样收录的文件${parts.join("，")}，收尾时自动对齐：${[...v.changed, ...v.added, ...v.removed].join(", ")}`);
  }
  if (apply) {
    for (const f of r.files) {
      if (!f.applied) continue;
      fs.writeFileSync(path.join(ROOT, f.file), `${f.lines.join("\n")}${ending(newSha, f.file)}`);
    }
    for (const f of r.removed) {
      const full = path.join(ROOT, f);
      if (fs.existsSync(full)) fs.rmSync(full);
    }
    console.log(`已把机械可改的行写入 ${r.files.filter((f) => f.applied).length} 个文件${r.removed.length ? `，删除了上游已移除的 ${r.removed.length} 个文件` : ""}`);
  }
  writeWorklist(r, oldSha, newSha);
  fs.writeFileSync(path.join(WORK, "sync-summary.json"), JSON.stringify({ oldSha, newSha, ...r.stats, jobs: r.jobs.length, added: r.added.length, removed: r.removed.length, verbatim: n }, null, 2));
  console.log("待办清单：.work/sync-jobs.md（机器可读版 .work/sync-jobs.json）");
  if (r.jobs.length) console.log("处理完待办后运行：node scripts/sync.mjs --finish");
  else console.log("没有需要翻译的改动，直接运行：node scripts/sync.mjs --finish");
  return newSha;
}

function updateSyncMd(next, summary) {
  const full = path.join(ROOT, "SYNC.md");
  const what = `\`${next.upstream}@${next.sha.slice(0, 7)}\`（上游提交于 ${next.upstreamDate}）`;
  const head = `当前同步：上游 ${what}，同步于 ${next.syncedAt}。`;
  const s = summary ?? {};
  const detail =
    val("--note") ??
    `机械套用 ${(s.badge ?? 0) + (s.number ?? 0)} 行（链接 ${s.badge ?? 0}、数字 ${s.number ?? 0}），翻译 ${s.jobs ?? 0} 处，新增 ${s.added ?? 0} 个文件，移除 ${s.removed ?? 0} 个文件${
      s.verbatim ? `，原样收录的文件变动 ${s.verbatim} 个` : ""
    }`;
  const entry = `- ${next.syncedAt}：已同步上游 ${what}：${detail}。`;
  if (!fs.existsSync(full)) {
    fs.writeFileSync(full, `# 同步记录\n\n${head}\n\n## 记录\n\n${entry}\n`);
    return;
  }
  const lines = fs.readFileSync(full, "utf8").replace(/\r\n/g, "\n").split("\n");
  const headAt = lines.findIndex((l) => l.startsWith("当前同步："));
  if (headAt >= 0) lines[headAt] = head;
  else lines.splice(1, 0, "", head);
  const h = lines.findIndex((l) => /^## /.test(l));
  let at = h + 1;
  if (at) while (at < lines.length && lines[at].trim() === "") at++;
  lines.splice(at, 0, entry);
  fs.writeFileSync(full, `${lines.join("\n").replace(/\n*$/, "\n")}`);
}

// 本地日期，格式 YYYY-MM-DD。不能用 toISOString()：它给的是 UTC 日期，北京时间早上 8 点前同步会差一天
function localDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function finish() {
  const s = readSync();
  const oldSha = s.sha;
  const newSha = val("--new") ?? latestMain();
  ensureCommit(newSha);
  if (oldSha === newSha) {
    console.log(`已是最新：上游 main 仍是 ${newSha.slice(0, 7)}`);
    return;
  }
  const next = {
    ...s,
    sha: newSha,
    upstreamDate: git(["show", "-s", "--format=%cI", newSha]).toString("utf8").slice(0, 10),
    syncedAt: localDate(),
  };
  const summaryPath = path.join(WORK, "sync-summary.json");
  const summary = fs.existsSync(summaryPath) ? JSON.parse(fs.readFileSync(summaryPath, "utf8")) : null;
  fs.writeFileSync(path.join(ROOT, "sync.json"), `${JSON.stringify(next, null, 2)}\n`);
  updateSyncMd(next, summary);
  console.log(`已更新 sync.json 和 SYNC.md：上游 ${newSha.slice(0, 7)}`);
  for (const script of ["postprocess.mjs", "check-translation.mjs"]) {
    console.log(`\n$ node scripts/${script}`);
    try {
      execFileSync(process.execPath, [path.join(ROOT, "scripts", script)], { stdio: "inherit" });
    } catch {
      console.log(`× ${script} 未通过，修正后重新运行 node scripts/postprocess.mjs && node scripts/check-translation.mjs`);
      process.exit(1);
    }
  }
}

function selftest(oldSha, newSha) {
  ensureCommit(oldSha);
  ensureCommit(newSha);
  const r = scan(oldSha, newSha, true);
  console.log(`自检 ${oldSha.slice(0, 7)} → ${newSha.slice(0, 7)}（用上游旧文本冒充译文）`);
  console.log(`变化文件 ${r.files.length} 个；机械可改 ${r.stats.badge + r.stats.number} 行（链接 ${r.stats.badge}，数字 ${r.stats.number}）；需要模型 ${r.jobs.length} 处`);
  const byFile = {};
  for (const j of r.jobs) byFile[j.file] = (byFile[j.file] ?? 0) + 1;
  for (const [f, n] of Object.entries(byFile)) console.log(`  ${f}：${n} 处`);
  for (const j of r.jobs.filter((x) => x.kind === "line").slice(0, 12)) {
    console.log(`  ${j.file}:${j.line}`);
    console.log(`    旧：${j.old.slice(0, 150)}`);
    console.log(`    新：${j.next.slice(0, 150)}`);
  }
}

if (has("--selftest")) selftest(args[args.indexOf("--selftest") + 1], args[args.indexOf("--selftest") + 2]);
else if (has("--finish")) finish();
else detect(has("--apply"));
