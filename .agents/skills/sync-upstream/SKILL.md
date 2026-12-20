---
name: sync-upstream
description: 把上游 warpdotdev/open-factory-spec 的新变化同步到本仓库的中文翻译里。用户说“同步上游”“更新到最新”“同步一下上游”时使用。
---

# 同步上游

这份规范还很新，`SPEC.md` 和 `schemas/` 时不时会有改动，但很多变化不需要翻译。这个流程把变化分成“脚本直接套用”和“需要翻译”两类。

## 步骤

### 1. 准备

确认工作区干净，没有未提交的改动。`.upstream/` 不存在时先按 AGENTS.md 里的命令建好。

### 2. 检测并机械套用

```bash
node scripts/sync.mjs --apply
```

输出会说明：范围内多少个文件变了、多少行已由脚本套用（版本号、链接）、多少处需要处理，以及 `schemas/` 里有几个原样收录的文件更新了。同时写出两份待办清单：

- `.work/sync-jobs.md`：给人读的
- `.work/sync-jobs.json`：同样内容的结构化版本

上游已经删除的译文文件，这一步会一起删掉。

### 3. 处理待办

读 `.work/sync-jobs.md`。同一文件里的条目已经按从下到上的顺序排好，**按清单顺序逐条处理**，行号才不会互相干扰。先读 GLOSSARY.md 和 TRANSLATION.md 的“翻译原则”。

| 清单里的说法 | 怎么做 |
| --- | --- |
| 上游第 N 行（对应译文第 M 行） | 参考旧译文，把上游的新内容重译，替换译文第 M 行 |
| 在第 N 行之后插入几行新内容 | 翻译这些新行，插到译文第 N 行之后（N 为 0 表示文件开头） |
| 删除第 X–Y 行 | 删除译文的这些行 |
| 用上游第 X–Y 行替换译文第 A–B 行 | 翻译上游的新行，替换译文的对应行 |
| 新增文件 | 整篇翻译后写到相同路径 |
| 行数对不上 | 译文的行数和上游旧版已经不一致，整篇重新对照 |

定位行的时候用内容匹配而不是只靠行号，改之前先看一眼那一行是不是清单里说的内容。新增的文件可以写成补丁，用 `node scripts/patch-lines.mjs <路径> <补丁文件> --sha <新 commit>` 打到上游原文上；文件很大时才用 `node scripts/chunk.mjs --plan --only <路径> --sha <新 commit>` 切片，译完用 `node scripts/chunk.mjs --assemble --sha <新 commit>` 拼装。

翻译时要守住 AGENTS.md 里的规则：逐行对齐，代码、链接、标签原样保留。链接地址不用手工改指上游，后处理会统一做。规范升了版本号时，README 和 SPEC 里写着的版本号（如 `v0.2.0`）一般会被脚本机械套用，确认一下即可。

### 4. 收尾

```bash
node scripts/sync.mjs --finish --note "一句话说明这次看得见的变化"
```

它会更新 `sync.json` 和 `SYNC.md`，把 `schemas/` 覆盖成上游的新版本，然后自动运行后处理和校验。必须看到“问题 0 个”。没通过就按提示修，再运行：

```bash
node scripts/postprocess.mjs && node scripts/check-translation.mjs
```

看一眼输出里的 `注`：

- “覆写未生效”：上游改写了 README 顶部的口号，更新 `config/overrides.json` 里的定位文本。
- 新出现的“上游本身就失效的锚点链接”：查一下它应该指向哪个标题，往 `config/anchor-fixes.json` 里加一条。已经登记过的不用管。
- 新出现的“上游本身失效的相对链接”：一般不用管，数量明显变多时再看。

### 5. 提交

```bash
git add -A
git commit -m "同步上游 <新 commit 前 7 位>"
```

要不要推送由用户决定，不要自行 push。

## 注意

- 不要用 `git merge`、`git cherry-pick` 或 `rebase` 去合并上游。本仓库和上游没有共同历史，按 git 历史合并会把译文覆盖回英文。
- 上游没有 tag，按 commit 锚定，`sync.json` 里的 `sha` 就是当前对应的版本。
- `schemas/` 下的文件永远与上游逐字节一致。上游改了它们，不需要你动手，收尾时会自动覆盖。
- 上游新增了一个此前没有的组件（比如已经出现在 SPEC 里的 `routers`），可能要给 `config/scope.json` 的 `freeTextKeys` 补上新示例里出现的自然语言字段。
