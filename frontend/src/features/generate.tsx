import { Alert, Form, Input, Select, Button, Upload } from "antd";
import { InboxOutlined } from "@ant-design/icons";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useProject } from "@/components/workspace";
import { api, useChoices, useData, query, rows, str, Row } from "@/lib/api";
export default function Generate() {
  const { pid, link } = useProject(),
    router = useRouter(),
    params = useSearchParams();
  const rid = Number(params.get("requirement")) || undefined;
  const req = useChoices(query("/requirements", { project_id: pid }));
  const one = useData("/requirements/" + rid, !!rid);
  const [form] = Form.useForm(),
    [file, setFile] = useState<File>();
  const source = Form.useWatch("source_type", form) || "manual";
  const submit = useMutation({
    mutationFn: async (values: Row) => {
      const data = new FormData();
      for (const [k, v] of Object.entries({ ...values, project_id: pid }))
        if (v) data.append(k, str(v));
      if (source === "local") {
        if (!file) throw new Error("请选择文件");
        data.append("file", file);
      }
      return api("/tasks/create", "POST", data);
    },
    onSuccess: (r) => router.push(link("/ai-testcase/task/" + r.task_id)),
  });
  if (one.isLoading) return null;
  if (one.error || req.error)
    return <Alert type="error" title={(one.error || req.error)?.message} />;
  return (
    <div className="panel max-w-4xl">
      <Form
        layout="vertical"
        form={form}
        initialValues={{
          source_type: "manual",
          requirement_id: rid,
          manual_title: one.data?.title,
          manual_description: one.data?.description,
        }}
        onFinish={(v) => submit.mutate(v)}
      >
        <Form.Item name="requirement_id" label="关联需求">
          <Select
            allowClear
            showSearch={{ optionFilterProp: "label" }}
            options={rows(req.data).map((r) => ({
              label: str(r.title),
              value: r.id,
            }))}
            onChange={(id) => {
              const r = rows(req.data).find((r) => r.id === id);
              if (r)
                form.setFieldsValue({
                  manual_title: r.title,
                  manual_description: r.description,
                });
            }}
          />
        </Form.Item>
        <Form.Item name="source_type" label="需求来源">
          <Select
            options={["手动输入", "本地文件", "飞书文档", "钉钉文档"].map(
              (label, i) => ({
                label,
                value: ["manual", "local", "feishu", "dingtalk"][i],
              }),
            )}
          />
        </Form.Item>
        {source === "manual" ? (
          <>
            <Form.Item
              name="manual_title"
              label="需求标题"
              rules={[{ required: true }]}
            >
              <Input />
            </Form.Item>
            <Form.Item
              name="manual_description"
              label="需求详情"
              rules={[{ required: true }]}
            >
              <Input.TextArea rows={10} />
            </Form.Item>
          </>
        ) : source === "local" ? (
          <Upload.Dragger
            maxCount={1}
            beforeUpload={(f) => {
              setFile(f);
              return false;
            }}
            onRemove={() => setFile(undefined)}
          >
            <InboxOutlined style={{ fontSize: 32 }} />
            <p>点击选择或拖入文档、图片</p>
          </Upload.Dragger>
        ) : (
          <Form.Item
            name="doc_url"
            label="文档地址"
            rules={[{ required: true, type: "url" }]}
          >
            <Input />
          </Form.Item>
        )}
        {submit.error && <Alert type="error" title={submit.error.message} />}
        <Button
          type="primary"
          htmlType="submit"
          loading={submit.isPending}
          className="mt-4"
        >
          开始生成
        </Button>
      </Form>
    </div>
  );
}
