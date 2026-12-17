import { useMutation } from "@tanstack/react-query";
import { Alert, Button, Form, Input, InputNumber, Select } from "antd";
import { api, Row } from "@/lib/api";
import { useProject } from "@/components/workspace";
import dynamic from "next/dynamic";
import { sql } from "@codemirror/lang-sql";
const Code = dynamic(() => import("@uiw/react-codemirror"), { ssr: false });
export default function Tools() {
  const db = useProject().base === "/efficiency/database";
  const submit = useMutation({
    mutationFn: ({ action, ...v }: Row) =>
      api("/efficiency-tools/" + (db ? "db/" : "server/") + action, "POST", v),
  });
  const options = db
    ? {
        "test-connect": "测试连接",
        tables: "查看表",
        "table-schema": "表结构",
        query: "执行 SQL",
        "ai-query": "AI 查询",
      }
    : {
        "ssh-test": "测试连接",
        "ssh-exec": "执行命令",
        "ai-command": "AI 命令",
      };
  return (
    <div className="panel">
      <Form
        layout="vertical"
        autoComplete="off"
        initialValues={{
          action: db ? "test-connect" : "ssh-test",
          port: db ? 5432 : 22,
          db_type: "postgresql",
          command: "",
        }}
        onFinish={(v) => submit.mutate(v)}
      >
        <div className="grid gap-x-4 grid-cols-2 lg:grid-cols-4">
          <Form.Item name="host" label="主机" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="port" label="端口">
            <InputNumber min={1} max={65535} />
          </Form.Item>
          <Form.Item name="username" label="用户名">
            <Input />
          </Form.Item>
          <Form.Item name="password" label="密码">
            <Input.Password />
          </Form.Item>
          {db && (
            <>
              <Form.Item name="db_type" label="数据库类型">
                <Select
                  options={["postgresql", "mysql"].map((value) => ({ value }))}
                />
              </Form.Item>
              <Form.Item name="database" label="数据库">
                <Input />
              </Form.Item>
            </>
          )}
          <Form.Item name="action" label="操作">
            <Select
              options={Object.entries(options).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
        </div>
        <Form.Item name={db ? "sql" : "command"} label={db ? "SQL" : "命令"}>
          <Code height="160px" extensions={db ? [sql()] : []} />
        </Form.Item>
        <Form.Item name="prompt" label="AI 指令">
          <Input />
        </Form.Item>
        <Button htmlType="submit" type="primary" loading={submit.isPending}>
          执行
        </Button>
      </Form>
      {submit.error && <Alert type="error" title={submit.error.message} />}
      <pre>{JSON.stringify(submit.data, null, 2)}</pre>
    </div>
  );
}
