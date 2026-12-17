# QA 技能库来源与维护

[AI 集成](../../../../../docs/ai.md) · [加载器](../loader.py) · [团队补充资源](_overlays/README.md)

本目录以 [naodeng/awesome-qa-skills](https://github.com/naodeng/awesome-qa-skills) 的中文测试技能为基础，来源包括 `skills/zh/testing-types/` 和 `skills/zh/testing-workflows/`。这里的技能服务于 TestPilot 运行时。仓库开发规范见根目录 [AGENTS.md](../../../../../AGENTS.md)。

## 内置分工

| 环节 | 技能 | 作用 |
| --- | --- | --- |
| 需求分析 | [requirements-analysis-plus](requirements-analysis-plus/SKILL.md) | 提取业务规则和可测试条件 |
| 测试策略 | [test-strategy-plus](test-strategy-plus/SKILL.md) | 结构化策略启用时生成 TestStrategyV1 |
| 用例编写与评审补全 | [testcase-writer-plus](testcase-writer-plus/SKILL.md) | 生成步骤与预期结果，补充遗漏场景 |
| 用例评审 | [test-case-reviewer-plus](test-case-reviewer-plus/SKILL.md) | 检查覆盖和用例质量 |
| 智能路由 | [discover-testing](discover-testing/SKILL.md) | 按需求特征选择生成技能 |

每个技能目录的 `SKILL.md` 提供元数据和方法说明。`prompts/` 提供提示词，优先读取与技能同名的文件。`output-templates/`、`examples/` 和 `references/` 分别提供输出示例、样本与参考资料。`README.md` 用于描述展示。同步上游可能覆盖这些资源。

## 选择修改方式

- 单个角色的提示词调整使用配置中心的“提示词”，模型选择使用“角色模型”。额外提示内容受 `QA_SKILL_EXTRA_PROMPT_MAX_CHARS` 限制，默认 4000 字符。
- 团队术语、测试规范或新样例使用[叠加目录](_overlays/README.md)，便于保留主技能和后续同步能力。
- 更新主技能时，在仓库根目录使用[同步脚本](../../../../scripts/sync_qa_skills.py)。将来源路径换成包含目标技能目录的本地路径，先检查差异。

```bash
backend/.venv/bin/python backend/scripts/sync_qa_skills.py \
  --source "$HOME/.codex/skills/zh/testing-types" \
  --skills requirements-analysis-plus testcase-writer-plus test-case-reviewer-plus \
  --dry-run
```

确认来源、差异和本地定制后，移除 `--dry-run` 才会写入。`--force` 会删除目标中来源没有的文件。更新后运行[后端技能测试](../../../../README.md)。若后端直接读取更新后的文件，管理员可调用 `POST /api/ai/skills/reload` 重载。Docker 镜像内的文件变更需先重新构建部署。
