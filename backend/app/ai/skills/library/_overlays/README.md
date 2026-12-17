# 团队 QA 技能补充资源

[返回技能库说明](../SOURCE.md) · [查看示例提示词](sample-overlay/testcase-writer-plus/prompts/team-style.md)

使用 overlay 为团队添加术语、测试规范或样例。配置由后端进程读取，作用于使用该技能的项目。不要在共享配置中加入仅限单个项目查看的资料。

## 最小示例

1. 采用已有的 `sample-overlay`，或在当前目录下创建 `<团队名>/<技能 ID>/prompts/team-style.md`。团队目录建议使用小写英文和连字符，技能 ID 必须匹配主目录名。
2. 在 `backend/.env` 中配置 `QA_SKILL_OVERLAY=sample-overlay`。同时启用多个目录时使用同一个变量，例如 `QA_SKILL_OVERLAY=sample-overlay,team-payment`。加载器按书写顺序查找，跳过不存在的目录。
3. 重启后端使配置生效。容器中使用随代码打包的资源时重新构建镜像。用同一条脱敏需求对比启用前后的输出，确认主输出格式保持兼容。
4. 回退时从变量中移除对应目录并重启。留空表示关闭全部叠加资源。

## 资源合并规则

| 目录 | 加载方式 |
| --- | --- |
| `prompts/` | 添加辅助提示词，保留主提示词 |
| `output-templates/` | 以团队名前缀保存额外模板 |
| `examples/` | 追加候选样例，供构建提示词时选择 |
| `references/` | 以团队名前缀追加参考资料 |

资源键或样例文件名使用 `_overlay_<团队名>__` 前缀。主技能的元数据仍来自它自己的 `SKILL.md`。排查问题时核对[加载器](../../loader.py)使用的技能目录和激活顺序。
