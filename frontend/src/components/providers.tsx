"use client";
import { useState } from "react";
import { App, ConfigProvider } from "antd";
import zh from "antd/locale/zh_CN";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15000,
            retry: false,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  return (
    <ConfigProvider
      locale={zh}
      theme={{
        token: {
          colorPrimary: "#3455dc",
          borderRadius: 8,
          colorText: "#182640",
          fontSize: 14,
          controlHeight: 36,
        },
        components: {
          Table: { headerBg: "#f6f8fc" },
          Menu: { itemSelectedBg: "#edf1ff" },
        },
      }}
    >
      <App>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </App>
    </ConfigProvider>
  );
}
