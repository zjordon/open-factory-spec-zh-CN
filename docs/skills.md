# 技能（`skills/` 与 `workers/<name>/skills/`）

**技能**把可复用的流程、领域知识和检查清单打包起来，当任务与某个技能的描述相匹配时，worker 会按需加载它。Open Factory Spec 使用开放的 [Agent Skills（`SKILL.md`）](https://github.com/agentskills/agentskills) 格式。

- **全工厂范围的路径：**`skills/<skill-name>/SKILL.md`
- **worker 专属的路径：**`workers/<worker-name>/skills/<skill-name>/SKILL.md`
- **规范：**[`SPEC.md` §2 与 §4（技能的优先级）](../SPEC.md#skills-precedence)

---

## 示例

```markdown
---
name: crash-investigation
description: 调查生产环境的崩溃告警和堆栈跟踪，先找出归属的代码路径和根本原因，再提出修复方案。
---

# 崩溃调查

在建议改代码之前，先根据证据弄清事实：

1. 检查告警载荷、堆栈跟踪，以及最近改动了出错栈帧的提交。
2. 定位导致崩溃的那个确切的仓库和模块。
3. 区分已确认的根本原因和猜想。
4. 报告根本原因、影响范围、把握程度和建议的下一个阶段。
```

---

## 概览

- **共享与角色专属：**`skills/` 下的技能对工厂里的每个 worker 都可用；`workers/<name>/skills/` 下的技能只有那个 worker 能看到，专门的作业手册不会混进其他 worker 的上下文。
- **优先级：**worker 专属的技能与全工厂范围的技能同名时，对这个 worker 来说以专属的那个为准。

## 延伸阅读

关于技能在 Warp Factories 里如何被发现、划定作用范围和共享的更多细节，请看 Warp 文档中的[工厂技能](https://docs.warp.dev/factories/factory-skills/)。
