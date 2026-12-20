# Blueprint（`factory.yaml` → `blueprint`）

**Blueprint** 是一张可选的工作流图，声明在 [`factory.yaml`](./factory.md) 里，用来规定工作如何在软件工厂里流转，跨越哪些阶段、语义化的流转规则和人工关卡。

- **位置：**`factory.yaml` 里的 `blueprint`
- **Schema：**[`schemas/factory.schema.json#/$defs/blueprint`](../schemas/factory.schema.json)
- **规范：**[`SPEC.md` §5.3](../SPEC.md#53-blueprint-factoryyaml--blueprint)
- **示例：**[`warp-factory-examples`](https://github.com/warpdotdev/warp-factory-examples/tree/main/examples)

---

## 示例

```yaml
blueprint:
  worker: foreman
  start:
    to: triage
  stages:
    triage:
      worker: task-worker
      outputs: 范围的分类和受影响的仓库。
      prompt: 调研并评估新请求的范围。
      to:
        - stage: spec
          when: 需要规格文档，或者改动横跨多个服务或多个 schema。
        - stage: implement
          when: 定义明确的单服务改动，不需要规格文档。
        - stage: handoff
          when: 简单的问题或需求不清，可以直接答复。

    spec:
      worker: task-worker
      outputs: 技术规格的路径和上线计划。
      prompt:
        file: stages/spec.md
      gates:
        infra_signoff:
          when: 规格修改了数据库 schema 或公开的 API 契约。
          prompt: 审阅提议的规格，确认它可以安全开工。
          outputs: "'approved' 表示可以继续，'revise' 表示带着修改意见退回。"
      to:
        - stage: spec
          when: 关卡或提需求的人返回了 'revise' 和反馈意见。
        - stage: implement
          when: 规格已获批，可以开工。

    implement:
      worker: task-worker
      inputs: 分诊的结论和已获批的规格（如果有的话）。
      outputs: PR 地址和测试验证的输出。
      prompt: 实现这项改动，运行测试和 linter，然后提一个 PR。
      to: handoff

    handoff:
      worker: foreman
      prompt: 回复结果，并附上相关 PR 或产物的链接。
      to: end
```

---

## 概览

- **阶段：**定义每个工位上发生什么，可以是一步到位（行内提示词，或 `stages/` 下的一个 Markdown 文件），也可以是一组嵌套的阶段，用来承载实现、审查这类内部循环。
- **流转规则：**用自然语言写的条件，由负责编排的 worker 根据阶段的输出来求值，决定下一个阶段。
- **关卡：**检查点，工作在这里暂停，直到有人提供输入或批准。
- **worker 与执行：**分派给同一个 [`worker`](./workers.md) 的阶段共用一场会话；分派给不同 worker 的阶段作为各自独立的子运行，使用各自的模型和 [`runners`](./runners.md)。

## <a id="use-shared-factory-components"></a>使用共享工厂组件

你可以从 Warp 托管的组件扩展出一个 Blueprint，也可以从自己托管在共享源仓库里的[共享工厂组件](../SPEC.md#41-shared-factory-components)扩展，既可以把它当作整个工作流（`blueprint: { extends: warp/core@^1 }` 或 `blueprint: { extends: platform/eng-workflow }`），也可以只把它作为你自己的 Blueprint 里的一个导入阶段。

这个示例把 Warp 的核心 blueprint 导入到一个 `engineering` 阶段里，并跟踪主版本 1 以内的兼容更新（`^1`）。只要发布了兼容的新版本，这个组件的更新——包括它的阶段和 worker 默认设置——就会被自动带上，不用复制它的定义：

```yaml
blueprint:
  worker: foreman
  start:
    to: engineering
  stages:
    engineering:
      extends: warp/core@^1
      workers:
        warp/core/task-worker: task-worker
      to: end
```

## 延伸阅读

关于在 Warp Factories 里如何编写阶段、流转规则和关卡的指南，请看 Warp 文档中的[工厂 Blueprint](https://docs.warp.dev/factories/blueprints/)，以及 [Factory Blueprints 发布公告](https://www.warp.dev/blog/factory-blueprints-a-new-format-for-defining-software-factories-as-code)。
