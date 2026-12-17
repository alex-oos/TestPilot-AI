import { Activity, QualityActions, roles } from "./activity";
import { ProjectOverview, RequirementQuality } from "./overview";
import { useState } from "react";
import {
  Button,
  Descriptions,
  Form,
  Input,
  Select,
  Space,
  Table,
  Popconfirm,
  Alert,
} from "antd";
import { useRouter } from "next/navigation";
import { Edit, Fields } from "@/components/form";
import { useProject } from "@/components/workspace";
import { rows, Row, str, useData } from "@/lib/api";
import { modules, labels, words } from "@/lib/modules";
import { Value, useAction } from "./resource";
export function Detail({ row }: { row: Row }) {
  const { base, id, mod, me } = useProject();
  const readOnly = me.role === "viewer";
  const execute = !readOnly && me.role !== "product";
  const path = mod.url + "/" + id;
  const run = useAction(),
    router = useRouter();
  const [bug, setBug] = useState<Row>();
  const [script, setScript] = useState(false);
  const project = Number(row.project_id ?? row.id);
  const [form] = Form.useForm();
  const suffix: Record<string, string> = {
    "/projects": "members",
    "/requirements": "node-members",
    "/defects": "comments",
    "/performance/scenarios": "scripts",
  };
  const related = useData(path + "/" + suffix[base], !!suffix[base]);
  const versions = useData(path + "/versions", base === "/projects");
  const history = useData(path + "/history", base === "/defects");
  const staff = useData(
    path + "/candidates",
    me.role === "manager" && base === "/projects",
  );
  const team = useData(
    "/projects/" + project + "/members",
    base === "/requirements",
  );
  const people = rows(staff.data)
    .filter((e) => e.user_id)
    .map((e) => ({ label: str(e.name), value: Number(e.id) }));
  const members = rows(team.data).filter((r) => r.employee_id);
  return (
    <>
      <Descriptions
        bordered
        size="small"
        column={{ xs: 1, sm: 1, md: 2 }}
        items={Object.entries(row)
          .filter(
            ([k, v]) =>
              labels[k] &&
              v != null &&
              typeof v !== "object" &&
              !(k === "executor_id" && row.executor_name),
          )
          .map(([k, v]) => ({
            key: k,
            label: labels[k],
            children:
              k === "description" ? (
                <div className="whitespace-pre-wrap">
                  {str(v).replace(/<[^>]*>/g, " ")}
                  {Array.from(
                    str(v).matchAll(
                      /<img[^>]*src="(\/uploads\/editor\/(?:\d+\/)?[a-zA-Z0-9_.-]+)"/g,
                    ),
                  ).map((m) => (
                    <a key={m[1]} href={m[1]} target="_blank" rel="noreferrer">
                      {" "}
                      查看截图{" "}
                    </a>
                  ))}
                </div>
              ) : (
                <Value field={k} value={v} />
              ),
          }))}
      />
      {["/test-cases", "/defects", "/test-cases/strategies"].includes(base) && (
        <QualityActions row={row} />
      )}
      {base === "/requirements" && <Activity />}
      {related.error && <Alert type="error" title={related.error.message} />}
      {base === "/projects" && (
        <>
          <div className="bar mt-4">
            <Button
              type="primary"
              disabled={readOnly || me.role === "developer"}
              href={"/requirements/create?project=" + project}
            >
              新建需求
            </Button>
            <Button href={"/dashboard?project=" + project}>项目工作台</Button>
          </div>
          <ProjectOverview />
          <h3>版本</h3>
          {rows(versions.data).map((r) => (
            <p key={str(r.id)}>
              {str(r.name)} · {str(r.status)}
            </p>
          ))}
          {me.role === "manager" && (
            <Form
              layout="inline"
              onFinish={(v) => run(path + "/versions", "POST", v)}
            >
              <Form.Item name="name" rules={[{ required: true }]}>
                <Input placeholder="版本名称" />
              </Form.Item>
              <Button htmlType="submit">添加版本</Button>
            </Form>
          )}
          <h3>项目成员</h3>
          {rows(related.data).map((r) => (
            <p key={str(r.id)}>
              {str((r.employee as Row)?.name ?? r.user_id)} ·{" "}
              {me.role === "manager" ? (
                <Select
                  style={{ width: 150 }}
                  options={roles}
                  value={str(r.role)}
                  onChange={(role) =>
                    run(path + "/members/" + r.id, "PUT", { role })
                  }
                />
              ) : (
                (words[str(r.role)] ?? str(r.role))
              )}{" "}
              {me.role === "manager" && (
                <Popconfirm
                  title="移除该成员？"
                  onConfirm={() => run(path + "/members/" + r.id, "DELETE")}
                >
                  <Button size="small" danger>
                    移除
                  </Button>
                </Popconfirm>
              )}
            </p>
          ))}
          {me.role === "manager" && (
            <Form
              layout="inline"
              onFinish={(v) => {
                const e = rows(staff.data).find((e) => e.id === v.employee_id);
                return run(path + "/members", "POST", {
                  ...v,
                  user_id: e?.user_id,
                  role: v.role,
                });
              }}
            >
              <Form.Item name="employee_id" rules={[{ required: true }]}>
                <Select
                  placeholder="选择已开通账号的员工"
                  options={people}
                  style={{ width: 235 }}
                />
              </Form.Item>
              <Form.Item name="role" initialValue="tester">
                <Select options={roles} style={{ width: 150 }} />
              </Form.Item>
              <Button htmlType="submit">添加成员</Button>
            </Form>
          )}
          <Button className="mt-4" href={"/requirements?project=" + project}>
            查看项目需求
          </Button>
          {me.role === "manager" && <Activity audit />}
        </>
      )}
      {base === "/requirements" && (
        <>
          {row.project_id != null && (
            <div className="mt-4">
              <RequirementQuality id={Number(row.id)} />
            </div>
          )}
          <h3>需求排期</h3>
          {rows(related.data).map((r) => (
            <p key={str(r.id)}>
              {words[str(r.node)]} · {str((r.employee as Row)?.name)} ·{" "}
              {str(r.planned_time)}
            </p>
          ))}
          {!readOnly && related.data && (
            <Form
              layout="inline"
              key={str(row.status)}
              initialValues={{
                ids: rows(related.data)
                  .filter((r) => r.node === row.status)
                  .map((r) => r.employee_id),
                planned_time: rows(related.data).find(
                  (r) => r.node === row.status,
                )?.planned_time,
              }}
              onFinish={(v) =>
                run(path + "/node-members/" + row.status, "PUT", {
                  members: members
                    .filter((r) => v.ids.includes(r.employee_id))
                    .map((r) => ({ employee_id: r.employee_id, role: r.role })),
                  planned_time: v.planned_time,
                })
              }
            >
              <Form.Item name="ids" rules={[{ required: true }]}>
                <Select
                  mode="multiple"
                  placeholder="当前节点成员"
                  style={{ minWidth: 170 }}
                  options={members.map((r) => ({
                    value: r.employee_id,
                    label: str((r.employee as Row)?.name),
                  }))}
                />
              </Form.Item>
              <Form.Item name="planned_time">
                <Input
                  placeholder="YYYY-MM-DD ~ YYYY-MM-DD"
                  style={{ width: 250 }}
                />
              </Form.Item>
              <Button htmlType="submit">保存当前节点</Button>
            </Form>
          )}
          <Button
            type="primary"
            className="mt-4"
            disabled={!execute}
            href={
              "/ai-testcase/generate?project=" + project + "&requirement=" + id
            }
          >
            生成测试用例
          </Button>
        </>
      )}
      {base === "/test-cases" && (
        <Table
          rowKey="id"
          pagination={false}
          dataSource={rows(row.steps)}
          columns={[
            { title: "步骤", dataIndex: "action" },
            { title: "测试数据", dataIndex: "test_data" },
            { title: "预期", dataIndex: "expected_result" },
          ]}
        />
      )}
      {base === "/defects" && (
        <>
          <h3>评论和变更</h3>
          {[...rows(related.data), ...rows(history.data)].map((r) => (
            <p key={str(r.created_at) + str(r.id) + str(r.content)}>
              {str(r.created_at)} · {str(r.content ?? r.new_value)}
            </p>
          ))}
          <Form
            disabled={readOnly}
            form={form}
            layout="inline"
            onFinish={async (v) => {
              if (
                await run(path + "/comments", "POST", {
                  ...v,
                  user_id: me.user_id,
                })
              )
                form.resetFields();
            }}
          >
            <Form.Item name="content" rules={[{ required: true }]}>
              <Input placeholder="添加评论" />
            </Form.Item>
            <Button htmlType="submit">提交</Button>
          </Form>
        </>
      )}
      {base === "/performance/scenarios" && (
        <>
          <h3>测试脚本</h3>
          {rows(related.data).map((r) => (
            <details key={str(r.id)}>
              <summary>{str(r.name)}</summary>
              <pre>{str(r.content)}</pre>
            </details>
          ))}
          <Button onClick={() => setScript(true)}>新增脚本</Button>
          {script && (
            <Edit
              mod={{
                ...mod,
                url: path + "/scripts",
                fields: "name script_type content",
              }}
              close={() => setScript(false)}
            />
          )}
        </>
      )}
      {base === "/test-cases/strategies" && (
        <>
          <Space wrap className="my-4">
            <Button
              type="primary"
              disabled={!execute || row.status === "running"}
              onClick={() => run(path + "/start", "PUT")}
            >
              开始执行
            </Button>
            <Button
              disabled={!execute || row.status !== "running"}
              onClick={() => run(path + "/abort", "PUT")}
            >
              终止
            </Button>
            <Button
              disabled={!execute}
              onClick={async () => {
                const report = await run(path + "/report");
                if (report?.id)
                  router.push(
                    "/test-cases/reports/" + report.id + "?project=" + project,
                  );
              }}
            >
              生成报告
            </Button>
          </Space>
          <Form
            layout="inline"
            disabled={!execute}
            onFinish={(v) => run(path + "/cases", "PUT", v)}
          >
            <Fields fields="case_ids" url={path} />
            <Button htmlType="submit">关联用例</Button>
          </Form>
          <Table<Row>
            rowKey="id"
            dataSource={rows(row.results)}
            columns={[
              {
                title: "用例",
                render: (_, r) => (
                  <Button
                    type="link"
                    href={
                      "/test-cases/" + r.test_case_id + "?project=" + project
                    }
                  >
                    {str(r.test_case_title)}
                  </Button>
                ),
              },
              {
                title: "实际结果",
                render: (_, r) => (
                  <Input
                    disabled={!execute}
                    defaultValue={str(r.actual_result)}
                    onBlur={(e) => {
                      if (e.target.value !== str(r.actual_result))
                        run(path + "/results/" + r.id, "PUT", {
                          actual_result: e.target.value,
                        });
                    }}
                  />
                ),
              },
              {
                title: "结果",
                render: (_, r) => (
                  <Select
                    style={{ width: 120 }}
                    disabled={!execute}
                    value={str(r.status)}
                    options={[
                      "pending",
                      "passed",
                      "failed",
                      "blocked",
                      "skipped",
                    ].map((value) => ({ value, label: words[value] }))}
                    onChange={(status) =>
                      run(path + "/results/" + r.id, "PUT", {
                        status,
                        executor_id: me.user_id,
                      })
                    }
                  />
                ),
              },
              {
                title: "操作",
                render: (_, r) => (
                  <Button
                    disabled={readOnly}
                    onClick={() =>
                      setBug({
                        execution_result_id: r.id,
                        test_case_id: r.test_case_id,
                        title: r.test_case_title,
                        actual_result: r.actual_result,
                        reporter_id: me.user_id,
                      })
                    }
                  >
                    提交缺陷
                  </Button>
                ),
              },
            ]}
          />
          {bug && (
            <Edit
              mod={modules["/defects"]}
              initial={bug}
              close={() => setBug(undefined)}
            />
          )}
        </>
      )}
    </>
  );
}
