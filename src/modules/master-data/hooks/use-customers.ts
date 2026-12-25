import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { invalidateMasterDerived } from "@/shared/cache/invalidation";
import {
  createCustomer,
  getCustomer,
  getCustomerFormOptions,
  getCustomerMisaStatus,
  listCustomers,
  searchMisaPartners,
  syncCustomersFromMisa,
  updateCustomer,
  type CustomerListParams,
  type CustomerPayload,
} from "@/modules/master-data/services/customer.service";

/** Cùng nhóm `agencies` để đồng bộ nền của màn danh mục làm mới luôn danh sách này. */
export const customerKeys = {
  all: ["mvp-master", "agencies", "customers"] as const,
  list: (params: CustomerListParams) =>
    [...customerKeys.all, "list", params] as const,
  misaAll: ["customer-misa"] as const,
  misaStatus: () => [...customerKeys.misaAll, "status"] as const,
  partners: (connection: string, q: string) =>
    [...customerKeys.misaAll, "partners", connection, q] as const,
};

export function useCustomers(params: CustomerListParams, enabled: boolean) {
  return useQuery({
    queryKey: customerKeys.list(params),
    queryFn: ({ signal }) => listCustomers(params, signal),
    enabled,
    staleTime: 0,
    // Giữ dòng cũ khi đổi trang/lọc để bảng không chớp trống.
    placeholderData: keepPreviousData,
  });
}

/**
 * Hồ sơ và danh sách chọn của form. Không cache: version cũ làm lần lưu bị 412, và mã tiếp
 * theo phải là mã mới nhất. Khoá nằm ngoài nhóm danh mục để làm mới nền không đụng form đang mở.
 */
export function useCustomerForm(id: string | null) {
  return useQuery({
    queryKey: ["customer-form", id ?? "new"] as const,
    queryFn: async () => {
      const [options, customer] = await Promise.all([
        getCustomerFormOptions(),
        id ? getCustomer(id) : Promise.resolve(null),
      ]);
      return { options, customer };
    },
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}

function useRefreshCustomers() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      invalidateMasterDerived(client),
      client.invalidateQueries({ queryKey: customerKeys.misaAll }),
    ]);
}

export function useSaveCustomer() {
  const refresh = useRefreshCustomers();
  return useMutation({
    retry: false,
    mutationFn: ({
      id,
      version,
      payload,
    }: {
      id: string | null;
      version: number | undefined;
      payload: CustomerPayload;
    }) => (id ? updateCustomer(id, version, payload) : createCustomer(payload)),
    onSuccess: () => {
      void refresh();
    },
    onError: () => {
      /* Form giữ lỗi: dưới ô hoặc ở đầu form, không hiện thêm toast. */
    },
  });
}

export function useCustomerMisaStatus(enabled = true) {
  return useQuery({
    queryKey: customerKeys.misaStatus(),
    queryFn: getCustomerMisaStatus,
    enabled,
    staleTime: 60_000,
    retry: false,
    meta: { loading: "background" },
  });
}

export function useSyncCustomers() {
  const refresh = useRefreshCustomers();
  return useMutation({
    mutationFn: syncCustomersFromMisa,
    onSettled: () => refresh(),
  });
}

export function useMisaPartners(
  connection: string,
  q: string,
  enabled: boolean,
  limit = 30,
) {
  return useQuery({
    queryKey: customerKeys.partners(connection, `${q}|${limit}`),
    queryFn: ({ signal }) =>
      searchMisaPartners({ connection, q, limit }, signal),
    enabled: enabled && Boolean(connection),
    staleTime: 30_000,
    retry: false,
    placeholderData: keepPreviousData,
    meta: { loading: "background" },
  });
}
