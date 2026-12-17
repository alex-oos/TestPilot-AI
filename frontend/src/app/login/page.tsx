"use client";
import { Form, Input, Button, Alert, Card } from "antd";
import { DeploymentUnitOutlined } from "@ant-design/icons";
import { useMutation } from "@tanstack/react-query";
import { resolve } from "@/lib/modules";
import { api } from "@/lib/api";
export default function Login() {
  const login = useMutation({
    mutationFn: (v: unknown) => api("/session", "POST", v),
    onSuccess: () => {
      const path = new URLSearchParams(location.search).get("next") || "";
      location.replace(resolve(path) ? path : "/dashboard");
    },
  });
  return (
    <main className="login">
      <Card style={{ width: 400, maxWidth: "95%" }}>
        <div className="brand">
          <DeploymentUnitOutlined />
          TestPilot
        </div>
        <h1>登录研发协作平台</h1>
        <Form layout="vertical" onFinish={(v) => login.mutate(v)}>
          <Form.Item label="账号" name="username" rules={[{ required: true }]}>
            <Input autoComplete="username" />
          </Form.Item>
          <Form.Item label="密码" name="password" rules={[{ required: true }]}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          {login.error && <Alert type="error" title={login.error.message} />}
          <Button
            block
            size="large"
            type="primary"
            htmlType="submit"
            loading={login.isPending}
          >
            登录
          </Button>
        </Form>
      </Card>
    </main>
  );
}
