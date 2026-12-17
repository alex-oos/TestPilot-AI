import { test, expect } from "@playwright/test";
import { modules } from "../src/lib/modules";
test("登录、项目、菜单和会话退出", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400 && r.url().includes("/api/"))
      errors.push(r.status() + " " + r.url());
  });
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/login/);
  await page.locator("input[autocomplete=username]").fill("admin");
  await page
    .locator("input[type=password]")
    .fill(process.env.TESTPILOT_ADMIN_PASSWORD!);
  await page.locator("button[type=submit]").click();
  await expect(page.locator("h1")).toHaveText("数据看板");
  expect(
    (await context.cookies()).find((c) => c.name === "tp_session")?.httpOnly,
  ).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem("token"))).toBeNull();
  await page.goto("/projects/create");
  const name = "联调项目" + Date.now();
  await page.locator(".ant-drawer input#name").fill(name);
  await page.locator(".ant-drawer button[type=submit]").click();
  await expect(page.getByText(name).first()).toBeVisible();
  for (const [route, m] of Object.entries(modules)) {
    await page.goto(route);
    await expect(page.locator("h1")).toHaveText(m.title);
    await page.waitForLoadState("networkidle");
    expect(
      await page.locator(".ant-alert-error").allTextContents(),
      route,
    ).toEqual([]);
  }
  await page.getByText("退出", { exact: true }).click();
  await expect(page).toHaveURL(/login/);
  expect(errors).toEqual([]);
});

test("需求、用例、执行、缺陷、报告", async ({ page }) => {
  const api = page.request;
  const headers = { "X-TestPilot": "1" };
  const login = await api.post("/api/session", {
    headers,
    data: { username: "admin", password: process.env.TESTPILOT_ADMIN_PASSWORD },
  });
  expect(login.ok()).toBeTruthy();
  async function post(path: string, data: object) {
    const r = await api.post("/api" + path, { headers, data });
    expect(r.ok()).toBeTruthy();
    const response = await r.json();
    expect(response.code, response.msg).toBe(0);
    return response.data.id;
  }
  const pid = await post("/projects", {
    name: "回归验证" + Date.now(),
    status: "active",
  });
  const project = "?project=" + pid;
  async function save(title: string, route: string) {
    await page.goto(route + "/create" + project);
    const drawer = page.locator(".ant-drawer");
    await drawer.locator("input#title").fill(title);
    if (route === "/test-cases") {
      await drawer.getByText("添加步骤").click();
      await drawer.getByPlaceholder("操作步骤").fill("点击登录");
      await drawer.getByPlaceholder("预期结果").fill("进入首页");
    }
    await drawer.locator("button[type=submit]").click();
    await expect(page.locator("main")).toContainText(title);
  }
  await save("登录需求", "/requirements");
  await page.locator("main").getByText("生成测试用例").click();
  await expect(page.locator("#manual_title")).toHaveValue("登录需求");
  await save("登录用例", "/test-cases");
  const cid = Number(new URL(page.url()).pathname.split("/").at(-1));
  const execution = await post("/test-executions", {
    project_id: pid,
    title: "登录回归",
    case_ids: [cid],
  });
  await page.goto("/test-cases/strategies/" + execution + project);
  await page.locator("main").getByText("开始执行").click();
  await expect(page.locator(".ant-descriptions")).toContainText("执行中");
  await page.locator(".ant-table-row .ant-select").click();
  await page
    .locator(".ant-select-item-option")
    .filter({ hasText: "失败" })
    .click();
  await expect(page.locator(".ant-descriptions")).toContainText("已完成");
  await page.getByRole("button", { name: "提交缺陷", exact: true }).click();
  await page.locator(".ant-drawer #title").fill("登录超时");
  await page.locator(".ant-drawer button[type=submit]").click();
  await expect(page.locator(".ant-drawer")).not.toBeVisible();
  await expect(page.getByRole("row", { name: /缺陷数 1 阻塞/ })).toContainText(
    "1",
  );
  await page.getByText("生成报告").click();
  await expect(page.locator(".ant-descriptions")).toContainText("失败 1");
  await page.goto("/defects" + project);
  await expect(page.locator(".ant-table")).toContainText("登录超时");
});

test("模拟模型输出，验证评审、思维导图和导出", async ({ page }) => {
  const headers = { "X-TestPilot": "1" };
  await page.request.post("/api/session", {
    headers,
    data: { username: "admin", password: process.env.TESTPILOT_ADMIN_PASSWORD },
  });
  const login = await page.request.get("/api/projects");
  const project_id =
    (await login.json()).data.items[0]?.id ??
    (
      await (
        await page.request.post("/api/projects", {
          headers,
          data: { name: "AI 回归" },
        })
      ).json()
    ).data.id;
  const task = {
    id: "mock-task",
    task_name: "注册评审",
    project_id,
    status: "manual_reviewing",
    phases: {
      generation: {
        status: "completed",
        data: {
          quality_audit: { total: 1, overall_score: 90 },
          cases: [
            {
              id: 123,
              module: "登录",
              title: "密码错误",
              steps: "提交错误密码",
              expected_result: "显示提示",
            },
          ],
        },
      },
    },
  };
  await page.route("**/api/tasks/mock-task", (route) =>
    route.fulfill({ json: { code: 0, data: task } }),
  );
  let saved: unknown;
  await page.route("**/api/tasks/mock-task/review-cases", (route) => {
    saved = route.request().postDataJSON();
    return route.fulfill({ json: { code: 0, data: { adopted_count: 1 } } });
  });
  await page.goto("/ai-testcase/task/mock-task");
  await expect(page.getByText("注册评审")).toBeVisible();
  await page.getByText("用例思维导图").click();
  await expect(
    page.locator("svg text").filter({ hasText: "密码错误" }).first(),
  ).toBeAttached();
  const file = page.waitForEvent("download");
  await page.getByText("导出 Excel").click();
  expect((await file).suggestedFilename()).toContain("xlsx");
  await page.getByText("保存评审并入库").click();
  await page.locator(".ant-popconfirm .ant-btn-primary").click();
  await expect
    .poll(() => saved)
    .toMatchObject({
      cases: [{ id: 123, title: "密码错误", adoption_status: "accepted" }],
    });
});

test("工作台风险、项目和需求质量追踪", async ({ page }) => {
  const headers = { "X-TestPilot": "1" };
  async function post(path: string, data: object) {
    const r = await page.request.post("/api" + path, { headers, data });
    const body = await r.json();
    expect(body.code, body.msg).toBe(0);
    return body.data;
  }
  const me = await post("/session", {
    username: "admin",
    password: process.env.TESTPILOT_ADMIN_PASSWORD,
  });
  const { id: project_id } = await post("/projects", {
    name: "质量追踪" + Date.now(),
  });
  const { id: requirement_id } = await post("/requirements", {
    project_id,
    title: "导出数据",
    assignee_id: me.user_id,
  });
  const { id: test_case_id } = await post("/test-cases", {
    project_id,
    requirement_id,
    title: "导出空表",
  });
  await post("/test-executions", {
    project_id,
    title: "导出回归",
    case_ids: [test_case_id],
  });
  await post("/defects", {
    project_id,
    test_case_id,
    severity: "critical",
    title: "导出崩溃",
  });
  await page.goto("/dashboard?project=" + project_id);
  await expect(page.getByRole("link", { name: /导出崩溃/ })).toBeVisible();
  await page.getByText("项目详情", { exact: true }).click();
  await expect(page.getByText("项目风险", { exact: true })).toBeVisible();
  await page.getByText("项目工作台", { exact: true }).click();
  await page
    .locator(".ant-card")
    .filter({ hasText: "我的待办" })
    .getByText("导出数据")
    .click();
  await expect(page.getByText("导出空表")).toBeVisible();
  await page.getByRole("tab", { name: /执行计划/ }).click();
  await expect(page.getByText("导出回归")).toBeVisible();
  await page.getByRole("tab", { name: /关联缺陷/ }).click();
  await page.getByText("导出崩溃").click();
  await expect(page).toHaveURL(
    new RegExp("/defects/[0-9]+\\?project=" + project_id + "$"),
  );
});

test("需求筛选、评审与版本回归", async ({ page }) => {
  const headers = { "X-TestPilot": "1" };
  async function post(path: string, data: object) {
    const response = await page.request.post("/api" + path, { headers, data });
    const result = await response.json();
    expect(result.code, result.msg).toBe(0);
    return result.data.id;
  }
  await post("/session", {
    username: "admin",
    password: process.env.TESTPILOT_ADMIN_PASSWORD,
  });
  const project_id = await post("/projects", { name: "协作" + Date.now() });
  const version_id = await post("/projects/" + project_id + "/versions", {
    name: "本期交付",
  });
  const requirement_id = await post("/requirements", {
    project_id,
    version_id,
    title: "对账流程",
  });
  await post("/test-cases", { project_id, requirement_id, title: "对账验证" });
  await page.goto("/requirements?project=" + project_id);
  const filter = page.getByPlaceholder("搜索全部记录");
  await filter.fill("对账");
  await filter.press("Enter");
  await expect(page).toHaveURL(/q=/);
  await page.getByRole("link", { name: "对账流程" }).click();
  await page
    .getByPlaceholder("填写评论、验收标准、评审意见或退回原因")
    .fill("金额精确到分");
  await page.getByText("提交意见", { exact: true }).click();
  await expect(page.getByRole("cell", { name: "金额精确到分" })).toBeVisible();
  await page.getByText("返回列表").click();
  await expect(page.getByPlaceholder("搜索全部记录")).toHaveValue("对账");
  await page.goto("/release?project=" + project_id);
  await page.getByText("创建回归计划").click();
  await expect(page.locator(".ant-descriptions")).toContainText("本期交付");
});

test("首次改密、只读成员和附件下载", async ({ page }) => {
  const headers = { "X-TestPilot": "1" };
  async function post(path: string, data: object) {
    const result = await (
      await page.request.post("/api" + path, { headers, data })
    ).json();
    expect(result.code, result.msg).toBe(0);
    return result.data;
  }
  await post("/session", {
    username: "admin",
    password: process.env.TESTPILOT_ADMIN_PASSWORD,
  });
  const name = "只读验证" + Date.now();
  const { id: project_id } = await post("/projects", { name });
  const { id: employee_id } = await post("/hr/employees", {
    name,
    email: "trial" + Date.now() + "@example.test",
  });
  const account = await post("/hr/sync/enable-login/" + employee_id, {});
  await post("/projects/" + project_id + "/members", {
    employee_id,
    user_id: account.user_id,
    role: "viewer",
  });
  const { id } = await post("/requirements", { project_id, title: "附件验证" });
  const file = await page.request.post("/api/requirements/" + id + "/files", {
    headers,
    multipart: {
      file: {
        name: "spec.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("pilot-restore-check"),
      },
    },
  });
  expect((await file.json()).code).toBe(0);
  await post("/session", {
    username: account.username,
    password: account.default_password,
  });
  await page.goto("/dashboard");
  const password = "BrowserPilot!" + Date.now();
  await page.locator("#current").fill(account.default_password);
  await page.locator("#password").fill(password);
  await page.locator("#confirm").fill(password);
  await page.getByText("保存并重新登录").click();
  await expect(page).toHaveURL(/login/);
  await post("/session", { username: account.username, password });
  await page.goto("/requirements/" + id + "?project=" + project_id);
  await expect(page.getByText("提交意见")).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByText("spec.txt").click();
  expect((await download).suggestedFilename()).toBe("spec.txt");
});
