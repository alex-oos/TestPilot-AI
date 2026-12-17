import { Button, Space } from "antd";
import { HolderOutlined } from "@ant-design/icons";
import { useDraggable, useDroppable } from "@dnd-kit/core";
export function Step({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  const {
      setNodeRef: dragRef,
      transform,
      attributes,
      listeners,
    } = useDraggable({ id: index }),
    { setNodeRef: dropRef, isOver } = useDroppable({ id: index });
  return (
    <div ref={dropRef} style={{ background: isOver ? "#eef2ff" : undefined }}>
      <div
        ref={dragRef}
        style={{
          transform: transform
            ? "translateY(" + transform.y + "px)"
            : undefined,
        }}
      >
        <Space>
          <Button
            aria-label="拖动调整步骤"
            style={{ touchAction: "none", cursor: "grab" }}
            icon={<HolderOutlined />}
            {...attributes}
            {...listeners}
          />
          {children}
        </Space>
      </div>
    </div>
  );
}
