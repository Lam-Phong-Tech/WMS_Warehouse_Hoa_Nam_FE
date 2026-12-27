import type { PvProduct } from "@/modules/pv/types/pv.types";
import type { PvStoreProduct } from "@/modules/pv/types/pv-storefront.types";

/** Dữ liệu một thẻ, gộp từ `/pv/products` (tồn) và `/public/products` (giá). */
export interface AppItem {
  id: string;
  name: string;
  code: string;
  image?: string;
  /** `undefined` = chưa biết giá; `null` = chưa công bố giá. */
  price?: number | null;
  priceFailed?: boolean;
  inStock: boolean;
  /** Chỉ `/pv/products` có số lượng. */
  quantity?: number;
  unit: string | null;
}

const pickImage = (images: { url: string; is_primary: boolean }[]) =>
  (images.find((image) => image.is_primary) ?? images[0])?.url;

export const itemOfStore = (product: PvStoreProduct): AppItem => ({
  id: product.id,
  name: product.name,
  code: product.primary_code,
  image: pickImage(product.images),
  price: product.price,
  inStock: product.availability === "IN_STOCK",
  unit: product.unit,
});

export const itemOfPv = (
  product: PvProduct,
  prices: {
    byId: Map<string, PvStoreProduct>;
    isReady: boolean;
    isError: boolean;
  },
): AppItem => ({
  id: product.sku_id,
  name: product.display_name,
  code: product.sku_code,
  image: pickImage(product.images),
  // Đã hỏi giá xong mà không có mã này thì coi như chưa công bố giá.
  price:
    prices.byId.get(product.sku_id)?.price ??
    (prices.isReady ? null : undefined),
  priceFailed: prices.isError,
  inStock: product.stock_status === "IN_STOCK",
  quantity: product.available_qty,
  unit: product.unit,
});
