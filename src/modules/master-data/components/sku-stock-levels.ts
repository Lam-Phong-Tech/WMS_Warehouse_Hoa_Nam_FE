/**
 * Định mức tồn của SKU: mức chung và mức riêng từng kho.
 * Quy tắc như backend (SkuStockLevelService): ô nào của kho để trống thì lấy ô
 * tương ứng của mức chung. Mức chung áp cho TỪNG kho, không phải tổng các kho.
 */
import { useQuery } from "@tanstack/react-query";
import { http } from "@/shared/api/http";
import { useActiveWarehouses } from "@/shared/data/reference-queries";
import { NUMBER_RULES, checkNumber } from "@/shared/validation/number-rules";

export type StockPair = { min: string; max: string };
/** Ô người dùng đã sửa, theo warehouse_id; kho không có ở đây lấy từ máy chủ. */
export type StockEdits = Record<string, StockPair>;
export type WarehouseStockLevel = {
  warehouse_id: string;
  warehouse_code: string;
  warehouse_name: string;
  warehouse_status?: string;
  can_write?: boolean;
  min_stock: number | null;
  max_stock: number | null;
};
export type WarehouseStockLevelInput = {
  warehouse_id: string;
  min_stock: number | null;
  max_stock: number | null;
};
type Payload = { levels: WarehouseStockLevel[] };

const textOf = (value: number | null | undefined) =>
  value == null ? "" : String(value);
const numberOf = (value: string) =>
  value.trim() === "" ? null : Number(value);

/** `skuId` rỗng = SKU đang tạo: mọi kho được ghi, chưa kho nào có mức riêng. */
export function useSkuStockLevels(skuId: string, enabled = true) {
  const saved = useQuery({
    queryKey: ["sku-warehouse-stock-levels", skuId],
    queryFn: () =>
      http.get<Payload>(`/products/${skuId}/warehouse-stock-levels`),
    enabled: enabled && skuId !== "",
    // Mở lại form phải thấy số vừa lưu, không phải bản cũ trong cache.
    gcTime: 0,
  });
  const warehouses = useActiveWarehouses({ enabled: enabled && skuId === "" });
  const source = skuId ? saved : warehouses;
  const levels: WarehouseStockLevel[] = skuId
    ? (saved.data?.levels ?? []).filter(
        (level) =>
          (level.warehouse_status ?? "ACTIVE") === "ACTIVE" ||
          level.min_stock != null ||
          level.max_stock != null,
      )
    : (warehouses.data ?? []).map((row) => ({
        warehouse_id: String(row.id ?? row.warehouse_id ?? ""),
        warehouse_code: String(row.code ?? row.warehouse_code ?? ""),
        warehouse_name: String(row.name ?? row.warehouse_name ?? ""),
        min_stock: null,
        max_stock: null,
      }));
  return {
    levels,
    loading: source.isLoading,
    failed: source.isError,
    refetch: () => void source.refetch(),
  };
}

export const stockPairOf = (
  level: WarehouseStockLevel,
  edits: StockEdits,
): StockPair =>
  edits[level.warehouse_id] ?? {
    min: textOf(level.min_stock),
    max: textOf(level.max_stock),
  };

export const effectiveStockPair = (
  own: StockPair,
  general: StockPair,
): StockPair => ({
  min: own.min.trim() || general.min.trim(),
  max: own.max.trim() || general.max.trim(),
});

export const stockErrorKey = (warehouseId: string, side: "min" | "max") =>
  `stock.${warehouseId}.${side}`;

/** Lỗi từng ô theo kho; mức chung được form kiểm tra riêng. */
export function warehouseStockErrors(
  general: StockPair,
  levels: WarehouseStockLevel[],
  edits: StockEdits,
  rangeMessage: string,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const level of levels) {
    const own = stockPairOf(level, edits);
    if (!own.min.trim() && !own.max.trim()) continue;
    const min = checkNumber(own.min, NUMBER_RULES.stockMin);
    const max = checkNumber(own.max, NUMBER_RULES.stockMax);
    if (!min.ok) errors[stockErrorKey(level.warehouse_id, "min")] = min.message;
    if (!max.ok) errors[stockErrorKey(level.warehouse_id, "max")] = max.message;
    if (!min.ok || !max.ok) continue;
    const effective = effectiveStockPair(own, general);
    if (
      effective.min &&
      effective.max &&
      Number(effective.max) <= Number(effective.min)
    )
      errors[
        stockErrorKey(level.warehouse_id, own.max.trim() ? "max" : "min")
      ] = rangeMessage;
  }
  return errors;
}

/** Chỉ gửi kho thực sự đổi: người chỉ được ghi một kho vẫn lưu được SKU. */
export function changedStockLevels(
  levels: WarehouseStockLevel[],
  edits: StockEdits,
): WarehouseStockLevelInput[] {
  return levels.flatMap((level) => {
    const own = stockPairOf(level, edits);
    const next = {
      warehouse_id: level.warehouse_id,
      min_stock: numberOf(own.min),
      max_stock: numberOf(own.max),
    };
    return next.min_stock === level.min_stock &&
      next.max_stock === level.max_stock
      ? []
      : [next];
  });
}
