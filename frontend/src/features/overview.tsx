import {
  Alert,
  Button,
  Card,
  Empty,
  Skeleton,
  Statistic,
  Tabs,
  Tag,
} from "antd";
import Link from "next/link";
import { useProject } from "@/components/workspace";
import { useData } from "@/lib/api";
import { words } from "@/lib/modules";

type Preview = {
  total: number;
  items: { id: number; title: string; status: string }[];
};
type Quality = Record<"cases" | "plans" | "defects", Preview>;
type Overview = Record<
  "requirements" | "plans" | "defects" | "risks" | "uncovered" | "latest",
  Preview
> & { counts: Record<keyof typeof routes, number> };
const routes = {
  requirements: ["需求", "/requirements"],
  cases: ["测试用例", "/test-cases"],
  plans: ["执行计划", "/test-cases/strategies"],
  defects: ["缺陷", "/defects"],
} as const;
type Section = [string, keyof typeof routes, Preview, string];

function PreviewTabs({
  title,
  sections,
}: {
  title: string;
  sections: Section[];
}) {
  const { link } = useProject();
  return (
    <Card title={title} size="small" className="min-w-0">
      <Tabs
        size="small"
        items={sections.map(([label, key, data, empty]) => ({
          key: label,
          label: label + " · " + data.total,
          children: !data.total ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} />
          ) : (
            <>
              {data.items.map((item) => (
                <Link
                  key={item.id}
                  className="flex items-center gap-3 border-b border-slate-100 py-3 hover:bg-slate-50"
                  href={link(routes[key][1] + "/" + item.id)}
                >
                  <span className="text-xs text-slate-500">#{item.id}</span>
                  <span className="flex-1 truncate" title={item.title}>
                    {item.title}
                  </span>
                  <Tag
                    color={
                      key === "defects" && item.status !== "closed"
                        ? "volcano"
                        : "blue"
                    }
                  >
                    {words[item.status] ?? item.status}
                  </Tag>
                </Link>
              ))}
              {data.total > data.items.length && (
                <p className="mt-3 text-xs text-slate-500">
                  仅展示最新 {data.items.length} 条，共 {data.total} 条
                </p>
              )}
            </>
          ),
        }))}
      />
    </Card>
  );
}

function Retry({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <Alert
      type="error"
      title={error.message}
      action={
        <Button size="small" onClick={() => retry()}>
          重试
        </Button>
      }
    />
  );
}

export function ProjectOverview({ personal = false }: { personal?: boolean }) {
  const { pid, link } = useProject();
  const { data, error, refetch } = useData<Overview>(
    "/projects/" + pid + "/overview",
    !!pid,
  );
  if (error) return <Retry error={error} retry={refetch} />;
  if (!data) return <Skeleton active />;
  return (
    <>
      <div className="metrics">
        {(Object.keys(routes) as (keyof typeof routes)[]).map((key) => (
          <Link href={link(routes[key][1])} key={key}>
            <Card hoverable>
              <Statistic title={routes[key][0]} value={data.counts[key]} />
            </Card>
          </Link>
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {personal && (
          <PreviewTabs
            title="我的待办"
            sections={(
              [
                [
                  "负责需求",
                  "requirements",
                  data.requirements,
                  "当前项目没有分配给你的待跟进需求",
                ],
                ["待执行", "plans", data.plans, "没有待完成的测试计划"],
                ["待关闭", "defects", data.defects, "没有待关闭的缺陷"],
              ] satisfies Section[]
            ).sort((a, b) => Number(!!b[2].total) - Number(!!a[2].total))}
          />
        )}
        <PreviewTabs
          title="项目风险"
          sections={[
            ["高危缺陷", "defects", data.risks, "没有未关闭的严重或高等级缺陷"],
            [
              "未关联用例",
              "requirements",
              data.uncovered,
              "没有缺少用例的需求",
            ],
          ]}
        />
        <div className={personal ? "xl:col-span-2 min-w-0" : "min-w-0"}>
          <PreviewTabs
            title="最新需求"
            sections={[
              [
                "全部需求",
                "requirements",
                data.latest,
                "点击新建需求，开始记录项目工作",
              ],
            ]}
          />
        </div>
      </div>
    </>
  );
}

export function RequirementQuality({ id }: { id: number }) {
  const { data, error, refetch } = useData<Quality>(
    "/requirements/" + id + "/quality",
  );
  if (error) return <Retry error={error} retry={refetch} />;
  if (!data) return <Skeleton active />;
  return (
    <PreviewTabs
      title="需求质量追踪"
      sections={[
        [
          "关联用例",
          "cases",
          data.cases,
          "暂无关联用例，可生成用例或在用例管理中关联此需求",
        ],
        ["执行计划", "plans", data.plans, "暂无包含关联用例的执行计划"],
        ["关联缺陷", "defects", data.defects, "暂无关联缺陷"],
      ]}
    />
  );
}
