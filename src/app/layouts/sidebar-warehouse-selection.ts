/**
 * Dữ liệu cho menu chọn kho ở đầu sidebar: danh sách kho, lựa chọn hiện hành,
 * màu logo. Tách khỏi component để giữ fast-refresh.
 */
import { useContext, useEffect, useMemo } from "react";
import {
  QueryClient,
  QueryClientContext,
  useQuery,
} from "@tanstack/react-query";
import { useCan } from "@/lib/permissions";
import { referenceKeys } from "@/shared/data/reference-queries";
import { fetchWarehouses } from "@/modules/master-data/services/warehouse.service";

/**
 * Sidebar còn được render trong test/khung không bọc QueryClientProvider.
 * Khi đó dùng client dự phòng và tắt query: menu chỉ hiện "Hoa Nam".
 */
const FALLBACK_CLIENT = new QueryClient();
import {
  ALL_WAREHOUSES,
  useWarehouseViewStore,
} from "@/shared/store/warehouse-view.store";

export const CONSOLIDATED_PERMISSION = "report.consolidated.view";

export const COLOR_ALL = "#378ADD";
const COLOR_HN = "#1D9E75";
const COLOR_HCM = "#D85A30";

export interface WarehouseOption {
  id: string;
  name: string;
  badge: string;
  color: string;
}

type RawRecord = Record<string, unknown>;

/** Nhãn ngắn + màu theo mã kho. Ưu tiên `doc_prefix` khi BE có cột này (B2). */
export function toWarehouseOption(row: RawRecord): WarehouseOption | null {
  const id = String(row.id ?? row.warehouse_id ?? "").trim();
  if (!id) return null;
  const code = String(row.code ?? row.warehouse_code ?? "").toUpperCase();
  const prefix = String(row.doc_prefix ?? "").toUpperCase();
  const isHcm = prefix === "HCM" || /HCM|SG/.test(code);
  const isHn = !isHcm && (prefix === "HN" || /HN/.test(code));
  const badge = prefix || (isHcm ? "HCM" : isHn ? "HN" : code.slice(0, 3));
  return {
    id,
    name: String(row.name ?? row.warehouse_name ?? code),
    badge,
    color: isHcm ? COLOR_HCM : isHn ? COLOR_HN : COLOR_ALL,
  };
}

/** Tính lựa chọn hiện hành + màu logo; dùng chung cho logo và khối tên. */
export function useSidebarWarehouseSelection() {
  const canAll = useCan(CONSOLIDATED_PERMISSION);
  const canListWarehouses = useCan("warehouse.view");
  const providedClient = useContext(QueryClientContext);
  const directory = useQuery(
    {
      // Cùng khoá với useWarehouseDirectory để dùng chung cache.
      queryKey: referenceKeys.warehouseDirectory(),
      queryFn: () => fetchWarehouses({ per_page: 200 }),
      enabled: canListWarehouses && providedClient !== undefined,
    },
    providedClient ?? FALLBACK_CLIENT,
  );
  const selected = useWarehouseViewStore((s) => s.selected);
  const setSelected = useWarehouseViewStore((s) => s.setSelected);

  const warehouses = useMemo(
    () =>
      (directory.data ?? [])
        .filter(
          (row) => String(row.status ?? "").toUpperCase() === "ACTIVE",
        )
        .map(toWarehouseOption)
        .filter((option): option is WarehouseOption => option !== null),
    [directory.data],
  );

  const validIds = useMemo(
    () => [...(canAll ? [ALL_WAREHOUSES] : []), ...warehouses.map((w) => w.id)],
    [canAll, warehouses],
  );

  // Lựa chọn đã lưu không còn hợp lệ (đổi tài khoản, mất quyền) → mặc định:
  // "Tất cả" với quản lý, kho đầu tiên với người còn lại.
  const effective =
    selected && validIds.includes(selected) ? selected : (validIds[0] ?? null);

  useEffect(() => {
    if (effective && effective !== selected) setSelected(effective);
  }, [effective, selected, setSelected]);

  const current =
    effective === ALL_WAREHOUSES || effective === null
      ? null
      : (warehouses.find((w) => w.id === effective) ?? null);

  return {
    canAll,
    warehouses,
    effective,
    current,
    color: current?.color ?? COLOR_ALL,
    select: setSelected,
  };
}
