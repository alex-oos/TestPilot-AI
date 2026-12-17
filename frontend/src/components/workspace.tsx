"use client";
import { create } from "zustand";
import { createContext, useContext } from "react";
import {
  Alert,
  Button,
  Breadcrumb,
  Drawer,
  Empty,
  Menu,
  Result,
  Select,
  Spin,
} from "antd";
import {
  DeploymentUnitOutlined,
  MenuOutlined,
  LogoutOutlined,
  AppstoreOutlined,
  FolderOutlined,
  ExperimentOutlined,
  SettingOutlined,
  ToolOutlined,
  ApiOutlined,
} from "@ant-design/icons";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { modules, resolve, Module } from "@/lib/modules";
import { api, useData, useChoices, rows, str, Session } from "@/lib/api";
import { Resource } from "@/features/resource";
const Hub = dynamic(() => import("@/features/hub"));
import { PasswordForm } from "@/features/password";
const Dashboard = dynamic(() => import("@/features/dashboard"));
const Task = dynamic(() => import("@/features/task"));
const Generate = dynamic(() => import("@/features/generate"));
const Tools = dynamic(() => import("@/features/tools"));
const Skills = dynamic(() => import("@/features/skills"));
const useNav = create<{ open: boolean; show: (open: boolean) => void }>(
  (set) => ({ open: false, show: (open) => set({ open }) }),
);
type Context = {
  pid?: number;
  me: Session;
  base: string;
  id: string;
  mod: Module;
  link: (url: string) => string;
};
const ProjectContext = createContext<Context | null>(null);
export function useProject() {
  return useContext(ProjectContext)!;
}
const icons = [
  AppstoreOutlined,
  FolderOutlined,
  ExperimentOutlined,
  ApiOutlined,
  ToolOutlined,
  SettingOutlined,
];
export function Workspace({ path }: { path: string }) {
  const { base, mod, id } = resolve(path)!;
  const params = useSearchParams(),
    router = useRouter(),
    nav = useNav();
  const session = useData<Session>("/session");
  const projects = useChoices(
    "/projects",
    !!session.data && !session.data.must_reset,
  );
  const me = session.data;
  const detail = useData(
    mod.url + "/" + id,
    !!me &&
      !me.must_reset &&
      !!id &&
      id !== "create" &&
      (!mod.admin || me.admin),
  );
  if (me?.must_reset) return <PasswordForm required />;
  if (session.error || projects.error)
    return (
      <Alert type="error" title={(session.error || projects.error)?.message} />
    );
  if (!me || !projects.data) return <Spin fullscreen />;
  const choices = rows(projects.data).map((r) => ({
    value: Number(r.id),
    label: str(r.name),
  }));
  const pid =
    Number(
      base === "/projects" && id !== "create" ? id : detail.data?.project_id,
    ) ||
    (choices.find((c) => c.value === Number(params.get("project")))?.value ??
      choices[0]?.value);
  const link = (url: string) =>
    pid ? url + (url.includes("?") ? "&" : "?") + "project=" + pid : url;
  const groups = [...new Set(Object.values(modules).map((m) => m.group))];
  const menu = (
    <>
      <div className="brand">
        <DeploymentUnitOutlined />
        TestPilot
      </div>
      <Menu
        mode="inline"
        selectedKeys={[base]}
        defaultOpenKeys={[...new Set([mod.group, "项目工作流", "质量中心"])]}
        items={groups
          .map((group, i) => {
            const Icon = icons[i];
            const children = Object.entries(modules)
              .filter(([, m]) => m.group === group && (me.admin || !m.admin))
              .map(([key, m]) => ({ key, label: m.title }));
            return { key: group, label: group, icon: <Icon />, children };
          })
          .filter((g) => g.children.length)}
        onClick={({ key }) => {
          nav.show(false);
          const saved = sessionStorage.getItem(
            "list:" + me.user_id + ":" + pid + ":" + key,
          );
          router.push(
            saved
              ? key + "?" + new URLSearchParams(saved).toString()
              : link(key),
          );
        }}
      />
    </>
  );
  return (
    <ProjectContext.Provider
      value={{
        pid,
        me: {
          ...me,
          role: me.admin
            ? "manager"
            : String(
                rows(projects.data).find((p) => p.id === pid)?.my_role ??
                  "viewer",
              ),
        },
        base,
        id,
        mod,
        link,
      }}
    >
      <aside>{menu}</aside>
      <Drawer
        placement="left"
        open={nav.open}
        onClose={() => nav.show(false)}
        size={260}
      >
        {menu}
      </Drawer>
      <div className="workspace">
        <header>
          <Button
            className="mobile"
            icon={<MenuOutlined />}
            onClick={() => nav.show(true)}
          />
          <div className="desktop">
            <Breadcrumb items={[{ title: mod.group }, { title: mod.title }]} />
          </div>
          <div className="grow" />
          <Select
            aria-label="当前项目"
            placeholder="选择项目"
            style={{ width: 180 }}
            showSearch={{ optionFilterProp: "label" }}
            value={pid}
            options={choices}
            onChange={(v) => router.push(base + "?project=" + v)}
          />
          <span>{me.user}</span>
          <PasswordForm />
          <Button
            type="text"
            icon={<LogoutOutlined />}
            onClick={async () => {
              await api("/session", "DELETE");
              location.replace("/login");
            }}
          >
            退出
          </Button>
        </header>
        <main className="content" key={path + ":" + pid}>
          <h1>
            {mod.title}
            {id ? (id === "create" ? " · 新建" : " · 详情") : ""}
          </h1>
          {(mod.admin || (base === "/projects" && id === "create")) &&
          !me.admin ? (
            <Result status="403" title="需要管理员权限" />
          ) : mod.scoped && !pid && (!id || id === "create") ? (
            <Empty
              description={me.admin ? "请先创建项目" : "请联系管理员加入项目"}
            >
              {me.admin && (
                <Button href="/projects/create" type="primary">
                  新建项目
                </Button>
              )}
            </Empty>
          ) : ["/portfolio", "/inbox", "/capacity", "/release"].includes(
              base,
            ) ? (
            <Hub />
          ) : base === "/dashboard" ? (
            <Dashboard />
          ) : base === "/ai-testcase/generate" ? (
            <Generate />
          ) : base === "/ai-testcase/tasks" && id ? (
            <Task />
          ) : base.startsWith("/efficiency/") ? (
            <Tools />
          ) : base === "/config-center/skills" ? (
            <Skills />
          ) : (
            <Resource />
          )}
        </main>
      </div>
    </ProjectContext.Provider>
  );
}
