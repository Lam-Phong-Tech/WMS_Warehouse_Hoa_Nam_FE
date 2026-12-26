import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getCustomerDebt,
  type CustomerDebt,
  type SalesInvoice,
} from "@/modules/sales/services/sales-invoice.service";
import type { SalesFormState } from "./sales-draft";

/**
 * Công nợ cũ lấy từ MISA theo khách đang chọn. `auto`: ô đang theo số MISA; người lập gõ tay thì
 * thôi theo. Hiện số đã lưu ngay, số cũ thì hỏi MISA rồi thay sau.
 *
 * Chứng từ đã gửi giữ số lúc gửi (khách đã cầm phiếu in), chỉ đổi khi bấm lấy lại.
 */
export function useCustomerDebt({
  invoice,
  form,
  warehouseId,
  exceptId,
  editing,
}: {
  invoice: SalesInvoice | null;
  form: SalesFormState;
  warehouseId: string;
  exceptId: string | null;
  editing: boolean;
}) {
  const queryClient = useQueryClient();
  const [initialAuto] = useState(
    () =>
      !invoice ||
      (invoice.status === "DRAFT" &&
        (!invoice.previous_debt || Boolean(invoice.form.previous_debt_at))),
  );
  const [auto, setAuto] = useState(initialAuto);
  const { customer } = form;
  const linked =
    customer && customer.source !== "WALK_IN" && customer.ref
      ? { source: customer.source, ref: customer.ref }
      : null;
  const enabled = editing && auto && linked !== null && Boolean(warehouseId);
  // Chung gốc "sales-invoices": lưu một chứng từ thì phần chưa ghi sổ phải tính lại.
  const key = [
    "sales-invoices",
    "customer-debt",
    warehouseId,
    linked?.source,
    linked?.ref,
    exceptId,
  ];
  const ask = (refresh: "none" | "stale" | "force") =>
    getCustomerDebt({
      warehouse_id: warehouseId,
      customer: linked!,
      except_id: exceptId,
      refresh,
    });
  const known = useQuery({
    meta: { loading: "background" },
    queryKey: [...key, "none"],
    queryFn: () => ask("none"),
    enabled,
    staleTime: 30_000,
    retry: false,
  });
  const fresh = useQuery({
    meta: { loading: "background" },
    queryKey: [...key, "stale"],
    queryFn: () => ask("stale"),
    enabled: enabled && known.data?.stale === true,
    staleTime: 30_000,
    retry: false,
  });
  const forced = useMutation({
    mutationFn: () => ask("force"),
    onSuccess: (next: CustomerDebt) => {
      queryClient.setQueryData([...key, "none"], { ...next, stale: false });
      queryClient.removeQueries({ queryKey: [...key, "stale"] });
      if (next.total !== null) setAuto(true);
    },
    onError: () => undefined,
  });

  const data: CustomerDebt | undefined = linked
    ? (fresh.data ?? known.data)
    : undefined;
  const total = data?.total ?? null;
  const filled = auto && total !== null;
  return {
    auto,
    setAuto,
    touched: auto !== initialAuto,
    linked: linked !== null,
    data,
    loading:
      (enabled && (known.isFetching || fresh.isFetching)) || forced.isPending,
    failed: known.isError || fresh.isError || forced.isError,
    refresh: () => forced.mutate(),
    /** Form kèm công nợ đang theo MISA: dùng để tính tiền, hiện và lưu. */
    form: filled
      ? {
          ...form,
          previousDebt: String(Math.round(total)),
          extra: { ...form.extra, previous_debt_at: data?.as_of ?? "" },
        }
      : form,
  };
}
