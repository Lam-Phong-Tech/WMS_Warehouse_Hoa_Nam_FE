import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SkuMisaFilter } from "@/modules/master-data/types/mvp-master.types";
import {
  bulkCreateSkusFromMisa,
  getMisaUnlinkedItems,
  getSkuAccountingProfile,
  getSkuMisaLinks,
  getSkuMisaStatus,
  pushSkuToMisa,
} from "@/modules/master-data/services/sku-misa.service";
import { misaPendingRefetch } from "@/modules/master-data/services/misa-pending";

/** Query MISA AMIS của màn Danh sách SKU — xem components/SkuMisa.tsx. */
export const skuMisaKeys = {
  all: ["sku-misa"] as const,
  status: () => [...skuMisaKeys.all, "status"] as const,
  links: (ids: string[]) => [...skuMisaKeys.all, "links", ids] as const,
  unlinked: (q: string, page: number, perPage: number) =>
    [...skuMisaKeys.all, "unlinked", q, page, perPage] as const,
  items: (connection: string, q: string, withoutSku: boolean) =>
    [...skuMisaKeys.all, "items", connection, q, withoutSku] as const,
};

/**
 * Hồ sơ kế toán của SKU đang sửa. Không cache lâu: mỗi lần mở form phải đọc
 * version mới nhất, nếu không lần lưu sau sẽ bị 412.
 */
export function useSkuAccountingProfile(skuId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...skuMisaKeys.all, "accounting-profile", skuId] as const,
    queryFn: () => getSkuAccountingProfile(skuId),
    enabled: enabled && Boolean(skuId),
    staleTime: 0,
    retry: false,
  });
}

/** Làm mới mọi query MISA của màn SKU (nhãn, tab chưa có SKU). */
export function useRefreshSkuMisa() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: skuMisaKeys.all });
}

/** Tab "Có trên MISA, chưa có SKU" (GĐ5). */
export function useMisaUnlinkedItems(
  params: { q: string; page: number; perPage: number },
  enabled: boolean,
) {
  return useQuery({
    queryKey: skuMisaKeys.unlinked(params.q, params.page, params.perPage),
    queryFn: () =>
      getMisaUnlinkedItems({
        q: params.q,
        page: params.page,
        per_page: params.perPage,
      }),
    enabled,
    staleTime: 30_000,
    retry: false,
    placeholderData: (previous) => previous,
  });
}

/** Tạo SKU nháp hàng loạt; xong thì làm mới tab và danh sách SKU. */
export function useBulkCreateFromMisa(onCreated?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: bulkCreateSkusFromMisa,
    onSettled: () => {
      onCreated?.();
      return queryClient.invalidateQueries({ queryKey: skuMisaKeys.all });
    },
  });
}

/** Gửi SKU sang MISA; xong thì làm mới nhãn MISA của danh sách. */
export function usePushSkuToMisa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      skuId,
      connections,
    }: {
      skuId: string;
      connections: string[];
    }) => pushSkuToMisa(skuId, connections),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: skuMisaKeys.all }),
  });
}

export function useSkuMisaStatus(enabled = true) {
  return useQuery({
    queryKey: skuMisaKeys.status(),
    queryFn: getSkuMisaStatus,
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}

/** Liên kết của các SKU trên trang hiện tại: một request cho cả trang. */
export function useSkuMisaLinks(skuIds: string[]) {
  const queryClient = useQueryClient();
  const ids = useMemo(() => [...new Set(skuIds)].sort(), [skuIds]);
  const query = useQuery({
    queryKey: skuMisaKeys.links(ids),
    queryFn: () => getSkuMisaLinks(ids),
    enabled: ids.length > 0,
    staleTime: 30_000,
    retry: false,
    refetchInterval: ({ state }) =>
      misaPendingRefetch(Object.values(state.data ?? {}).flat()),
  });
  // Vừa hết mục chờ: giờ đồng bộ và danh sách đang lọc theo trạng thái MISA cũng đã cũ.
  const waiting = Object.values(query.data ?? {})
    .flat()
    .some((link) => link.state === "PENDING");
  useEffect(() => {
    if (!waiting) return;
    return () => {
      void queryClient.invalidateQueries({ queryKey: skuMisaKeys.status() });
      void queryClient.invalidateQueries({ queryKey: ["mvp-master"] });
    };
  }, [waiting, queryClient]);
  return query;
}

type Copy = (vi: string, en: string) => string;

export function skuMisaFilterOptions(copy: Copy) {
  const label = (vi: string, en: string) => `MISA: ${copy(vi, en)}`;
  return [
    { value: "LINKED", label: label("Đã liên kết", "Linked") },
    { value: "PENDING", label: label("Chờ MISA tạo", "Waiting for MISA") },
    { value: "FAILED", label: label("Gửi MISA lỗi", "MISA push failed") },
    { value: "DIFF", label: label("Lệch với MISA", "Differs from MISA") },
    { value: "MISSING", label: label("MISA đã xoá", "Deleted on MISA") },
    { value: "NONE", label: label("Chưa liên kết", "Not linked") },
  ] satisfies Array<{ value: SkuMisaFilter; label: string }>;
}
