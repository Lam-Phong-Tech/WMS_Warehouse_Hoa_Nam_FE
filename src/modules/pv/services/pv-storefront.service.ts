import { publicHttp } from "@/shared/api/public-http";
import { PV_STOREFRONT_ENDPOINTS as API } from "@/modules/pv/services/pv-endpoints";
import type {
  PvStoreCategory,
  PvStoreConfig,
  PvStoreProduct,
} from "@/modules/pv/types/pv-storefront.types";

/** BE từ chối (400) khi hỏi quá 50 id trong một lượt. */
const MAX_IDS = 50;

export async function getStoreConfig(): Promise<PvStoreConfig> {
  return (await publicHttp.get<PvStoreConfig>(API.CONFIG)).data ?? {};
}

export async function getStoreCategories(): Promise<PvStoreCategory[]> {
  const result = await publicHttp.get<{ items?: PvStoreCategory[] }>(
    API.CATEGORIES,
  );
  return result.data?.items ?? [];
}

export async function getStoreProducts(params: {
  category?: string;
  sort?: "featured";
  limit: number;
}): Promise<PvStoreProduct[]> {
  const result = await publicHttp.get<{ items?: PvStoreProduct[] }>(
    API.PRODUCTS,
    { params },
  );
  return result.data?.items ?? [];
}

export async function getStoreProductsByIds(
  ids: string[],
): Promise<PvStoreProduct[]> {
  if (ids.length === 0) return [];
  const result = await publicHttp.get<{ items?: PvStoreProduct[] }>(
    API.PRODUCTS,
    { params: { ids: ids.slice(0, MAX_IDS).join(",") } },
  );
  return result.data?.items ?? [];
}

export async function getStoreProduct(slug: string): Promise<PvStoreProduct> {
  return (await publicHttp.get<PvStoreProduct>(API.PRODUCT(slug))).data;
}

export async function getStoreRelated(slug: string): Promise<PvStoreProduct[]> {
  const result = await publicHttp.get<{ items?: PvStoreProduct[] }>(
    API.RELATED(slug),
    { params: { limit: 8 } },
  );
  return result.data?.items ?? [];
}
