import json
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.project_scope import memberships
from app.core.response import success, fail
from app.models.project_model import Project, ProjectMember
from app.models.requirement_model import Requirement
from app.models.user_model import User
from app.security.password_hasher import hash_password, verify_password
from app.services.collaboration import blockers, log_event, records
from app.util.time_utils import now_str

router = APIRouter(tags=["Collaboration"])
DB = Depends(get_db)
ROLES = ("manager", "product", "tester", "developer", "viewer")


class Password(BaseModel):
    current: str
    password: str = Field(min_length=12, max_length=128)


@router.post("/account/password")
async def password(body: Password, request: Request, db: AsyncSession = DB):
    user = await db.get(User, request.state.identity["user_id"])
    if not verify_password(body.current, user.password)[0] or body.current == body.password:
        return fail("原密码有误或新旧密码相同")
    user.password = hash_password(body.password)
    user.updated_at = now_str()
    await db.execute(text("DELETE FROM password_resets WHERE user_id=:uid"), {"uid":user.id})
    await log_event(db, user.username, None, "修改密码", "account", user.id, {})
    await db.commit()
    return success(None)


@router.post("/projects/{project_id}/star")
async def star(project_id: int, request: Request, starred: bool, db: AsyncSession = DB):
    sql = ("INSERT OR IGNORE INTO project_stars VALUES (:uid,:pid)" if starred else
           "DELETE FROM project_stars WHERE user_id=:uid AND project_id=:pid")
    await db.execute(text(sql), {"uid":request.state.identity["user_id"], "pid":project_id})
    await db.commit()
    return success(None)


@router.put("/projects/{project_id}/members/{member_id}")
async def role(project_id: int, member_id: int, request: Request, body: dict, db: AsyncSession = DB):
    member = await db.get(ProjectMember, member_id)
    if not member or member.project_id != project_id or body.get("role") not in ROLES:
        return fail("成员或角色无效")
    await log_event(db, request.state.identity["user"], project_id, "角色调整", "member", member_id,
                    {"role":[member.role,body["role"]]})
    member.role = body["role"]
    member.updated_at = now_str()
    await db.commit()
    return success(None)


async def timeline(db, pid, subject=None, target=None):
    rows = await records(db, """SELECT id,actor,kind,subject,target,detail,created_at FROM project_events
        WHERE project_id=:pid AND (:subject IS NULL OR (subject=:subject AND target=:target))
        ORDER BY id DESC""", pid=pid, subject=subject, target=target)
    return [{**r,"detail":json.loads(r.detail)} for r in rows]


@router.get("/projects/{project_id}/audit")
async def audit(project_id: int, request: Request, db: AsyncSession = DB):
    if not request.state.manager:
        raise HTTPException(403, "需要项目管理员权限")
    return success(await timeline(db, project_id))


@router.get("/requirements/{req_id}/activity")
async def activity(req_id: int, request: Request, db: AsyncSession = DB):
    req = await db.get(Requirement, req_id)
    history = await timeline(db, req.project_id, "requirement", req_id)
    criteria = next((r["detail"]["text"] for r in history if r["kind"]=="验收标准"), "")
    return success({"items":history,"criteria":criteria,"risks":await blockers(db,req.project_id),
                    "manager":request.state.manager})


class Note(BaseModel):
    kind: str
    text: str = Field(max_length=8000)


@router.post("/requirements/{req_id}/activity")
async def note(req_id: int, request: Request, body: Note, db: AsyncSession = DB):
    req = await db.get(Requirement, req_id)
    content = body.text.strip()
    if body.kind not in ("评论","验收标准","评审通过","退回") or not content:
        return fail("请填写有效内容或评审意见")
    detail = {"text":content}
    if body.kind in ("退回","评审通过"):
        if body.kind == "评审通过" and req.status != "requirement_review":
            return fail("当前需求不在评审阶段")
        new = "requirement_review" if body.kind == "退回" else "tech_review"
        detail["status"] = [req.status,new]
        req.status, req.updated_at = new, now_str()
    await log_event(db, request.state.identity["user"], req.project_id, body.kind, "requirement", req_id, detail)
    await db.commit()
    return success(None)


@router.post("/requirements/{req_id}/files")
async def upload(req_id: int, request: Request, file: UploadFile, db: AsyncSession = DB):
    req = await db.get(Requirement, req_id)
    content = await file.read(5*1024*1024+1)
    if not content or len(content)>5*1024*1024:
        return fail("附件不能为空或超过 5 MB")
    await log_event(db, request.state.identity["user"], req.project_id, "附件", "requirement", req_id,
                    {"name":Path(file.filename or "附件").name[:180],"size":len(content)}, content)
    await db.commit()
    return success(None)


@router.get("/requirements/{req_id}/files/{event_id}")
async def download(req_id: int, event_id: int, db: AsyncSession = DB):
    req = await db.get(Requirement, req_id)
    rows = await records(db, """SELECT attachment,detail FROM project_events WHERE id=:id
        AND subject='requirement' AND target=:req AND project_id=:pid AND kind='附件'""",
        id=event_id, req=req_id, pid=req.project_id)
    if not rows:
        raise HTTPException(404,"附件不存在")
    name = quote(json.loads(rows[0].detail)["name"],safe="")
    return Response(rows[0].attachment, media_type="application/octet-stream",
                    headers={"Content-Disposition":"attachment; filename*=UTF-8''"+name,
                             "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"})


@router.get("/projects/{project_id}/week")
async def week(project_id: int, start: date, db: AsyncSession = DB):
    days = [(start+timedelta(days=i)).isoformat() for i in range(7)]
    slots = await records(db, """SELECT e.id,e.name,s.schedule_date,
        CASE WHEN s.project_id=:pid THEN s.title END AS title,
        s.hours,s.start_time,s.end_time FROM employees e LEFT JOIN schedules s
        ON e.id=s.employee_id AND s.schedule_date BETWEEN :start AND :end
        WHERE e.id IN (SELECT employee_id FROM project_members WHERE project_id=:pid
            UNION SELECT employee_id FROM schedules WHERE project_id=:pid AND schedule_date BETWEEN :start AND :end)
        ORDER BY e.id,s.start_time""",pid=project_id,start=days[0],end=days[-1])
    people = {}
    for row in slots:
        person = people.setdefault(row.id, {"id":row.id,"name":row.name,"days":{}})
        if not row.schedule_date:
            continue
        cell = person["days"].setdefault(row.schedule_date, {"hours":0,"titles":[],"other":0})
        try:
            hours = float(row.hours)
        except (ValueError, TypeError):
            from datetime import datetime
            try:
                hours = (datetime.strptime(row.end_time,"%H:%M")-datetime.strptime(row.start_time,"%H:%M")).total_seconds()/3600
            except (ValueError,TypeError):
                hours = 8
        hours = hours if 0 <= hours <= 24 else 8
        cell["hours"] += hours
        if row.title is None:
            cell["other"] += hours
        else:
            cell["titles"].append(row.title)
    return success({"days":days,"items":list(people.values())})


@router.get("/projects/{project_id}/inbox")
async def inbox(project_id: int, request: Request, db: AsyncSession = DB):
    uid = request.state.identity["user_id"]
    today = date.fromisoformat(now_str()[:10])
    items = await records(db, """SELECT id,title,'requirements' AS route,'需求指派' AS kind FROM requirements
        WHERE project_id=:pid AND assignee_id=:uid AND status!='regression'
        UNION ALL SELECT id,title,'defects','缺陷指派' FROM defects WHERE project_id=:pid AND assignee_id=:uid AND status!='closed'
        UNION ALL SELECT id,title,'test-cases/strategies','测试指派' FROM test_executions
        WHERE project_id=:pid AND executor_id=:uid AND status!='completed'
        UNION ALL SELECT id,title,'requirements','提测' FROM requirements WHERE project_id=:pid AND status='testing'
        UNION ALL SELECT r.id,r.title,'requirements','退回 · '||json_extract(a.detail,'$.text')
        FROM requirements r JOIN project_events a ON a.project_id=r.project_id AND a.target=r.id
        WHERE r.project_id=:pid AND r.status='requirement_review' AND a.kind='退回'
        AND a.id=(SELECT MAX(id) FROM project_events WHERE project_id=:pid AND subject='requirement'
        AND target=r.id AND kind IN ('退回','评审通过','变更需求'))""",pid=project_id,uid=uid)
    nodes = await records(db, """SELECT r.id,r.title,n.planned_time,e.name,e.user_id FROM requirements r
        JOIN requirement_node_members n ON n.requirement_id=r.id AND n.node=r.status
        JOIN employees e ON e.id=n.employee_id WHERE r.project_id=:pid AND n.planned_time IS NOT NULL""",pid=project_id)
    due = []
    for node in nodes:
        try:
            deadline = date.fromisoformat(node.planned_time[-10:])
        except ValueError:
            continue
        if deadline <= today+timedelta(days=1):
            due.append(dict(id=node.id,title=node.title,route="requirements",kind="已延期" if deadline<today else "即将到期",
                            owner=node.name,deadline=deadline.isoformat(),mine=node.user_id==uid))
    return success({"items":items,"due":due})


@router.get("/portfolio")
async def portfolio(db: AsyncSession = DB):
    scope = memberships.get()
    stmt = select(Project.id)
    if scope is not None:
        stmt = stmt.where(Project.id.in_(scope))
    ids = list(await db.scalars(stmt))
    # IDs come from the authorized project query, bound as a single SQLite JSON array.
    allowed = json.dumps(ids)
    items = await records(db, """SELECT p.id,p.name,
        (SELECT count(*) FROM requirements WHERE project_id=p.id) requirements,
        (SELECT count(*) FROM test_cases WHERE project_id=p.id) cases,
        (SELECT count(*) FROM defects WHERE project_id=p.id AND status!='closed') bugs,
        (SELECT count(*) FROM tasks WHERE project_id=p.id) tasks,
        (SELECT count(DISTINCT c.task_id) FROM test_cases c JOIN tasks t ON t.id=c.task_id
            WHERE c.project_id=p.id AND t.project_id=p.id AND c.review_id IS NOT NULL) adopted,
        (SELECT coalesce(sum(passed),0) FROM api_executions WHERE project_id=p.id) api_pass,
        (SELECT coalesce(sum(failed),0) FROM api_executions WHERE project_id=p.id) api_fail,
        (SELECT count(*) FROM perf_executions x JOIN perf_scenarios s ON x.scenario_id=s.id
            WHERE s.project_id=p.id) perf_runs,
        (SELECT round(avg(v.p95_response_ms),1) FROM perf_results v JOIN perf_executions x ON x.id=v.execution_id
            JOIN perf_scenarios s ON s.id=x.scenario_id WHERE s.project_id=p.id) p95
        FROM projects p WHERE p.id IN (SELECT value FROM json_each(:ids)) ORDER BY p.id DESC""",ids=allowed)
    trend = await records(db, """SELECT day,sum(req) requirements,sum(bug) defects,sum(done) executions FROM (
        SELECT substr(created_at,1,10) day,1 req,0 bug,0 done FROM requirements WHERE project_id IN (SELECT value FROM json_each(:ids))
        UNION ALL SELECT substr(created_at,1,10),0,1,0 FROM defects WHERE project_id IN (SELECT value FROM json_each(:ids))
        UNION ALL SELECT substr(completed_at,1,10),0,0,1 FROM test_executions WHERE project_id IN (SELECT value FROM json_each(:ids))
        ) WHERE day BETWEEN :start AND :end GROUP BY day ORDER BY day""",ids=allowed,
        start=(date.fromisoformat(now_str()[:10])-timedelta(days=29)).isoformat(),end=now_str()[:10])
    return success({"items":items,"trend":trend})


class ImportRow(BaseModel):
    title: str = Field(min_length=1,max_length=300)
    module: str = Field(default="",max_length=300)
    action: str = Field(default="",max_length=4000)
    expected_result: str = Field(default="",max_length=4000)
    requirement_id: int | None = None


class ImportBatch(BaseModel):
    project_id: int
    cases: list[ImportRow] = Field(min_length=1,max_length=500)


@router.post("/test-cases/import-batch")
async def import_cases(body: ImportBatch, request: Request, db: AsyncSession = DB):
    from app.models.test_case_model import TestCase, TestCaseStep
    refs = {r.requirement_id for r in body.cases if r.requirement_id is not None}
    actual = set(await db.scalars(select(Requirement.id).where(
        Requirement.project_id==body.project_id,Requirement.id.in_(refs))))
    if refs != actual or any(not row.title.strip() for row in body.cases):
        return fail("标题不能为空，需求必须属于本项目")
    ts = now_str()
    for row in body.cases:
        case = TestCase(project_id=body.project_id,title=row.title.strip(),module=row.module.strip("/ "),
                        requirement_id=row.requirement_id,status="pending_review",source="import",
                        created_at=ts,updated_at=ts)
        if row.action or row.expected_result:
            case.steps.append(TestCaseStep(order=1,action=row.action,expected_result=row.expected_result,
                                           created_at=ts,updated_at=ts))
        db.add(case)
    await log_event(db, request.state.identity["user"], body.project_id, "导入用例", "batch", None,
                    {"数量":len(body.cases)})
    await db.commit()
    return success({"count":len(body.cases)})


@router.post("/test-cases/{case_id}/review")
async def review(case_id: int, request: Request, approved: bool, db: AsyncSession = DB):
    from app.models.test_case_model import TestCase
    case = await db.get(TestCase,case_id)
    case.status = "active" if approved else "rejected"
    case.updated_at = now_str()
    await log_event(db, request.state.identity["user"], case.project_id, "用例评审", "case", case.id,
                    {"status":case.status})
    await db.commit()
    return success(None)


@router.get("/projects/{project_id}/release")
async def release(project_id: int, db: AsyncSession = DB):
    versions = await records(db, """SELECT v.id,v.name,c.id AS case_id FROM project_versions v
        LEFT JOIN requirements r ON r.version_id=v.id AND r.project_id=v.project_id
        LEFT JOIN test_cases c ON c.requirement_id=r.id AND c.project_id=v.project_id AND c.status='active'
        WHERE v.project_id=:pid ORDER BY v.id DESC""",pid=project_id)
    groups = {}
    for row in versions:
        group = groups.setdefault(row.id,dict(id=row.id,name=row.name,cases=[]))
        if row.case_id:
            group["cases"].append(row.case_id)
    pending = await records(db, """SELECT count(*) n FROM test_cases WHERE project_id=:pid
        AND status='pending_review'""",pid=project_id)
    failed = await records(db, """SELECT count(*) n FROM test_cases WHERE project_id=:pid
        AND last_result IN ('failed','blocked')""",pid=project_id)
    return success({"items":list(groups.values()),"risks":await blockers(db,project_id),
                    "pending":pending[0].n,"failed":failed[0].n})


@router.get("/test-executions/{exec_id}/follow-up")
async def follow_up(exec_id: int, db: AsyncSession = DB):
    rows = await records(db, """SELECT a.id,a.test_case_id,d.id AS defect_id,d.title,
        (SELECT b.execution_id FROM test_execution_results b JOIN test_executions y ON y.id=b.execution_id
         WHERE b.test_case_id=a.test_case_id AND y.project_id=x.project_id AND y.id>x.id
         ORDER BY y.id DESC LIMIT 1) latest
        FROM test_execution_results a JOIN test_executions x ON x.id=a.execution_id
        LEFT JOIN defects d ON d.execution_result_id=a.id AND d.project_id=x.project_id
        WHERE x.id=:eid AND a.status IN ('failed','blocked')""",eid=exec_id)
    return success(rows)


class ApiSummary(BaseModel):
    project_id: int
    passed: int = Field(ge=0,le=100000000)
    failed: int = Field(ge=0,le=100000000)
    duration_ms: int = Field(ge=0,le=2147483647)


@router.post("/api-automation/results")
async def import_api(body: ApiSummary, db: AsyncSession = DB):
    from app.models.api_automation_model import ApiExecution
    if not body.passed+body.failed:
        return fail("执行总数应大于零")
    ts = now_str()
    row = ApiExecution(**body.model_dump(),total=body.passed+body.failed,status="completed",
                       trigger_type="import",created_at=ts,updated_at=ts)
    db.add(row)
    await db.commit()
    return success({"id":row.id})


class PerformanceSummary(BaseModel):
    project_id: int
    scenario_id: int
    p95_response_ms: float = Field(ge=0,allow_inf_nan=False)
    tps: float = Field(ge=0,allow_inf_nan=False)
    error_rate: float = Field(ge=0,le=1)


@router.post("/performance/results")
async def import_performance(body: PerformanceSummary, db: AsyncSession = DB):
    from app.models.performance_model import PerfExecution, PerfResult, PerfScenario
    scenario = await db.get(PerfScenario,body.scenario_id)
    if not scenario or scenario.project_id != body.project_id:
        return fail("请选择本项目的性能场景")
    ts = now_str()
    metrics = body.model_dump(exclude={"scenario_id","project_id"})
    row = PerfExecution(scenario_id=scenario.id,status="completed",finished_at=ts,
                        summary_json=json.dumps(metrics),created_at=ts,updated_at=ts)
    db.add(row)
    await db.flush()
    db.add(PerfResult(execution_id=row.id,timestamp=ts,**metrics,created_at=ts,updated_at=ts))
    await db.commit()
    return success({"id":row.id})


@router.get("/account/audit")
async def account_audit(request: Request, db: AsyncSession = DB):
    if not request.state.identity["admin"]:
        raise HTTPException(403, "需要平台管理员权限")
    events = await records(db, """SELECT id,actor,kind,subject,detail,created_at FROM project_events
        WHERE project_id IS NULL AND (subject='account' OR subject LIKE '/api/hr/%'
        OR subject='/api/projects') ORDER BY id DESC LIMIT 500""")
    return success([{**r,"detail":json.loads(r.detail)} for r in events])


@router.get("/projects/{project_id}/candidates")
async def candidates(project_id: int, request: Request, db: AsyncSession = DB):
    if not request.state.manager:
        raise HTTPException(403, "需要项目管理员权限")
    return success(await records(db, """SELECT e.id,e.name,e.user_id FROM employees e
        JOIN users u ON u.id=e.user_id WHERE u.is_active=1 AND e.status='active'
        AND NOT EXISTS (SELECT 1 FROM project_members m WHERE m.project_id=:pid
        AND m.user_id=u.id) ORDER BY e.name""",pid=project_id))
