import { Button } from "antd";
import { useProject } from "@/components/workspace";
import { Module } from "@/lib/modules";
export function Extras({ open }: { open: (mod: Module) => void }) {
  const { base, mod } = useProject();
  const extra: Record<string, string[][]> = {
    "/api-automation/executions": [
      ["接口结果", "/api-automation/results", "passed failed duration_ms"],
    ],
    "/performance/reports": [
      [
        "性能结果",
        "/performance/results",
        "scenario_id p95_response_ms tps error_rate",
      ],
    ],
    "/api-automation/endpoints": [
      ["环境", "/api-automation/environments", "name base_url"],
      [
        "接口用例",
        "/api-automation/test-cases",
        "name endpoint_id priority description",
      ],
    ],
    "/hr/employees": [["团队", "/hr/teams", "name description"]],
  };
  return (
    <>
      {extra[base]?.map(([title, url, fields]) => (
        <Button key={url} onClick={() => open({ ...mod, title, url, fields })}>
          新建{title}
        </Button>
      ))}
    </>
  );
}
