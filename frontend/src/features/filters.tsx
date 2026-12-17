import { App, Button, Checkbox, Input, Modal, Select, TreeSelect } from "antd";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useProject } from "@/components/workspace";
import { Row, rows, str, useData } from "@/lib/api";
import { words } from "@/lib/modules";
import { useAction } from "./resource";

const states: Record<string, string> = {
  "/projects": "draft approved active archived suspended",
  "/requirements":
    "requirement_review tech_review case_review testing acceptance released regression",
  "/test-cases": "active pending_review rejected",
  "/defects": "open in_progress resolved closed reopened",
  "/test-cases/strategies": "pending running completed",
};
type Branch = { title: string; value: string; children: Branch[] };
function tree(paths: string[]) {
  const root: Branch[] = [];
  for (const path of paths.sort()) {
    let nodes = root,
      value = "";
    for (const name of path.split("/").filter(Boolean)) {
      value = value ? value + "/" + name : name;
      let branch = nodes.find((n) => n.value === value);
      if (!branch) {
        branch = { title: name, value, children: [] };
        nodes.push(branch);
      }
      nodes = branch.children;
    }
  }
  return root;
}
export function Filters({ change }: { change: (r: Row) => void }) {
  const { base, pid, me } = useProject(),
    params = useSearchParams(),
    run = useAction();
  const [draft, set] = useState<string>();
  const { message } = App.useApp();
  const modules = useData<string[]>(
    "/test-cases/modules?project_id=" + pid,
    base === "/test-cases",
  );
  const versions = useData(
    "/projects/" + pid + "/versions",
    base === "/requirements",
  );
  const team = useData(
    "/projects/" + pid + "/members",
    base === "/requirements" || base === "/defects",
  );
  function select(
    field: string,
    placeholder: string,
    options: { label: string; value: string }[],
  ) {
    return (
      <Select
        allowClear
        showSearch={{ optionFilterProp: "label" }}
        style={{ width: 145 }}
        placeholder={placeholder}
        value={params.get(field) ?? undefined}
        options={options}
        onChange={(value) => change({ [field]: value, page: 1 })}
      />
    );
  }
  const choices = (s: string) =>
    s.split(" ").map((value) => ({ value, label: words[value] || value }));
  return (
    <>
      {states[base] && select("status", "全部状态", choices(states[base]))}
      {base === "/projects" && (
        <>
          {["owner", "version"].map((k, i) => (
            <Input.Search
              key={k + params.get(k)}
              style={{ width: 155 }}
              placeholder={i ? "版本名称" : "项目负责人"}
              defaultValue={params.get(k) ?? ""}
              allowClear
              onSearch={(value) => change({ [k]: value, page: 1 })}
            />
          ))}
          <Checkbox
            checked={params.get("starred") === "true"}
            onChange={(e) =>
              change({ starred: e.target.checked || undefined, page: 1 })
            }
          >
            只看收藏
          </Checkbox>
        </>
      )}
      {base === "/requirements" &&
        select(
          "version_id",
          "版本",
          rows(versions.data).map((r) => ({
            value: str(r.id),
            label: str(r.name),
          })),
        )}
      {["/requirements", "/defects"].includes(base) &&
        select(
          "assignee_id",
          "经办人",
          rows(team.data).map((r) => ({
            value: str(r.user_id),
            label: str((r.employee as Row)?.name ?? r.user_id),
          })),
        )}
      {["/requirements", "/test-cases"].includes(base) &&
        select("priority", "优先级", choices("high medium low"))}
      {base === "/defects" &&
        select("severity", "严重程度", choices("critical high medium low"))}
      {base === "/test-cases" && (
        <>
          <TreeSelect
            style={{ width: 185 }}
            placeholder="按模块筛选"
            treeData={tree([...(modules.data || [])])}
            allowClear
            value={params.get("module") ?? undefined}
            onChange={(module) => change({ module, page: 1 })}
          />
          {!["viewer", "product"].includes(me.role!) && (
            <Button onClick={() => set("")}>批量导入</Button>
          )}
          <Modal
            title="导入待评审用例"
            open={draft !== undefined}
            onCancel={() => set(undefined)}
            onOk={async () => {
              const lines = draft?.split(/\r?\n/).filter((l) => l.trim()) || [];
              if (
                !lines.length ||
                lines.length > 500 ||
                lines.some(
                  (l) =>
                    l.split("\t").length > 5 ||
                    !l.split("\t")[0].trim() ||
                    (l.split("\t")[4] && !/^\d+$/.test(l.split("\t")[4])),
                )
              )
                return message.error(
                  "请输入 1 至 500 行有效数据，需求编号应为数字",
                );
              const cases = lines.map((l) => {
                const [title, module, action, expected_result, id] =
                  l.split("\t");
                return {
                  title,
                  module,
                  action,
                  expected_result,
                  requirement_id: id ? Number(id) : undefined,
                };
              });
              if (
                await run("/test-cases/import-batch", "POST", {
                  project_id: pid,
                  cases,
                })
              ) {
                set(undefined);
                change({
                  page: 1,
                  status: "pending_review",
                  module: undefined,
                  priority: undefined,
                  q: undefined,
                });
              }
            }}
          >
            <p>
              从表格复制，按列粘贴标题、模块路径、操作、预期结果、需求编号。仅标题必填，每行一条，最多
              500 条。
            </p>
            <Input.TextArea
              rows={9}
              value={draft}
              onChange={(e) => set(e.target.value)}
              placeholder="示例模块路径　交易/订单/支付"
            />
          </Modal>
        </>
      )}
    </>
  );
}
