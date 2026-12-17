import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  attachSkuToPromotion,
  createPromotion,
  getPromotionCounts,
  listPromotions,
  updatePromotion,
  type PromotionInput,
} from "@/modules/master-data/services/promotion.service";

/** Query khuyến mại của màn Danh sách SKU và form SKU. */
export const promotionKeys = {
  all: ["promotions"] as const,
  forSku: (skuId: string) => [...promotionKeys.all, "sku", skuId] as const,
  search: (keyword: string) =>
    [...promotionKeys.all, "search", keyword] as const,
  counts: (ids: string[]) => [...promotionKeys.all, "counts", ids] as const,
};

/** Chương trình đang gắn với SKU (mục "Chương trình khuyến mại" trong form). */
export function useSkuPromotions(skuId: string, enabled: boolean) {
  return useQuery({
    queryKey: promotionKeys.forSku(skuId),
    queryFn: () => listPromotions({ sku_id: skuId }),
    enabled: enabled && Boolean(skuId),
    staleTime: 0,
    retry: false,
  });
}

/** Tìm chương trình có sẵn để gắn vào SKU. */
export function usePromotionSearch(keyword: string, enabled: boolean) {
  return useQuery({
    queryKey: promotionKeys.search(keyword),
    queryFn: () => listPromotions({ keyword: keyword || undefined }),
    enabled,
    staleTime: 30_000,
    retry: false,
  });
}

/** Cột "Khuyến mại" của danh sách: số chương trình theo SKU trên trang. */
export function usePromotionCounts(skuIds: string[], enabled = true) {
  const ids = useMemo(
    () => [...new Set(skuIds.filter(Boolean))].sort(),
    [skuIds],
  );
  return useQuery({
    queryKey: promotionKeys.counts(ids),
    queryFn: () => getPromotionCounts(ids),
    enabled: enabled && ids.length > 0,
    staleTime: 60_000,
    retry: false,
  });
}

export function useSavePromotion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      version,
      input,
    }: {
      id?: string;
      version?: number;
      input: PromotionInput;
    }) =>
      id ? updatePromotion(id, version ?? 1, input) : createPromotion(input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: promotionKeys.all }),
  });
}

export function useAttachSkuToPromotion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, skuId }: { id: string; skuId: string }) =>
      attachSkuToPromotion(id, skuId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: promotionKeys.all }),
  });
}
