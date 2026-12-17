import json
from sqlalchemy import text
from app.util.time_utils import now_str


async def records(db, sql, **params):
    return (await db.execute(text(sql), params)).mappings().all()


async def log_event(db, actor, pid, kind, subject, target, detail, attachment=None):
    await db.execute(text("""INSERT INTO project_events
        (project_id, actor, kind, subject, target, detail, created_at, attachment)
        VALUES (:pid,:actor,:kind,:subject,:target,:detail,:ts,:attachment)"""),
        dict(pid=pid, actor=actor, kind=kind, subject=subject, target=target,
             detail=json.dumps(detail, ensure_ascii=False), ts=now_str(), attachment=attachment))


async def blockers(db, pid):
    return await records(db, """SELECT id,title,severity FROM defects
        WHERE project_id=:pid AND status!='closed' AND severity IN ('critical','high')
        ORDER BY id DESC""", pid=pid)


async def release_check(db, request, req, body):
    from fastapi import HTTPException
    if body.get("status") not in ("released", "regression") or req.status == body.get("status"):
        return
    risks = await blockers(db, req.project_id)
    if not risks:
        return
    raw = body.get("override_reason")
    reason = raw.strip() if isinstance(raw,str) else ""
    if not request.state.manager or not reason:
        raise HTTPException(409, "存在未关闭的高危缺陷，需项目管理员填写例外放行原因")
    await log_event(db, request.state.identity["user"], req.project_id, "例外放行",
                    "requirement", req.id, {"原因":reason,"缺陷":[r.id for r in risks]})
