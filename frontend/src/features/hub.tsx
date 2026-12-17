import {
  Alert,
  Button,
  Card,
  Empty,
  Progress,
  Skeleton,
  Space,
  Statistic,
  Table,
  Tag,
  Tabs,
} from "antd";
import { useState } from "react";
import dayjs from "dayjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useProject } from "@/components/workspace";
import { Row, rows, str, useData } from "@/lib/api";
import { useAction } from "./resource";

export default function Hub() {
  const { pid, base, link, me } = useProject();
  const run = useAction(),
    router = useRouter();
  const [offset, setOffset] = useState(0);
  const today = dayjs(),
    monday = today.subtract((today.day() + 6) % 7, "day").add(offset, "week");
  const path =
    base === "/portfolio"
      ? base
      : "/projects/" +
        pid +
        (base === "/capacity"
          ? "/week?start=" + monday.format("YYYY-MM-DD")
          : base);
  const { data, error, refetch } = useData(path);
  if (error)
    return (
      <Alert
        type="error"
        title={error.message}
        action={<Button onClick={() => refetch()}>重试</Button>}
      />
    );
  if (!data) return <Skeleton active />;
  const items = rows(data);
  if (base === "/portfolio") {
    const sum = (k: string) => items.reduce((n, r) => n + Number(r[k]), 0);
    const metrics = {
      requirements: "需求",
      cases: "用例",
      bugs: "未关缺陷",
      tasks: "生成任务",
      adopted: "采纳任务",
      api_pass: "接口通过",
      api_fail: "接口失败",
      perf_runs: "性能执行",
      p95: "平均 P95 (ms)",
    };
    const trend = rows(data.trend);
    const series = [
      ["requirements", "新增需求", "#4369dc"],
      ["defects", "新增缺陷", "#d97737"],
      ["executions", "完成执行", "#189679"],
    ];
    const max = Math.max(
      1,
      ...trend.flatMap((r) => series.map(([k]) => Number(r[k]))),
    );
    return (
      <>
        <div className="metrics">
          {[
            ["授权项目", items.length],
            ["总需求", sum("requirements")],
            ["未关闭缺陷", sum("bugs")],
            [
              "AI 任务采纳率",
              sum("tasks")
                ? Math.round((sum("adopted") * 100) / sum("tasks")) + "%"
                : "—",
            ],
          ].map(([title, value]) => (
            <Card key={title}>
              <Statistic title={title} value={value} />
            </Card>
          ))}
        </div>
        <Card title="项目组合明细">
          <Table<Row>
            rowKey="id"
            dataSource={items}
            scroll={{ x: 1100 }}
            columns={[
              {
                title: "项目",
                fixed: "start",
                width: 190,
                render: (_, r) => (
                  <Link href={"/projects/" + r.id + "?project=" + r.id}>
                    {str(r.name)}
                  </Link>
                ),
              },
              ...Object.entries(metrics).map(([dataIndex, title]) => ({
                title,
                dataIndex,
                render: (v: unknown) => str(v) || "—",
              })),
            ]}
          />
          <small>
            采纳率按至少有一条评审用例入库的任务占全部生成任务的比例计算。性能列为采样点
            P95 的平均值。
          </small>
        </Card>
        <Card className="mt-4" title="近 30 天趋势 · 有活动的日期">
          <Table<Row>
            rowKey="day"
            dataSource={[...trend].reverse()}
            columns={[
              { title: "日期", dataIndex: "day", width: 130 },
              ...series.map(([dataIndex, title, color]) => ({
                title,
                dataIndex,
                render: (v: number) => (
                  <Progress
                    percent={(v * 100) / max}
                    strokeColor={color}
                    format={() => String(v)}
                  />
                ),
              })),
            ]}
          />
        </Card>
      </>
    );
  }
  if (base === "/capacity")
    return (
      <Card
        title={monday.format("YYYY-MM-DD") + " 起 · 每日容量 8 小时"}
        extra={
          <Space>
            <Button onClick={() => setOffset(offset - 1)}>上周</Button>
            <Button onClick={() => setOffset(0)}>本周</Button>
            <Button onClick={() => setOffset(offset + 1)}>下周</Button>
          </Space>
        }
      >
        <Table<Row>
          rowKey="id"
          dataSource={items}
          scroll={{ x: 1150 }}
          columns={[
            { title: "成员", dataIndex: "name", fixed: "start", width: 110 },
            ...(data.days as string[]).map((day, i) => ({
              title: "周" + "一二三四五六日"[i] + " " + day.slice(5),
              key: day,
              render: (_: unknown, r: Row) => {
                const slot = (
                  r.days as Record<
                    string,
                    { hours: number; other: number; titles: string[] }
                  >
                )[day];
                return slot ? (
                  <>
                    <Tag color={slot.hours > 8 ? "red" : "blue"}>
                      {slot.hours > 8 ? "超载 " : ""}
                      {+slot.hours.toFixed(2)} h
                    </Tag>
                    {slot.titles.map((t, i) => (
                      <div key={i}>{t}</div>
                    ))}
                    {slot.other > 0 && <small>其他占用 {slot.other} h</small>}
                  </>
                ) : (
                  "—"
                );
              },
            })),
          ]}
        />
        <small>未填写时长时按起止时间计算，无法计算时按 8 小时计。</small>
      </Card>
    );
  if (base === "/inbox") {
    const due = rows(data.due);
    const list = (a: Row[]) =>
      a.length ? (
        <div>
          {a.map((r, i) => (
            <div className="flex gap-3 py-3" key={i}>
              <Tag color={r.kind === "已延期" ? "red" : "blue"}>
                {str(r.kind)}
              </Tag>
              <Link href={link("/" + r.route + "/" + r.id)}>
                {str(r.title)}
              </Link>
              <span>
                {str(r.owner)} {str(r.deadline)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <Empty description="暂无提醒" />
      );
    return (
      <Card
        title="当前项目动态"
        extra={<Button onClick={() => refetch()}>刷新</Button>}
      >
        <Tabs
          items={[
            {
              key: "mine",
              label: "我的指派与到期提醒",
              children: list([
                ...due.filter((r) => r.mine),
                ...items.filter((r) => str(r.kind).endsWith("指派")),
              ]),
            },
            {
              key: "team",
              label: "提测与退回",
              children: list(
                items.filter((r) => !str(r.kind).endsWith("指派")),
              ),
            },
            { key: "delay", label: "延期与即将到期", children: list(due) },
          ]}
        />
      </Card>
    );
  }
  const risks = rows(data.risks);
  return (
    <>
      <Card title="项目发布检查单">
        <Alert
          type={risks.length ? "error" : "success"}
          title={
            risks.length
              ? "高危缺陷未关闭，发布需项目管理员记录例外原因"
              : "当前没有阻断发布的高危缺陷"
          }
        />
        {risks.map((r) => (
          <p key={str(r.id)}>
            <Link href={link("/defects/" + r.id)}>
              #{str(r.id)} {str(r.title)}
            </Link>
          </p>
        ))}
        <Space className="mt-4">
          <Tag>待评审用例 {str(data.pending)}</Tag>
          <Tag>最近失败或阻塞 {str(data.failed)}</Tag>
        </Space>
      </Card>
      <Card title="版本回归集" className="mt-4">
        <Table<Row>
          rowKey="id"
          dataSource={items}
          columns={[
            { title: "版本", dataIndex: "name" },
            {
              title: "可执行用例",
              render: (_, r) => (r.cases as number[]).length,
            },
            {
              title: "操作",
              render: (_, r) => (
                <Button
                  disabled={
                    !(r.cases as number[]).length ||
                    ["viewer", "product"].includes(me.role!)
                  }
                  onClick={async () => {
                    const plan = await run("/test-executions", "POST", {
                      title: r.name + " 回归",
                      project_id: pid,
                      case_ids: r.cases,
                    });
                    if (plan?.id)
                      router.push(link("/test-cases/strategies/" + plan.id));
                  }}
                >
                  创建回归计划
                </Button>
              ),
            },
          ]}
        />
      </Card>
    </>
  );
}
