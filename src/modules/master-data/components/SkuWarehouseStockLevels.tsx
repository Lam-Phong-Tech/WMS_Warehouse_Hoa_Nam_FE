/**
 * Hai kho HN/HCM — B5: định mức tồn min/max theo từng kho cho một SKU.
 * API: GET/PUT /products/{id}/warehouse-stock-levels (backend B4).
 * Kho chưa đặt riêng dùng định mức chung của SKU; để trống cả hai ô = bỏ mức riêng.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { http } from "@/shared/api/http";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { UiNumberField } from "@/shared/ui";
import { NUMBER_RULES, checkNumber } from "@/shared/validation/number-rules";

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
  const t = useT();
  const queryClient = useQueryClient();
  const key = ["sku-warehouse-stock-levels", skuId];
  const query = useQuery({
    queryKey: key,
    queryFn: () =>
      http.get<Payload>(`/products/${skuId}/warehouse-stock-levels`),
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
      toast.success(
        copy("Đã lưu định mức theo kho.", "Warehouse stock levels saved."),
      );
      setEdits({});
      void queryClient.invalidateQueries({ queryKey: key });
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : "";
      toast.error(
        message ||
          copy("Không lưu được định mức.", "Could not save stock levels."),
      );
    },
  });

  const levels = query.data?.levels ?? [];
  // Cùng luật với định mức chung ở form SKU: max phải lớn hơn min.
  const errorsOf = (row: Draft[string]) => {
    const min = checkNumber(row.min, NUMBER_RULES.stockMin);
    const max = checkNumber(row.max, NUMBER_RULES.stockMax);
    const minError = min.ok ? "" : min.message;
    let maxError = max.ok ? "" : max.message;
    if (
      min.ok &&
      max.ok &&
      min.value != null &&
      max.value != null &&
      max.value <= min.value
    )
      maxError = t("masterData.sku.errMaxLessMin");
    return { min: minError, max: maxError };
  };
  const invalid = Object.values(draft).some((row) => {
    const errors = errorsOf(row);
    return Boolean(errors.min || errors.max);
  });
  const fields = [
    {
      key: "min" as const,
      label: copy("Tồn tối thiểu", "Min stock"),
      rule: NUMBER_RULES.stockMin,
    },
    {
      key: "max" as const,
      label: copy("Tồn tối đa", "Max stock"),
      rule: NUMBER_RULES.stockMax,
    },
  ];
  const effective = (level: Level) => {
    if (level.effective_min_stock == null && level.effective_max_stock == null)
      return copy("Chưa đặt định mức", "No stock level set");
    const source =
      level.source === "WAREHOUSE"
        ? copy("riêng kho", "warehouse")
        : copy("mức chung", "default");
    return `${copy("Đang áp dụng", "In effect")}: ${level.effective_min_stock ?? "—"} – ${level.effective_max_stock ?? "—"} (${source})`;
  };

  if (query.isError) {
    return (
      <p role="alert">
        {copy(
          "Không tải được định mức theo kho.",
          "Could not load warehouse stock levels.",
        )}
      </p>
    );
  }
  if (levels.length === 0) {
    return null;
  }

  return (
    <section
      className="hn-sku-detail-section"
      aria-label={copy("Số lượng tồn theo kho", "Stock levels by warehouse")}
    >
      <h3>{copy("SỐ LƯỢNG TỒN THEO KHO", "STOCK LEVELS BY WAREHOUSE")}</h3>
      <p className="hn-sku-stock-note">
        {copy(
          "Để trống thì kho dùng định mức chung của sản phẩm.",
          "Leave blank to use the product's default level.",
        )}
      </p>
      {levels.map((level) => {
        const row = draft[level.warehouse_id];
        const errors = errorsOf(row);
        return (
          <div
            key={level.warehouse_id}
            className="hn-sku-stock-warehouse"
            role="group"
            aria-label={level.warehouse_name}
          >
            <strong>{level.warehouse_name}</strong>
            <span className="hn-sku-stock-note">{effective(level)}</span>
            {canManage ? (
              <div className="hn-sku-stock-fields">
                {fields.map(({ key: field, label, rule }) => (
                  <UiNumberField
                    key={field}
                    id={`sku-stock-${level.warehouse_id}-${field}`}
                    label={label}
                    fullWidth
                    value={row[field]}
                    rule={rule}
                    disabled={save.isPending}
                    error={Boolean(errors[field])}
                    helperText={errors[field]}
                    onChange={(value) =>
                      setEdits((prev) => ({
                        ...prev,
                        [level.warehouse_id]: { ...row, [field]: value },
                      }))
                    }
                  />
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
      {canManage ? (
        <ActionButton
          kind="save"
          loading={save.isPending}
          disabled={
            invalid || save.isPending || Object.keys(edits).length === 0
          }
          onClick={() => save.mutate()}
        >
          {copy("Lưu định mức theo kho", "Save warehouse levels")}
        </ActionButton>
      ) : null}
    </section>
  );
}
