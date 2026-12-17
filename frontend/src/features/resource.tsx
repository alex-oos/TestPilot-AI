import { useState } from "react";
import {
  Alert,
  Drawer,
  Descriptions,
  Segmented,
  App,
  Button,
  Checkbox,
  Dropdown,
  Input,
  Popconfirm,
  Space,
  Table,
  Tag,
} from "antd";
import {
  PlusOutlined,
  ReloadOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useProject } from "@/components/workspace";
import { Activity } from "./activity";
import { Filters } from "./filters";
import { Edit } from "@/components/form";
import { api, query, Row, rows, str, useData } from "@/lib/api";
import { labels, Module, words } from "@/lib/modules";
import { Detail } from "./detail";
import { Schedule } from "@/components/calendar";
import { Extras } from "./extras";
export function Value({ field, value }: { field: string; value: unknown }) {
  const v = str(value),
    text = words[v] || v || "—";
  if (["priority", "status", "severity", "enabled"].includes(field))
    return (
      <Tag
        color={
          ["failed", "critical", "high", "open"].includes(v)
            ? "red"
            : ["active", "passed", "completed", "true", "closed"].includes(v)
              ? "green"
              : "blue"
        }
      >
        {text}
      </Tag>
    );
  return <>{text}</>;
}
export function useAction() {
  const client = useQueryClient(),
    { message } = App.useApp();
  return async (path: string, method = "POST", data?: unknown) => {
    try {
      const result = await api(path, method, data);
      await client.invalidateQueries();
      message.success("操作成功");
      return result ?? {};
    } catch (error) {
      message.error((error as Error).message);
    }
  };
}
export function Resource() {
  const { mod, base, id, pid, link, me } = useProject();
  const params = useSearchParams(),
    router = useRouter(),
    run = useAction();
  const page = Math.max(1, Number(params.get("page")) || 1),
    search = params.get("q") || "";
  const [edit, setEdit] = useState<Row | undefined>(
    id === "create" ? {} : undefined,
  );
  const [hidden, setHidden] = useState<string[]>([]);
  const [selected, setSelected] = useState<React.Key[]>([]);
  const [extra, setExtra] = useState<Module>();
  const { message } = App.useApp();
  const paged = !!mod.detail && mod.url !== "/performance/scenarios";
  const calendar = base === "/hr-calendar" && params.get("view") !== "list";
  const [peek, setPeek] = useState<Row>();
  const preview = useData(mod.url + "/" + peek?.id, !!peek && !!mod.detail);

  const server =
    paged &&
    [
      "/projects",
      "/requirements",
      "/test-cases",
      "/defects",
      "/test-cases/strategies",
      "/test-cases/reports",
      "/ai-testcase/tasks",
    ].includes(base);
  const filters = Object.fromEntries(
    [
      "status",
      "owner",
      "version",
      "starred",
      "priority",
      "version_id",
      "assignee_id",
      "severity",
      "module",
    ].map((k) => [k, params.get(k)]),
  );
  const path = query(mod.url + (mod.config ? "/list" : ""), {
    project_id: mod.scoped ? pid : undefined,
    ...(server
      ? {
          ...filters,
          [base === "/ai-testcase/tasks" ? "task_name" : "keyword"]: search,
        }
      : {}),
    page: paged ? page : undefined,
    page_size: paged ? 20 : undefined,
  });
  const data = useData(path, !id);
  const item = useData(mod.url + "/" + id, !!id && id !== "create");
  const source = mod.config ? data.data?.[mod.config] : data.data;
  const records =
    mod.config === "notifications"
      ? Object.entries(source || {}).map(([id, values]) => ({
          id,
          ...(values as Row),
        }))
      : rows(source);
  const entries = records.filter(
    (r) =>
      server ||
      !search ||
      mod.columns
        ?.split(" ")
        .some((k) => str(r[k]).toLowerCase().includes(search.toLowerCase())),
  );
  const canEdit =
    (me.admin ||
      me.role === "manager" ||
      me.role === "tester" ||
      (me.role === "product" && ["/requirements", "/defects"].includes(base)) ||
      (me.role === "developer" && base !== "/requirements")) &&
    !!mod.fields &&
    (base !== "/projects" || me.admin);
  const canDelete =
    me.admin ||
    (me.role === "manager" && base !== "/ai-testcase/tasks") ||
    (me.role === "tester" && base === "/test-cases");
  const fields = mod.columns?.split(" ") || [];
  const change = (changes: Row) => {
    setSelected([]);
    const next = query(base, {
      ...Object.fromEntries(params),
      project: pid,
      ...changes,
    });
    if (server)
      sessionStorage.setItem(
        "list:" + me.user_id + ":" + pid + ":" + base,
        next.split("?")[1] || "",
      );
    router.replace(next);
  };
  const detailUrl = (row: Row) =>
    base === "/projects"
      ? "/projects/" + row.id + "?project=" + row.id
      : link(
          (base === "/ai-testcase/tasks" ? "/ai-testcase/task" : base) +
            "/" +
            row.id,
        );
  const url = (r: Row) => {
    const path = detailUrl(r);
    if (id === "create") return path;
    return (
      path +
      (path.includes("?") ? "&" : "?") +
      "back=" +
      encodeURIComponent(params.toString())
    );
  };
  const remove = (key: React.Key) =>
    run(
      mod.url +
        (mod.config ? "/delete/" : "/") +
        encodeURIComponent(String(key)),
      "DELETE",
    );
  const openEdit = async (r: Row) => {
    try {
      setEdit(mod.detail ? await api(mod.url + "/" + r.id) : r);
    } catch (e) {
      message.error((e as Error).message);
    }
  };
  if (id === "create" && !canEdit)
    return <Alert type="warning" title="当前角色没有新建权限" />;
  if (data.error || item.error)
    return <Alert type="error" title={(data.error || item.error)?.message} />;
  return (
    <>
      {peek && (
        <Drawer
          open
          onClose={() => setPeek(undefined)}
          title="快速查看"
          size={540}
        >
          {preview.error ? (
            <Alert type="error" title={preview.error.message} />
          ) : (
            <Descriptions
              bordered
              column={1}
              items={Object.entries(preview.data || peek)
                .filter(
                  ([k, v]) =>
                    labels[k] &&
                    v != null &&
                    typeof v !== "object" &&
                    !["api_key", "secret", "webhook"].includes(k),
                )
                .map(([k, v]) => ({
                  key: k,
                  label: labels[k],
                  children: <Value field={k} value={v} />,
                }))}
            />
          )}
          {mod.detail && (
            <Button className="mt-4" href={url(peek)}>
              打开完整详情
            </Button>
          )}
        </Drawer>
      )}
      {edit && (
        <Edit
          mod={mod}
          row={edit}
          close={(result) => {
            setEdit(undefined);
            if (id === "create")
              router.replace(result?.id ? url(result) : link(base));
          }}
        />
      )}
      {extra && <Edit mod={extra} close={() => setExtra(undefined)} />}
      {!id ? (
        <div className="panel">
          <div className="bar">
            {base === "/hr-calendar" && (
              <Segmented
                options={[
                  { label: "日历", value: "calendar" },
                  { label: "列表", value: "list" },
                ]}
                value={calendar ? "calendar" : "list"}
                onChange={(view) => change({ view, page: 1 })}
              />
            )}
            <Input.Search
              key={search}
              defaultValue={search}
              allowClear
              placeholder={server ? "搜索全部记录" : "搜索当前页"}
              style={{ width: 220 }}
              onSearch={(q) => change({ q, page: 1 })}
            />
            {server && (
              <>
                <Filters change={change} />
                <Button
                  type="link"
                  onClick={() => {
                    sessionStorage.removeItem(
                      "list:" + me.user_id + ":" + pid + ":" + base,
                    );
                    setSelected([]);
                    router.replace(link(base));
                  }}
                >
                  重置筛选
                </Button>
              </>
            )}
            <Button icon={<ReloadOutlined />} onClick={() => data.refetch()}>
              刷新
            </Button>
            <Dropdown
              trigger={["click"]}
              popupRender={() => (
                <div className="panel">
                  {fields.map((k) => (
                    <div key={k}>
                      <Checkbox
                        checked={!hidden.includes(k)}
                        onChange={(e) =>
                          setHidden(
                            e.target.checked
                              ? hidden.filter((v) => v !== k)
                              : [...hidden, k],
                          )
                        }
                      >
                        {labels[k]}
                      </Checkbox>
                    </div>
                  ))}
                </div>
              )}
            >
              <Button icon={<SettingOutlined />}>列设置</Button>
            </Dropdown>
            <div className="grow" />
            <Extras open={setExtra} />
            {base === "/ai-testcase/tasks" &&
              !["product", "viewer"].includes(me.role!) && (
                <Button type="primary" href={link("/ai-testcase/generate")}>
                  生成用例
                </Button>
              )}
            {canEdit && mod.config !== "notifications" && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setEdit({})}
              >
                新建
              </Button>
            )}
          </div>
          {selected.length > 0 && (
            <Popconfirm
              title={"确认删除所选 " + selected.length + " 条记录？"}
              onConfirm={async () => {
                for (const key of selected) await remove(key);
                setSelected([]);
              }}
            >
              <Button danger>批量删除 ({selected.length})</Button>
            </Popconfirm>
          )}
          {calendar ? (
            <Schedule entries={entries} />
          ) : (
            <Table<Row>
              rowKey="id"
              loading={data.isFetching}
              dataSource={entries}
              scroll={{ x: 820 }}
              rowSelection={
                canDelete && canEdit && !mod.config && !mod.createOnly
                  ? { selectedRowKeys: selected, onChange: setSelected }
                  : undefined
              }
              pagination={{
                current: page,
                total:
                  paged && (server || !search)
                    ? Number(data.data?.total ?? entries.length)
                    : entries.length,
                pageSize: 20,
                showSizeChanger: false,
                onChange: (page) => {
                  setSelected([]);
                  change({ page });
                },
              }}
              onChange={(_, __, sort, info) => {
                if (info.action === "sort" && !Array.isArray(sort))
                  change({
                    sort: sort.order ? sort.field : undefined,
                    order: sort.order,
                  });
              }}
              columns={[
                ...(base === "/projects"
                  ? [
                      {
                        title: "收藏",
                        width: 70,
                        render: (_: unknown, r: Row) => (
                          <Button
                            type="text"
                            aria-label={r.starred ? "取消收藏" : "收藏项目"}
                            onClick={() =>
                              run(
                                "/projects/" +
                                  r.id +
                                  "/star?starred=" +
                                  !r.starred,
                              )
                            }
                          >
                            {r.starred ? "★" : "☆"}
                          </Button>
                        ),
                      },
                    ]
                  : []),
                ...fields
                  .filter((k) => !hidden.includes(k))
                  .map((k, i) => ({
                    title: labels[k] || k,
                    dataIndex: k,
                    ellipsis: true,
                    sorter: (a: Row, b: Row) =>
                      str(a[k]).localeCompare(str(b[k]), "zh", {
                        numeric: true,
                      }),
                    defaultSortOrder:
                      params.get("sort") === k
                        ? (params.get("order") as "ascend" | "descend")
                        : undefined,
                    render: (value: unknown, r: Row) =>
                      !i && mod.detail ? (
                        <Link href={url(r)}>
                          {str(value || r.file_name || r.id)}
                        </Link>
                      ) : (
                        <Value field={k} value={value} />
                      ),
                  })),
                {
                  title: "操作",
                  width: 235,
                  render: (_, r) => (
                    <Space>
                      <Button
                        type="link"
                        size="small"
                        onClick={() => setPeek(r)}
                      >
                        查看
                      </Button>
                      {mod.config === "ai_model_configs" && (
                        <Button
                          size="small"
                          onClick={() =>
                            run("/config-center/models/test", "POST", {
                              model_name: r.model_name,
                              api_base_url: r.api_base_url,
                              api_key: r.api_key,
                            })
                          }
                        >
                          测试
                        </Button>
                      )}
                      {base === "/hr/employees" && (
                        <Popconfirm
                          title={
                            r.can_login
                              ? "确认禁用账号？"
                              : "为此员工开通登录？"
                          }
                          onConfirm={async () => {
                            const result = await run(
                              "/hr/sync/" +
                                (r.can_login ? "disable" : "enable") +
                                "-login/" +
                                r.id,
                            );
                            if (result?.default_password)
                              message.info(
                                "初始密码 " + result.default_password,
                                20,
                              );
                          }}
                        >
                          <Button type="link" size="small">
                            {r.can_login ? "禁用" : "开通"}
                          </Button>
                        </Popconfirm>
                      )}
                      {canEdit && !mod.createOnly && (
                        <Button
                          type="link"
                          size="small"
                          onClick={() => openEdit(r)}
                        >
                          编辑
                        </Button>
                      )}
                      {canDelete &&
                        ((canEdit &&
                          !mod.createOnly &&
                          mod.config !== "notifications") ||
                          base === "/ai-testcase/tasks") && (
                          <Popconfirm
                            title="确认删除此记录？"
                            onConfirm={() => remove(str(r.id))}
                          >
                            <Button type="link" size="small" danger>
                              删除
                            </Button>
                          </Popconfirm>
                        )}
                    </Space>
                  ),
                },
              ]}
            />
          )}
          {base === "/hr/employees" && <Activity audit />}
        </div>
      ) : (
        <div className="panel">
          <div className="bar">
            <Button
              onClick={() =>
                router.push(
                  params.has("back")
                    ? base +
                        "?" +
                        new URLSearchParams(params.get("back")!).toString()
                    : link(base),
                )
              }
            >
              返回列表
            </Button>
            {canEdit && item.data && (
              <Button type="primary" onClick={() => setEdit(item.data)}>
                编辑
              </Button>
            )}
          </div>
          {item.data && <Detail row={item.data} />}
        </div>
      )}
    </>
  );
}
