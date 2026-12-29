import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useInvalidateInboundMutation } from "@/modules/inbound/hooks/use-inbound";
import type { UseInboundSupplierSearchResult } from "@/modules/inbound/hooks/use-inbound-supplier-search";
import {
  fetchInboundMisaAccounts,
  fetchInboundMisaSummary,
  resolveInboundMisaDiff,
  saveInboundMisaAccounting,
  searchInboundMisaVendors,
  selectInboundMisaVendor,
  submitInboundMisa,
  type InboundMisaSelectedSupplier,
} from "@/modules/inbound/services/inboundMisaService";
import type { InboundMisaAccountingPayload } from "@/modules/inbound/utils/misaAccounting";

/** Kho nào đang gửi phiếu nhập sang MISA. Lỗi tải = coi như chưa bật, BE vẫn chặn đúng. */
export function useInboundMisaSummary() {
  return useQuery({
    queryKey: ["inbound", "misa-summary"],
    queryFn: fetchInboundMisaSummary,
    staleTime: 60_000,
    retry: false,
  });
}

export function useSubmitInboundMisa() {
  return useInvalidateInboundMutation(
    ({ id, ifMatch }: { id: string; ifMatch: number }) =>
      submitInboundMisa(id, ifMatch),
  );
}

export function useSaveInboundMisaAccounting() {
  return useInvalidateInboundMutation(
    ({
      id,
      payload,
      ifMatch,
    }: {
      id: string;
      payload: InboundMisaAccountingPayload;
      ifMatch: number;
    }) => saveInboundMisaAccounting(id, payload, ifMatch),
  );
}

export function useResolveInboundMisaDiff() {
  return useInvalidateInboundMutation((id: string) =>
    resolveInboundMisaDiff(id),
  );
}

export interface UseInboundMisaVendorSearchResult extends UseInboundSupplierSearchResult {
  /** Đổi lựa chọn (mã đối tượng MISA) thành nhà cung cấp WMS để gắn vào phiếu. */
  select: (value: string) => Promise<InboundMisaSelectedSupplier | null>;
}

/** Tìm nhà cung cấp trong danh mục MISA của kho (đã đồng bộ về WMS). */
export function useInboundMisaVendorSearch(
  warehouseId: string,
  enabled: boolean,
): UseInboundMisaVendorSearchResult {
  const [keyword, setKeyword] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(keyword.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);
  const active = enabled && Boolean(warehouseId);
  const query = useQuery({
    queryKey: ["inbound", "misa-vendors", warehouseId, debounced],
    queryFn: ({ signal }) =>
      searchInboundMisaVendors(warehouseId, debounced, signal),
    enabled: active,
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });
  const vendors = query.data ?? [];

  return {
    options: vendors.map((vendor) => ({
      value: vendor.amisId,
      code: vendor.code,
      name: vendor.name,
      taxCode: vendor.taxCode,
      address: vendor.address,
      phone: vendor.phone,
      isCustomer: vendor.isCustomer,
    })),
    loading: active && query.isFetching,
    error: query.error instanceof Error ? query.error : null,
    retry: () => void query.refetch(),
    onSearch: setKeyword,
    select: async (value) => {
      const vendor = vendors.find((row) => row.amisId === value);
      return vendor ? selectInboundMisaVendor(warehouseId, vendor) : null;
    },
  };
}

/** Danh mục tài khoản MISA của kho. Lỗi tải: ô tài khoản dùng gợi ý sẵn và nhận số gõ tay. */
export function useInboundMisaAccounts(warehouseId: string) {
  return useQuery({
    queryKey: ["inbound", "misa-accounts", warehouseId],
    queryFn: ({ signal }) => fetchInboundMisaAccounts(warehouseId, signal),
    enabled: Boolean(warehouseId),
    staleTime: 60_000,
    retry: false,
  });
}
