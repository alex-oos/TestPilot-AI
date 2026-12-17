import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { resolve } from "@/lib/modules";
import { Workspace } from "@/components/workspace";
export default async function Page({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const path = "/" + (await params).path.join("/");
  if (!resolve(path)) notFound();
  if (!(await cookies()).has("tp_session"))
    redirect(
      path === "/dashboard"
        ? "/login"
        : "/login?next=" + encodeURIComponent(path),
    );
  return <Workspace path={path} />;
}
