# 基准测试（`benchmarks/<suite-slug>/`）

**基准测试**用不同的 worker 模型和 harness，重放来自你自己仓库的可复现工程任务，这样在改动工厂配置之前，你就可以比较质量、延迟和成本。

- **套件路径：**`benchmarks/<suite-slug>/suite.yaml`
- **任务路径：**`benchmarks/<suite-slug>/tasks/<task-slug>.yaml`
- **Schema：**[`schemas/benchmark-suite.schema.json`](../schemas/benchmark-suite.schema.json)、[`schemas/benchmark-task.schema.json`](../schemas/benchmark-task.schema.json)
- **规范：**[`SPEC.md` §5.8](../SPEC.md#58-benchmarks-benchmarkssuite-slugsuiteyaml--taskstask-slugyaml)

---

## 示例

### `benchmarks/implementation-bench/suite.yaml`

```yaml
name: Implementation Bench
description: 在后端和店面（storefront）任务上比较 worker 的模型与 harness 配置。
stage: implement
configurations:
  - name: opus-claude-code
    workers:
      - worker: implementer
        harness:
          type: claude-code
          model: claude-opus-4-6
          auth:
            source: environment
  - name: sonnet-default-harness
    workers:
      - worker: implementer
        model: claude-sonnet-4-6
tasks:
  - fix-webhook-idempotency
```

### `benchmarks/implementation-bench/tasks/fix-webhook-idempotency.yaml`

```yaml
title: 修复支付 webhook 重试时重复扣款的问题
prompt: >-
  重试的 `payment_intent.succeeded` 投递在 `payments-api` 里可能会重复记录
  账本条目，原因是两个 worker 并发处理了同一个事件。请让 webhook
  的接收做到幂等，并补上回归测试。
successCriteria: >-
  在数据库边界按事件 ID 对并发的 webhook 投递去重，
  保持现有的响应状态码不变，并新增一个自动化的并发测试，
  且能干净地通过。
startingRepoRefs:
  - github.com:acme-eng/payments-api@4b825dc642cb6eb9a060e54bf8d69288fbee4904
```

---

## 概览

- **受控实验：**一个套件以单个 [`worker`](./workers.md)、某个 [`blueprint`](./blueprints.md) 阶段，或完整的任务工作流为目标，只改变被测的 worker 模型或 harness，其余一切保持不变。
- **固定的起始状态：**每个任务都把它的起始仓库固定到确切的 Git commit SHA，这样即使代码库在演进，基准测试的运行也保持可复现。

## 延伸阅读

关于在 Warp Factories 里如何从过去的运行创建套件并比较结果的更多细节，请看 Warp 文档中的[给 agent 配置做基准测试](https://docs.warp.dev/factories/benchmarks/)，以及 [Introducing Factory Benchmarks](https://www.warp.dev/blog/warp-factory-benchmarks)。
