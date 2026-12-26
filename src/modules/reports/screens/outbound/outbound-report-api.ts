import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { CACHE_POLICIES } from "@/shared/cache/cache-policy";
import {
  fetchOutboundDocuments,
  type OutboundDocumentRecord,
} from "@/modules/outbound/services/alignedOutboundService";

const PAGE_SIZE = 100;
const MAX_PAGES = 50;
/**
 * Danh sách xếp theo lần sửa gần nhất nên phiếu của kỳ có thể nằm xen phiếu
 * khác; đọc dư vài trang rồi dừng, thay vì đi hết danh sách vì một phiếu.
 */
const SPARE_PAGES = 5;
/** Phiếu gốc ngoài kỳ phải hỏi từng mã, nên chỉ hỏi một số lượng vừa phải. */
const MAX_LOOKUPS = 30;

/**
 * Báo cáo chứng từ không trả mã toa, còn hàng hoàn trả có thể thuộc phiếu của
 * kỳ trước. Cả hai đọc từ danh sách phiếu xuất.
 */
async function fetchRecords(
  codes: string[],
  originals: string[],
  until: string,
): Promise<OutboundDocumentRecord[]> {
  const wanted = new Set(codes);
  const found: OutboundDocumentRecord[] = [];
  const pages = Math.min(
    MAX_PAGES,
    Math.ceil(codes.length / PAGE_SIZE) + SPARE_PAGES,
  );
  for (let page = 1; page <= pages && wanted.size > 0; page += 1) {
    const result = await fetchOutboundDocuments({
      page,
      per_page: PAGE_SIZE,
      sortOrder: "desc",
      toDate: until,
    });
    for (const record of result.data)
      if (wanted.delete(record.code)) found.push(record);
    const last = Number(result.meta?.last_page);
    if (
      result.data.length === 0 ||
      (Number.isFinite(last) ? page >= last : result.data.length < PAGE_SIZE)
    )
      break;
  }
  const extra = await Promise.all(
    originals.slice(0, MAX_LOOKUPS).map(async (code) => {
      const result = await fetchOutboundDocuments({
        search: code,
        per_page: 10,
      });
      return result.data.filter((record) => record.code === code);
    }),
  );
  return [...found, ...extra.flat()];
}

export type OutboundRecords = {
  /** Mã phiếu xuất → mã toa, và mã phiếu xuất → người nhận. */
  requestNos: Map<string, string>;
  recipients: Map<string, string>;
};

/**
 * Mã toa và người nhận theo mã phiếu xuất. Thiếu quyền xem phiếu hoặc không tìm
 * thấy thì phiếu đó không có trong kết quả, màn hiện "–".
 */
export function useOutboundRecords({
  codes,
  originals,
  until,
}: {
  /** Phiếu của kỳ; giữ nguyên tham chiếu khi dữ liệu không đổi. */
  codes: string[];
  originals: string[];
  until: string;
}): OutboundRecords {
  const query = useQuery({
    queryKey: [
      "reports",
      "outbound",
      "request-numbers",
      until,
      codes,
      originals,
    ],
    queryFn: () => fetchRecords(codes, originals, until),
    enabled: codes.length + originals.length > 0,
    staleTime: CACHE_POLICIES.report.staleTime,
    placeholderData: (previous) => previous,
  });
  return useMemo(() => {
    const requestNos = new Map<string, string>();
    const recipients = new Map<string, string>();
    for (const record of query.data ?? []) {
      if (record.requestNo) requestNos.set(record.code, record.requestNo);
      if (record.recipientName && record.recipientName !== "-")
        recipients.set(record.code, record.recipientName);
    }
    return { requestNos, recipients };
  }, [query.data]);
}
