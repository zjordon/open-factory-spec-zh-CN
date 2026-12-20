# Worker（`workers/<name>/worker.md`）

**Worker** 定义在软件工厂里干活的 agent。每个工厂都从一名 **Foreman** worker 起步，由它分派和协调任务；此外可以有可选的专职 worker，负责分诊、规划、实现、代码审查、验证，或自定义的角色。

- **路径：**`workers/<name>/worker.md`
- **Schema：**[`schemas/worker.schema.json`](../schemas/worker.schema.json)
- **规范：**[`SPEC.md` §3、§4 与 §5.2](../SPEC.md#52-workers-workersnameworkermd)

---

## 示例

```markdown
---
description: 为限定范围的改动写代码、做测试并提 PR。
workerRole: implement
harness:
  type: claude-code
  model: claude-opus-4-6
  reasoningLevel: high
  auth:
    source: environment
runner: linux-standard
---
你是 `acme-engineering` 的实现 worker。

只写最小、经过充分测试并且遵守仓库惯例的 diff。在本地运行测试、
类型检查和 linter，并把验证输出写进 PR 描述。
```

---

## 概览

- **frontmatter 加指令：**YAML frontmatter 配置 worker 的执行设置；`---` 之下的 Markdown 正文是它的提示词。
- **Foreman 与专职 worker：**工厂里恰好有一个 worker 充当 Foreman（`workerRole: foreman`），它是主要的入口和根编排者。
- **限定范围的覆盖：**worker 从 [`factory.yaml`](./factory.md) 继承默认值，并且可以覆盖自己的模型、agent harness、[`runner`](./runners.md)、凭据、MCP 服务器或网络访问，让权限只落在需要它的那个角色上。

## 扩展共享 worker

借助[共享工厂组件](../SPEC.md#41-shared-factory-components)，可以创建一个本地 worker，让它继承某个共享 worker 的提示词和设置——来源既可以是 Warp 托管的组件（`warp/<roster>/<name>@<selector>`），也可以是导入的共享源仓库（`<alias>/<name>`）。例如，在 `workers/task-worker/worker.md` 里：

```markdown
---
extends: warp/core/task-worker@^1
params:
  additional_instructions:
    text: 遵守仓库的贡献指南。
---
```

这个本地 worker 的名字仍然是 `task-worker`。要在共享的 Blueprint 里用上它，得[在那次导入里显式选中它](./blueprints.md#use-shared-factory-components)。只是声明这个 worker，本身并不会改变 Blueprint 用的是哪个 worker。

对于一个导入的共享 worker，把直接导入覆盖放在 `workers/@<alias>/<name>/worker.md`，会就地覆盖物化出来的 worker；用本地名字去扩展它，则会抑制那个独立的 `@<alias>/<name>` worker 的自动物化，除非别处直接引用了它。

## 延伸阅读

关于 worker 和 agent harness 在 Warp Factories 里如何实现和配置的更多细节，请看 Warp 文档中的[工厂 Worker](https://docs.warp.dev/factories/factory-agents/)和[配置工厂 worker](https://docs.warp.dev/factories/factory-agents/configuration/)。
