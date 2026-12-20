# Runner（`runners/<name>.yaml`）

**Runner** 定义 worker 和 scorer 运行时所用的云沙箱，包括它们的操作系统、CPU 架构、容器镜像或操作系统版本、算力规格、环境准备命令，以及可选的 GUI 能力。

- **路径：**`runners/<name>.yaml`
- **Schema：**[`schemas/runner.schema.json`](../schemas/runner.schema.json)
- **规范：**[`SPEC.md` §5.5](../SPEC.md#55-runners-runnersnameyaml)

---

## 示例

```yaml
description: 标准的 Linux x86_64 构建与测试沙箱。
instanceShape:
  vcpus: 4
  memoryGb: 8
platform:
  os: linux
  arch: x86_64
  linux:
    dockerImage: node:22-bookworm
setupCommands:
  - export PAGER=cat
  - corepack enable
```

---

## 概览

- **多平台的沙箱：**runner 支持 Linux 容器、macOS 和 Windows，团队可以把轻量的 Linux 沙箱配给一般任务，把 macOS 或带 GPU 的环境留给专门的构建。
- **可复现的环境准备：**算力规格、容器镜像和 shell 准备命令都放在版本控制里，每次运行都从一致的环境开始。
- **交互式验证：**runner 可以选择启用电脑操作（computer-use）和 GUI 工具，让 worker 能从视觉上验证网页或桌面的改动。
- **共享的 runner：**runner 可以通过 `extends: <alias>/<name>` 从一个导入的共享 runner 继承，可以把直接导入覆盖放在 `runners/@<alias>/<name>.yaml` 就地覆盖它，也可以被直接引用为 `runner: <alias>/<name>`。见[自行托管共享工厂组件](../SPEC.md#hosting-your-own-shared-factory-components)。

## 延伸阅读

关于云端和自托管 runner 在 Warp Factories 里如何实现和管理的更多细节，请看 Warp 文档中的 [Warp Factories 的 Runner](https://docs.warp.dev/factories/runners/)。
