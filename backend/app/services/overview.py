"""Read-only project and requirement views. Always scope both ends of a link."""
from sqlalchemy import func, or_, select

from app.models.defect_model import Defect
from app.models.execution_model import TestExecution, TestExecutionResult
from app.models.requirement_model import Requirement
from app.models.test_case_model import TestCase


async def preview(db, model, pid, *criteria):
    stmt = (
        select(model.id, model.title, model.status, func.count().over().label("total"))
        .where(model.project_id == pid, *criteria)
        .order_by(model.id.desc()).limit(5)
    )
    rows = (await db.execute(stmt)).all()
    return {
        "total": rows[0].total if rows else 0,
        "items": [dict(id=r.id, title=r.title, status=r.status) for r in rows],
    }


async def project_overview(db, pid, uid):
    models = (Requirement, TestCase, TestExecution, Defect)
    counts = select(*[
        select(func.count(model.id)).where(model.project_id == pid).scalar_subquery().label(key)
        for model, key in zip(models, ("requirements", "cases", "plans", "defects"))
    ])
    covered = select(TestCase.id).where(
        TestCase.project_id == pid, TestCase.requirement_id == Requirement.id
    ).exists()
    return {
        "counts": dict((await db.execute(counts)).mappings().one()),
        "requirements": await preview(db, Requirement, pid, Requirement.assignee_id == uid,
                                      Requirement.status != "regression"),
        "plans": await preview(db, TestExecution, pid, TestExecution.executor_id == uid,
                               TestExecution.status != "completed"),
        "defects": await preview(db, Defect, pid, Defect.assignee_id == uid, Defect.status != "closed"),
        "risks": await preview(db, Defect, pid, Defect.severity.in_(("critical", "high")),
                               Defect.status != "closed"),
        "uncovered": await preview(db, Requirement, pid, ~covered),
        "latest": await preview(db, Requirement, pid),
    }


async def requirement_quality(db, pid, req_id):
    linked = TestCase.requirement_id == req_id
    cases = select(TestCase.id).where(TestCase.project_id == pid, linked)
    results = select(TestExecutionResult).join(TestExecution).where(
        TestExecution.project_id == pid, TestExecutionResult.test_case_id.in_(cases)
    ).subquery()
    return {
        "cases": await preview(db, TestCase, pid, linked),
        "plans": await preview(db, TestExecution, pid,
                               TestExecution.id.in_(select(results.c.execution_id))),
        "defects": await preview(db, Defect, pid, or_(
            Defect.requirement_id == req_id,
            Defect.test_case_id.in_(cases),
            Defect.execution_result_id.in_(select(results.c.id)),
        )),
    }
