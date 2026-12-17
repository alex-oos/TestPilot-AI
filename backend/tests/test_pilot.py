import os
from fastapi.testclient import TestClient
from app.main import app


def call(client, method, url, **kwargs):
    response = client.request(method, "/api" + url, **kwargs)
    assert response.status_code == 200, response.text
    assert response.json()["code"] == 0, response.text
    return response.json()["data"]


def test_session_project_access_and_execution():
    with TestClient(app) as browser:
        assert browser.get("/api/projects").status_code == 401
        browser.headers["X-TestPilot"] = "1"
        admin = dict(username="admin", password=os.environ["TESTPILOT_ADMIN_PASSWORD"])
        session = call(browser, "POST", "/session", json=admin)
        assert session["admin"] and "token" not in session
        del browser.headers["X-TestPilot"]
        assert browser.post("/api/projects", json={"name":"bad"}).status_code == 403
        browser.headers["X-TestPilot"] = "1"

        def post(url, **values):
            return call(browser, "POST", url, json=values)

        first, other = [post("/projects", name=name)["id"] for name in ("Alpha", "Beta")]
        emp = post("/hr/employees", name="tester", email="qa@example.test")["id"]
        account = post(f"/hr/sync/enable-login/{emp}")
        post(f"/projects/{first}/members", employee_id=emp, user_id=account["user_id"])
        foreign = post("/test-cases", project_id=other, title="foreign")["id"]
        hidden = post("/requirements", project_id=other, title="private")["id"]
        post("/session", username=account["username"], password=account["default_password"])
        assert browser.get("/api/projects").status_code == 403
        call(browser,"POST","/account/password",json={"current":account["default_password"],"password":"changed-example-123"})
        post("/session", username=account["username"], password="changed-example-123")
        assert [p["id"] for p in call(browser,"GET","/projects")["items"]] == [first]
        for path in (f"/projects/{other}/overview", f"/requirements/{hidden}/quality", f"/projects/{other}", f"/test-cases/{foreign}", "/test-cases",
                     f"/test-cases?project_id={other}", "/config-center/ai-models/list"):
            assert browser.get("/api"+path).status_code == 403, path
        assert browser.post("/api/test-executions",json={"project_id":first,"case_ids":[foreign]}).status_code == 403
        req = post("/requirements",project_id=first,title="Registration",assignee_id=account["user_id"])["id"]
        overview = call(browser, "GET", f"/projects/{first}/overview")
        assert overview["uncovered"]["total"] == overview["requirements"]["total"] == 1
        assert overview["counts"] == dict(requirements=1, cases=0, plans=0, defects=0)
        case = post("/test-cases",project_id=first,requirement_id=req,title="Register",steps=[{"action":"submit"}])["id"]
        plan = post("/test-executions",project_id=first,title="Smoke",case_ids=[case])["id"]
        url = f"/test-executions/{plan}"
        call(browser,"PUT",url+"/start")
        result = call(browser,"GET",url)["results"][0]["id"]
        call(browser,"PUT",url+f"/results/{result}",json={"status":"failed"})
        before = call(browser,"GET",url)
        assert before["failed_cases"] == 1 and before["bug_count"] == 0
        for name in ("Bug 1","Bug 2"):
            post("/defects",project_id=first,title=name,execution_result_id=result,test_case_id=case)
        assert call(browser,"GET",url)["bug_count"] == 2
        quality = call(browser, "GET", f"/requirements/{req}/quality")
        assert quality["cases"]["items"][0]["id"] == case
        assert quality["plans"]["items"][0]["id"] == plan
        assert quality["defects"]["total"] == 2
        assert call(browser, "GET", f"/projects/{first}/overview")["uncovered"]["total"] == 0
        assert post(url+"/report")["failed_cases"] == 1
        call(browser,"DELETE","/session")
        assert browser.get("/api/projects").status_code == 401


def test_review_and_exports(monkeypatch):
    from app.services import test_case_generation_service as generation
    async def skip_background(**kwargs):
        pass
    monkeypatch.setattr(generation,"start_generation_task",skip_background)
    monkeypatch.setattr(generation,"ingest_adopted_test_cases",lambda **kwargs: {"case_count":1})
    monkeypatch.setattr(generation,"ingest_task_summary",lambda **kwargs: {})
    with TestClient(app,headers={"X-TestPilot":"1"}) as browser:
        call(browser,"POST","/session",json=dict(username="admin",password=os.environ["TESTPILOT_ADMIN_PASSWORD"]))
        pid=call(browser,"POST","/projects",json={"name":"Review"})["id"]
        task=call(browser,"POST","/tasks/create",data={"project_id":pid,"source_type":"manual","manual_title":"demo","manual_description":"new registration"})
        tid=task["task_id"]
        cases=[{"id":1,"title":"accepted","steps":"click","expected_result":"ok"},
               {"id":2,"title":"rejected","adoption_status":"rejected"}]
        for _ in range(2):
            saved=call(browser,"PUT",f"/tasks/{tid}/review-cases",json={"cases":cases})
            assert saved["adopted_count"] == 1
        library=call(browser,"GET",f"/test-cases?project_id={pid}")
        assert library["total"]==1 and library["items"][0]["title"]=="accepted"
        for kind in ("excel","xmind"):
            response=browser.post("/api/tasks/exports/"+kind,json={"cases":cases[:1]})
            assert response.content.startswith(b"PK")


def test_attachment_and_project_bound_cache():
    from app.ai.llm_cache import make_cache_key
    from app.core.project_scope import project

    keys = []
    for pid in [1, 2]:
        token = project.set(pid)
        try:
            keys.append(make_cache_key(model="m",messages=[],temperature=0,response_format=None))
        finally:
            project.reset(token)
    assert keys[0] != keys[1]
    with TestClient(app,headers={"X-TestPilot":"1"}) as client:
        call(client,"POST","/session",json={"username":"admin","password":os.environ["TESTPILOT_ADMIN_PASSWORD"]})
        pid=call(client,"POST","/projects",json={"name":"Images"})["id"]
        path=f"/defects/upload/image?project_id={pid}"
        content=b"\x89PNG\r\n\x1a\n"
        data=call(client,"POST",path,files={"file":("sample.png",content,"image/png")})
        assert client.get(data["url"]).content==content
        assert client.post("/api"+path,files={"file":("sample.txt",b"text")}).status_code==422
        call(client,"DELETE","/session")
        assert client.get(data["url"]).status_code==401


def test_overview_preview_limits_and_statuses():
    with TestClient(app, headers={"X-TestPilot": "1"}) as browser:
        me = call(browser, "POST", "/session", json={
            "username": "admin", "password": os.environ["TESTPILOT_ADMIN_PASSWORD"],
        })
        pid = call(browser, "POST", "/projects", json={"name": "Overview"})["id"]
        common = {"project_id": pid, "assignee_id": me["user_id"]}
        req = call(browser, "POST", "/requirements", json={
            **common, "title": "Released", "status": "regression",
        })
        for i, status in enumerate(["open"] * 5 + ["resolved", "closed"]):
            call(browser, "POST", "/defects", json={
                **common, "title": str(i), "status": status, "severity": "high",
                "requirement_id": req["id"],
            })
        data = call(browser, "GET", f"/projects/{pid}/overview")
        assert data["requirements"]["total"] == 0
        assert data["counts"]["defects"] == 7
        assert data["risks"]["total"] == data["defects"]["total"] == 6
        assert [r["title"] for r in data["risks"]["items"]] == ["5", "4", "3", "2", "1"]
        quality = call(browser, "GET", f"/requirements/{req['id']}/quality")
        assert quality["defects"]["total"] == 7


def test_collaboration_scope_revocation_and_capacity():
    with TestClient(app,headers={"X-TestPilot":"1"}) as client:
        def post(path, **values):
            return call(client,"POST",path,json=values)

        def get(path):
            return call(client,"GET",path)

        def admin():
            post("/session",username="admin",password=os.environ["TESTPILOT_ADMIN_PASSWORD"])

        admin()
        pid = post("/projects",name="Shared")["id"]
        other = post("/projects",name="Private")["id"]
        root = f"/projects/{pid}"
        emp = post("/hr/employees",name="observer",email="watch@example.test")["id"]
        account = post(f"/hr/sync/enable-login/{emp}")
        membership = post(root+"/members",employee_id=emp,user_id=account["user_id"],role="viewer")["id"]
        req = post("/requirements",title="目标",project_id=pid)["id"]
        path = f"/requirements/{req}"
        post(path+"/activity",kind="验收标准",text="可以下载")
        post(path+"/activity",kind="评审通过",text="同意")
        post(path+"/activity",kind="退回",text="缺少说明")
        assert get(path)["status"]=="requirement_review"
        assert get(path+"/activity")["criteria"]=="可以下载"
        assert any("缺少说明" in i["kind"] for i in get(root+"/inbox")["items"])
        call(client,"POST",path+"/files",files={"file":("test.txt",b"hello")})
        event = get(path+"/activity")["items"][0]
        file_url = "/api"+path+"/files/"+str(event["id"])
        for project,hours in [(pid,"5"),(other,"6")]:
            post("/hr/schedules",employee_id=emp,project_id=project,title="only-"+str(project),
                 hours=hours,schedule_date="2026-12-14")
        for year in (2001,2099):
            call(client,"PUT",path+"/node-members/requirement_review",json={
                "members":[{"employee_id":emp}],"planned_time":f"{year}-01-01 ~ {year}-01-02"})
            assert bool(get(root+"/inbox")["due"]) == (year==2001)
        post("/session",username=account["username"],password=account["default_password"])
        assert get("/session")["must_reset"]
        post("/account/password",current=account["default_password"],password="observer-test-updated")
        assert client.get("/api/session").status_code==401
        post("/session",username=account["username"],password="observer-test-updated")
        assert [r["id"] for r in get("/portfolio")["items"]]==[pid]
        assert client.get(file_url).content==b"hello"
        assert client.post("/api"+path+"/activity",json={"kind":"评论","text":"x"}).status_code==403
        assert client.get("/api"+root+"/audit").status_code==403
        cell = get(root+"/week?start=2026-12-14")["items"][0]["days"]["2026-12-14"]
        assert cell=={"other":6,"hours":11,"titles":["only-"+str(pid)]}
        post(root+"/star?starred=true")
        assert get("/projects?starred=true")["total"]==1
        admin()
        member_path=root+"/members/"+str(membership)
        for role in ("developer","product","tester","manager"):
            call(client,"PUT",member_path,json={"role":role})
            post("/session",username=account["username"],password="observer-test-updated")
            assert get("/projects")["items"][0]["my_role"]==role
            assert client.get("/api"+root+"/audit").status_code==(200 if role=="manager" else 403)
            assert client.get("/api"+root+"/candidates").status_code==(200 if role=="manager" else 403)
            assert client.post("/api"+path+"/activity",json={"kind":"验收标准","text":"x"}).status_code==(403 if role=="developer" else 200)
            assert client.post("/api/test-cases",json={"project_id":pid,"title":"test"}).status_code==(403 if role=="product" else 200)
            admin()
        call(client,"DELETE",member_path)
        post("/session",username=account["username"],password="observer-test-updated")
        assert client.get(file_url).status_code==403
        assert get("/portfolio")["items"]==[]
        admin()
        call(client,"PUT",f"/hr/employees/{emp}",json={"status":"inactive"})
        assert client.post("/api/session",json={"username":account["username"],"password":"observer-test-updated"}).status_code==403


def test_release_review_and_search():
    with TestClient(app,headers={"X-TestPilot":"1"}) as client:
        def post(path, **values):
            return call(client,"POST",path,json=values)

        post("/session",username="admin",password=os.environ["TESTPILOT_ADMIN_PASSWORD"])
        pid = post("/projects",name="Release")["id"]
        root = f"/projects/{pid}"
        version = post(root+"/versions",name="v2.3")["id"]
        rid = post("/requirements",project_id=pid,version_id=version,title="needle")["id"]
        for i in range(21):
            post("/requirements",project_id=pid,title=str(i))
        found = call(client,"GET",f"/requirements?project_id={pid}&keyword=needle")
        assert found["total"]==1 and found["items"][0]["id"]==rid
        post("/test-cases/import-batch",project_id=pid,cases=[{"title":"付款","module":"订单/付款","requirement_id":rid,"action":"pay"}])
        case = call(client,"GET",f"/test-cases?project_id={pid}&module=订单")["items"][0]
        assert case["status"]=="pending_review"
        plan = dict(project_id=pid,title="regression",case_ids=[case["id"]])
        assert client.post("/api/test-executions",json=plan).status_code==403
        post(f"/test-cases/{case['id']}/review?approved=true")
        assert call(client,"GET",root+"/release")["items"][0]["cases"]==plan["case_ids"]
        eid = post("/test-executions",**plan)["id"]
        assert "v2.3" in post(f"/test-executions/{eid}/report")["summary"]
        post("/defects",project_id=pid,title="blocker",severity="critical")
        url = f"/requirements/{rid}"
        assert client.put("/api"+url,json={"status":"released"}).status_code==409
        call(client,"PUT",url,json={"status":"released","override_reason":"已隔离相关功能"})
        events = call(client,"GET",root+"/audit")
        assert any(e["kind"]=="例外放行" for e in events)


def test_result_ingestion_and_aggregate_scope():
    with TestClient(app,headers={"X-TestPilot":"1"}) as client:
        def post(path, **values):
            return call(client,"POST",path,json=values)

        post("/session",username="admin",password=os.environ["TESTPILOT_ADMIN_PASSWORD"])
        pid = post("/projects",name="Results")["id"]
        other = post("/projects",name="Separate")["id"]
        scenario = post("/performance/scenarios",project_id=pid,name="Smoke",target_url="https://example.test",
                        concurrency=1,duration_seconds=10,ramp_up_seconds=1)["id"]
        summary = dict(scenario_id=scenario,p95_response_ms=250,tps=12,error_rate=0.02)
        bad = client.post("/api/performance/results",json=dict(project_id=other,**summary))
        assert bad.json()["code"] != 0
        post("/performance/results",project_id=pid,**summary)
        post("/api-automation/results",project_id=pid,passed=19,failed=1,duration_ms=140)
        data = {r["id"]:r for r in call(client,"GET","/portfolio")["items"]}
        assert (data[pid]["api_pass"],data[pid]["api_fail"],data[pid]["p95"])==(19,1,250)
        assert data[other]["api_pass"]==data[other]["perf_runs"]==0
        assert call(client,"GET","/account/audit")
