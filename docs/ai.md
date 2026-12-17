# AI 与文档集成

[项目首页](../README.md) · [后端开发](../backend/README.md) · [QA 技能来源](../backend/app/ai/skills/library/SOURCE.md)

团队可以先手工编写和执行测试。启用 AI 前，确认需求、附件、向量和生成内容允许发送到所选服务。用脱敏样例完成首次验证。

## 最小验证流程

1. 平台管理员进入配置中心的“模型配置”，添加获准使用的模型、服务地址和凭据。在“角色模型”中核对分析、生成、评审的映射，再检查“生成行为”和“提示词”。
2. 进入项目，用“用例生成”提交一条手动需求。例如“密码错误时显示错误信息，登录态保持未登录”。先确认生成任务能进入评审，再接入文件或外部文档。
3. 检查正反向场景、操作步骤和预期结果。保留一条，拒绝一条，保存评审并到用例管理核对入库结果。在另一项目确认看不到这些记录。
4. 生成失败可从任务页重试或手工编写。浏览器自动化测试使用模拟模型输出，真实模型还需在目标环境验证。

## 配置与默认值

下表按[后端设置](../backend/app/core/config.py)整理。环境变量写入本机 `backend/.env`，变更后重启本地进程或重新应用 Compose。容器中的 `127.0.0.1` 指向容器自身，模型服务地址需从后端环境实际可达。

| 变量 | 默认值或用途 |
| --- | --- |
| `LLM_BASE_URL`、`LLM_MODEL`、`LLM_API_KEY` | 基础模型服务地址、模型标识和访问凭据 |
| `LLM_STEP_TIMEOUT_SECONDS`、`LLM_STEP_RETRIES` | 单步 360 秒，重试 1 次 |
| `LLM_MAX_SOURCE_CHARS`、`LLM_MAX_ANALYSIS_CHARS_FOR_STRATEGY` | 源文档 32000 字符，策略阶段分析输入 12000 字符 |
| `QUALITY_GATE_ENABLE`、`EXPECTED_RESULT_EMPTY_RATIO_THRESHOLD` | 默认启用，预期结果空白占比超过 0.35 时终止任务 |
| `STRUCTURED_STRATEGY_ENABLED` | 默认关闭，启用后使用结构化测试策略 |
| `QA_SKILL_OVERLAY` | 默认留空，按逗号分隔的顺序加载[团队补充资源](../backend/app/ai/skills/library/_overlays/README.md) |

## 知识库

首次使用无历史数据也可生成。跨任务召回侧重人工采纳过的用例。先验证项目隔离，再导入历史数据。

- 默认 `VECTOR_DB_BACKEND=qdrant`，集合为 `test_case_kb_v3`。本地路径由 `QDRANT_PATH` 设置，配置 `QDRANT_URL` 后优先使用服务端。原 Chroma 数据可参考[迁移脚本](../backend/scripts/migrate_chroma_to_qdrant.py)，迁移前先备份并在副本中核对数据。
- `EMBEDDING_MODEL` 默认留空，使用适合原型验证的哈希向量。接入真实模型时核对 `EMBEDDING_DIM` 与实际输出维度。默认维度为 1536，批大小 `EMBEDDING_BATCH_SIZE` 为 32。可单独指定 `EMBEDDING_BASE_URL` 和 `EMBEDDING_API_KEY`。
- 通用检索默认 `KB_SIMILARITY_THRESHOLD=0.55`、`KB_TOP_K=5`。分析、策略和模块阶段各有独立的召回数量。切换模型或维度前先评估是否需要重建索引。

## 飞书和钉钉

本机使用飞书 CLI 时，在运行后端的同一用户环境安装并完成授权。

```bash
npm install -g @larksuite/cli
lark-cli config init
lark-cli auth login --recommend
lark-cli auth status
```

默认 `FEISHU_USE_CLI=true`、`FEISHU_CLI_BIN=lark-cli`、`FEISHU_CLI_AS=user`。仓库后端镜像未安装该 CLI，宿主机授权不会自动进入容器。使用 MCP 时核对相应的 `FEISHU_MCP_*` 或 `DINGTALK_MCP_*` 地址、工具名与服务授权。

**注意外部写入。** `FEISHU_AUTO_UPLOAD_XMIND` 和 `FEISHU_AUTO_WRITE_MINDMAP` 默认启用。仅需读取时先关闭这两项。需要写回时核对 Wiki 链接、目标空间写权限、`FEISHU_WIKI_CHILD_OBJ_TYPE=docx` 及白板工具是否可用。

## 排障顺序

先检查服务健康和任务阶段，再检查输入长度、模型地址和权限。若仅外部文档失败，用同一内容手工输入对照。若质量检查失败，查看空白预期结果占比，补充明确验收条件后重试。排障日志应去除原始需求、令牌和个人信息。
