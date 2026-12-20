# Open Factory Spec（v0.2.0）

**Open Factory Spec** 定义了一种可移植、随仓库存放的文件格式，用来声明一个**软件工厂**：它的 worker、技能、多阶段的 blueprint 工作流、事件驱动的 automation、执行用的 runner、webhook、质量 scorer 和基准测试套件。

字段级的类型和单个文件内的约束，由 [`schemas/`](./schemas/) 下随附的 JSON Schema 2020-12 文档定义。本文档规定目录结构、frontmatter 约定、继承规则、跨文件约束，以及仅凭 JSON Schema 无法表达的执行语义。

---

## 1. 版本管理与可扩展性

- 公开的修订版从 `0.2.0` 起遵循[语义化版本](https://semver.org/)。使用本修订版的每个工厂目录树都 MUST 在 `factory.yaml` 里声明 `schemaVersion: "0.2.0"`。工具 MUST 按声明的版本选择对应的 schema。历史性的 [v0.1 规范与 schema](https://github.com/warpdotdev/open-factory-spec/tree/a2e08ab586c0c962b19a74cec89781c8bd6f88fa) 使用 `"0.1"`，并且不接受 `hooks`。
- **内核严格，扩展开放：**核心 schema 对象拒绝未知的键（`additionalProperties: false`），但以 `x-` 为前缀的扩展字段（`patternProperties: { "^x-": {} }`）除外。运行时和工具 SHOULD 把平台特有的配置放在带命名空间的扩展键下（例如 `x-warp: { ... }`），而不是添加不带前缀的顶层键。

---

## 2. 目录结构与标识

工厂目录树以包含 `factory.yaml` 的目录为根。下文所有路径都相对这个根。读取工厂目录树时，SHOULD NOT 跟随符号链接。

```text
factory.yaml                                    # 必需，恰好一个
imports/<alias>.yaml                            # 可选（.yaml 或 .yml）；共享源仓库的导入文件
stages/<name>.md                                # 可选；blueprint 引用的阶段提示词文件
workers/<name>/worker.md                        # 本地 worker 的定义；生效 worker 的要求见 §5.2
workers/<name>/skills/**                        # 可选；只作用于单个 worker 的技能
skills/**                                       # 可选；所有 worker 共享的技能
automations/<name>/automation.md                # 可选；由事件或日程驱动的触发器
runners/<name>.yaml                             # 可选；沙箱，即执行环境
webhooks/<name>.yaml                            # 可选；自定义的入站 webhook 来源
scorers/<slug>/scorer.md                        # 可选；针对运行、阶段、任务的质量评估器
benchmarks/<suite-slug>/suite.yaml              # 可选；基准测试的套件清单
benchmarks/<suite-slug>/tasks/<task-slug>.yaml  # 可选；基准测试的任务定义
```

导入的共享组件，其直接导入覆盖使用规范的 `@<alias>/<name>` 路径（见[自行托管共享工厂组件](#hosting-your-own-shared-factory-components)）：

- `workers/@<alias>/<name>/worker.md`
- `runners/@<alias>/<name>.yaml`
- `scorers/@<alias>/<name>/scorer.md`
- `automations/@<alias>/<name>/automation.md`
- `routers/@<alias>/<name>.yaml`

### 资源标识

- **由路径得出的标识：**worker（`<name>`）、automation（`<name>`）、runner（`<name>`）、webhook（`<name>`）和导入文件（`<alias>`）的规范标识来自它们的目录名或文件名，而不是文件里的某个字段。要改名，就得移动或重命名它们的路径。
- **由字段得出、带稳定 slug 的标识：**scorer（`scorers/<slug>/scorer.md`）和基准测试套件（`benchmarks/<suite-slug>/suite.yaml`）用它们的 `name` 字段作为工厂内唯一的展示标识，而 `<slug>` 用作稳定的文件系统路径。基准测试任务（`tasks/<task-slug>.yaml`）用 `<task-slug>` 作为在 `suite.yaml` 中的稳定引用键，这与它们的展示字段 `title` 是两回事。

---

## 3. 文件格式

### YAML 文件
`factory.yaml`、`imports/<alias>.yaml`（或 `.yml`）、`runners/<name>.yaml`、`webhooks/<name>.yaml`、`benchmarks/<suite-slug>/suite.yaml`、`benchmarks/<suite-slug>/tasks/<task-slug>.yaml`，以及共享源文件（`warp-factory-component-exports.yaml`、`settings/<name>.yaml`），都是表示单个映射对象的 UTF-8 YAML 文档。重复的映射键 MUST 被拒绝。

### 带 YAML frontmatter 的 Markdown 文件
`worker.md`、`automation.md` 和 `scorer.md` 由一个用 `---` 行围起来的 YAML frontmatter 块和随后的原始 Markdown 正文组成：

```markdown
---
# 经该资源的 JSON Schema 校验的 YAML 映射
---
Markdown 正文（提示词或评分细则）
```

- 文件 MUST 以一个起始的 `---` 围栏开头，并包含一个与之配对的结束 `---` 围栏。
- frontmatter 按一个 YAML 映射来解析（空的 frontmatter 块被视为空映射 `{}`）。
- 结束围栏之后的正文被当作原始文本处理（不解析成 Markdown AST）：
  - 对 `worker.md` 来说，正文是这个 worker 的系统提示词，除非该 worker [扩展了一个共享 worker](#extending-a-shared-worker)。
  - 对 `automation.md` 来说，正文是触发器触发时派发的运行提示词。
  - 对 `scorer.md` 来说，正文是**必需**的评估评分细则。
- 解析器 SHOULD 规范化换行符（`CRLF` / `CR` → `LF`）。

---

## 4. 继承与覆盖规则

执行设置沿两条彼此独立的链逐级下发：

1. **Worker 与 Automation：**`factory.yaml`（`workerDefaults`）→ `workers/<name>/worker.md` → `automations/<name>/automation.md`
2. **Scorer：**`factory.yaml`（`scorerDefaults`）→ `scorers/<slug>/scorer.md`（scorer **不**从 `workerDefaults` 继承 `model`）

### 字段覆盖规则

- **省略字段：**从上一级继承。
- **`null` 值：**
  - 对可为空的覆盖字段（`model`、`runner`、`networkPolicy`、`harness.type`），`null` 表示从上一级继承。
  - 对可清除的字段（`harness.reasoningLevel`、`harness.auth`），`null` 表示显式清除继承来的值，而不是继承它。
- **列表与映射（`secrets`、`mcpServers`）：**在更低的一层声明该字段，会**整体替换**继承来的列表或映射（不做合并）。显式写出空列表 `[]` 或空映射 `{}` 会清除继承来的值。
- **叠加的仓库（`requiredRepos`）：**automation 的 `requiredRepos` 是在目标 worker 的 `requiredRepos` **之外额外**准备的。
- **钩子（`hooks`）：**继承与执行规则见[钩子的来源与执行](#hook-sources-and-enforcement)。
- **`model` 与 `harness`：**
  - `model` 和 `harness` 在两者同时可出现的地方互斥。
  - 当 `factory.yaml` 通过 `extends` 继承默认值，或者每个 worker 都自己提供时，`workerDefaults`（或它已弃用的别名 `agentDefaults`）可以把两者都省略；worker 和 automation 可以把两者都省略，直接继承。
  - `model: <id>` 是简写，表示在运行时默认的 agent harness 上选择 `<id>`。在支持的地方，`model: router:<alias>/<name>` 引用一个共享的模型 router。
  - `harness` 选择一个显式的 harness（`type`、`model`，以及可选的 `reasoningLevel` 和 `auth`）。

### <a id="skills-precedence"></a>技能的优先级

技能遵循标准的 `SKILL.md` 目录约定。一个 worker 能看到来自 `workers/<name>/skills/**` 和 `skills/**` 的技能；同名时，worker 专属的技能优先于全工厂范围的技能。

### <a id="41-shared-factory-components"></a>4.1 共享工厂组件

`extends` 和 `imports/<alias>.yaml` 让工厂可以复用共享工厂组件，而不必复制它们的定义。共享组件的解析是运行时的一项可选能力。来源决定引用如何指明组件和版本；运行时决定如何获取它并授权访问。运行时如果解析不了一个手写的引用，MUST 报错，而不是静默忽略该组件。JSON Schema 校验的是声明的形状；它不查找组件，也不校验展开后的工厂。

使用共享组件或设置参数，并不会授予对仓库、凭据或集成的访问权限。最终生效的工厂对象以消费方工厂的权限运行。

#### Warp 托管的共享工厂组件

在启用了相应支持的 Warp Factories 里，可以使用 Warp 托管的共享工厂组件。

| 组件 | 引用写法 | 示例 |
| --- | --- | --- |
| Blueprint | `warp/<name>@<selector>` | `warp/core@^1` |
| Worker | `warp/<roster>/<name>@<selector>` | `warp/core/task-worker@1.0.0` |

名称和名册（roster）要匹配 `[a-z0-9][a-z0-9_-]*`。选择器是一个语义化版本约束，比如确切的版本（`1.0.0`）或一个范围（`^1`），也可以是 `latest`，表示最高的稳定版。Warp 通常选的是选择器允许的、最高的、未被撤回的版本。如果无法解析，或者解析出来的工厂无效，新的工厂配置 MUST 失败。如果新版本无法应用，运行时可以保留已经应用过、且仍满足选择器的有效版本。

#### <a id="hosting-your-own-shared-factory-components"></a>自行托管共享工厂组件

团队可以把自己的共享工厂组件托管在**共享源仓库**里（或者 Git 仓库内的一个**共享源目录**里），然后通过**导入文件**（`imports/<alias>.yaml` 或 `.yml`）在多个工厂之间使用它们。

##### 导出清单（`warp-factory-component-exports.yaml`）

共享源目录 MAY 在 `warp-factory-component-exports.yaml`（`schemas/component-exports.schema.json`）处声明一份**导出清单**：

- `schemaVersion`（必填）：Open Factory Spec 的版本（`"0.2.0"`）。
- `displayName`（可选）：共享源目录的供人阅读的名称。
- `bundles`（可选）：从不含空格的组件包名称到组件列表的映射，组件按类别分组：`blueprints`、`workers`、`settings`、`runners`、`automations`、`scorers`、`routers` 和 `skills`。

共享的设置块位于共享源目录内的 `settings/<name>.yaml`（`schemas/settings.schema.json`）。每个手写的顶层键都会整体替换继承来的值。设置块不能声明工厂的标识字段（`schemaVersion`、`name`、`repositories`、`codeForges`、`blueprint`），也不能同时声明 `workerDefaults` 和 `agentDefaults`。

##### 导入文件（`imports/<alias>.yaml` / `.yml`）

`imports/` 下的每个**导入文件**从一个共享源仓库里挑选共享组件（`schemas/import.schema.json`）。它的文件名主干就是这次导入的 `<alias>`，MUST 不含空格，并且 MUST NOT 是 `warp` 或 `team`。

- `source`（必填）：托管这些组件的共享源仓库，可以写成下面两种形式之一：
  - 简写字符串 `[<host>:]<owner>/<repo>[@<ref>]`（例如 `github.com:acme/shared-components@v1.4.0` 或 `acme/shared-components`）。`<ref>` 跟在最后一个 `@` 之后，`<owner>` 和 `<repo>` 在最后一个 `/` 处分开，所以 `<owner>` 里可以含 `/`（例如 GitLab 的子组，或 Azure DevOps 的 `org/project`）。
  - 映射 `{ owner, repo, codeForge?, ref? }`。当工厂声明了多个代码托管平台时，必须提供 `codeForge`（或 `<host>:`）。
- **用 ref 固定版本：**`ref`（或 `@<ref>`）把这次导入固定到一个 40 位小写十六进制的 commit SHA、一个标签，或一个分支（分支优先于同名的标签；不支持 64 位的 SHA）。省略 `ref` 或把它设为 `null`，表示跟随共享源仓库的默认分支。
- `path`（可选）：共享源目录，相对仓库根目录（不能以 `/`、`\`、`:` 开头，也不能含有 `..` 段）。
- `bundles`（可选）：非空列表，元素是导出清单（`warp-factory-component-exports.yaml`）里声明过的组件包名称，且不得重复。
- 按类别的选择器（可选）：`blueprints`、`workers`、`settings`、`runners`、`automations`、`scorers`、`routers` 和 `skills`，每一个都声明 `{ include: [...], exclude?: [...] }`，其中至少要有一个 `include` 条目。

##### 引用、命名与直接导入覆盖

- **手写 YAML 里的引用：**
  - 在工厂里，`extends:` 和直接引用（例如 `runner: <alias>/<name>`、`worker: <alias>/<name>` 和 `model: router:<alias>/<name>`）都写作 `<alias>/<name>`，前面不带 `@`。
  - 在共享源目录内部，引用同一来源里的另一个组件时直接写 `<name>`；指向另一个共享源仓库的**跨来源引用**则使用映射形式 `{ source, path?, name }`。
- **名称里的空格：**
  - 共享组件的 `<name>` 取值里允许出现中间的空格（例如 `extends: factory-dev/Change Requested`，以及同来源内的继承）。首尾空白、控制字符、`@`，以及路径或 glob 的分隔符（`/`、`\`、`:`、`*`、`?`、`[`、`]`）都会被拒绝。
  - 导入的 `<alias>` 标签、组件包名称和 `settings/<name>.yaml` 的名称 MUST 始终不含空格。
- **直接导入覆盖：**要就地覆盖一个导入的共享组件而又不给它改名，把一个本地工厂对象放到它规范的 `@<alias>/<name>` 路径上：
  - `workers/@<alias>/<name>/worker.md`
  - `runners/@<alias>/<name>.yaml`
  - `scorers/@<alias>/<name>/scorer.md`
  - `automations/@<alias>/<name>/automation.md`
  - `routers/@<alias>/<name>.yaml`

##### 物化与扩展规则

- 被选中的导入共享组件，如果属于 `automations`、`scorers`、`workers`、`runners` 或 `routers` 这几类，在没有本地工厂对象扩展它们时，会自动物化为 `@<alias>/<name>`。
- 如果有一个或多个本地工厂对象扩展了某个被选中的共享组件（直接扩展，或经由继承链间接扩展），那个独立的 `@<alias>/<name>` **不会**自动物化，除非另有一个工厂对象直接引用了 `<alias>/<name>`。
- 被选中的 `blueprints` 和 `settings` 从不自动物化；它们只在通过 `extends` 被引用时才生效。被选中的 `skills` 会和本地技能一起提供给 worker。

### <a id="hook-sources-and-enforcement"></a>钩子的来源与执行

`hooks` 是一个可选的有序列表，列出钩子来源；它可以写在 `factory.yaml` 里、`workerDefaults` 下，或 worker 的 frontmatter 里。它不属于 automation 或 scorer 可以覆盖的字段。

- **继承与顺序。**省略 `hooks` 的 worker 继承 `workerDefaults.hooks`。声明了列表就替换该默认值；`[]` 表示清空。运行时 MUST 把工厂级的列表接在 worker 最终生效的列表之后，并保持各自列表内部的顺序。worker 不能移除工厂级的钩子。automation 使用它所运行的那个 worker 最终生效的钩子。
- **运行时配置档。**`format` 指明一个配置档，由它定义钩子目录里有哪些文件。支持钩子的运行时 MUST 写明它支持哪些格式和事件。例如，`cursor` 指明的是这样的一种配置档：目录里有一个 Cursor 格式的 `hooks.json`。核心规范不定义事件类型、载荷、命令执行和审批界面，也不要求运行时实现 `cursor`。
- **位置与访问。**`path` 指明一个目录。带有 `repository` 时，它 MUST 相对仓库根目录，使用 `/` 作分隔符，并且不含 `..` 段。该引用 MUST 用 `owner` 和 `name` 指明一个已挂到工厂上的仓库；如果省略 `codeForge` 会让引用有歧义，就要声明它。不带 `repository` 时，`path` MUST 是 runner 所在操作系统上的绝对路径。声明本身不授予对仓库的访问权限，也不授予运行其脚本的权限。运行时 MUST 应用它们自己的来源信任与执行权限。
- **延迟加载。**被引用的仓库 MUST 在 worker 执行前准备好，除非设置了 `allowDeferred: true`。这个设置要求有 `repository`。它允许钩子在该仓库第一次准备好之前暂时缺席。运行时 MUST 在 worker 能使用已准备好的检出之前把钩子加载好。
- **不支持的能力。**运行时如果无法执行最终生效的声明——包括格式不受支持，或 worker 不能运行钩子——MUST 在 worker 执行前拒绝受影响的那次运行的配置。`strict: false` 并不允许忽略不支持的能力。仅通过 schema 校验并不代表运行时支持。
- **加载与执行错误。**如果某个来源加载不了，`strict: true` MUST 阻止这次运行开始，或者在 worker 能使用一个还没带上钩子的延迟检出之前就让运行失败。非严格的来源如果加载不了，MUST 产出一条诊断信息。已加载的钩子如果出错、超时或返回无效结果，严格的来源 MUST 拒绝该动作。对非严格的来源来说，这个错误本身不会导致动作被拒绝。放行的结果 MUST NOT 推翻一次拒绝。
- **无人应答的请求。**如果钩子请求审批，但没有人能应答，`onAsk` 的两个取值都 MUST 拒绝该动作。`deny` 让运行继续；`fail_run` 让运行以失败结束。默认值是 `deny`。

---

## 5. 资源与跨文件约束

### <a id="51-factory-factoryyaml"></a>5.1 工厂（`factory.yaml`）
- 声明 `schemaVersion`、`name` 和 `repositories`（都是必填），并且至少要有 `extends`、`workerDefaults` 或 `agentDefaults`（`workerDefaults` 的已弃用别名）之一。
- `workerDefaults` 和 `agentDefaults` 互斥。工厂 MAY 在声明 `extends`（一个或多个共享设置块，写作 `<alias>/<name>`）的同时，声明本地的 `workerDefaults` 或 `agentDefaults`。
- 如果 `codeForges` 列出了多个代码托管平台，`repositories` 里的每一项 MUST 声明 `codeForge`。如果 `codeForges` 只列了一个，仓库条目可以省略 `codeForge`，继承它。
- 标记了 `deferred: true` 的仓库会挂到工厂上，但不会被提前检出，除非它出现在某个 worker 或 automation 的 `requiredRepos` 里，或者在启动时被请求。
- worker 或 automation 上的每个 `requiredRepos` 条目 MUST 对应 `factory.yaml` 里声明的一个仓库（如果同一个 `owner`/`name` 存在于多个代码托管平台上，MUST 指明 `codeForge`）。
- `secrets` 只列出机密的**名称**；机密的值由运行时管理，MUST 永远不出现在工厂文件里。
- `networkPolicy`：空对象 `{}` 拒绝所有非平台流量出站；省略或设为 `null` 表示继承（没有适用的策略时则允许出站）。

### <a id="52-workers-workersnameworkermd"></a>5.2 Worker（`workers/<name>/worker.md`）
- 解析完所有[共享组件](#41-shared-factory-components)之后，一个工厂 MUST 至少有一个生效的 worker，并且恰好有**一个**生效的 foreman。没有共享组件时，必须有一个本地 worker 声明 `workerRole: foreman`。
- 省略 `workerRole` 时默认为 `custom`，除非该字段继承自某个共享 worker。把它设为 `null` 也默认为 `custom`。
- `spawnableBy` 控制哪些同级的 worker 可以把这个 worker 作为子运行派生出来：
  - 省略：只有 `foreman` worker 可以派生它。
  - `[]`：任何同级 worker 都不能派生它。
  - 非空列表：一份精确的允许名单，列出 worker 的目录名（每个名字 MUST 存在于 `workers/` 中）。
  - `factory.yaml` 里定义了 `blueprint` 时，MUST NOT 声明 `spawnableBy`；所有的派生关系都由 blueprint 的图决定。
- 如果指定了 `runner`，那么 `runners/<runner>.yaml` MUST 存在，或者 `runner` MUST 能解析到一个被选中的共享 runner（`<alias>/<name>`）。

#### <a id="extending-a-shared-worker"></a>扩展共享 worker

本地的 `workers/<name>/worker.md` 可以在 frontmatter 里声明 `extends`。它的本地名字仍然由文件路径决定。先解析共享的基座，再应用本地 frontmatter 和工厂默认值。本地字段会替换共享部分里对应的字段，只有 `harness` 例外：它按字段合并；改了它的类型，继承来的 harness 设置就全部作废。设置 `model` 会替换基座的 `harness`，设置 `harness` 会替换基座的 `model` 选择。

扩展一个 Warp 托管的 worker 时，不会从共享基座继承 `hooks`。消费方工厂的[钩子来源与执行规则](#hook-sources-and-enforcement)仍然适用。

提示词由共享 worker 提供。本地 frontmatter 里的 `params` 填充提示词中声明的参数。如果共享 worker 暴露了 `additional_instructions` 这个文本槽位，非空的本地 Markdown 正文会填进去；它不会替换提示词。如果正文和 `params` 都设置了这个槽位，以正文为准。未知的参数和不支持的取值 MUST 导致解析失败。

### <a id="53-blueprint-factoryyaml--blueprint"></a>5.3 Blueprint（`factory.yaml` → `blueprint`）
`blueprint` 定义一张由 worker 驱动、显式的多阶段编排图。它可以直接写在行内，也可以从一个[共享 blueprint](#extending-a-shared-blueprint) 解析得到。
- **根作用域：**最终生效的根作用域的 `worker` MUST 解析为 `foreman` worker。
- **阶段：**`stages` 下的每个阶段是下面三种之一：
  - 带 `prompt` 的**叶子阶段**（行内文本，或者 `{ file: "<relative-path>" }`，指向工厂根目录内一个已有的文件，习惯上放在 `stages/<name>.md`），或者
  - 拥有自己的 `start` 和 `stages` 的**行内嵌套作用域**，或者
  - 带 `extends` 和一条出向 `to` 的**导入作用域**。
- **阶段名：**在整张 blueprint 里全局唯一（包括嵌套作用域），非空，不含 `/`，并且不等于保留名 `start`、`end` 或 `foreman`。
- **执行模型：**
  - 外层作用域的 `worker` 驱动该作用域的执行。
  - 当阶段的 `worker` 与外层作用域的 `worker` 相同时，该阶段**就地（inline）**在该 worker 的会话里运行。
  - 当阶段的 `worker` 不同时，作用域的 worker 把它作为**子运行**派发出去，从上下文里取出 `inputs` 传过去，并从子运行的结果里读取 `outputs`。
- **包含关系与可达性：**
  - 跨嵌套作用域的 worker 包含关系 MUST 无环（一个 worker 不能直接或间接包含一个由它自己驻守的作用域），根 `foreman` worker MUST NOT 被派驻在嵌套作用域里。
  - `start.to` 的目标 MUST 是同一作用域里的同级阶段（绝不能是 `end`）。
  - 阶段的 `to` 边指向同一作用域里的同级阶段或 `end`（它结束该作用域）。条件列表里的边按顺序求值。
  - 在每个作用域里，`end` MUST 从 `start` 可达。允许存在不连通的阶段，它们可以被以阶段为目标的 automation 或基准测试直接进入。
- **人工关卡（`gates`）：**有序的暂停点，在阶段执行期间或结束时检查。关卡开启时（`when` 成立，或者省略 `when` 时无条件开启），阶段会暂停，直到有人给出满足 `outputs` 的回应。出向的 `to` 边可以按关卡名引用关卡的回答。

#### <a id="extending-a-shared-blueprint"></a>扩展共享 blueprint

- 在 `blueprint.extends` 处，共享 blueprint 提供整张根图。不要再在那个根上设置 `worker`、`start` 或 `stages`。
- 导入作用域阶段设置 `extends` 和它自己的 `to`。作用域的 worker、入口流转和子阶段都由被导入的 blueprint 提供。不要在这个包装阶段上设置 `worker`、`prompt`、`start` 或 `stages`。当导入的作用域走到 `end` 时，由父级求值包装阶段的 `to`。
- 展开后的图 MUST 满足通常的阶段名、路由和派工规则。导入的阶段与本地阶段重名是错误。对导入提供的阶段的引用，按展开后的图来检查。成环的 `extends` 链 MUST 被拒绝。
- blueprint 可以在 `worker` 里直接写一个共享 worker。最终生效的根 worker 必须是工厂的 foreman。只用来驱动导入作用域的 Warp 托管 foreman，在这些作用域里按普通 worker 对待。

扩展可以定制导入的图，而不必重新定义它的流转或提示词：

| 字段 | 作用 |
| --- | --- |
| `params.<stage>.<parameter>` | 填充导入的叶子阶段提示词里声明的参数。字符串表示选中某个选项或提供文本。用 `{ text: "..." }` 显式提供文本，用 `{ text: "" }` 清除文本值。 |
| `staffing.<stage>` | 给一个导入阶段指派本地 worker 名或共享 worker 引用。用 `staffing.foreman` 更换驱动导入作用域的 worker。 |
| `workers.<shared-worker-name>` | 在这次导入的范围内，用一个本地 worker 替换某个共享 worker；这个本地 worker 要扩展同一个组件，并接受所选的版本。映射的键里省略 `@<selector>`。 |
| `gateOverrides.<stage>.<gate>` | 修改某个关卡的 `when`、`prompt` 或 `outputs`；用 `null` 删除已有的关卡。要新增关卡，需同时提供 `prompt` 和 `outputs`。空的 `when` 让关卡无条件开启。 |

这些定制只作用于那一次 `extends` 的图。如果 `staffing` 改变了某个阶段的派工，`workers` 替换按新的派工来考虑。关卡覆盖不会改写那些引用了关卡回答的条件或提示词。

### <a id="54-automations-automationsnameautomationmd"></a>5.4 Automation（`automations/<name>/automation.md`）
- MUST 在 `triggers` 里声明至少一项，除非通过 `extends` 从导入的共享 automation 继承了触发器。
- 目标要么是一个 `worker`（本地 worker 名，或 `<alias>/<name>` 形式的共享 worker 引用；省略时默认为 `foreman`），要么是 blueprint 的一个 `stage`（两者互斥）：
  - 以 `stage` 为目标，要求 `factory.yaml` 里有 `blueprint`，MUST 引用一个已有的阶段名，并且 MUST NOT 声明按次运行的覆盖（`model`、`harness`、`runner`、`secrets`、`mcpServers`、`requiredRepos`）。
- 触发器 `filter` 的各个条件之间是逻辑与；没有出现的键视为通配符。具体的 provider、事件名和过滤键由运行时定义。
- 定时触发器（`provider: schedule`、`event: cron_fired`）MUST 声明 `schedule.cron`（按 UTC 解释）。每个 automation 最多只能有一个行内日程省略 `schedule.name`。非日程的触发器 MUST NOT 声明 `schedule`。

### <a id="55-runners-runnersnameyaml"></a>5.5 Runner（`runners/<name>.yaml`）
- 定义沙箱的操作系统、架构、容器镜像或操作系统版本、算力规格（`instanceShape`）、环境准备命令，以及可选的能力（`computerUse`）。可以声明 `extends`，从一个导入的共享 runner 继承并覆盖选定的字段。
- `platform.os` 默认为 `linux`（没有通过 `extends` 继承时）。
- Linux 的 runner MUST 声明 `platform.linux.dockerImage`，并且 MUST NOT 声明 `platform.mac`。
- macOS 的 runner MUST NOT 声明 `platform.linux`；Windows 的 runner MUST NOT 声明 `platform.linux` 或 `platform.mac`。

### <a id="56-webhooks-webhooksnameyaml"></a>5.6 Webhook（`webhooks/<name>.yaml`）
- 声明一个自定义的入站 webhook 来源，用 `token`（默认）、`url-token` 或 `signature` 做身份验证。
- `secretName` 始终必填，指向一个由运行时管理的机密；机密材料永远不会存在文件里。
- `signatureScheme` 在 `authMode: signature` 时必填，在其他情况下禁止出现。
- 如果有 `deliveryIdHeader`，它 MUST 是合法的 HTTP 头名，并且 MUST NOT 是携带凭据的头（例如 `Authorization` 或 `Cookie`）。

### <a id="57-scorers-scorersslugscorermd"></a>5.7 Scorer（`scorers/<slug>/scorer.md`）
- 用 Markdown 正文作为评分细则来评估已完成的工作（正文 MUST 非空，除非通过 `extends` 从导入的共享 scorer 继承）。
- MUST 恰好以下列三者之一为目标：`workers`（本地 worker 名或共享 worker 引用）、`stages`（已有的 blueprint 阶段；需要有 blueprint），或 `scopeMode: task`（评估整棵逻辑任务树），除非通过 `extends` 继承。即使是继承的情况，也最多只能声明一个目标字段。
- `name` MUST 在工厂的所有 scorer 中唯一。
- `labels` MUST 至少包含 2 项，各项的 `value` 字符串互不相同，其中至少有一个标签满足 `score >= passingScore`，至少有一个标签满足 `score < passingScore`。
- `samplingRate` 是 `[0, 100]` 之间的百分比（默认为 `100`；`0` 表示关闭自动评分）。

### <a id="58-benchmarks-benchmarkssuite-slugsuiteyaml--taskstask-slugyaml"></a>5.8 基准测试（`benchmarks/<suite-slug>/suite.yaml` & `tasks/<task-slug>.yaml`）
- 套件清单 MUST 声明一个唯一的 `name`，并且恰好以下列之一为目标：`worker`、`stage`（需要有 blueprint）或 `scopeMode: task`。
- `suite.yaml` 的 `tasks` 列表里的每个 slug MUST 有一个对应的 `benchmarks/<suite-slug>/tasks/<task-slug>.yaml` 文件，`tasks/` 目录下的每个任务文件也 MUST 恰好在 `tasks` 里出现一次。
- `configurations` 定义具名的对比变体，为特定 worker 覆盖 `model` 或 `harness`（每个被引用的 worker MUST 存在于 `workers/` 中，配置名在套件内 MUST 唯一）。
- 任务的 `startingRepoRefs` 把仓库固定到确切的 40 位十六进制 commit SHA，让基准测试的每次试验都可复现。
