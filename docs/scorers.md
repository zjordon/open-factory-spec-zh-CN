# Scorer（`scorers/<slug>/scorer.md`）

**Scorer** 用 LLM-as-a-judge 的评分细则给已完成的工厂对话打分，让团队持续看清代码质量、测试覆盖率和 agent 效率随时间的变化。

- **路径：**`scorers/<slug>/scorer.md`
- **Schema：**[`schemas/scorer.schema.json`](../schemas/scorer.schema.json)
- **规范：**[`SPEC.md` §3、§4 与 §5.7](../SPEC.md#57-scorers-scorersslugscorermd)

---

## 示例

```markdown
---
name: Implementation Code Quality
description: 评估实现的运行是否产出了可合并、且带有测试证据的 diff。
stages:
  - implement
labels:
  - value: approve
    score: 1.0
    description: diff 聚焦，遵守仓库惯例，并附有通过的测试输出。
  - value: insufficient_evidence
    score: 0.5
    description: 代码改动看起来说得通，但验证输出或边界情况的测试不完整。
  - value: block
    score: 0.0
    description: 引入了正确性 bug，跳过了必需的检查，或者改动了范围之外的文件。
passingScore: 0.8
samplingRate: 100
---
# 评分细则

以一名严格的维护者的标准，评估这次已完成的 `implement` 阶段运行：

1. 确认 diff 满足了写明的验收标准，并且没有无关的改动。
2. 确认单元测试、类型检查和 linter 都在会话记录里执行过并通过了。
3. 只有在这个 PR 不需要后续修补就能合并时才返回 `approve`；验证不完整时返回 `insufficient_evidence`；存在正确性或范围问题时返回 `block`。
```

---

## 概览

- **评分细则加分类：**YAML frontmatter 定义要评估哪些 [`workers`](./workers.md)、哪些 [`blueprint`](./blueprints.md) 阶段或端到端任务，可能的分类标签（`0`–`1`）、及格阈值，以及采样多少比例的运行；Markdown 正文定义评审用的评分细则。
- **独立的评审配置：**scorer 从 [`factory.yaml`](./factory.md) 的 `scorerDefaults` 继承默认的模型和沙箱，与生产环境中写代码的 worker 分开。
- **共享的 scorer：**scorer 可以通过 `extends: <alias>/<name>` 从一个导入的共享 scorer 继承（名称里可以带中间的空格，例如 `extends: factory-dev/Change Requested`），也可以把直接导入覆盖放在 `scorers/@<alias>/<name>/scorer.md`，就地覆盖它。见[自行托管共享工厂组件](../SPEC.md#hosting-your-own-shared-factory-components)。

## 延伸阅读

关于评分和自我改进循环在 Warp Factories 里如何实现的更多细节，请看 Warp 文档中的[配置 Scorer](https://docs.warp.dev/factories/measure-and-improve/scorers/)，以及[用 LLM-as-a-judge 给你的软件工厂评分并改进](https://www.warp.dev/blog/using-llm-as-a-judge-scoring-to-measure-your-software-factory)。
