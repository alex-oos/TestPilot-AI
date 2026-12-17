import { useEffect, useRef } from "react";
import MindMap from "simple-mind-map";
import { Row, str } from "@/lib/api";
export default function MapView({ cases }: { cases: Row[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const map = new MindMap({
      el: ref.current,
      readonly: true,
      data: {
        data: { text: "测试用例" },
        children: cases.map((r) => ({
          data: { text: str(r.title) },
          children: [{ data: { text: str(r.expected_result) } }],
        })),
      },
    });
    return () => map.destroy();
  }, [cases]);
  return <div ref={ref} style={{ height: 480, overflow: "hidden" }} />;
}
