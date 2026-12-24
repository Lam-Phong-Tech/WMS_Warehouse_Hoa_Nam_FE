import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, type MemoryRouterProps } from "react-router-dom";

/** MemoryRouter kèm QueryClient, cho test tự gọi `render`/`rerender`. */
export function QueryMemoryRouter(props: MemoryRouterProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter {...props} />
    </QueryClientProvider>
  );
}
