# Automation（`automations/<name>/automation.md`）

**Automation** 把软件工厂接到外部事件、日程和告警上：YAML frontmatter 里写触发规则，触发时派发的 Markdown 指令写在正文里，两者配成一对。

- **路径：**`automations/<name>/automation.md`
- **Schema：**[`schemas/automation.schema.json`](../schemas/automation.schema.json)
- **规范：**[`SPEC.md` §3、§4 与 §5.4](../SPEC.md#54-automations-automationsnameautomationmd)

---

## 示例

```markdown
---
displayName: 接收就绪的 issue
triggers:
  - provider: github
    event: issue_labeled
    filter:
      repos:
        - acme-eng/storefront
        - acme-eng/payments-api
      labels:
        in:
          - factory-ready
---
接手这个被打上标签的 GitHub issue，带着它走完工厂的 blueprint。
把过程中产出的规格或 PR 链接回这个 issue。
```

---

## 概览

- **事件、webhook 和 cron 触发器：**automation 可以监听代码托管平台和 issue 跟踪系统（例如 GitHub、GitLab、Linear、Jira 或 Slack）、自定义的 [`webhooks`](./webhooks.md)，或 UTC 时区的 cron 日程。
- **限定范围的过滤器：**可选的过滤器收窄哪些仓库、标签、团队或载荷字段会启动一次运行，日常的噪音因此被忽略。
- **派发目标：**automation 把工作派给一个 [`worker`](./workers.md)（默认是 Foreman），或者直接送进 [`blueprint`](./blueprints.md) 的某个阶段。
- **共享的 automation：**automation 可以通过 `extends: <alias>/<name>` 从一个导入的共享 automation 继承，也可以把直接导入覆盖放在 `automations/@<alias>/<name>/automation.md`，就地覆盖它。见[自行托管共享工厂组件](../SPEC.md#hosting-your-own-shared-factory-components)。

## 延伸阅读

关于 Warp Factories 里支持的事件来源、过滤器和日程安排的细节，请看 Warp 文档中的[工厂 Automation](https://docs.warp.dev/factories/automations/)和[工厂 automation 的事件与过滤器](https://docs.warp.dev/factories/automation-triggers/)。
