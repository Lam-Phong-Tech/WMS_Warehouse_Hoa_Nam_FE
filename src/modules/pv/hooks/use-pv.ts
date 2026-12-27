import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { tStatic } from "@/shared/i18n/useT";
import {
  findPvProductByCode,
  getPvIndustries,
  getPvProduct,
  getPvProducts,
  getPvRecommendations,
} from "@/modules/pv/services/pv-public.service";
import {
  createPvIndustry,
  approvePvProfile,
  createPvProfile,
  createPvRule,
  createPvTag,
  listPvAdminResources,
  setPvProductPublished,
  updatePvIndustry,
  updatePvProfile,
  updatePvRule,
  updatePvTag,
} from "@/modules/pv/services/pv-admin.service";
import type {
  PvAdminProfile,
  PvAdminProfilePayload,
  PvAdminRule,
  PvAdminRulePayload,
  PvAdminSimpleMaster,
  PvAdminSimpleMasterPayload,
  PvProductQuery,
} from "@/modules/pv/types/pv.types";
import {
  getRetryAfterSeconds,
  isRateLimitedError,
  normalizeError,
} from "@/shared/api/api-error";
import type { PublicApiError } from "@/shared/api/public-http";
import { readAllApiPages } from "@/shared/api/read-all-pages";

async function listSmallMaster(
  resource: "industries" | "tags",
  params: Record<string, string>,
) {
  if (params.all_pages !== "1")
    return listPvAdminResources<PvAdminSimpleMaster>(resource, params);
  const data = await readAllApiPages<PvAdminSimpleMaster>(
    (page) =>
      listPvAdminResources<PvAdminSimpleMaster>(resource, {
        page,
        per_page: 200,
      }),
    (row) => row.id,
  );
  return { data, meta: { total: data.length } };
}

export const pvKeys = {
  all: ["pv"] as const,
  products: (query: PvProductQuery) =>
    [...pvKeys.all, "products", query] as const,
  product: (skuId: string) => [...pvKeys.all, "product", skuId] as const,
  productByCode: (skuCode: string) =>
    [...pvKeys.all, "product-by-code", skuCode] as const,
  industries: () => [...pvKeys.all, "industries"] as const,
  recommendations: (industryId: string) =>
    [...pvKeys.all, "recommendations", industryId] as const,
  admin: (resource: string, params: Record<string, unknown>) =>
    [...pvKeys.all, "admin", resource, params] as const,
};

/**
 * WWHN-289/WWHN-252: 429 RATE_LIMIT_EXCEEDED nằm trong error set của mọi
 * operation PV ẩn danh. Retry một request đã bị khoá chỉ làm cửa sổ khoá dài
 * thêm, nên tuyệt đối không retry 429; 4xx khác cũng không đáng retry vì chúng
 * là lỗi tham số/không tìm thấy, gọi lại vẫn cho cùng kết quả.
 */
export function shouldRetryPublic(
  failureCount: number,
  error: unknown,
): boolean {
  const status = (error as PublicApiError)?.status;
  if (status !== undefined && status >= 400 && status < 500) return false;
  return failureCount < 2;
}

export function usePvProducts(query: PvProductQuery, enabled = true) {
  return useQuery({
    queryKey: pvKeys.products(query),
    queryFn: () => getPvProducts(query),
    enabled,
    retry: shouldRetryPublic,
    // NFR-SRS-016: read model tồn kho có max staleness <= 60s. Giữ staleTime
    // dưới ngưỡng đó để cache của client không tự tạo ra dữ liệu quá hạn.
  });
}

export function usePvProduct(skuId: string | undefined) {
  return useQuery({
    queryKey: pvKeys.product(skuId ?? ""),
    queryFn: () => getPvProduct(skuId as string),
    enabled: Boolean(skuId),
    retry: shouldRetryPublic,
  });
}

/**
 * Tra sku_id từ MÃ SKU để deep-link "xem sản phẩm" đi được từ mọi màn hình
 * nghiệp vụ (nơi thường chỉ có mã, không có UUID). `null` = không có SKU nào
 * publish khớp đúng mã đó — trang chi tiết hiển thị "không tìm thấy" y như khi
 * BE mask 404, KHÔNG được nói "sản phẩm tồn tại nhưng chưa publish" (§13.8).
 */
export function usePvProductByCode(skuCode: string | undefined) {
  return useQuery({
    queryKey: pvKeys.productByCode(skuCode ?? ""),
    queryFn: () => findPvProductByCode(skuCode as string),
    enabled: Boolean(skuCode),
    retry: shouldRetryPublic,
  });
}

export function usePvIndustries() {
  return useQuery({
    queryKey: pvKeys.industries(),
    queryFn: getPvIndustries,
    retry: shouldRetryPublic,
    // GHI ĐÈ CÓ CHỦ Ý so với nhóm `pv` (30s): danh mục ngành hàng là dữ liệu tra
    // cứu tĩnh, không dính tồn kho nên không chịu ràng buộc NFR-SRS-016.
    staleTime: 5 * 60_000,
  });
}

export function usePvRecommendations(industryId: string | undefined) {
  return useQuery({
    queryKey: pvKeys.recommendations(industryId ?? ""),
    queryFn: () => getPvRecommendations(industryId as string),
    enabled: Boolean(industryId),
    retry: shouldRetryPublic,
  });
}

// ---------------------------------------------------------------------------
// PV Admin
// ---------------------------------------------------------------------------

export function usePvAdminIndustries(params: Record<string, string> = {}) {
  return useQuery({
    queryKey: pvKeys.admin("industries", params),
    queryFn: () => listSmallMaster("industries", params),
    placeholderData: (previous) => previous,
  });
}

export function usePvAdminTags(params: Record<string, string> = {}) {
  return useQuery({
    queryKey: pvKeys.admin("tags", params),
    queryFn: () => listSmallMaster("tags", params),
    placeholderData: (previous) => previous,
  });
}

export function usePvAdminRules(params: Record<string, string> = {}) {
  return useQuery({
    queryKey: pvKeys.admin("recommendation-rules", params),
    queryFn: () =>
      listPvAdminResources<PvAdminRule>("recommendation-rules", params),
    placeholderData: (previous) => previous,
  });
}

export function usePvAdminProfiles(
  params: Record<string, string> = {},
  options?: { enabled?: boolean; fresh?: boolean },
) {
  return useQuery({
    queryKey: pvKeys.admin("product-profiles", params),
    queryFn: () =>
      listPvAdminResources<PvAdminProfile>("product-profiles", params),
    placeholderData: (previous) => previous,
    ...(options?.fresh ? { staleTime: 0, placeholderData: undefined } : {}),
    enabled: options?.enabled,
  });
}

/**
 * Bốn hook lưu master PV trước đây rơi về `?? 1` khi thiếu version. Điều đó
 * biến If-Match thành số bịa và làm optimistic lock mất tác dụng đúng vào lúc
 * cần nhất (bản ghi vừa bị người khác sửa). Thiếu version là lỗi lập trình của
 * màn hình, phải nổ ngay chứ không được im lặng ghi đè.
 */
function requiredVersion(version: number | undefined): number {
  if (typeof version !== "number") {
    throw new Error(tStatic("pv.admin.errMissingRecordVersion"));
  }
  return version;
}

function useInvalidatePv() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: pvKeys.all }),
      queryClient.invalidateQueries({ queryKey: ["mvp-master"] }),
    ]);
}

// `onError` khai RỖNG có chủ đích ở cả 5 hook trong file này: PvAdminPage.tsx
// đã tự toast theo đúng ngữ cảnh (resolveFormErrors gắn lỗi field, nhánh riêng
// cho 412/428 ở togglePublish...). Không khai onError thì global
// `MutationCache` (query-client.ts) sẽ tự bắn thêm một toast chung chung nữa
// → thấy 2 thông báo cho cùng một lỗi.
export function useSavePvIndustry() {
  const invalidate = useInvalidatePv();
  return useMutation({
    mutationFn: (input: {
      id?: string;
      version?: number;
      payload: PvAdminSimpleMasterPayload;
    }) =>
      input.id
        ? updatePvIndustry(
            input.id,
            requiredVersion(input.version),
            input.payload,
          )
        : createPvIndustry(input.payload),
    onSuccess: invalidate,
    onError: () => {},
  });
}

export function useSavePvTag() {
  const invalidate = useInvalidatePv();
  return useMutation({
    mutationFn: (input: {
      id?: string;
      version?: number;
      payload: PvAdminSimpleMasterPayload;
    }) =>
      input.id
        ? updatePvTag(input.id, requiredVersion(input.version), input.payload)
        : createPvTag(input.payload),
    onSuccess: invalidate,
    onError: () => {},
  });
}

export function useSavePvRule() {
  const invalidate = useInvalidatePv();
  return useMutation({
    mutationFn: (input: {
      id?: string;
      version?: number;
      payload: PvAdminRulePayload;
    }) =>
      input.id
        ? updatePvRule(input.id, requiredVersion(input.version), input.payload)
        : createPvRule(input.payload),
    onSuccess: invalidate,
    onError: () => {},
  });
}

export function useSavePvProfile() {
  const invalidate = useInvalidatePv();
  return useMutation({
    mutationFn: (input: {
      id?: string;
      version?: number;
      payload: PvAdminProfilePayload;
    }) =>
      input.id
        ? updatePvProfile(
            input.id,
            requiredVersion(input.version),
            input.payload,
          )
        : createPvProfile(input.payload),
    onSuccess: invalidate,
    onError: () => {},
  });
}

export function useApprovePvProfile() {
  const invalidate = useInvalidatePv();
  return useMutation({
    mutationFn: (input: {
      skuId: string;
      version: number;
      payload: PvAdminProfilePayload;
    }) => approvePvProfile(input.skuId, input.version, input.payload),
    onSuccess: invalidate,
    onError: () => {},
  });
}

/**
 * FE252-P1-08 — `profileVersion` là version hồ sơ App PV của đúng dòng người
 * dùng đang bấm (`PvAdminProfile.version`). Hook KHÔNG có giá trị mặc định:
 * không có version thì không có precondition, và một precondition bịa ra còn
 * nguy hiểm hơn là không gửi gì.
 *
 * Sau khi thành công phải invalidate để version mới (`pv_profile_version`) thay
 * chỗ version cũ trong cache — lần bấm kế tiếp phải dùng số mới, nếu không
 * chính FE tự tạo ra 412 STALE_VERSION cho mình.
 */
export function useSetPvPublished() {
  const invalidate = useInvalidatePv();
  return useMutation({
    mutationFn: (input: {
      skuId: string;
      published: boolean;
      profileVersion: number;
    }) =>
      setPvProductPublished(input.skuId, input.published, input.profileVersion),
    onSuccess: invalidate,
    onError: () => {},
  });
}

/** Mọi hồ sơ khớp bộ lọc, đọc hết các trang; thiếu trang nào thì báo lỗi. */
export function fetchAllPvProfiles(params: Record<string, string>) {
  return readAllApiPages<PvAdminProfile>(
    (page) =>
      listPvAdminResources<PvAdminProfile>("product-profiles", {
        ...params,
        page,
        per_page: 100,
      }),
    (row) => row.id,
  );
}

export interface PvPublishManyResult {
  changed: number;
  failed: { row: PvAdminProfile; error: unknown }[];
}

const wait = (seconds: number) =>
  new Promise((resolve) => window.setTimeout(resolve, seconds * 1000));

/**
 * BE chỉ có API bật/tắt từng sản phẩm nên gọi lần lượt. Chạm giới hạn số lượt ghi mỗi
 * phút (429) thì chờ đúng thời gian BE báo rồi làm tiếp; hết phiên, mất quyền hoặc mất
 * mạng thì dừng luôn, phần còn lại tính là chưa đổi.
 */
async function publishMany(
  rows: PvAdminProfile[],
  published: boolean,
  onProgress: (done: number) => void,
): Promise<PvPublishManyResult> {
  const failed: PvPublishManyResult["failed"] = [];
  let changed = 0;
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    try {
      await setPvProductPublished(row.sku_id, published, row.version);
      changed += 1;
    } catch (error) {
      if (isRateLimitedError(error)) {
        await wait(getRetryAfterSeconds(error) ?? 10);
        index -= 1;
        continue;
      }
      const status = normalizeError(error).status;
      if (!status || status === 401 || status === 403) {
        failed.push(...rows.slice(index).map((rest) => ({ row: rest, error })));
        break;
      }
      failed.push({ row, error });
    }
    onProgress(index + 1);
  }
  return { changed, failed };
}

/** Bật/tắt nhiều sản phẩm; `progress` là số đã xử lý, null khi không chạy. */
export function useSetPvPublishedMany() {
  const invalidate = useInvalidatePv();
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const mutation = useMutation({
    mutationFn: async (input: {
      rows: PvAdminProfile[];
      published: boolean;
    }) => {
      const total = input.rows.length;
      setProgress({ done: 0, total });
      try {
        return await publishMany(input.rows, input.published, (done) =>
          setProgress({ done, total }),
        );
      } finally {
        await invalidate();
        setProgress(null);
      }
    },
    onError: () => {},
  });
  return { run: mutation.mutateAsync, progress };
}
