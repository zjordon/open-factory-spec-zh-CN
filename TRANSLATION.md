# 翻译说明

本仓库是 [warpdotdev/open-factory-spec](https://github.com/warpdotdev/open-factory-spec) 的非官方简体中文翻译，与 Warp 没有关系。上游采用 MIT 许可，本仓库原样保留了它的 `LICENSE`。

Open Factory Spec 是一份规范性文档。本译本只是阅读辅助，判断一个实现是否合规，请以英文原版为准。

## 收录了什么

| 位置 | 文件数 | 处理方式 |
| --- | --- | --- |
| `README.md`、`SPEC.md` | 2 | 翻译 |
| `docs/*.md` | 9 | 翻译，各组件的指南 |
| `docs/assets/*.png` | 3 | 原样保留 |
| `schemas/*.json` | 12 | 不翻译，与上游逐字节一致 |

上游一共 28 个文件，除上表之外只剩 `LICENSE` 和 `.gitignore`：前者原样保留，后者换成了本仓库自己的。

当前对应的上游 commit 见 [SYNC.md](SYNC.md)。

## 和上游不一样的地方

- **译本声明**：README 顶部多了一段“非官方中文译本”的说明。它由 `config/overrides.json` 加入，占用的是口号前后的空行，所以行数仍然对得上。
- **延伸阅读**：[ARTICLES.md](ARTICLES.md) 列了几篇第三方写的介绍文章，是本仓库自己添加的，上游没有对应内容。README 的译本声明里有一句指向它。
- **标题**：一级标题 `Open Factory Spec` 后面加了中文对照“开放工厂规范”。
- **配图**：三张图原样保留，图里的英文没有翻译，因为上游只提供了 PNG，没有源文件。图片的 `alt` 说明译成了中文。
- **锚点**：标题译成中文后自动生成的锚点会变，被链接引用的标题都补上了原来的锚点（形如 `<a id="…"></a>`），所以上游的页内链接在这里照样可用。

上游的页内链接没有坏链，`config/anchor-fixes.json` 是空的。

## 代码块里翻译了什么

围栏代码块默认要求逐字一致，例外只有下面三类，由 `config/scope.json` 的 `freeTextKeys` 和校验脚本共同约束：

- `text` 块里目录树行的行尾注释。
- YAML 示例里取值是自然语言的字段：`description`、`displayName`、`prompt`、`when`、`outputs`、`inputs`、`title`、`successCriteria`、`text`。键名、缩进和引号写法都不动。
- `markdown` 示例里 frontmatter 之后的正文，也就是提示词和评分细则。

这样处理，是因为规范的核心主张之一就是“流转规则用自然语言书写”。示例里的 `when:`、`outputs:` 如果留着英文，读者感受不到这一点。译文里的 YAML 示例都能正常解析，除了这些取值之外，结构与上游完全一致。

## 没有翻译的内容

- MUST、MUST NOT、SHOULD、SHOULD NOT、MAY 这些规范性关键词保留英文，便于对照合规条款。
- 组件名在正文里保留英文，比如 worker、blueprint、runner，详见 [GLOSSARY.md](GLOSSARY.md)。
- 配图里的英文。

## 翻译原则

- **逐行对齐**：每个译文文件与上游同名文件行数相同，第 N 行对应第 N 行。这是同步上游的基础，由 `node scripts/check-translation.mjs` 逐行校验。
- **原样保留**：行内代码、链接和图片地址、HTML 标签、锚点、文件路径、配置键和取值。围栏代码块的规则见上一节。
- **术语统一**：见 [GLOSSARY.md](GLOSSARY.md)。
- **文风**：自然、简洁的简体中文，不逐词直译，不省略也不扩写，不加译者注。
- **引号**：中文语境里用弯引号 “ ”，写法见术语表的“标点与语气”。

## 关于翻译质量

译文由模型完成，并经过了逐行的结构校验：代码、链接、表格、标签都没有被改动，YAML 示例也重新解析过。结构校验管不了语义，译文没有经过人工逐句审校。发现问题欢迎提 issue 或 PR，修改时请遵守上面的翻译原则，改完运行 `node scripts/postprocess.mjs && node scripts/check-translation.mjs`。

## 许可

上游以 MIT 许可发布，翻译属于它允许的修改和再分发。本仓库的译文同样按 MIT 许可提供，署名归上游作者 Warp。
