/** Nhóm khách hàng, nhà cung cấp (GRP-01): `/partner-groups`. */
import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { requiredApiVersion } from "@/shared/api/api-read-values";
import { readAllApiPages } from "@/shared/api/read-all-pages";
import type { PartnerGroup } from "./customer.service";

export interface PartnerGroupRecord extends PartnerGroup {
  parent_id: string | null;
  description: string | null;
  status: "ACTIVE" | "INACTIVE";
  version: number;
}
export type PartnerGroupInput = Pick<
  PartnerGroupRecord,
  "group_name" | "parent_id" | "description"
>;

export const partnerGroupKey = ["mvp-master", "partner-groups", "all"] as const;

/** Lấy đủ mọi nhóm: cây cha con chỉ dựng đúng khi có cả danh mục. */
export const listPartnerGroups = (signal?: AbortSignal) =>
  readAllApiPages<PartnerGroupRecord>(
    (page) =>
      http.getPage<PartnerGroupRecord[]>(API_ENDPOINTS.PARTNER_GROUPS, {
        params: { page, per_page: 200 },
        signal,
      }),
    (group) => group.id,
  );

export const createPartnerGroup = (
  payload: PartnerGroupInput & { group_code: string },
) => http.post<PartnerGroupRecord>(API_ENDPOINTS.PARTNER_GROUPS, payload);

export const updatePartnerGroup = (
  group: PartnerGroupRecord,
  payload: PartnerGroupInput & Pick<PartnerGroupRecord, "status">,
) =>
  http.patch<PartnerGroupRecord>(
    `${API_ENDPOINTS.PARTNER_GROUPS}/${encodeURIComponent(group.id)}`,
    payload,
    { headers: { "If-Match": `"${requiredApiVersion(group.version)}"` } },
  );
