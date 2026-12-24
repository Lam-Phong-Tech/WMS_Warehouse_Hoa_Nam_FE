import { useCallback } from "react";
import { useScanImportRun } from "@/modules/inbound/hooks/use-inbound-scan-import";
import type { OutboundImportItem } from "@/modules/outbound/components/outbound-scan-excel";
import {
  fetchOutboundDetail,
  scanOutboundCarton,
  scanOutboundItem,
} from "@/modules/outbound/services/alignedOutboundService";

/** Ghi nhận các dòng hợp lệ của file Excel vào phiếu xuất, từng dòng qua đúng API quét. */
export function useOutboundScanImport(
  documentId: string,
  onRefresh: (final: boolean) => Promise<unknown>,
  fallbackError: string,
) {
  const send = useCallback(
    async (
      item: OutboundImportItem,
      context: { ifMatch: number; retried: boolean },
    ) => {
      let { ifMatch } = context;
      if (context.retried) {
        // Lần gửi trước có thể đã ghi nhận xong mà chưa kịp trả lời: hỏi lại trước khi gửi.
        const detail = await fetchOutboundDetail(documentId);
        const recorded = new Set(
          detail.itemMatches
            .filter((match) => match.status !== "REMOVED")
            .map((match) => match.itemId),
        );
        ifMatch = detail.document.version;
        if (item.itemIds.every((id) => recorded.has(id))) return ifMatch;
      }
      const common = {
        documentId,
        ifMatch,
        scanSource: "MANUAL",
        fromExcel: true,
      } as const;
      const result = item.serial
        ? await scanOutboundItem({ ...common, codeValue: item.serial })
        : await scanOutboundCarton({ ...common, code: item.carton });
      return result.version;
    },
    [documentId],
  );
  const reload = useCallback(
    () =>
      fetchOutboundDetail(documentId).then((detail) => detail.document.version),
    [documentId],
  );
  return useScanImportRun({ send, reload, onRefresh, fallbackError });
}
