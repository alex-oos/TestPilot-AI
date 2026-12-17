import { Calendar, Tag, Tooltip } from "antd";
import { useData, str, rows, Row } from "@/lib/api";
import dayjs from "dayjs";
import "dayjs/locale/zh-cn";
export function Schedule({ entries }: { entries: Row[] }) {
  const people = useData("/hr/employees");
  const names = new Map(rows(people.data).map((e) => [e.id, str(e.name)]));
  const byDate = new Map<string, Row[]>();
  for (const r of entries) {
    const date = str(r.schedule_date);
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date)!.push(r);
  }
  return (
    <Calendar
      defaultValue={dayjs().locale("zh-cn")}
      cellRender={(date, info) =>
        info.type === "date"
          ? (byDate.get(date.format("YYYY-MM-DD")) || []).map((r) => (
              <div key={str(r.id)}>
                <Tooltip
                  title={[
                    names.get(r.employee_id),
                    r.title,
                    r.start_time,
                    r.end_time,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <Tag color="blue">
                    {names.get(r.employee_id)} · {str(r.title)}
                  </Tag>
                </Tooltip>
              </div>
            ))
          : info.originNode
      }
    />
  );
}
