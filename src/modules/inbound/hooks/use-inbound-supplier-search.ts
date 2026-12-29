import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { lookupSuppliers } from "@/modules/master-data/services/supplier-profile.service";

export interface InboundSupplierOption {
  value: string;
  /** Rỗng khi nhà cung cấp chưa có mã. */
  code: string;
  name: string;
  taxCode: string;
  address: string;
  phone: string;
  /** Đối tượng này đồng thời là khách hàng. */
  isCustomer: boolean;
}

export interface UseInboundSupplierSearchResult {
  options: InboundSupplierOption[];
  loading: boolean;
  error: Error | null;
  retry: () => void;
  onSearch: (keyword: string) => void;
}

const SEARCH_DEBOUNCE_MS = 300;
const LOOKUP_PAGE_SIZE = 20;

/** Tìm NCC đang hoạt động cho form nhập kho — server-side, có debounce. */
export function useInboundSupplierSearch(
  enabled = true,
): UseInboundSupplierSearchResult {
  const [keyword, setKeyword] = useState("");
  const [debouncedKeyword, setDebouncedKeyword] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedKeyword(keyword.trim()),
      SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const query = useQuery({
    queryKey: ["inbound", "supplier-lookup", debouncedKeyword],
    queryFn: ({ signal }) =>
      lookupSuppliers(
        { keyword: debouncedKeyword || undefined, per_page: LOOKUP_PAGE_SIZE },
        signal,
      ),
    enabled,
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });

  return {
    options: (query.data ?? []).map((row) => ({
      value: row.id,
      code: row.code ?? "",
      name: row.name,
      taxCode: row.tax_code ?? "",
      address: row.address ?? "",
      phone: row.phone || row.landline || "",
      isCustomer: Boolean(row.is_customer),
    })),
    loading: query.isPending || query.isFetching,
    error: query.error instanceof Error ? query.error : null,
    retry: () => {
      void query.refetch();
    },
    onSearch: setKeyword,
  };
}
