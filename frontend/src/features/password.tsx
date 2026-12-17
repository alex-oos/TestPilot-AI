import { App, Button, Form, Input, Modal } from "antd";
import { useState } from "react";
import { api } from "@/lib/api";
export function PasswordForm({ required = false }: { required?: boolean }) {
  const [open, set] = useState(required);
  const { message } = App.useApp();
  return (
    <>
      {!required && (
        <Button type="text" onClick={() => set(true)}>
          修改密码
        </Button>
      )}
      <Modal
        open={open}
        destroyOnHidden
        title={required ? "首次登录，请修改初始密码" : "修改密码"}
        footer={null}
        closable={!required}
        onCancel={() => !required && set(false)}
      >
        <Form
          layout="vertical"
          onFinish={async ({ current, password }) => {
            try {
              await api("/account/password", "POST", { current, password });
              await api("/session", "DELETE");
              location.replace("/login");
            } catch (e) {
              message.error((e as Error).message);
            }
          }}
        >
          <Form.Item
            name="current"
            label="当前密码"
            rules={[{ required: true }]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Form.Item
            name="password"
            label="新密码（12 至 128 位）"
            rules={[{ required: true, min: 12, max: 128 }]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirm"
            label="确认新密码"
            dependencies={["password"]}
            rules={[
              { required: true },
              ({ getFieldValue }) => ({
                validator(_, v) {
                  return v === getFieldValue("password")
                    ? Promise.resolve()
                    : Promise.reject(new Error("两次密码不一致"));
                },
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit">
            保存并重新登录
          </Button>
          {required && (
            <Button
              type="link"
              onClick={async () => {
                await api("/session", "DELETE");
                location.replace("/login");
              }}
            >
              退出
            </Button>
          )}
        </Form>
      </Modal>
    </>
  );
}
