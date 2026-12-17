// @vitest-environment jsdom
import React from "react";
import { it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { modules, resolve } from "../src/lib/modules";
import { query, rows } from "../src/lib/api";
it("matches nested routes before detail IDs", () => {
  expect(resolve("/test-cases/strategies/4")?.mod.url).toBe("/test-executions");
  expect(resolve("/test-cases/reports/12")?.id).toBe("12");
  expect(resolve("/ai-testcase/task/abc-12")?.base).toBe("/ai-testcase/tasks");
  expect(resolve("/projects/1/2")).toBeUndefined();
  for (const base of Object.keys(modules))
    expect(resolve(base)?.base).toBe(base);
});
it("encodes filters and unpacks page data", () => {
  expect(query("/projects", { q: "a&b", page: 1, skip: undefined })).toBe(
    "/projects?q=a%26b&page=1",
  );
  expect(rows({ items: [{ id: 2 }] })).toEqual([{ id: 2 }]);
});
it("renders the step action", async () => {
  const { default: Login } = await import("../src/app/login/page");
  const { QueryClientProvider, QueryClient } =
    await import("@tanstack/react-query");
  Object.defineProperty(window, "matchMedia", {
    value: () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Login />
    </QueryClientProvider>,
  );
  expect(screen.getByRole("heading").textContent).toContain("登录");
});
