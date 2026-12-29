/** Danh mục Nhà cung cấp (NCC-01) và liên kết nhà cung cấp MISA AMIS: `/suppliers`. */
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";
import { createPartnerApi, type CustomerRow } from "./partner-profile.service";

export const supplierApi = createPartnerApi("supplier", {
  root: API_ENDPOINTS.SUPPLIERS,
  formOptions: API_ENDPOINTS.SUPPLIERS_FORM_OPTIONS,
  misa: API_ENDPOINTS.SUPPLIERS_MISA,
  misaSync: API_ENDPOINTS.SUPPLIERS_MISA_SYNC,
  misaPartners: API_ENDPOINTS.SUPPLIERS_MISA_PARTNERS,
  misaUnlinked: API_ENDPOINTS.SUPPLIERS_MISA_UNLINKED,
  misaBulkCreate: API_ENDPOINTS.SUPPLIERS_MISA_BULK_CREATE,
});

/** Tìm nhà cung cấp đang sử dụng cho phiếu nhập; người có quyền xem phiếu nhập cũng gọi được. */
export async function lookupSuppliers(
  params: { keyword?: string; per_page: number },
  signal?: AbortSignal,
): Promise<CustomerRow[]> {
  return http.get<CustomerRow[]>(API_ENDPOINTS.SUPPLIERS_LOOKUP, {
    params: { ...params, keyword: params.keyword?.trim() || undefined },
    signal,
  });
}
