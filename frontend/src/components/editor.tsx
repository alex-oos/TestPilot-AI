import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Button, Upload, App } from "antd";
import Image from "@tiptap/extension-image";
import { useProject } from "./workspace";
import { api, str } from "@/lib/api";
export default function Rich({
  value,
  onChange,
}: {
  value?: string;
  onChange?: (html: string) => void;
}) {
  const { pid } = useProject(),
    { message } = App.useApp();
  const editor = useEditor({
    extensions: [StarterKit, Image],
    immediatelyRender: false,
    content: value ?? "",
    onUpdate: ({ editor }) => onChange?.(editor.getHTML()),
  });
  return (
    <div className="panel">
      <Button
        size="small"
        onClick={() => editor?.chain().focus().toggleBold().run()}
      >
        加粗
      </Button>{" "}
      <Button
        size="small"
        onClick={() => editor?.chain().focus().toggleBulletList().run()}
      >
        列表
      </Button>
      <Upload
        showUploadList={false}
        accept="image/png,image/jpeg,image/gif"
        beforeUpload={async (file) => {
          const data = new FormData();
          data.append("file", file);
          try {
            const r = await api(
              "/defects/upload/image?project_id=" + pid,
              "POST",
              data,
            );
            editor
              ?.chain()
              .focus()
              .setImage({ src: str(r.url) })
              .run();
          } catch (e) {
            message.error((e as Error).message);
          }
          return false;
        }}
      >
        <Button size="small">上传截图</Button>
      </Upload>
      <EditorContent editor={editor} />
    </div>
  );
}
