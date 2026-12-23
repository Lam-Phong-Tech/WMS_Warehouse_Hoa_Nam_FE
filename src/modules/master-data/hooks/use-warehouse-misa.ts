import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchWarehouseMisa,
  linkWarehouseMisa,
  pushWarehouseMisa,
  syncWarehouseMisa,
} from "@/modules/master-data/services/warehouse-misa.service";

/** Nằm dưới "warehouse" để mọi lần làm mới danh mục kho cũng làm mới liên kết. */
const WAREHOUSE_MISA_KEY = ["warehouse", "misa"] as const;
const PENDING_REFETCH_MS = 30_000;

export function useWarehouseMisa() {
  return useQuery({
    queryKey: WAREHOUSE_MISA_KEY,
    queryFn: fetchWarehouseMisa,
    staleTime: 30_000,
    retry: false,
    // MISA tạo kho bất đồng bộ, máy chủ tự hỏi lại mỗi phút.
    refetchInterval: (query) =>
      query.state.data?.links.some((link) => link.state === "PENDING")
        ? PENDING_REFETCH_MS
        : false,
  });
}

/** Tab "Kết nối MISA" đọc cùng liên kết nên phải làm mới theo. */
function useWarehouseMisaMutation<Args, Result>(
  mutationFn: (args: Args) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    // Cả khi lỗi: gửi MISA lỗi vẫn ghi trạng thái vào liên kết.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: WAREHOUSE_MISA_KEY }),
        queryClient.invalidateQueries({ queryKey: ["inbound-misa"] }),
        queryClient.invalidateQueries({
          queryKey: ["inbound", "misa-summary"],
        }),
      ]),
    // Rỗng có chủ đích: nơi gọi tự báo lỗi, không để MutationCache toast thêm.
    onError: () => {},
  });
}

export function useSyncWarehouseMisa() {
  return useWarehouseMisaMutation((_: void) => syncWarehouseMisa());
}

export function useLinkWarehouseMisa() {
  return useWarehouseMisaMutation(
    (args: {
      id: string;
      connection: string | null;
      stockCode: string | null;
    }) => linkWarehouseMisa(args.id, args.connection, args.stockCode),
  );
}

export function usePushWarehouseMisa() {
  return useWarehouseMisaMutation((args: { id: string; connection: string }) =>
    pushWarehouseMisa(args.id, args.connection),
  );
}
