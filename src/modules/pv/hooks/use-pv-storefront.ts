import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  pvKeys,
  shouldRetryPublic,
  usePvProducts,
} from "@/modules/pv/hooks/use-pv";
import { getPvProduct } from "@/modules/pv/services/pv-public.service";
import {
  getStoreCategories,
  getStoreConfig,
  getStoreProduct,
  getStoreProducts,
  getStoreProductsByIds,
  getStoreRelated,
} from "@/modules/pv/services/pv-storefront.service";
import type { PvProductQuery } from "@/modules/pv/types/pv.types";
import type { PvStoreProduct } from "@/modules/pv/types/pv-storefront.types";

const key = (...parts: unknown[]) => [...pvKeys.all, "storefront", ...parts];

/** Cấu hình và danh mục đổi rất ít, không phải hỏi lại mỗi lần đổi tab. */
const STATIC_STALE_MS = 5 * 60_000;

export function useStoreConfig() {
  return useQuery({
    queryKey: key("config"),
    queryFn: getStoreConfig,
    retry: shouldRetryPublic,
    staleTime: STATIC_STALE_MS,
  });
}

export function useStoreCategories() {
  return useQuery({
    queryKey: key("categories"),
    queryFn: getStoreCategories,
    retry: shouldRetryPublic,
    staleTime: STATIC_STALE_MS,
  });
}

export function useStoreFeatured(limit: number) {
  return useQuery({
    queryKey: key("featured", limit),
    queryFn: () => getStoreProducts({ sort: "featured", limit }),
    retry: shouldRetryPublic,
  });
}

/**
 * `/pv/products` lọc theo UUID nhóm hàng, còn `/public/categories` chỉ trả mã nhóm.
 * Lấy UUID từ một sản phẩm bất kỳ của nhóm; `null` là nhóm không còn sản phẩm nào.
 */
export function useCategoryId(code: string) {
  return useQuery({
    queryKey: key("category-id", code),
    queryFn: async () => {
      const [first] = await getStoreProducts({ category: code, limit: 1 });
      return first ? (await getPvProduct(first.id)).data.category_id : null;
    },
    enabled: code !== "",
    retry: shouldRetryPublic,
    staleTime: STATIC_STALE_MS,
  });
}

/** Ảnh đại diện cho nhóm hàng không có ảnh đóng gói sẵn: lấy từ sản phẩm của nhóm. */
export function useCategoryCovers(codes: string[]): Map<string, string> {
  const results = useQueries({
    queries: codes.map((code) => ({
      queryKey: key("category-cover", code),
      queryFn: async () => {
        const products = await getStoreProducts({ category: code, limit: 4 });
        return products.flatMap((product) => product.images)[0]?.url ?? null;
      },
      retry: shouldRetryPublic,
      staleTime: STATIC_STALE_MS,
    })),
  });
  return new Map(
    codes.flatMap((code, index) => {
      const url = results[index]?.data;
      return url ? [[code, url] as const] : [];
    }),
  );
}

/**
 * Danh sách sản phẩm: `/pv/products` cho tồn kho, bộ lọc và phân trang, rồi hỏi
 * giá App PV theo đúng các mã vừa nhận. Lỗi giá không làm hỏng danh sách.
 */
export function useStoreList(query: PvProductQuery, enabled = true) {
  const products = usePvProducts(query, enabled);
  const ids = useMemo(
    () => (products.data?.data ?? []).map((product) => product.sku_id),
    [products.data],
  );
  const prices = useStorePrices(ids);
  return { products, prices };
}

export function useStorePrices(ids: string[]) {
  const result = useQuery({
    queryKey: key("by-ids", ids),
    queryFn: () => getStoreProductsByIds(ids),
    enabled: ids.length > 0,
    retry: shouldRetryPublic,
  });
  const byId = useMemo(
    () => new Map((result.data ?? []).map((item) => [item.id, item])),
    [result.data],
  );
  return { byId, isReady: result.isSuccess, isError: result.isError };
}

/** Chi tiết theo slug, dùng cho hai thông số chính trên banner. */
export function useStoreSpecs(products: PvStoreProduct[]) {
  return useQueries({
    queries: products.map(({ slug }) => ({
      queryKey: key("product", slug),
      queryFn: () => getStoreProduct(slug),
      retry: shouldRetryPublic,
      staleTime: STATIC_STALE_MS,
    })),
  });
}

export function useStoreProduct(slug: string | undefined) {
  return useQuery({
    queryKey: key("product", slug),
    queryFn: () => getStoreProduct(slug as string),
    enabled: Boolean(slug),
    retry: shouldRetryPublic,
    staleTime: STATIC_STALE_MS,
  });
}

export function useStoreRelated(slug: string | undefined) {
  return useQuery({
    queryKey: key("related", slug),
    queryFn: () => getStoreRelated(slug as string),
    enabled: Boolean(slug),
    retry: shouldRetryPublic,
  });
}
