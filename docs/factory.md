# 工厂定义（`factory.yaml`）

`factory.yaml` 是软件工厂的根清单。它把仓库、凭据、工具和外部工作来源连在一起，设定 worker 和 scorer 会继承的默认执行设置，并且可以选择定义一个 [`blueprint`](./blueprints.md) 工作流。

- **路径：**`factory.yaml`
- **Schema：**[`schemas/factory.schema.json`](../schemas/factory.schema.json)
- **规范：**[`SPEC.md` §4 与 §5.1](../SPEC.md#51-factory-factoryyaml)

---

## 示例

```yaml
schemaVersion: "0.2.0"
name: acme-engineering
description: 在 Acme 的各个服务之间交付修复、新功能和崩溃排查。

codeForges:
  - github

repositories:
  - owner: acme-eng
    name: storefront
  - owner: acme-eng
    name: payments-api

secrets:
  - NPM_READ_TOKEN
  - SENTRY_AUTH_TOKEN

mcpServers:
  linear:
    url: https://mcp.linear.app/sse

hooks:
  - format: cursor
    repository:
      owner: acme-eng
      name: storefront
    path: .cursor
    strict: true

integrations:
  - type: slack
  - type: linear

workerDefaults:
  model: claude-sonnet-4-6
  runner: linux-standard
  secrets:
    - NPM_READ_TOKEN

scorerDefaults:
  model: claude-haiku-4-5
  runner: linux-standard
```

---

## 概览

- **仓库与集成：**限定 worker 可以查看和修改哪些代码库，并把工厂接到 Slack、Linear、Jira 这类协作与跟踪工具上。
- **共享的默认值：**`workerDefaults` 逐级下发到 [`workers`](./workers.md) 和 [`automations`](./automations.md)，而 `scorerDefaults` 独立地逐级下发到 [`scorers`](./scorers.md)。工厂也可以用 `extends: <alias>/<name>`（或者一个设置块的列表）从一个导入的[共享源仓库](../SPEC.md#hosting-your-own-shared-factory-components)继承共享的设置，可以与本地的 `workerDefaults` 并存，也可以取而代之。
- **凭据与治理：**只按名称引用托管的机密（值从不存进文件），挂载 MCP 服务器和联邦化的云角色，并设置出站网络策略。
- **钩子：**为 worker 声明有序的钩子来源。这个示例要求运行时支持 `cursor` 钩子格式。见[钩子的继承与执行](../SPEC.md#hook-sources-and-enforcement)。

## 延伸阅读

关于 `factory.yaml` 在 Warp Factories 里如何实现和配置的更多细节，请看 Warp 文档中的[工厂定义即代码](https://docs.warp.dev/factories/factory-as-code/)。
