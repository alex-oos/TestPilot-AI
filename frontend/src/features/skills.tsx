import {
  Alert,
  Button,
  Form,
  Input,
  Select,
  Switch,
  Table,
  Upload,
  Popconfirm,
  Space,
  Modal,
} from "antd";
import { useState } from "react";
import { useData, Row, rows, str } from "@/lib/api";
import { useAction } from "./resource";
export default function Skills() {
  const skills = useData("/ai/skills"),
    binding = useData("/ai/skill-role-config"),
    run = useAction();
  const [source, setSource] = useState(""),
    [preview, setPreview] = useState<{
      url: string;
      body: FormData | Row;
      data: Row;
    }>();
  const list = rows(skills.data);
  async function check(type: string, body: FormData | Row) {
    const url = "/ai/skills/import/" + type;
    const data = await run(url + "/preview", "POST", body);
    if (data) setPreview({ url, body, data });
  }
  return (
    <div className="panel">
      {(skills.error || binding.error) && (
        <Alert type="error" title={(skills.error || binding.error)?.message} />
      )}
      {binding.data && (
        <Form
          layout="vertical"
          initialValues={{
            qa_skills_enabled: binding.data.qa_skills_enabled,
            skill_configs: rows(binding.data.roles).map((r) => ({
              id: r.config_id,
              role: r.role,
              skill_id: r.skill_id,
              enabled: r.enabled,
            })),
          }}
          onFinish={(v) => run("/ai/skill-role-config", "PUT", v)}
        >
          <Form.Item
            name="qa_skills_enabled"
            valuePropName="checked"
            label="启用 QA Skills"
          >
            <Switch />
          </Form.Item>
          <Form.List name="skill_configs">
            {(fields) => (
              <>
                {fields.map((f) => (
                  <Space key={f.key}>
                    <Form.Item name={[f.name, "role"]}>
                      <Input readOnly />
                    </Form.Item>
                    <Form.Item name={[f.name, "skill_id"]}>
                      <Select
                        showSearch
                        style={{ width: 270 }}
                        options={list.map((r) => ({ value: str(r.skill_id) }))}
                      />
                    </Form.Item>
                    <Form.Item
                      name={[f.name, "enabled"]}
                      valuePropName="checked"
                    >
                      <Switch />
                    </Form.Item>
                  </Space>
                ))}
              </>
            )}
          </Form.List>
          <Button type="primary" htmlType="submit">
            保存角色绑定
          </Button>
        </Form>
      )}
      <div className="bar mt-4">
        <Input
          style={{ width: 300 }}
          placeholder="GitHub 仓库或 Skill 地址"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        />
        <Button disabled={!source} onClick={() => check("github", { source })}>
          预览导入
        </Button>
        <Upload
          accept=".zip"
          showUploadList={false}
          beforeUpload={(file) => {
            const data = new FormData();
            data.append("file", file);
            check("zip", data);
            return false;
          }}
        >
          <Button>导入 ZIP</Button>
        </Upload>
        <Button onClick={() => run("/ai/skills/reload")}>重新加载</Button>
      </div>
      <Modal
        title="导入预览"
        open={!!preview}
        onCancel={() => setPreview(undefined)}
        onOk={async () => {
          if (preview && (await run(preview.url, "POST", preview.body)))
            setPreview(undefined);
        }}
      >
        <pre>{JSON.stringify(preview?.data, null, 2)}</pre>
      </Modal>
      <Table<Row>
        rowKey="skill_id"
        loading={skills.isFetching}
        dataSource={list}
        columns={[
          { title: "Skill", dataIndex: "skill_id" },
          { title: "说明", dataIndex: "description" },
          {
            title: "操作",
            width: 150,
            render: (_, r) => (
              <Space>
                <a
                  href={
                    "/api/ai/skills/" +
                    encodeURIComponent(str(r.skill_id)) +
                    "/export"
                  }
                >
                  导出
                </a>
                {!!r.deletable && (
                  <Popconfirm
                    title="确定删除？"
                    onConfirm={() =>
                      run(
                        "/ai/skills/" + encodeURIComponent(str(r.skill_id)),
                        "DELETE",
                      )
                    }
                  >
                    <Button danger size="small">
                      删除
                    </Button>
                  </Popconfirm>
                )}
              </Space>
            ),
          },
        ]}
      />
    </div>
  );
}
