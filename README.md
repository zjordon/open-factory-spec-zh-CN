# Open Factory Spec（开放工厂规范）
把软件工厂写成代码的开放规范。

> **非官方中文译本**：本仓库是 [warpdotdev/open-factory-spec](https://github.com/warpdotdev/open-factory-spec)（MIT 许可，版权归 Warp）的简体中文翻译，与 Warp 没有关系。内容对应上游 commit [131a6e0](https://github.com/warpdotdev/open-factory-spec/commit/131a6e04ef01c287967a0470a55a9cf48b05b907)（上游提交于 2026-12-18），规范以英文原版为准；`schemas/` 下的 JSON Schema 与上游逐字节一致。翻译范围和原则见 [TRANSLATION.md](TRANSLATION.md)，术语见 [GLOSSARY.md](GLOSSARY.md)。第三方撰写的介绍文章见[延伸阅读](ARTICLES.md)。
## Open Factory Spec 是什么？

**Open Factory Spec** 是一份声明式、纳入版本控制的规范，用来描述**软件工厂**的架构和行为，并且不依赖运行它的基础设施。

软件工厂把一整套 agent 集中到一份共享的配置里，用来构建高质量的软件。这意味着从每个贡献者机器上各自为政的 agent 配置，走向单一定义，团队从而可以一起构建、度量并改进 agent 的产出。

Open Factory Spec 定义了使之成为可能的基础设施。它是一个由 agent、工作流、触发器、执行环境、治理控制和评估循环组成的协同系统，全部用结构化的 Markdown 和 YAML 文件来定义：

```text
my-factory/
├── factory.yaml                                # 必需。定义仓库、默认值、治理规则，以及可选的工厂 blueprint
├── imports/<alias>.yaml                        # 可选。共享组件的导入文件，这些组件托管在你自己的 Git 仓库里
├── stages/<name>.md                            # blueprint 引用的阶段提示词文件
├── automations/<name>/automation.md            # 触发器：通过事件、webhook 或 cron 定时任务把工作带进工厂
├── workers/                                    # agent 的定义，负责完成派给工厂的工作
│   ├── foreman/
│   │   └── worker.md                           # 工厂任务的主编排者（workerRole: foreman）；也可以来自共享组件
│   └── <name>/
│       ├── worker.md                           # 可选的专职 worker（分诊、规格、实现、审查等）
│       └── skills/                             # 可选的技能，只作用于这一个 worker
├── runners/<name>.yaml                         # 每个 worker 运行所在的沙箱，可以是 Linux、macOS 或 Windows
├── webhooks/<name>.yaml                        # 第三方 webhook 来源，可以绑定到 automation
├── skills/                                     # 所有 worker 共享的技能（Agent Skills，SKILL.md）
├── scorers/<slug>/scorer.md                    # LLM-as-a-judge 评估器，用于运行、阶段或任务
└── benchmarks/<suite-slug>/                    # 基准测试：重放过去的工厂运行，比较不同的工厂配置
    ├── suite.yaml                              # 模型与 harness 的对比矩阵
    └── tasks/<task-slug>.yaml                  # 可复现的任务，固定到确切的 Git commit SHA
```

这些文件合起来，编码了一个工程组织构建软件的方式：

- **Blueprint：**工作如何在 agent、人和系统之间流转。
- **Worker 与技能：**agent 的职责、指令、可复用的操作手册，以及模型或 harness 配置。
- **Automation 与 webhook：**自动发起工作的事件、日程和集成。
- **治理与 runner：**仓库、执行沙箱、网络策略、云身份联邦和机密引用。
- **评估：**如何在生产环境中给工厂的表现评分，以及如何跨改动做基准测试。

## 为什么要把软件工厂写成代码？

构建软件的系统，应当用和它所产出的软件同等的严谨度来工程化。

当团队从单个编码 agent 走向多 agent 的软件工厂时，有两个难题很快就会浮现：

1. **只靠提示词和技能，很难协调，也很难度量。**用提示词和 `SKILL.md` 文件来引导单个 agent，单独看效果很好。可一旦多个专职 agent、仓库、触发器和审查循环相互作用，编排逻辑散落在一段段文字里，就很难看清各部分是怎么拼在一起的。而且，改动其中一步就有弄坏另一步的风险，也无从判断换模型或改提示词到底是提升了吞吐，还是造成了质量回退。
2. **不应该每个团队都去发明自己临时拼凑的配置格式。**把软件工厂建立在一份明确的规范之上，工程团队就有了共同的架构，可以围绕它讨论、做版本管理、做模板，也可以围绕它构建工具。

正如“基础设施即代码”改变了团队配置和管理云基础设施的方式，用声明式的方法定义软件工厂，也让团队可以治理自己的 agent 体系。这套架构服务于三个目标：

1. **版本管理：**工厂应该纳入版本控制。这样团队可以审查对工厂的改动，把不同配置当作分支来比较，并在度量性能之后决定提交还是回滚。
- **可复现：**工厂规格应当可复现，以便跨项目、跨团队分享经过验证的工厂架构。
- **可改进：**工厂规格应当自带工具，用你自己的数据来度量和改进它的表现。在这里，这是通过 [LLM-as-a-judge 评分](./docs/scorers.md)和[基准测试](./docs/benchmarks.md)实现的：拿你自己工厂的任务来衡量表现。

## Open Factory Spec 是如何工作的？

一个 Open Factory Spec 仓库把三样东西连在一起：**执行任务的 worker 和环境**、**引导工作从接收到交付的工作流**，以及**度量质量的评估循环**。

### 1. Worker、Runner 与环境

工厂里的每一项工作都从一个 **[worker](./docs/workers.md)**（工人）开始。工厂的核心是一个 **foreman**（工头），它负责协调工作，运行在一个 **[runner](./docs/runners.md)**（运行器）里，也就是一个隔离的云沙箱。foreman 是任务的入口。工作可以直接来自 Slack 或 issue 跟踪系统，也可以经由 **[automation](./docs/automations.md)**（自动化）而来，它由仓库事件、cron 日程或 **[webhook](./docs/webhooks.md)** 触发。从这里开始，foreman 按需把专门的工作委派给其他 worker。

`factory.yaml` 里的**[工厂配置](./docs/factory.md)**为所有 worker 和 automation 设定共享的环境与默认值。各个 worker 可以针对自己的角色覆盖这些默认值：

- **模型与 harness：**为工厂设置默认模型和 agent harness。规划、实现、代码审查这类专职 worker 在需要时可以用自己的模型或 harness 配置。
- **云沙箱：**为 worker 配上可复现的 Linux、macOS 或 Windows [runner](./docs/runners.md)，由它们提供操作系统、算力和准备环境的命令，用来构建和测试你的代码。
- **能力与权限：**让 worker 能用上可复用的[技能](./docs/skills.md)、MCP 服务器、云角色、网络边界和托管凭据，同时不必把机密值存进你的仓库。

![软件工厂架构分层：底层是 Factories as Code，往上依次是 Compute & Context、Inference、Improvement、Orchestration 和 Access](./docs/assets/factory-stack.png)

### 2. 用 Blueprint 组织工作流

默认情况下，worker 会动态地决定一件事怎么做。如果团队希望 agent 遵循规定得更细的阶段，可以在 `factory.yaml` 里定义 **[Blueprint](./docs/blueprints.md)**（蓝图）。这样你就能把工程实践固化下来，看到工作正进行到哪一步，并在团队之间共享工作流。

[Factory Blueprints](https://www.warp.dev/blog/factory-blueprints-a-new-format-for-defining-software-factories-as-code)把结构化的工作流和 agent 的判断力结合在一起。Blueprint 里的流转规则不用僵硬的机械规则来写，而是用自然语言，让 agent 自己决定接下来该走哪条路。比如，一项改动横跨多个服务时，Blueprint 可以要求先有规格文档，而一个小的 bug 修复则可以直接从分诊进入实现。

Blueprint 由三个核心概念构成：

- **阶段（Stage）：**定义 agent 在工厂某个工位上要做的工作，比如分诊、撰写规格、实现或代码审查。
- **流转规则（Transition）：**用自然语言定义从一个阶段走到下一个阶段的规则，依据是 agent 发现或产出的东西。
- **关卡（Gate）：**定义检查点，工作在这里暂停，等人给出输入或批准后再继续。

![Blueprint 工作流可视化：Start、Triage、带 Schema sign-off 人工关卡的 Spec、Implement、Handoff 和 End](./docs/assets/blueprint-workflow.png)

下面是一个示例工作流。更多信息可以浏览我们的[示例仓库](https://github.com/warpdotdev/warp-factory-examples/tree/main/examples)：

```yaml
blueprint:
  worker: foreman
  start:
    to: triage
  stages:
    triage:
      worker: task-worker
      outputs: 范围评估、受影响的仓库，以及是否需要规格文档。
      prompt: 调研并评估新任务的范围。
      to:
        - stage: spec
          when: 需要规格文档，或者提需求的人要求有一份。
        - stage: implement
          when: 定义明确的单服务改动，不需要规格文档。
        - stage: handoff
          when: 简单的问题或需求不清；直接回复。

    spec:
      worker: task-worker
      outputs: 技术规格文档和验证计划。
      prompt: 和提需求的人一起起草技术规格。
      gates:
        schema_signoff:
          when: 提议的改动会修改数据库 schema 或公开的 API 契约。
          prompt: 审阅规格，确认这项 schema 或 API 改动是否获批。
          outputs: "'approved' 表示可以进入实现阶段，'revise' 表示带上反馈意见退回修改。"
      to:
        - stage: implement
          when: 规格已获批，可以开工。
        - stage: spec
          when: 关卡或提需求的人返回了 'revise' 和反馈意见。继续修改。

    implement:
      worker: task-worker
      inputs: 分诊的上下文，以及已获批的规格文档（如果有的话）。
      outputs: PR 地址和测试验证摘要。
      prompt: 实现需求，运行测试和 linter，然后提一个 PR。
      to: handoff

    handoff:
      worker: foreman
      prompt: 回复结果，并附上相关 PR 或产物的链接。
      to: end
```

工作怎么流转，和工作在哪里运行、用什么模型是分开的。多个阶段可以共用同一个 worker，让上下文留在一场会话里；也可以分散到各自的 worker 上运行，各用各的模型、技能和沙箱。foreman 用自己的判断力引导任务走过 Blueprint，所以即便需求要求跳过某一步或换一条路，它仍然可以灵活应对。

### 3. 度量并改进工厂

工厂的 agent、工作流和技能都放在版本控制里，所以团队可以度量整个系统的表现，并拿真实的工作来检验改动：

- **[Scorer](./docs/scorers.md)**（评分器）用 LLM-as-a-judge 的评分细则，按代码质量、测试覆盖率、效率这类标准给已完成的 agent 对话打分。这些分数帮助团队发现失败模式，并驱动[自我改进循环](https://www.warp.dev/blog/build-self-improving-software-factory)。想了解评分在实践中的用法，可以读[用 LLM-as-a-judge 给你的软件工厂评分并改进](https://www.warp.dev/blog/using-llm-as-a-judge-scoring-to-measure-your-software-factory)。
- **[基准测试](./docs/benchmarks.md)**重放你仓库里的真实编码任务，在铺开改动之前比较不同模型、harness 和工厂配置的质量与成本。可以读 [Introducing Factory Benchmarks](https://www.warp.dev/blog/warp-factory-benchmarks)，看团队如何在自己的任务上做基准测试。

![评分与自我改进循环：审查 agent 对话、给质量打分、定位失败、提出改进](./docs/assets/scoring-loop.png)

## 核心组件

- **[工厂定义](./docs/factory.md)：**每个 worker 的共同基础。把仓库、凭据、工作来源和默认的执行设置连在一起。
- **[Blueprint](./docs/blueprints.md)：**`factory.yaml` 里的工作流，规定工作如何跨阶段、跨流转规则和人工关卡推进。
- **[Worker](./docs/workers.md)：**负责干活的 agent。每个工厂都从一名负责分派任务的 Foreman 起步，再加上可选的专职 worker，负责分诊、规划、实现和审查。
- **[共享工厂组件](./SPEC.md#41-shared-factory-components)：**通过 `imports/` 和 `extends`，复用带版本号的 Warp 托管组件，或者托管在你自己 Git 仓库里的共享组件。
- **[Automation](./docs/automations.md)：**根据代码事件、日程或告警自动发起工厂工作的触发器和提示词。
- **[Runner](./docs/runners.md)：**覆盖 Linux、macOS 和 Windows 的云沙箱，为 agent 的运行提供算力、操作系统和环境准备命令。
- **[技能](./docs/skills.md)：**可复用的流程和操作手册，可以在整个工厂共享，也可以只作用于某一个 worker。
- **[Webhook](./docs/webhooks.md)：**经过身份验证的第三方 webhook 来源，把外部告警和系统接到 automation 上。
- **[Scorer](./docs/scorers.md)：**评估器，按你的团队的标准给已完成的 agent 运行的质量和效率打分。
- **[基准测试](./docs/benchmarks.md)：**由你仓库里可复现的任务组成的套件，用来比较模型、harness 和工厂配置。

## 在哪里可以用 Open Factory Spec？

- **[Warp Factories](https://www.warp.dev/factories)**在云端运行、可视化、评分并做基准测试。它的工厂文件使用单独的运行时 schema 版本。它接受的格式请看 [Warp Factories 文档](https://docs.warp.dev/factories/)。
- **自定义的运行时和工具：**Open Factory Spec 把工厂做什么和运行它的基础设施分开。团队和工具作者可以构建自己兼容的运行时、编辑器集成、CI 检查和共享的工厂模板，不必绑死在某一家提供商上。

*项目状态：Open Factory Spec（`v0.2.0`）由 Warp 基于其大规模构建和运营软件工厂的经验开发。它最初由 Warp 维护，并打算逐步把开发开放给更广泛的生态参与者。*

## 入门指引

- **[规范性说明（`SPEC.md`）](./SPEC.md)：**`v0.2.0` 的完整规则，涵盖目录结构、文件格式、继承、钩子的执行、Blueprint 的执行和跨文件约束。
- **[v0.1 的历史快照](https://github.com/warpdotdev/open-factory-spec/tree/a2e08ab586c0c962b19a74cec89781c8bd6f88fa)：**声明了 `schemaVersion: "0.1"` 的定义请配这套 schema 使用。
- **[示例工厂](https://github.com/warpdotdev/warp-factory-examples/tree/main/examples)：**面向 Warp 运行时的示例，不是公开 schema 的校验样例。
- **[组件指南（`docs/`）](./docs/)：**工厂定义里每个部分的简短概览和示例。
- **[JSON Schema（`schemas/`）](./schemas/)：**供编辑器自动补全和校验使用的 schema。

## 许可证

基于 [MIT 许可证](./LICENSE)发布。
