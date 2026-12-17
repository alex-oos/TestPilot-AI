# 部署与运维

[项目首页](../README.md) · [试点验收](../docs/testpilot-2.0.md) · [AI 配置](../docs/ai.md)

推荐使用仓库内的 [Docker Compose 配置](scripts/docker/docker-compose.yml)。Nginx 对外提供一个入口，转发页面、API、附件和健康检查。前端容器监听 3000，后端监听 8001，两者默认仅在容器网络内可见。

## 启动与停止

准备 Docker、Docker Compose 2.24 以上版本、Bash 和 OpenSSL。先从仓库根目录进入脚本目录。下文的运维命令均在这个目录执行。

```bash
cd deploy/scripts/docker
./start.sh
docker compose ps
curl -fsS http://127.0.0.1:3008/health
```

确认三个容器均为 `healthy`，再打开 [登录页](http://127.0.0.1:3008/login)。健康检查只验证网关到 API，页面和登录还需单独检查。端口改过时相应调整地址。

- [启动脚本](scripts/docker/start.sh)在配置文件缺失时生成权限为 600 的 `.env`。新库使用 `admin` 和该文件中的初始密码。已有账号不会因环境变量变化自动改密。
- 修改 Compose 配置后先执行 `docker compose config --quiet`。执行 `./start.sh` 重新构建并应用配置。日志可用 `docker compose logs --tail 100 backend frontend gateway` 查看，分享前先脱敏。
- [停止脚本](scripts/docker/stop.sh)移除容器和网络，保留命名卷。不要在需要保留数据的环境执行带 `-v` 的清理命令。

## 配置位置

| 文件 | 变量 | 用途 |
| --- | --- | --- |
| `deploy/scripts/docker/.env` | `JWT_SECRET_KEY`、`TESTPILOT_ADMIN_PASSWORD` | 会话签名与新库管理员初始密码，轮换签名密钥会使旧会话失效 |
| 同上 | `BIND_ADDRESS`、`PUBLIC_PORT` | 默认 `127.0.0.1` 和 `3008` |
| 同上 | `COOKIE_SECURE` | 本机 HTTP 默认关闭，内网 HTTPS 入口启用 |
| 同上 | `PILOT_DATA`、`PILOT_UPLOADS` | 默认使用命名卷，恢复时可改为宿主机绝对路径 |
| `backend/.env` | `APP_BASE_URL`、模型与文档集成变量 | 通知链接使用团队可访问的完整地址，其他配置见 [AI 指南](../docs/ai.md) |

Compose 中显式设置的后端环境变量优先于 `backend/.env`。业务库位于 `/app/data/app.db`，需求协作附件随库保存。任务文件与本地向量索引默认在 `/app/data`，编辑器截图在 `/app/uploads`。单实例 SQLite 部署暂不横向复制后端。

## 首次开放内网

1. 在受控 HTTPS 入口后配置反向代理。同机代理可保留回环监听。独立代理使用指定内网地址和来源限制。设置 `COOKIE_SECURE=true`，核对通知链接域名。
2. 修改管理员初始密码，创建员工账号和两个试点项目。分别测试有权限成员、只读成员和未加入项目的账号。禁用或离职会移除项目成员关系，再次启用需重新授权。
3. 验证需求附件下载、报告、导出和撤销授权。检查模型、文档平台与通知渠道的数据使用授权，确认外部测试结果能正确归属项目。
4. 实际执行一次备份和隔离恢复。内网开放前记录可用的镜像版本、变更时间、备份位置和回退负责人。

## 备份、升级与回退

**备份会短暂停止后端。** 在维护窗口运行下列命令，备份目录应放在仓库外，限制访问并另行保存配置和密钥。

```bash
backup_dir="$HOME/testpilot-backups"
./backup.sh "$backup_dir"
```

[备份脚本](scripts/docker/backup.sh)归档数据和上传目录，退出时尝试重启后端。用 `docker compose ps` 确认恢复。远程向量库与外部文件服务需单独备份。

使用 Python 3.12 以上版本执行[恢复校验](scripts/docker/restore-check.py)。将下方文件名替换为刚生成的归档，目标目录必须尚不存在。

```bash
python3 restore-check.py "$HOME/testpilot-backups/testpilot-YYYYMMDD-HHMMSS.tar.gz" \
  "$HOME/testpilot-restore-check"
```

工具检查 SQLite 完整性、外键、需求附件长度并输出记录数。另抽查业务记录和附件内容。校验通过后按以下顺序切换。

1. **旧库迁移**　停写并保存完整副本，包含 SQLite WAL 和上传文件。将两个卷路径指向隔离副本的 `data` 和 `uploads` 子目录。仓库样例库不会自动导入。
2. **升级验证**　启动时自动执行增量迁移。迁移 014 添加项目收藏、项目事件与首次改密标记。核对用户、项目、需求、用例、缺陷及附件。无归属的历史任务仅管理员可见。
3. **回退**　暂停写入，另存升级后数据。停止新版并恢复旧镜像、原配置、升级前数据库和附件。逐项核对切换期间的新增记录。

## 常见故障

| 症状 | 优先排查 |
| --- | --- |
| 登录页打不开 | 检查端口占用和容器状态，核对 [Nginx 路由](scripts/docker/nginx.conf) |
| 登录后又回到登录页 | 检查访问协议与 Cookie 设置，确认密钥未意外轮换 |
| 收到 403 | 确认已完成首次改密、项目成员资格和角色权限，写请求需携带来源标记 |
| 上传返回 413 | 网关请求上限 12 MiB，AI 源文件上限 10 MiB，协作附件上限 5 MiB |
| 页面可用但生成任务失败 | 检查容器内模型地址、角色映射和外部文档权限，参考 [AI 指南](../docs/ai.md) |
