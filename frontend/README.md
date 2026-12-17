# 前端开发

[项目首页](../README.md) · [后端开发](../backend/README.md) · [部署与恢复](../deploy/README.md)

前端使用 Next.js App Router、React、TypeScript、Ant Design、Tailwind CSS 和 TanStack Query。依赖版本以 [package.json](package.json) 和 [pnpm-lock.yaml](pnpm-lock.yaml) 为准。

## 本机启动

先按后端指南启动 API。使用 Node.js 26 和 pnpm 12.26.0，从仓库根目录执行以下命令。

```bash
cd frontend
pnpm install --frozen-lockfile
pnpm dev
```

打开 [本机前端](http://127.0.0.1:3008/login)。如果 Docker 试点已占用 3008，改用 `pnpm exec next dev -p 3010`，访问 [3010 登录页](http://127.0.0.1:3010/login)。

[Next.js 配置](next.config.mjs)将 `/api` 和 `/uploads` 转发到 `http://127.0.0.1:8001`。后端地址不同时，在启动开发服务或构建前设置 `API_ORIGIN`。开发模式直接访问 [API 健康检查](http://127.0.0.1:8001/health)，Docker 模式使用网关的 `/health`。

## 常见改动

| 场景 | 入口 | 核对事项 |
| --- | --- | --- |
| 新菜单或详情页 | [模块表](src/lib/modules.ts)、[工作台](src/components/workspace.tsx) | 菜单分组、深链接、项目与角色限制 |
| 列表与筛选 | [通用列表](src/features/resource.tsx)、[筛选器](src/features/filters.tsx) | 先筛选再分页，切换项目或重置时清除选中行 |
| 表单与详情 | [表单](src/components/form.tsx)、[详情](src/features/detail.tsx) | 字段标签、选项来源、保存后缓存刷新 |
| 看板、协作与通知 | [概览](src/features/overview.tsx)、[协作记录](src/features/activity.tsx)、[组合与排期](src/features/hub.tsx) | 空态、报错、无权访问和跨项目切换 |
| 登录与接口 | [请求层](src/lib/api.ts)、[登录页](src/app/login/page.tsx) | 同源 Cookie、写请求头、会话过期和首次改密 |

后端接口变更时，在 8001 端口运行本地 API，再从前端目录执行 `pnpm api:types`。提交前检查 [生成类型](src/lib/schema.d.ts) 的差异。返回通用字典的接口仍需在消费位置检查字段。

## 本地检查

在 `frontend/` 下运行以下命令。格式化命令 `pnpm format` 会写入源码和测试文件。

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## 隔离浏览器测试

[Playwright 用例](tests/pilot.e2e.ts)会创建账号、项目、附件和缺陷。使用全新数据目录和独立的 Compose 项目。先确认本机 13008 空闲，且 `backend/.env` 没有指向真实外部系统。以下 Bash 命令从仓库根目录运行，结束后停止测试容器，保留临时数据供排查。

```bash
(
  set -eu
  root="$PWD"
  temp="$(mktemp -d)"
  echo "测试数据保存在 $temp"
  export COMPOSE_PROJECT_NAME="testpilot_qa_$$"
  export PILOT_DATA="$temp/data" PILOT_UPLOADS="$temp/uploads"
  export PUBLIC_PORT=13008 BIND_ADDRESS=127.0.0.1 COOKIE_SECURE=false
  export JWT_SECRET_KEY="$(openssl rand -hex 32)"
  export TESTPILOT_ADMIN_PASSWORD="$(openssl rand -hex 24)"
  export TESTPILOT_URL=http://127.0.0.1:13008
  cd "$root/frontend"
  pnpm exec playwright install chromium
  cd "$root/deploy/scripts/docker"
  trap 'cd "$root/deploy/scripts/docker" && docker compose down' EXIT
  docker compose up -d --build --wait
  cd "$root/frontend"
  pnpm e2e
)
```

失败截图保存在 `frontend/test-results/`。AI 流程使用模拟输出，需另行验证真实模型。CI 使用独立运行器，配置见 [pilot.yml](../.github/workflows/pilot.yml)。
