import {
  App,
  Button,
  Drawer,
  Form,
  Input,
  InputNumber,
  Select,
  Switch,
} from "antd";
import { MinusCircleOutlined, PlusOutlined } from "@ant-design/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useProject } from "./workspace";
import { api, Row, rows, str, useChoices, query } from "@/lib/api";
import { labels, Module, words } from "@/lib/modules";
import { Step } from "./step";
import { DndContext } from "@dnd-kit/core";
import dynamic from "next/dynamic";
const Rich = dynamic(() => import("./editor"), { ssr: false });
const enums: Record<string, string> = {
  priority: "high medium low",
  severity: "critical high medium low",
  role_type: "analysis generation review",
  method: "GET POST PUT PATCH DELETE",
  test_type: "load stress spike soak",
  output_mode: "stream batch",
};
const states: Record<string, string> = {
  "/projects": "draft approved active archived suspended",
  "/requirements":
    "requirement_review tech_review case_review testing acceptance released regression",
  "/defects": "open in_progress resolved closed reopened",
  "/hr/employees": "active inactive",
};
const defaults: Row = {
  priority: "medium",
  severity: "medium",
  enabled: true,
  enable_ai_review: true,
  role_type: "generation",
  method: "GET",
  test_type: "load",
  output_mode: "stream",
  case_type: "functional",
  model_type: "openai",
  role: "developer",
  max_tokens: 4096,
  top_p: 0.9,
  temperature: 0.7,
  review_timeout_seconds: 1500,
};
function Picker({
  field,
  value,
  onChange,
}: {
  field: string;
  value?: number | number[];
  onChange?: (v: number | number[]) => void;
}) {
  const { pid } = useProject();
  const endpoints: Record<string, string> = {
    version_id: "/projects/" + pid + "/versions",
    assignee_id: "/projects/" + pid + "/members",
    executor_id: "/projects/" + pid + "/members",
    owner_id: "/hr/employees",
    employee_id: "/hr/employees",
    team_id: "/hr/teams",
    case_ids: "/test-cases",
    requirement_id: "/requirements",
    environment_id: "/api-automation/environments",
    scenario_id: "/performance/scenarios",
    endpoint_id: "/api-automation/endpoints",
  };
  const data = useChoices(
    query(endpoints[field], {
      project_id: pid,
      status: field === "case_ids" ? "active" : undefined,
    }),
  );
  return (
    <Select
      style={{ minWidth: 180 }}
      value={value}
      onChange={onChange}
      allowClear
      loading={data.isLoading}
      mode={field === "case_ids" ? "multiple" : undefined}
      showSearch={{ optionFilterProp: "label" }}
      options={rows(data.data).map((r) => ({
        value: Number(
          ["executor_id", "assignee_id"].includes(field) ? r.user_id : r.id,
        ),
        label: str(r.name ?? r.title ?? (r.employee as Row)?.name ?? r.user_id),
      }))}
    />
  );
}
export function Fields({ fields, url }: { fields: string; url: string }) {
  return (
    <>
      {fields.split(" ").map((k) => {
        if (k === "steps")
          return (
            <Form.List key={k} name="steps">
              {(items, { add, remove, move }) => (
                <DndContext
                  onDragEnd={({ active, over }) => {
                    if (over && active.id !== over.id)
                      move(Number(active.id), Number(over.id));
                  }}
                >
                  <div className="mb-4">
                    {items.map((item) => (
                      <Step key={item.key} index={item.name}>
                        <Form.Item
                          name={[item.name, "action"]}
                          rules={[{ required: true }]}
                        >
                          <Input placeholder="操作步骤" />
                        </Form.Item>
                        <Form.Item name={[item.name, "test_data"]}>
                          <Input placeholder="测试数据" />
                        </Form.Item>
                        <Form.Item name={[item.name, "expected_result"]}>
                          <Input placeholder="预期结果" />
                        </Form.Item>
                        <Button
                          icon={<MinusCircleOutlined />}
                          onClick={() => remove(item.name)}
                        />
                      </Step>
                    ))}
                    <Button icon={<PlusOutlined />} onClick={() => add()}>
                      添加步骤
                    </Button>
                  </div>
                </DndContext>
              )}
            </Form.List>
          );
        const choices = k === "status" ? states[url] : enums[k];
        const toggle = ["enabled", "enable_ai_review"].includes(k);
        const required = [
          "title",
          "name",
          "model_name",
          "api_base_url",
          "api_key",
          "content",
          "path",
          "schedule_date",
          "employee_id",
          "scenario_id",
          "p95_response_ms",
          "tps",
          "error_rate",
          "passed",
          "failed",
          "duration_ms",
          "mapped_model_name",
          "role_type",
          "base_url",
        ].includes(k);
        return (
          <Form.Item
            key={k}
            name={k}
            label={labels[k] || k}
            valuePropName={toggle ? "checked" : "value"}
            rules={[{ required, message: "请填写" + labels[k] }]}
          >
            {toggle ? (
              <Switch />
            ) : choices ? (
              <Select
                options={choices
                  .split(" ")
                  .map((value) => ({ value, label: words[value] || value }))}
              />
            ) : k.endsWith("_id") || k === "case_ids" ? (
              <Picker field={k} />
            ) : [
                "p95_response_ms",
                "tps",
                "error_rate",
                "passed",
                "failed",
                "duration_ms",
                "max_tokens",
                "temperature",
                "top_p",
                "review_timeout_seconds",
                "concurrency",
                "duration_seconds",
                "ramp_up_seconds",
              ].includes(k) ? (
              <InputNumber
                min={0}
                max={k === "error_rate" ? 1 : undefined}
                precision={
                  ["passed", "failed", "duration_ms"].includes(k)
                    ? 0
                    : undefined
                }
                style={{ width: "100%" }}
              />
            ) : ["api_key", "secret", "webhook"].includes(k) ? (
              <Input.Password autoComplete="new-password" />
            ) : k === "description" && url === "/defects" ? (
              <Rich />
            ) : k.endsWith("_json") ||
              [
                "description",
                "precondition",
                "content",
                "steps_to_reproduce",
                "expected_result",
                "actual_result",
              ].includes(k) ? (
              <Input.TextArea autoSize={{ minRows: 3, maxRows: 14 }} />
            ) : (
              <Input
                type={
                  k === "schedule_date"
                    ? "date"
                    : k.endsWith("_time")
                      ? "time"
                      : "text"
                }
              />
            )}
          </Form.Item>
        );
      })}
    </>
  );
}
export function Edit({
  mod,
  row = {},
  close,
  initial = {},
}: {
  mod: Module;
  row?: Row;
  close: (result?: Row) => void;
  initial?: Row;
}) {
  const { pid } = useProject(),
    { message } = App.useApp(),
    client = useQueryClient();
  const editing = !!row.id;
  const action = useMutation({
    mutationFn: (v: Row) => {
      const body = { ...initial, ...v };
      if (mod.scoped) body.project_id = pid;
      if (body.steps)
        body.steps = rows(body.steps).map((r, i) => ({ ...r, order: i + 1 }));
      const id = encodeURIComponent(str(row.id));
      let path = mod.url + (editing ? "/" + id : "");
      if (mod.config) {
        path =
          mod.url +
          (editing ? "/edit" : "/create") +
          (mod.config === "notifications" ? "/" + id : "");
        if (mod.config !== "notifications")
          body.id = row.id ?? "cfg-" + Date.now();
      }
      return api(path, editing ? "PUT" : "POST", body);
    },
    onSuccess: async (result) => {
      message.success("保存成功");
      await client.invalidateQueries();
      close(result);
    },
    onError: (e) => message.error(e.message),
  });
  return (
    <Drawer
      open
      size={570}
      title={(editing ? "编辑" : "新建") + " · " + mod.title}
      onClose={() => close()}
    >
      <Form
        layout="vertical"
        initialValues={{
          ...defaults,
          ...(mod.config === "prompt_configs" ? { role: "analysis" } : {}),
          status:
            mod.url === "/projects" ? "active" : states[mod.url]?.split(" ")[0],
          ...initial,
          ...row,
        }}
        onFinish={(v) => action.mutate(v)}
      >
        <Fields
          fields={
            editing && mod.url === "/test-executions"
              ? "title executor_id"
              : mod.fields!
          }
          url={mod.url}
        />
        <Button type="primary" htmlType="submit" loading={action.isPending}>
          保存
        </Button>
      </Form>
    </Drawer>
  );
}
