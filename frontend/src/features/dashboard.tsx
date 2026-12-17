import { Button, Empty } from "antd";
import { useProject } from "@/components/workspace";
import { ProjectOverview } from "./overview";
export default function Dashboard() {
  const { pid, link, me } = useProject();
  if (!pid)
    return (
      <div className="panel">
        <Empty
          description={
            me.admin
              ? "创建第一个项目，开始管理需求与测试"
              : "请联系管理员加入项目"
          }
        >
          {me.admin && (
            <Button type="primary" href="/projects/create">
              新建项目
            </Button>
          )}
        </Empty>
      </div>
    );
  return (
    <>
      <div className="bar">
        <Button
          type="primary"
          disabled={["viewer", "developer"].includes(me.role!)}
          href={link("/requirements/create")}
        >
          新建需求
        </Button>
        <Button
          disabled={["viewer", "product"].includes(me.role!)}
          href={link("/ai-testcase/generate")}
        >
          生成测试用例
        </Button>
        <Button href={link("/projects/" + pid)}>项目详情</Button>
        <Button href={link("/test-cases/strategies")}>开始测试</Button>
      </div>
      <ProjectOverview personal />
    </>
  );
}
