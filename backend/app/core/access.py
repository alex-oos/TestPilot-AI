from fastapi import Depends, HTTPException, Request
from sqlalchemy import select, text
from hashlib import sha256
from app.core.auth import get_current_user
from app.core.database import AsyncSessionLocal
from app.core.project_scope import memberships, project
from app.models.project_model import Project, ProjectMember, ProjectVersion
from app.models.requirement_model import Requirement
from app.models.test_case_model import TestCase
from app.models.execution_model import TestExecution, TestReport
from app.models.task_model import Task
from app.models.defect_model import Defect
from app.modules.persistence.user_store import get_user_by_username


def require(allowed):
    if not allowed:
        raise HTTPException(403, "没有此操作或项目的访问权限")


async def authorize(request: Request, claims=Depends(get_current_user)):
    user = await get_user_by_username(claims["sub"])
    require(user and user["is_active"])
    if claims.get("credential") != sha256(user["password"].encode()).hexdigest():
        raise HTTPException(401, "凭据已变更，请重新登录")
    admin = user["username"] == "admin"
    request.state.identity = {"user": user["username"], "user_id": user["id"], "admin": admin}
    path = request.scope["route"].path.removeprefix("/api/")
    resource = path.split("/")[0]
    write = request.method != "GET"
    if path == "tasks/{task_id}/decision" and not write:
        raise HTTPException(405, "请在已登录的任务页确认采纳")
    params = request.path_params
    if not admin:
        require(path == "/uploads/editor/{project_id}/{filename}" or resource in {"session", "account", "portfolio", "projects", "requirements", "defects", "tasks",
                              "test-cases", "test-executions", "test-reports"})
        require(not (write and path == "projects"))
        require(path not in {"test-cases/batch-adopt", "test-cases/generate",
                             "tasks/uploads/local", "tasks/{task_id}/decision"})
        require(not (path == "tasks" and request.method == "DELETE"))
    async with AsyncSessionLocal() as db:
        reset = bool(await db.scalar(text("SELECT 1 FROM password_resets WHERE user_id=:uid"), {"uid":user["id"]}))
        request.state.identity["must_reset"] = reset
        if reset and path not in ("session", "account/password"):
            raise HTTPException(403, "请先修改初始密码")
        ids = None if admin else tuple(await db.scalars(
            select(ProjectMember.project_id).where(ProjectMember.user_id == user["id"])))
        content = request.headers.get("content-type", "").split(";")[0].strip().lower()
        body = {}
        if write:
            if "multipart/form-data" in content or "application/x-www-form-urlencoded" in content:
                body = await request.form()
            elif (not content or content == "application/json" or content.endswith("+json")) and await request.body():
                body = await request.json()
                if not isinstance(body, dict):
                    body = {}
        raw = body.get("project_id", request.query_params.get("project_id"))
        if write and path in {"tasks", "tasks/create", "requirements", "test-executions", "test-cases", "defects"} and not admin:
            require(body.get("project_id"))
        if path == "defects/upload/image":
            require(raw)
        if raw is not None and not str(raw).isdecimal():
            raise HTTPException(422, "项目编号无效")
        pid = int(raw) if raw is not None else None
        for key, model in (("project_id", Project), ("req_id", Requirement), ("case_id", TestCase),
                           ("exec_id", TestExecution), ("defect_id", Defect), ("task_id", Task),
                           ("report_id", TestReport)):
            if key not in params:
                continue
            if key != "task_id" and not str(params[key]).isdecimal():
                raise HTTPException(422, "记录编号无效")
            obj = await db.get(model, params[key])
            if not obj:
                raise HTTPException(404, "记录不存在")
            if model is TestReport:
                obj = await db.get(TestExecution, obj.execution_id)
                require(obj)
            owner = obj.id if model is Project else obj.project_id
            require(pid is None or pid == owner)
            require("project_id" not in body or pid == owner)
            pid = owner
        if pid is not None:
            require(ids is None or pid in ids)
            require(await db.get(Project, pid))
        elif not admin:
            require(path in {"portfolio", "account/password", "projects", "projects/meta/statuses", "session", "tasks/exports/excel",
                             "tasks/exports/xmind", "tasks/sync/ms"} or
                    (path == "tasks" and not write))
        role = "manager" if admin else await db.scalar(select(ProjectMember.role).where(
            ProjectMember.project_id == pid, ProjectMember.user_id == user["id"]))
        request.state.manager = role == "manager"
        request.state.project_id = pid
        if resource in ("requirements","defects","test-executions") and write and pid:
            for key in ("assignee_id","executor_id"):
                assigned = body.get(key)
                if assigned is not None and assigned != user["id"]:
                    require(await db.scalar(select(ProjectMember.id).where(
                        ProjectMember.project_id==pid,ProjectMember.user_id==assigned)))
        if resource=="test-cases" and path in ("test-cases","test-cases/{case_id}") and write:
            require(body.get("source","manual") == "manual")
            require(not body.get("task_id") and not body.get("review_id"))
            if request.method=="PUT":
                require("status" not in body and "source" not in body)
        if path == "test-cases/import-batch":
            require(body.get("project_id"))
        if path=="requirements/{req_id}/activity" and write and body.get("kind") != "评论":
            require(role in ("product","manager","tester"))
        if path=="test-cases/{case_id}/review":
            require(role in ("manager","tester"))
        if not admin and write and path not in ("account/password", "projects/{project_id}/star"):
            if resource == "projects":
                require(role == "manager" and path != "projects/{project_id}")
            elif pid:
                require(role in ("manager", "tester", "developer", "product"))
                if role != "manager":
                    require(request.method != "DELETE" or role == "tester" and resource == "test-cases")
                    if resource in ("test-executions", "test-cases", "tasks"):
                        require(role in ("tester", "developer"))
                    if resource == "requirements" and path in ("requirements", "requirements/{req_id}"):
                        require(role in ("product", "tester"))
                    if body.get("status") in ("released", "regression") and resource == "requirements":
                        require(role == "product")
        if resource in {"tasks", "test-cases", "test-executions", "defects", "requirements"}:
            for field, model in (("requirement_id", Requirement), ("version_id", ProjectVersion),
                                 ("test_case_id", TestCase)):
                if body.get(field) is not None:
                    ref = await db.get(model, body[field])
                    require(ref and ref.project_id == pid)
            if path == "requirements/{req_id}/node-members/{node}":
                allowed = set(await db.scalars(select(ProjectMember.employee_id).where(ProjectMember.project_id == pid)))
                require(all(item.get("employee_id") in allowed for item in body.get("members", [])))
            if body.get("task_id") and resource == "test-cases":
                linked_task = await db.get(Task, body["task_id"])
                require(linked_task and linked_task.project_id == pid)
            if body.get("case_ids"):
                case_ids = body["case_ids"]
                require(isinstance(case_ids, list) and all(type(i) is int for i in case_ids))
                allowed = await db.scalars(select(TestCase.id).where(
                    TestCase.id.in_(case_ids), TestCase.project_id == pid, TestCase.status == "active"))
                require(len(set(allowed)) == len(case_ids))
    scope_token = project.set(pid)
    access_token = memberships.set(ids)
    try:
        yield
    finally:
        memberships.reset(access_token)
        project.reset(scope_token)
