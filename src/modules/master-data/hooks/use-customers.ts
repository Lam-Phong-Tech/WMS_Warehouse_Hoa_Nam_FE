import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { invalidateMasterDerived } from "@/shared/cache/invalidation";
import {
  usePartnerParty,
  type PartnerRole,
} from "@/modules/master-data/components/customer/partner-party";
import {
  MISA_IMPORT_LIMIT,
  type Customer,
  type CustomerListParams,
  type CustomerPayload,
  type MisaImportItem,
  type UnlinkedFilters,
} from "@/modules/master-data/services/partner-profile.service";

type UnlinkedParams = UnlinkedFilters & { page: number; per_page: number };

/** Nhóm `mvp-master` để đồng bộ nền của màn danh mục làm mới luôn danh sách này. */
const LIST_ROOT = { customer: "agencies", supplier: "suppliers" } as const;
const partnerKeys = {
  list: (role: PartnerRole, params: CustomerListParams) =>
    ["mvp-master", LIST_ROOT[role], `${role}s`, "list", params] as const,
  misaAll: ["customer-misa"] as const,
  misaStatus: (role: PartnerRole) => ["customer-misa", role, "status"] as const,
  unlinked: (role: PartnerRole, params: UnlinkedParams) =>
    ["customer-misa", role, "unlinked", params] as const,
  partners: (role: PartnerRole, connection: string, q: string) =>
    ["customer-misa", role, "partners", connection, q] as const,
};

export function useCustomers(params: CustomerListParams, enabled: boolean) {
  const { role, api } = usePartnerParty();
  return useQuery({
    queryKey: partnerKeys.list(role, params),
    queryFn: ({ signal }) => api.list(params, signal),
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
  const { role, api } = usePartnerParty();
  return useQuery({
    queryKey: ["customer-form", role, id ?? "new"] as const,
    queryFn: async () => {
      const [options, customer] = await Promise.all([
        api.formOptions(),
        id ? api.get(id) : Promise.resolve(null),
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
      client.invalidateQueries({ queryKey: partnerKeys.misaAll }),
      // Ô chọn nhà cung cấp trên phiếu nhập.
      client.invalidateQueries({ queryKey: ["inbound", "supplier-lookup"] }),
    ]);
}

export function useSaveCustomer() {
  const { api } = usePartnerParty();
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
    }) => (id ? api.update(id, version, payload) : api.create(payload)),
    onSuccess: () => {
      void refresh();
    },
    onError: () => {
      /* Form giữ lỗi: dưới ô hoặc ở đầu form, không hiện thêm toast. */
    },
  });
}

export function useCustomerMisaStatus(enabled = true) {
  const { role, api } = usePartnerParty();
  return useQuery({
    queryKey: partnerKeys.misaStatus(role),
    queryFn: api.misaStatus,
    enabled,
    staleTime: 60_000,
    retry: false,
    meta: { loading: "background" },
  });
}

export function useSyncCustomers() {
  const { api } = usePartnerParty();
  const refresh = useRefreshCustomers();
  return useMutation({
    mutationFn: api.misaSync,
    onSettled: () => refresh(),
  });
}

export function useMisaPartners(
  connection: string,
  q: string,
  enabled: boolean,
  limit = 30,
) {
  const { role, api } = usePartnerParty();
  return useQuery({
    queryKey: partnerKeys.partners(role, connection, `${q}|${limit}`),
    queryFn: ({ signal }) => api.misaPartners({ connection, q, limit }, signal),
    enabled: enabled && Boolean(connection),
    staleTime: 30_000,
    retry: false,
    placeholderData: keepPreviousData,
    meta: { loading: "background" },
  });
}

export function useUnlinkedPartners(params: UnlinkedParams, enabled: boolean) {
  const { role, api } = usePartnerParty();
  return useQuery({
    queryKey: partnerKeys.unlinked(role, params),
    queryFn: ({ signal }) => api.unlinked(params, signal),
    enabled,
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
}

/** Số khách MISA đang theo dõi mà chưa có trên WMS, cho nút "Chưa đồng bộ". */
export function useUnlinkedCount(enabled: boolean) {
  const { role, api } = usePartnerParty();
  const params = { status: "ACTIVE", page: 1, per_page: 1 } as const;
  return useQuery({
    queryKey: partnerKeys.unlinked(role, params),
    queryFn: ({ signal }) => api.unlinked(params, signal),
    enabled,
    staleTime: 30_000,
    retry: false,
    select: (page) => page.total,
    meta: { loading: "background" },
  });
}

/**
 * Thêm theo từng lô. Lô lỗi thì dừng: `error` khác null và `results` chỉ gồm các lô đã có trả
 * lời, để người dùng biết phần nào chắc chắn đã xong.
 */
export function useImportMisaPartners() {
  const { api } = usePartnerParty();
  const refresh = useRefreshCustomers();
  return useMutation({
    retry: false,
    mutationFn: async ({
      codes,
      onProgress,
    }: {
      codes: string[];
      onProgress: (done: number) => void;
    }) => {
      const results: MisaImportItem[] = [];
      for (let at = 0; at < codes.length; at += MISA_IMPORT_LIMIT) {
        onProgress(at);
        try {
          const batch = await api.misaImport(
            codes.slice(at, at + MISA_IMPORT_LIMIT),
          );
          results.push(...batch.results);
        } catch (error) {
          return { results, error: error as unknown };
        }
      }
      return { results, error: null };
    },
    onSettled: () => {
      void refresh();
    },
  });
}

export function useLinkCustomer() {
  const { api } = usePartnerParty();
  const refresh = useRefreshCustomers();
  return useMutation({
    retry: false,
    mutationFn: ({
      customer,
      links,
    }: {
      customer: Pick<Customer, "id" | "version">;
      links: CustomerPayload["misa_links"];
    }) => api.saveLinks(customer, links),
    onSuccess: () => {
      void refresh();
    },
    onError: () => {
      /* Hộp liên kết hiện lỗi tại chỗ. */
    },
  });
}
