import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
export type Row = Record<string, unknown>;
export type Session = {
  user: string;
  user_id: number;
  admin: boolean;
  must_reset?: boolean;
  role?: string;
};
export function rows(value: unknown): Row[] {
  if (Array.isArray(value)) return value;
  const data = value as Row | undefined;
  for (const key of [
    "items",
    "list",
    "tasks",
    "records",
    "skills",
    "configs",
    "data",
  ])
    if (Array.isArray(data?.[key])) return data[key] as Row[];
  return [];
}
export function query(path: string, params: Row) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params))
    if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  return qs.size ? path + "?" + qs : path;
}
const envelope = z.object({
  code: z.number(),
  msg: z.string().optional(),
  data: z.unknown(),
});
export async function api<T = Row>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const form = body instanceof FormData;
  const response = await fetch("/api" + path, {
    method,
    cache: "no-store",
    headers: {
      "X-TestPilot": "1",
      ...(!form && body ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? body : JSON.stringify(body),
    signal,
  });
  if (response.status === 401 && location.pathname !== "/login")
    location.replace("/login");
  if (response.ok && path.startsWith("/tasks/exports/"))
    return (await response.blob()) as T;
  const raw = await response.json().catch(() => null);
  const result = envelope.safeParse(raw);
  if (!response.ok || !result.success || result.data.code !== 0)
    throw new Error(
      raw?.msg ||
        (typeof raw?.detail === "string"
          ? raw.detail
          : "请求失败，请检查输入与网络连接"),
    );
  return result.data.data as T;
}
export function useData<T = Row>(path: string, enabled = true) {
  return useQuery({
    queryKey: [path],
    queryFn: ({ signal }) => api<T>(path, "GET", undefined, signal),
    enabled: enabled && !!path,
  });
}
export function str(value: unknown) {
  return value == null ? "" : String(value);
}

// Fetch all choices, including projects and cases beyond the first page.
export function useChoices(path: string, enabled = true) {
  return useQuery({
    queryKey: ["choices", path],
    enabled,
    queryFn: async ({ signal }) => {
      const all: Row[] = [];
      for (let page = 1; ; page++) {
        const result = await api(
          path +
            (path.includes("?") ? "&" : "?") +
            "page_size=100&page=" +
            page,
          "GET",
          undefined,
          signal,
        );
        const batch = rows(result);
        all.push(...batch);
        if (
          !batch.length ||
          !result.total ||
          all.length >= Number(result.total)
        )
          return all;
      }
    },
  });
}
