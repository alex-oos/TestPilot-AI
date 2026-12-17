import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Alert,
  Button,
  Card,
  Collapse,
  Form,
  Input,
  Popconfirm,
  Select,
  Spin,
  Statistic,
  Progress,
  Tag,
} from "antd";
import { api, Row, rows, str } from "@/lib/api";
import { useProject } from "@/components/workspace";
import { words, labels } from "@/lib/modules";
import { useAction } from "./resource";
import dynamic from "next/dynamic";
import type { components } from "@/lib/schema";
const MapView = dynamic(() => import("./map"), { ssr: false });
type Review = components["schemas"]["ReviewCaseItem"];
function ReviewForm({ items, path }: { items: Review[]; path: string }) {
  const run = useAction(),
    [saving, setSaving] = useState(false),
    [form] = Form.useForm();
  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={{ cases: items }}
      onFinish={async (values) => {
        setSaving(true);
        await run(path + "/review-cases", "PUT", values);
        setSaving(false);
      }}
    >
      <Form.List name="cases">
        {(fields) => (
          <>
            {fields.map((f) => (
              <Card
                key={f.key}
                size="small"
                className="mb-3"
                title={"用例 " + (f.name + 1)}
              >
                <Form.Item name={[f.name, "id"]} hidden>
                  <Input />
                </Form.Item>
                <div className="grid gap-x-3 grid-cols-2 md:grid-cols-4">
                  {["module", "title", "priority", "adoption_status"].map(
                    (k) => (
                      <Form.Item
                        key={k}
                        name={[f.name, k]}
                        label={labels[k] || "采纳状态"}
                        rules={[{ required: k === "title" }]}
                      >
                        {k === "adoption_status" ? (
                          <Select
                            options={[
                              { value: "accepted", label: "采纳" },
                              { value: "rejected", label: "不采纳" },
                            ]}
                          />
                        ) : (
                          <Input />
                        )}
                      </Form.Item>
                    ),
                  )}
                </div>
                <div className="grid gap-x-3 grid-cols-1 md:grid-cols-3">
                  {["precondition", "steps", "expected_result"].map((k) => (
                    <Form.Item
                      key={k}
                      name={[f.name, k]}
                      label={k === "steps" ? "步骤" : labels[k]}
                    >
                      <Input.TextArea autoSize={{ minRows: 2, maxRows: 8 }} />
                    </Form.Item>
                  ))}
                </div>
              </Card>
            ))}
          </>
        )}
      </Form.List>
      <Popconfirm
        title="确认保存评审并将采纳项同步到用例库？"
        onConfirm={() => form.submit()}
      >
        <Button type="primary" loading={saving}>
          保存评审并入库
        </Button>
      </Popconfirm>
    </Form>
  );
}
export default function Task() {
  const params = useSearchParams();
  const { id, link, me } = useProject(),
    client = useQueryClient(),
    run = useAction(),
    { message } = App.useApp();
  const path = "/tasks/" + id;
  const task = useQuery({
    queryKey: [path],
    queryFn: () => api(path),
    refetchInterval: (q) =>
      terminal(str(q.state.data?.status)) ? false : 8000,
  });
  const status = str(task.data?.status),
    done = terminal(status);
  useEffect(() => {
    if (done) return;
    const feed = new EventSource("/api" + path + "/events");
    feed.onmessage = (e) => {
      try {
        const item = JSON.parse(e.data);
        if (item.status) client.setQueryData([path], item);
      } catch {
        void client.invalidateQueries({ queryKey: [path] });
      }
    };
    feed.onerror = () => {
      void client.invalidateQueries({ queryKey: [path] });
    };
    return () => feed.close();
  }, [done, client, path]);
  if (task.error) return <Alert type="error" title={task.error.message} />;
  if (!task.data) return <Spin />;
  const t = task.data,
    phases =
      (t.phases as Record<
        string,
        { data?: Row; status?: string; label?: string }
      >) || {};
  const review = phases.review?.data?.review as Row;
  const quality = phases.generation?.data?.quality_audit as Row | undefined;
  const generated = rows(phases.generation?.data?.cases);
  const reviewed = rows(review?.reviewed_cases);
  const items = (reviewed.length ? reviewed : generated).map((r, i) => ({
    ...r,
    id: r.id ?? i + 1,
    title: str(r.title),
    module: str(r.module),
    priority: str(r.priority || "中"),
    precondition: str(r.precondition),
    expected_result: str(r.expected_result),
    steps: Array.isArray(r.steps)
      ? r.steps
          .map((s) => (typeof s === "string" ? s : str(s.action)))
          .join("\n")
      : str(r.steps),
    adoption_status: str(r.adoption_status || "accepted"),
  }));
  async function download(type: string) {
    try {
      const file = await api<Blob>("/tasks/exports/" + type, "POST", {
        cases: generated,
        title: t.task_name || "测试用例",
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = "测试用例." + (type === "excel" ? "xlsx" : "xmind");
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {
      message.error((e as Error).message);
    }
  }
  return (
    <>
      <div className="bar">
        <Button
          href={
            params.has("back")
              ? "/ai-testcase/tasks?" +
                new URLSearchParams(params.get("back")!).toString()
              : link("/ai-testcase/tasks")
          }
        >
          返回任务
        </Button>
        <Tag>{str(t.status_text) || words[status] || status}</Tag>
        {!["viewer", "product"].includes(me.role!) &&
          status.includes("failed") && (
            <Button onClick={() => run(path + "/retries")}>重试</Button>
          )}
        {generated.length > 0 && (
          <>
            <Button onClick={() => download("excel")}>导出 Excel</Button>
            <Button onClick={() => download("xmind")}>导出 XMind</Button>
          </>
        )}
      </div>
      {!!t.error && (
        <Alert
          type="error"
          title={str(t.error)}
          action={
            !["viewer", "product"].includes(me.role!) ? (
              <Button href={link("/test-cases/create")}>手动编写用例</Button>
            ) : undefined
          }
        />
      )}
      {quality && (
        <>
          <div className="metrics">
            {[
              ["综合评分", quality.overall_score],
              ["用例平均分", quality.average_case_score],
              ["生成总数", quality.total],
              ["待改进", rows(quality.low_quality_ids).length],
            ].map(([label, n]) => (
              <Card key={str(label)}>
                <Statistic title={str(label)} value={str(n) || "—"} />
              </Card>
            ))}
          </div>
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-3 mb-4">
            {Object.entries(quality.sub_scores || {}).map(([label, n]) => (
              <div key={label}>
                {label}
                <Progress percent={Number(n)} />
              </div>
            ))}
          </div>
        </>
      )}
      <Card title={str(t.task_name || t.file_name || id)}>
        <Collapse
          items={Object.entries(phases).map(([k, v]) => ({
            key: k,
            label:
              (v.label || words[k] || k) +
              " · " +
              (words[str(v.status)] || v.status),
            children: (
              <pre>
                {typeof v.data === "string"
                  ? v.data
                  : JSON.stringify(
                      v.data,
                      (key, value) => (key === "file_path" ? undefined : value),
                      2,
                    )}
              </pre>
            ),
          }))}
        />
      </Card>
      {items.length > 0 && (
        <>
          <Collapse
            className="my-4"
            items={[
              {
                key: "map",
                label: "用例思维导图",
                children: <MapView cases={items} />,
              },
            ]}
          />
          {!["viewer", "product"].includes(me.role!) && (
            <ReviewForm key={str(t.updated_at)} path={path} items={items} />
          )}
        </>
      )}
    </>
  );
}
function terminal(status: string) {
  return (
    [
      "completed",
      "quality_blocked",
      "manual_reviewing",
      "waiting_decision",
    ].includes(status) || status.includes("failed")
  );
}
