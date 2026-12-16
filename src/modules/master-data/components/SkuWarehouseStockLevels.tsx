/**
 * Hai kho HN/HCM — B5: định mức tồn min/max theo từng kho cho một SKU.
 * API: GET/PUT /products/{id}/warehouse-stock-levels (backend B4).
 * Kho chưa đặt riêng dùng định mức chung của SKU; để trống cả hai ô = bỏ mức riêng.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { http } from "@/shared/api/http";

type Level = {
  warehouse_id: string;
  warehouse_code: string;
  warehouse_name: string;
  min_stock: number | null;
  max_stock: number | null;
  effective_min_stock: number | null;
  effective_max_stock: number | null;
  source: "WAREHOUSE" | "SKU_DEFAULT";
};
type Payload = { sku_id: string; levels: Level[] };
type Draft = Record<string, { min: string; max: string }>;

const toNumber = (value: string): number | null =>
  value.trim() === "" ? null : Number(value);

export function SkuWarehouseStockLevels({
  skuId,
  canManage,
  copy,
}: {
  skuId: string;
  canManage: boolean;
  copy: (vi: string, en: string) => string;
}) {
  const queryClient = useQueryClient();
  const key = ["sku-warehouse-stock-levels", skuId];
  const query = useQuery({
    queryKey: key,
    queryFn: () => http.get<Payload>(`/products/${skuId}/warehouse-stock-levels`),
  });
  // Chỉ giữ ô người dùng đã sửa; ô chưa sửa lấy từ dữ liệu máy chủ.
  const [edits, setEdits] = useState<Draft>({});
  const draft: Draft = {};
  for (const level of query.data?.levels ?? []) {
    draft[level.warehouse_id] = edits[level.warehouse_id] ?? {
      min: level.min_stock == null ? "" : String(level.min_stock),
      max: level.max_stock == null ? "" : String(level.max_stock),
    };
  }

  const save = useMutation({
    mutationFn: () =>
      http.put<Payload>(`/products/${skuId}/warehouse-stock-levels`, {
        levels: Object.entries(draft).map(([warehouse_id, v]) => ({
          warehouse_id,
          min_stock: toNumber(v.min),
          max_stock: toNumber(v.max),
        })),
      }),
    onSuccess: () => {
      toast.success(copy("Đã lưu định mức theo kho.", "Warehouse stock levels saved."));
      setEdits({});
      void queryClient.invalidateQueries({ queryKey: key });
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : "";
      toast.error(message || copy("Không lưu được định mức.", "Could not save stock levels."));
    },
  });

  const levels = query.data?.levels ?? [];
  const invalid = Object.values(draft).some((v) => {
    const min = toNumber(v.min);
    const max = toNumber(v.max);
    return (
      (min != null && (Number.isNaN(min) || min < 0)) ||
      (max != null && (Number.isNaN(max) || max < 0)) ||
      (min != null && max != null && min > max)
    );
  });

  if (query.isError) {
    return (
      <p role="alert">
        {copy("Không tải được định mức theo kho.", "Could not load warehouse stock levels.")}
      </p>
    );
  }
  if (levels.length === 0) {
    return null;
  }

  return (
    <section className="hn-sku-detail-section" aria-label={copy("Định mức theo kho", "Stock levels by warehouse")}>
      <h3>{copy("ĐỊNH MỨC THEO KHO", "STOCK LEVELS BY WAREHOUSE")}</h3>
      <p>
        {copy(
          "Để trống thì kho dùng định mức chung của sản phẩm.",
          "Leave blank to use the product's default level.",
        )}
      </p>
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className="text-left">{copy("Kho", "Warehouse")}</th>
            <th className="text-left">{copy("Tồn tối thiểu", "Min stock")}</th>
            <th className="text-left">{copy("Tồn tối đa", "Max stock")}</th>
            <th className="text-left">{copy("Đang áp dụng", "In effect")}</th>
          </tr>
        </thead>
        <tbody>
          {levels.map((level) => {
            const row = draft[level.warehouse_id] ?? { min: "", max: "" };
            const set = (field: "min" | "max", value: string) =>
              setEdits((prev) => ({ ...prev, [level.warehouse_id]: { ...row, [field]: value } }));
            return (
              <tr key={level.warehouse_id}>
                <td>{level.warehouse_name}</td>
                {(["min", "max"] as const).map((field) => (
                  <td key={field}>
                    {canManage ? (
                      <input
                        type="number"
                        min={0}
                        inputMode="decimal"
                        aria-label={`${level.warehouse_name} ${field === "min" ? copy("tồn tối thiểu", "min stock") : copy("tồn tối đa", "max stock")}`}
                        value={row[field]}
                        onChange={(event) => set(field, event.target.value)}
                        className="w-24 rounded border px-2 py-1"
                      />
                    ) : (
                      row[field] || "—"
                    )}
                  </td>
                ))}
                <td>
                  {level.effective_min_stock ?? "—"} / {level.effective_max_stock ?? "—"}{" "}
                  <small>
                    ({level.source === "WAREHOUSE" ? copy("riêng kho", "warehouse") : copy("mức chung", "default")})
                  </small>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {invalid ? (
        <p role="alert">
          {copy("Tồn tối thiểu không được lớn hơn tối đa, và không được âm.", "Min must not exceed max, and neither may be negative.")}
        </p>
      ) : null}
      {canManage ? (
        <button
          type="button"
          className="mt-2 rounded border px-3 py-1"
          disabled={invalid || save.isPending}
          onClick={() => save.mutate()}
        >
          {copy("Lưu định mức theo kho", "Save warehouse levels")}
        </button>
      ) : null}
    </section>
  );
}
