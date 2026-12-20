# 术语表

翻译时统一使用这里的译法。目标是自然、准确、一致：不逐字直译，也不为了口语化省略约束。产品名、代码标识符、配置键、字段名、路径和文件名一律保留原样。

约定：

- 组件名（worker、blueprint、runner、automation、webhook、scorer）在正文里保留英文，一般小写；作为标题或列表标签的开头时首字母大写。需要说明时写成“english（中文）”，如“foreman（工头）”。
- 已经译成中文的概念，第一次出现需要对照时写成“中文（English）”，如“阶段（Stage）”。
- 中英文之间加一个空格，中文句子用全角标点，数字保持半角。

## 统一译法

| 英文 | 中文 | 说明 |
| --- | --- | --- |
| Open Factory Spec | 不译 | 规范名。README 的一级标题后面加了“开放工厂规范”作对照 |
| software factory / Factory | 软件工厂 / 工厂 | 首字母大写的 Factory 指按本规范定义出来的那个工厂；Factory tree 译“工厂目录树” |
| worker | worker | 组件名，保留英文 |
| foreman | foreman | 保留英文。每个工厂恰好有一个，是任务的入口和根编排者 |
| blueprint | blueprint | 组件名，保留英文 |
| runner | runner | 组件名，保留英文 |
| automation | automation | 组件名，保留英文 |
| webhook | webhook | 保留英文 |
| scorer | scorer | 组件名，保留英文 |
| benchmark(s) | 基准测试 | `benchmarks/` 路径保持原样 |
| skill(s) | 技能 | `SKILL.md`、`skills/` 路径保持原样；“Agent Skills” 作为标准名保留 |
| stage | 阶段 | blueprint 里的概念；`stages/` 路径和 `stage` 字段保持原样 |
| transition | 流转规则 | 从一个阶段走到下一个阶段的自然语言条件 |
| gate / human gate | 关卡 / 人工关卡 | |
| triage | 分诊 | 阶段名 `triage` 保持原样 |
| spec（作为产物） | 规格文档 | “撰写规格”“技术规格”；`spec` 阶段名保持原样。Open Factory Spec 里的 Spec 指规范本身，不译 |
| intake / handoff | 接收 / 交付 | 阶段名 `handoff` 保持原样 |
| agent | agent | 保留英文 |
| harness | harness | 保留英文 |
| model | 模型 | 模型名保持原样 |
| prompt | 提示词 | |
| system prompt | 系统提示词 | |
| rubric | 评分细则 | scorer 用的评估标准 |
| LLM-as-a-judge | LLM-as-a-judge | 保留英文 |
| label | 标签 | scorer 的分类标签 |
| passing score | 及格分 / 及格阈值 | `passingScore` 字段保持原样 |
| sampling rate | 采样率 | `samplingRate` 字段保持原样 |
| suite / task / trial | 套件 / 任务 / 试验 | 基准测试里的概念 |
| configuration(s) | 配置 | |
| trigger | 触发器 | |
| schedule / cron | 日程 / cron | |
| sandbox | 沙箱 | |
| runtime | 运行时 | |
| shared Factory components | 共享工厂组件 | |
| shared-source repository / directory | 共享源仓库 / 共享源目录 | |
| import file / export manifest | 导入文件 / 导出清单 | |
| bundle | 组件包 | |
| alias | 别名 | `<alias>` 保持原样 |
| selector | 选择器 | |
| roster | 名册 | |
| extends / inherit | 继承 | `extends` 字段保持原样；“extend a shared worker” 译“扩展共享 worker” |
| override | 覆盖 | |
| cascade | 逐级下发 | |
| default(s) | 默认值 | `workerDefaults`、`scorerDefaults` 保持原样 |
| effective | 生效的 / 最终生效的 | “effective worker” 译“生效的 worker” |
| materialize | 物化 | |
| direct-import override | 直接导入覆盖 | |
| run / child run | 运行 / 子运行 | |
| scope | 作用域 | 根作用域、嵌套作用域、导入作用域 |
| leaf stage | 叶子阶段 | |
| staffing | 派工 | |
| inline | 就地（inline） | 阶段在 worker 的会话里直接运行 |
| hook(s) | 钩子 | `hooks` 字段保持原样 |
| profile | 配置档 | “runtime profiles” 译“运行时配置档” |
| strict | 严格 / 非严格 | `strict: true` 保持原样 |
| deferred | 延迟 | `deferred: true`、`allowDeferred` 保持原样 |
| code forge | 代码托管平台 | `codeForge`、`codeForges` 保持原样 |
| repository | 仓库 | |
| secret | 机密 | `secrets`、`secretName` 保持原样 |
| credentials | 凭据 | “managed credentials” 译“托管凭据” |
| network policy | 网络策略 | `networkPolicy` 保持原样 |
| egress | 出站流量 | |
| schema | schema | JSON Schema 不译 |
| frontmatter | frontmatter | 保留英文 |
| MUST / MUST NOT / SHOULD / SHOULD NOT / MAY | 不译 | 规范性关键词保留英文 |
| MCP server | MCP 服务器 | |
| pull request / PR | PR | |
| Warp / Warp Factories | 不译 | 公司名和产品名 |

## 标点与语气

- 对读者用“你”，不用“您”。
- 中文句子用全角标点：，。：；？！（）“”。代码、命令、路径里的标点保持半角。
- 引号一律用弯引号 “ ”，不用直引号。
- 破折号用“——”，省略号用“……”。
- 不加译者注，不补充上游没有的内容。
