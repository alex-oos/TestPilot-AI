export type Module = {
  title: string;
  group: string;
  url: string;
  fields?: string;
  columns?: string;
  admin?: boolean;
  scoped?: boolean;
  readonly?: boolean;
  detail?: boolean;
  createOnly?: boolean;
  config?: string;
};
const modules: Record<string, Module> = {};
function add(
  path: string,
  title: string,
  group: string,
  options: Partial<Module> = {},
) {
  modules[path] = { title, group, url: path, ...options };
}
const p = "项目工作流",
  q = "质量中心",
  a = "接口与性能",
  s = "配置中心",
  t = "效率工具";
add("/dashboard", "数据看板", "工作台");
add("/portfolio", "项目组合", "工作台");
add("/inbox", "站内通知", "工作台", { scoped: true });
add("/capacity", "团队周排期", p, { scoped: true });
add("/release", "发布检查", q, { scoped: true });
add("/projects", "项目管理", p, {
  fields: "name status owner_id description",
  columns: "name status owner_name updated_at",
  detail: true,
});
add("/requirements", "需求管理", p, {
  fields: "title priority status version_id assignee_id description",
  columns: "title priority status updated_at",
  scoped: true,
  detail: true,
});
add("/hr-calendar", "人力排期", p, {
  url: "/hr/schedules",
  admin: true,
  scoped: true,
  createOnly: true,
  fields:
    "title employee_id schedule_date start_time end_time hours description",
  columns: "title employee_id schedule_date start_time end_time hours",
});
add("/hr/employees", "人力管理", p, {
  admin: true,
  fields: "name email phone department position role team_id status",
  columns: "name department position email role status",
});
add("/ai-testcase/generate", "用例生成", q, { scoped: true });
add("/ai-testcase/tasks", "生成任务", q, {
  url: "/tasks",
  columns: "task_name source_type submitter status updated_at",
  scoped: true,
  readonly: true,
  detail: true,
});
add("/test-cases", "用例管理", q, {
  fields:
    "title module priority case_type requirement_id precondition steps description",
  columns: "title module priority status updated_at",
  scoped: true,
  detail: true,
});
add("/test-cases/strategies", "测试执行", q, {
  url: "/test-executions",
  fields: "title executor_id case_ids",
  columns:
    "title status total_cases passed_cases failed_cases bug_count executor_name",
  scoped: true,
  detail: true,
});
add("/test-cases/reports", "测试报告", q, {
  url: "/test-reports",
  columns: "title total_cases passed_cases failed_cases created_at",
  scoped: true,
  readonly: true,
  detail: true,
});
add("/defects", "缺陷管理", q, {
  fields:
    "title severity priority status requirement_id assignee_id description steps_to_reproduce expected_result actual_result environment",
  columns: "title severity priority status updated_at",
  scoped: true,
  detail: true,
});
add("/api-automation/endpoints", "接口管理", a, {
  fields:
    "name method path tags description headers_json body_json response_json",
  columns: "name method path tags",
  admin: true,
  scoped: true,
});
add("/api-automation/executions", "接口执行", a, {
  fields: "environment_id",
  columns: "id status total passed failed duration_ms created_at",
  admin: true,
  scoped: true,
  createOnly: true,
});
add("/performance/scenarios", "性能场景", a, {
  fields:
    "name test_type target_url concurrency duration_seconds ramp_up_seconds description",
  columns: "name test_type target_url concurrency duration_seconds",
  admin: true,
  scoped: true,
  detail: true,
});
add("/performance/reports", "性能报告", a, {
  url: "/performance/executions",
  columns: "id scenario_id status summary_json created_at",
  scoped: true,
  admin: true,
  readonly: true,
});
add("/efficiency/database", "数据库工具", t, { admin: true });
add("/efficiency/server", "服务器工具", t, { admin: true });
function config(
  path: string,
  title: string,
  key: string,
  fields: string,
  columns: string,
  endpoint = path,
) {
  add("/config-center/" + path, title, s, {
    admin: true,
    url: "/config-center/" + endpoint,
    config: key,
    fields,
    columns,
  });
}
config(
  "ai",
  "模型配置",
  "ai_model_configs",
  "name model_type model_name api_base_url api_key max_tokens temperature top_p enabled",
  "name model_type model_name enabled",
  "ai-models",
);
config(
  "role-configs",
  "角色模型",
  "role_config_items",
  "name role_type mapped_model_name enabled",
  "name role_type mapped_model_name enabled",
);
config(
  "prompts",
  "提示词",
  "prompt_configs",
  "name role prompt_type content enabled",
  "name role prompt_type enabled",
);
config(
  "behavior",
  "生成行为",
  "generation_behavior_configs",
  "name output_mode enable_ai_review review_timeout_seconds enabled",
  "name output_mode enable_ai_review enabled",
);
config(
  "notifications",
  "通知渠道",
  "notifications",
  "name webhook secret custom_keyword enabled",
  "name id enabled",
);
add("/config-center/skills", "QA Skills", s, {
  url: "/ai/skills",
  admin: true,
  readonly: true,
  columns: "skill_id name description",
});
export { modules };
export function resolve(path: string) {
  const base = path.startsWith("/ai-testcase/task/")
    ? "/ai-testcase/tasks"
    : Object.keys(modules)
        .sort((a, b) => b.length - a.length)
        .find((k) => path === k || path.startsWith(k + "/"));
  if (!base) return;
  const id = path === base ? "" : path.split("/").at(-1)!;
  if (
    id &&
    ((id === "create" &&
      ![
        "/projects",
        "/defects",
        "/requirements",
        "/test-cases",
        "/test-cases/strategies",
        "/performance/scenarios",
      ].includes(base)) ||
      !modules[base].detail ||
      path.split("/").length !== base.split("/").length + 1 ||
      !/^([\w-]+)$/.test(id))
  )
    return;
  return { base, id, mod: modules[base] };
}
export const labels: Record<string, string> = {
  id: "编号",
  owner_id: "项目负责人",
  total: "总计",
  passed: "通过",
  failed: "失败",
  tps: "每秒事务数",
  error_rate: "错误率（0 到 1）",
  duration_ms: "耗时 ms",
  summary_json: "执行摘要",
  title: "标题",
  name: "名称",
  status: "状态",
  owner_name: "负责人",
  description: "描述",
  priority: "优先级",
  updated_at: "更新时间",
  created_at: "创建时间",
  employee_id: "员工",
  schedule_date: "日期",
  start_time: "开始时间",
  end_time: "结束时间",
  hours: "工时",
  email: "邮箱",
  phone: "电话",
  position: "职位",
  department: "部门",
  team_id: "团队",
  role: "角色",
  task_name: "任务名称",
  submitter: "提交人",
  source_type: "需求来源",
  module: "模块",
  case_type: "类型",
  requirement_id: "关联需求",
  precondition: "前置条件",
  steps: "步骤与预期",
  case_ids: "关联用例",
  total_cases: "用例数",
  passed_cases: "通过",
  failed_cases: "失败",
  bug_count: "缺陷数",
  executor_name: "执行人",
  executor_id: "执行人",
  severity: "严重程度",
  assignee_id: "负责人",
  steps_to_reproduce: "复现步骤",
  expected_result: "预期结果",
  actual_result: "实际结果",
  environment: "测试环境",
  method: "方法",
  path: "路径",
  tags: "标签",
  headers_json: "请求头 JSON",
  body_json: "请求体 JSON",
  response_json: "响应 JSON",
  environment_id: "执行环境",
  target_url: "目标地址",
  test_type: "测试类型",
  concurrency: "并发数",
  duration_seconds: "持续秒数",
  ramp_up_seconds: "升压秒数",
  scenario_id: "场景",
  avg_response_ms: "平均响应 ms",
  p95_response_ms: "P95 ms",
  model_type: "模型类型",
  api_base_url: "API 地址",
  api_key: "API 密钥",
  model_name: "模型名称",
  max_tokens: "最大 Token",
  temperature: "温度",
  top_p: "Top P",
  enabled: "启用",
  role_type: "角色类型",
  mapped_model_name: "绑定模型",
  prompt_type: "提示词类型",
  content: "内容",
  output_mode: "输出模式",
  enable_ai_review: "AI 评审",
  review_timeout_seconds: "评审超时（秒）",
  webhook: "Webhook",
  secret: "密钥",
  custom_keyword: "关键词",
  skill_id: "Skill ID",
  version_id: "版本",
  summary: "摘要",
  blocked_cases: "阻塞",
  skipped_cases: "跳过",
  pass_rate: "通过率",
  execution_id: "执行计划",
  test_case_id: "用例",
  execution_result_id: "执行记录",
  project_id: "项目",
  plan_type: "计划类型",
  started_at: "开始时间",
  completed_at: "结束时间",
  resolved_at: "解决时间",
  source: "来源",
  reporter_id: "提交人",
  defect_type: "缺陷类型",
  req_type: "需求类型",
  base_url: "基础地址",
  endpoint_id: "接口",
  script_type: "脚本类型",
};
export const words: Record<string, string> = {
  draft: "草稿",
  approved: "已立项",
  active: "进行中",
  archived: "已归档",
  suspended: "暂停",
  pending: "待执行",
  running: "执行中",
  completed: "已完成",
  failed: "失败",
  passed: "通过",
  blocked: "阻塞",
  skipped: "跳过",
  open: "待处理",
  resolved: "已解决",
  closed: "已关闭",
  reopened: "重新打开",
  in_progress: "处理中",
  high: "高",
  medium: "中",
  low: "低",
  critical: "严重",
  requirement_review: "需求评审",
  tech_review: "技术评审",
  case_review: "用例评审",
  testing: "测试执行",
  acceptance: "验收测试",
  released: "发布上线",
  regression: "线上回归",
  manual: "手动",
  local: "本地文件",
  feishu: "飞书",
  dingtalk: "钉钉",
  manager: "项目管理员",
  viewer: "只读",
  pending_review: "待评审",
  rejected: "已退回",
  developer: "开发",
  tester: "测试",
  product: "产品",
  analysis: "需求分析",
  generation: "用例生成",
  review: "评审",
  true: "是",
  false: "否",
  aborted: "已终止",
};
