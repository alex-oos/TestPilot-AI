# 后端开发

[项目首页](../README.md) · [前端开发](../frontend/README.md) · [AI 配置](../docs/ai.md) · [部署与恢复](../deploy/README.md)

FastAPI 提供业务接口，SQLAlchemy 异步访问 SQLite。启动时检查库结构、执行未完成的迁移，并在配置初始密码且管理员不存在时创建账号。

## 启动独立开发实例

以下命令适用于 macOS 和 Linux，使用 Python 3.11、Bash 和 OpenSSL。从仓库根目录执行，避免直接启动在仓库跟踪的 `backend/data/app.db` 上。

```bash
cd backend
python3.11 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
mkdir -p .run
if [ ! -e .run/dev.env ]; then
  (umask 077
   printf 'JWT_SECRET_KEY=%s\nTESTPILOT_ADMIN_PASSWORD=%s\n' \
     "$(openssl rand -hex 32)" "$(openssl rand -hex 18)" > .run/dev.env)
fi
set -a
. .run/dev.env
set +a
export SQLITE_DB_PATH="$PWD/.run/dev.db"
export QDRANT_PATH="$PWD/.run/qdrant" QDRANT_URL=""
export TESTPILOT_UPLOAD_DIR="$PWD/.run/uploads"
export TESTPILOT_EDITOR_DIR="$PWD/.run/editor"
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

重启时复用同一份本地配置。访问 [健康检查](http://127.0.0.1:8001/health) 和 [OpenAPI 描述](http://127.0.0.1:8001/openapi.json)。在另一终端启动前端。开发库初始凭据保存在 `backend/.run/dev.env`，Docker 试点使用独立配置。不要把任一文件提交到 Git。

## 请求与权限

- [应用入口](app/main.py)注册路由，浏览器使用 `POST /api/session` 登录，`GET /api/session` 查询身份，`DELETE /api/session` 退出。Cookie 模式下写请求携带 `X-TestPilot: 1`。旧客户端可通过 `POST /api/login` 获取 Bearer 凭据。
- [访问控制](app/core/access.py)核对账号状态、凭据、角色、路径资源及关联数据。列表传入 `project_id`，详情按资源所属项目授权。新接口要覆盖无成员资格、只读和关联资源跨项目等情形。
- [统一响应](app/core/response.py)以 `code == 0` 表示业务成功。调用方同时检查 HTTP 状态码和业务码。附件、导出及流式接口按实际响应类型处理。
- 项目级事件和账号审计参见[数据库会话](app/core/database.py)、[协作接口](app/api/endpoints/collaboration.py)和[发布检查](app/services/collaboration.py)。

## 数据库变更

1. 核对 [ORM 模型](app/models/)、[基础 SQL](schema.sql) 与 [迁移目录](migrations/)。启动逻辑在 [db_initializer.py](app/core/db_initializer.py)。
2. 新增编号递增的 SQL 文件。迁移记录按文件名写入 `_schema_migrations`。已执行的脚本保持不变，后续修正使用新文件。
3. 初始化器按分号拆分 SQL。避免依赖语句内部的分号。分别验证空库、旧库副本和再次启动。涉及已有数据时准备备份、数量核对和恢复步骤。

## 测试

在 `backend/` 下运行。测试环境由 [conftest.py](tests/conftest.py) 建立临时数据库、文件目录和向量索引。

```bash
.venv/bin/python -m pytest -q
```

| 修改范围 | 建议优先运行 |
| --- | --- |
| 登录、权限、需求、执行与报表 | `tests/test_pilot.py` |
| 旧版数据兼容 | `tests/test_legacy_upgrade.py` |
| 需求知识库与文档接入 | `tests/test_requirement_kb_generation.py`、`tests/test_mcp_doc_integration.py` |
| QA 技能 | `tests/test_skills_smoke.py`、`tests/test_skills_golden.py`、`tests/test_skill_management.py` |

接口发生变化后，回到[前端指南](../frontend/README.md)更新类型并验证真实调用。
