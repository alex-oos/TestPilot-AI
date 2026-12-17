import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Upload,
} from "antd";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Row, rows, str, useData } from "@/lib/api";
import { labels, words } from "@/lib/modules";
import { useProject } from "@/components/workspace";
import { useAction } from "./resource";

export const roles = [
  "manager",
  "tester",
  "developer",
  "product",
  "viewer",
].map((value) => ({ label: words[value], value }));
function describe(detail: Row) {
  return Object.entries(detail)
    .map(
      ([k, v]) =>
        (k === "text" ? "" : (labels[k] || k) + " ") +
        (Array.isArray(v)
          ? v.map((x) => words[str(x)] || str(x) || "空").join(" → ")
          : str(v)),
    )
    .join(" · ");
}
export function Activity({ audit = false }: { audit?: boolean }) {
  const { id, me, base } = useProject(),
    run = useAction();
  const platform = base === "/hr/employees";
  const path = platform
    ? "/account/audit"
    : audit
      ? "/projects/" + id + "/audit"
      : "/requirements/" + id + "/activity";
  const { data, error } = useData(path);
  const [form] = Form.useForm();
  if (error) return <Alert type="error" title={error.message} />;
  const editable = me.role !== "viewer";
  const manager = me.role === "manager";
  return (
    <Card
      className="mt-4"
      title={
        platform
          ? "账号与人力审计 · 最近 500 条"
          : audit
            ? "项目审计"
            : "需求协作与评审"
      }
      loading={!data}
    >
      {!audit && (
        <>
          <div className="whitespace-pre-wrap mb-4">
            <b>验收标准　</b>
            {str(data?.criteria) || "尚未填写"}
          </div>
          {editable && (
            <>
              <Form
                form={form}
                initialValues={{ kind: "评论" }}
                layout="vertical"
                onFinish={async (v) => {
                  if (await run(path, "POST", v)) form.resetFields();
                }}
              >
                <Form.Item
                  name="text"
                  rules={[{ required: true, whitespace: true }]}
                >
                  <Input.TextArea
                    maxLength={8000}
                    placeholder="填写评论、验收标准、评审意见或退回原因"
                    rows={3}
                  />
                </Form.Item>
                <div className="bar">
                  <Form.Item name="kind" noStyle>
                    <Select
                      style={{ width: 145 }}
                      options={(me.role === "developer"
                        ? ["评论"]
                        : ["评论", "验收标准", "评审通过", "退回"]
                      ).map((value) => ({ value, label: value }))}
                    />
                  </Form.Item>
                  <Button type="primary" htmlType="submit">
                    提交意见
                  </Button>
                  <Upload
                    showUploadList={false}
                    beforeUpload={(file) => {
                      const payload = new FormData();
                      payload.set("file", file);
                      void run(
                        "/requirements/" + id + "/files",
                        "POST",
                        payload,
                      );
                      return false;
                    }}
                  >
                    <Button>上传附件（≤ 5 MB）</Button>
                  </Upload>
                </div>
              </Form>
            </>
          )}
          {rows(data?.risks).length > 0 && (
            <Alert
              type="warning"
              title="项目存在未关闭的高危缺陷，发布受限"
              description={
                manager ? (
                  <Form
                    className="mt-2"
                    layout="inline"
                    onFinish={(v) =>
                      run("/requirements/" + id, "PUT", {
                        ...v,
                        status: "released",
                      })
                    }
                  >
                    <Form.Item
                      name="override_reason"
                      rules={[{ required: true, whitespace: true }]}
                    >
                      <Input placeholder="记录例外放行原因" />
                    </Form.Item>
                    <Button danger htmlType="submit">
                      例外发布
                    </Button>
                  </Form>
                ) : undefined
              }
            />
          )}
        </>
      )}
      <Table<Row>
        size="small"
        rowKey="id"
        pagination={{ pageSize: 6, hideOnSinglePage: true }}
        dataSource={rows(data)}
        scroll={{ x: 650 }}
        columns={[
          { title: "时间", dataIndex: "created_at", width: 165 },
          { title: "操作人", dataIndex: "actor", width: 100 },
          { title: "操作", dataIndex: "kind", width: 105 },
          {
            title: "内容",
            render: (_, r) =>
              r.kind === "附件" && !audit ? (
                <a href={"/api/requirements/" + id + "/files/" + r.id}>
                  {str((r.detail as Row).name)}
                </a>
              ) : (
                <span className="whitespace-pre-wrap">
                  {audit ? str(r.subject) + " " : ""}
                  {describe(r.detail as Row)}
                </span>
              ),
          },
        ]}
      />
    </Card>
  );
}

export function QualityActions({ row }: { row: Row }) {
  const { id, base, link, pid, me } = useProject(),
    run = useAction(),
    router = useRouter();
  const follow = useData(
    "/test-executions/" + id + "/follow-up",
    base === "/test-cases/strategies",
  );
  if (base === "/defects")
    return me.role === "viewer" ? null : (
      <Button
        className="mt-4"
        onClick={() => run("/defects/" + id, "PUT", { status: "reopened" })}
        disabled={!["closed", "resolved"].includes(str(row.status))}
      >
        重新打开缺陷
      </Button>
    );
  if (base === "/test-cases")
    return (
      <Space className="my-4">
        <Tag>{words[str(row.status)]}</Tag>
        {["manager", "tester"].includes(me.role!) && (
          <>
            <Button
              onClick={() => run("/test-cases/" + id + "/review?approved=true")}
            >
              评审通过
            </Button>
            <Button
              onClick={() =>
                run("/test-cases/" + id + "/review?approved=false")
              }
            >
              退回用例
            </Button>
          </>
        )}
      </Space>
    );
  if (follow.error) return <Alert type="error" title={follow.error.message} />;
  const results = rows(follow.data);
  if (!results.length) return null;
  return (
    <Card
      size="small"
      title="失败与阻塞跟进"
      className="mt-4"
      extra={
        <Button
          disabled={["product", "viewer"].includes(me.role!)}
          onClick={async () => {
            const plan = await run("/test-executions", "POST", {
              project_id: pid,
              title: row.title + " · 复测",
              case_ids: [...new Set(results.map((r) => r.test_case_id))],
            });
            if (plan?.id)
              router.push(link("/test-cases/strategies/" + plan.id));
          }}
        >
          创建复测计划
        </Button>
      }
    >
      {results.map((r) => (
        <div key={str(r.id) + "-" + str(r.defect_id)}>
          <Space>
            <Link href={link("/test-cases/" + r.test_case_id)}>
              用例 #{str(r.test_case_id)}
            </Link>
            {r.defect_id != null ? (
              <Link href={link("/defects/" + r.defect_id)}>{str(r.title)}</Link>
            ) : (
              "尚未提交缺陷"
            )}
            {r.latest != null ? (
              <Link href={link("/test-cases/strategies/" + r.latest)}>
                最近计划 #{str(r.latest)}
              </Link>
            ) : (
              "暂无后续计划"
            )}
          </Space>
        </div>
      ))}
    </Card>
  );
}
