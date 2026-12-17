# TestPilot AI 编码助手指南

本文件适用于整个仓库。先读[项目入口](README.md)和本次任务涉及的模块文档。若发现说明与实现不一致，核对实际调用链，同步修正文档。

## 开始前

- 在仓库根目录执行 `git status --short`，区分已有工作、未跟踪文件与本次修改。保留用户正在进行的改动。
- 使用中文沟通，沿用企业后台现有菜单和中文状态名称。涉及权限、发布条件或数据口径时，对照[试点手册](docs/testpilot-2.0.md)。
- 按任务选择最小验证范围。纯文档改动检查链接、命令路径和实际配置，无需启动或重建试点服务。

## 定位代码

| 变更 | 首先检查 | 同步检查 |
| --- | --- | --- |
| 菜单、路由、表单 | [模块注册表](frontend/src/lib/modules.ts)、[工作台](frontend/src/components/workspace.tsx) | [通用列表](frontend/src/features/resource.tsx)、[表单](frontend/src/components/form.tsx)、[详情](frontend/src/features/detail.tsx) |
| API 和授权 | [应用入口](backend/app/main.py)、[访问控制](backend/app/core/access.py) | [接口目录](backend/app/api/endpoints/)、[前端请求层](frontend/src/lib/api.ts) |
| 账号、审计、排期、发布 | [协作接口](backend/app/api/endpoints/collaboration.py)、[业务规则](backend/app/services/collaboration.py) | [协作页面](frontend/src/features/hub.tsx)、[活动记录](frontend/src/features/activity.tsx) |
| 数据与迁移 | [初始化逻辑](backend/app/core/db_initializer.py)、[模型](backend/app/models/) | [基础库结构](backend/schema.sql)、[增量脚本](backend/migrations/)、[旧库回归](backend/tests/test_legacy_upgrade.py) |
| AI 工作流 | [生成服务](backend/app/services/test_case_generation_service.py)、[技能来源](backend/app/ai/skills/library/SOURCE.md) | [AI 配置](docs/ai.md)、[评审页面](frontend/src/features/task.tsx) |
| 构建和部署 | [Compose](deploy/scripts/docker/docker-compose.yml)、[网关](deploy/scripts/docker/nginx.conf) | [CI](.github/workflows/pilot.yml)、[部署说明](deploy/README.md) |

## 实现约定

1. 页面从 `useProject()` 获取当前项目和身份。项目内跳转使用 `link()`，查询键包含项目和筛选条件，写入后刷新受影响的数据。保持加载、空列表、失败重试和权限不足状态可区分。
2. 服务端验证身份、项目成员关系和操作角色。详情、附件、导出、统计及批量写入都要检查资源归属。新增路由需核对授权依赖识别的路径参数，不能只靠隐藏按钮限制权限。
3. 沿用现有响应封装。接口变更后按[前端指南](frontend/README.md)更新生成类型，并检查调用方。数据库变更新增有序迁移，核对新库和升级路径。
4. 将业务文档与运行时提示词分开维护。技能库里的模板、样例和提示词会影响模型输出，修改时运行相应回归测试。

## 数据与环境

- 使用独立开发库和测试卷。仓库的 `backend/data/app.db`、已有 Docker 卷、上传文件和向量库都可能包含用户数据。运行测试时遵循[后端指南](backend/README.md)和[浏览器测试说明](frontend/README.md)。
- 不在日志、文档、提交或回复中粘贴真实密码、令牌、Cookie 或完整环境文件。诊断时只报告配置项是否存在和验证结果。
- 实际部署、外部通知、模型调用、数据迁移和删除按用户授权范围执行。需要回退时参考[备份与恢复](deploy/README.md)。

## 验证与交付

以下命令从仓库根目录执行，假设已按对应开发指南安装依赖。

```bash
git diff --check
(cd backend && .venv/bin/python -m pytest -q)
(cd frontend && pnpm typecheck && pnpm lint && pnpm test)
```

前端构建变更补跑 `(cd frontend && pnpm build)`。权限变更覆盖有权访问、跨项目拒绝和撤销成员。关键业务流程使用隔离环境跑 Playwright。部署配置变更核对 Compose 展开结果，避免输出密钥。

交付时写清变更范围、实际运行的检查、未验证事项和部署状态。将代码已修改、测试已通过和服务已更新分别说明。
