import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.mock("@/modules/master-data/services/supplier-profile.service", () => ({
  lookupSuppliers: vi.fn(),
}));

import { lookupSuppliers } from "@/modules/master-data/services/supplier-profile.service";
import type { CustomerRow } from "@/modules/master-data/services/partner-profile.service";
import { useInboundSupplierSearch } from "./use-inbound-supplier-search";

const rows = [
  {
    id: "SUP-1",
    code: "NCC-001",
    name: "Honda",
    tax_code: "0101234567",
    address: "Số 1 Trần Phú",
    phone: null,
    landline: "02438000000",
    is_customer: true,
  },
] as unknown as CustomerRow[];

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("useInboundSupplierSearch", () => {
  beforeEach(() => {
    vi.mocked(lookupSuppliers).mockReset().mockResolvedValue(rows);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("loads the first active page on mount and maps display names", async () => {
    const { result } = renderHook(() => useInboundSupplierSearch(true), {
      wrapper,
    });

    await waitFor(() =>
      expect(lookupSuppliers).toHaveBeenCalledWith(
        {
          keyword: undefined,
          per_page: 20,
        },
        expect.anything(),
      ),
    );
    await waitFor(() =>
      expect(result.current.options).toEqual([
        {
          value: "SUP-1",
          code: "NCC-001",
          name: "Honda",
          taxCode: "0101234567",
          address: "Số 1 Trần Phú",
          phone: "02438000000",
          isCustomer: true,
        },
      ]),
    );
  });

  it("debounces typing by 300ms", async () => {
    const { result } = renderHook(() => useInboundSupplierSearch(true), {
      wrapper,
    });
    await waitFor(() => expect(lookupSuppliers).toHaveBeenCalledTimes(1));

    act(() => result.current.onSearch("Hon"));
    expect(lookupSuppliers).toHaveBeenCalledTimes(1);

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    await waitFor(() =>
      expect(lookupSuppliers).toHaveBeenCalledWith(
        {
          keyword: "Hon",
          per_page: 20,
        },
        expect.anything(),
      ),
    );
  });

  it("keeps only the final keyword when typing quickly", async () => {
    const { result } = renderHook(() => useInboundSupplierSearch(true), {
      wrapper,
    });
    await waitFor(() => expect(lookupSuppliers).toHaveBeenCalledTimes(1));
    vi.mocked(lookupSuppliers).mockClear();

    act(() => {
      result.current.onSearch("H");
      result.current.onSearch("Ho");
      result.current.onSearch("Hon");
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    await waitFor(() => expect(lookupSuppliers).toHaveBeenCalledTimes(1));
    expect(lookupSuppliers).toHaveBeenCalledWith(
      {
        keyword: "Hon",
        per_page: 20,
      },
      expect.anything(),
    );
  });

  it("keeps the latest keyword result when responses arrive out of order", async () => {
    type SupplierPage = Awaited<ReturnType<typeof lookupSuppliers>>;
    const deferred = <T,>() => {
      let resolve!: (value: T) => void;
      const promise = new Promise<T>((done) => {
        resolve = done;
      });
      return { promise, resolve };
    };
    const page = (name: string): SupplierPage => [{ ...rows[0], name }];
    const hon = deferred<SupplierPage>();
    const honda = deferred<SupplierPage>();
    vi.mocked(lookupSuppliers).mockImplementation((params) => {
      if (params.keyword === "Hon") return hon.promise;
      if (params.keyword === "Honda") return honda.promise;
      return Promise.resolve(page("BASE"));
    });

    const { result } = renderHook(() => useInboundSupplierSearch(true), {
      wrapper,
    });
    await waitFor(() => expect(result.current.options[0]?.name).toBe("BASE"));

    act(() => result.current.onSearch("Hon"));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    act(() => result.current.onSearch("Honda"));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });

    await act(async () => {
      honda.resolve(page("HONDA"));
      await honda.promise;
    });
    await waitFor(() => expect(result.current.options[0]?.name).toBe("HONDA"));

    await act(async () => {
      hon.resolve(page("HON"));
      await hon.promise;
    });
    await waitFor(() => expect(result.current.options[0]?.name).toBe("HONDA"));
  });

  it("cancels the previous debounce when typing is staggered", async () => {
    const { result } = renderHook(() => useInboundSupplierSearch(true), {
      wrapper,
    });
    await waitFor(() => expect(lookupSuppliers).toHaveBeenCalledTimes(1));
    vi.mocked(lookupSuppliers).mockClear();

    act(() => result.current.onSearch("H"));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    act(() => result.current.onSearch("Ho"));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    act(() => result.current.onSearch("Hon"));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });

    await waitFor(() => expect(lookupSuppliers).toHaveBeenCalledTimes(1));
    expect(lookupSuppliers).toHaveBeenCalledWith(
      {
        keyword: "Hon",
        per_page: 20,
      },
      expect.anything(),
    );
  });
});
