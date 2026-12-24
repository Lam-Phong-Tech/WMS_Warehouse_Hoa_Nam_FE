import { useCallback, useEffect, useRef, useState } from "react";
import {
  getApiErrorMessage,
  getRetryAfterSeconds,
  normalizeError,
} from "@/shared/api/api-error";
import { WmsConcurrencyError } from "@/shared/api/concurrency-contract";
import type { TranslateFn } from "@/shared/i18n/useT";
import {
  fetchInboundDetail,
  scanInboundDocument,
} from "../services/inboundService";
import type { ScanImportItem } from "../components/inbound-scan-excel";

export interface ScanImportRun<T = ScanImportItem> {
  status: "running" | "done" | "stopped";
  total: number;
  /** Số dòng server đã trả lời (nhận hoặc từ chối). */
  processed: number;
  rejected: { item: T; error: string }[];
  /** Lý do dừng khi không phải người dùng bấm Dừng. */
  stopReason?: string;
}

const RETRY_DELAYS_MS = [1000, 3000, 8000];
/** Cứ ngần này dòng thì làm mới bảng đối chiếu một lần. */
const REFRESH_EVERY = 25;

function failureOf(error: unknown): "reload" | "retry" | "row" | "fatal" {
  const code =
    (error instanceof WmsConcurrencyError ? error.code : undefined) ??
    normalizeError(error).code;
  const status =
    error instanceof WmsConcurrencyError
      ? error.outcome.status
      : normalizeError(error).status;
  if (code === "STALE_VERSION" || code === "CONCURRENCY_CONFLICT")
    return "reload";
  if (code === "STATE_CONFLICT" || code === "RESOURCE_NOT_FOUND")
    return "fatal";
  if (status === 422 || status === 409) return "row";
  if (!status || status === 429 || status >= 500) return "retry";
  return "fatal";
}

/** Gửi một dòng; trả về version mới của phiếu. `retried` = lần gửi trước có thể đã tới server. */
type SendRow<T> = (
  item: T,
  context: { ifMatch: number; runId: string; retried: boolean },
) => Promise<number>;

/**
 * Ghi nhận các dòng hợp lệ của file Excel: từng dòng một, qua đúng API quét. State nằm ở
 * màn quét (không phải trong hộp Import) nên đóng hộp thì việc ghi nhận vẫn chạy tiếp.
 */
export function useScanImportRun<T>({
  send,
  reload,
  onRefresh,
  fallbackError,
}: {
  send: SendRow<T>;
  /** Lấy version hiện tại khi máy khác vừa quét cùng phiếu. */
  reload: () => Promise<number>;
  onRefresh: (final: boolean) => Promise<unknown>;
  fallbackError: string;
}) {
  const [run, setRun] = useState<ScanImportRun<T> | null>(null);
  const stopRef = useRef(false);
  useEffect(() => {
    stopRef.current = false;
    return () => {
      stopRef.current = true;
    };
  }, []);

  const start = useCallback(
    async (items: T[], version: number) => {
      stopRef.current = false;
      const runId = globalThis.crypto?.randomUUID?.() ?? String(Date.now());
      const rejected: ScanImportRun<T>["rejected"] = [];
      let processed = 0;
      let ifMatch = version;
      let stopReason: string | undefined;
      const publish = (status: ScanImportRun["status"]) =>
        setRun({
          status,
          total: items.length,
          processed,
          rejected: [...rejected],
          stopReason,
        });
      publish("running");

      for (const item of items) {
        let attempt = 0;
        while (!stopRef.current && !stopReason) {
          try {
            ifMatch = await send(item, {
              ifMatch,
              runId,
              retried: attempt > 0,
            });
            processed += 1;
            break;
          } catch (error) {
            const failure = failureOf(error);
            const message = getApiErrorMessage(error, fallbackError);
            if (failure === "row") {
              rejected.push({ item, error: message });
              processed += 1;
              break;
            }
            const delay = RETRY_DELAYS_MS[attempt];
            if (failure === "fatal" || delay === undefined) {
              stopReason = message;
              break;
            }
            attempt += 1;
            if (failure === "retry")
              await new Promise((resolve) =>
                setTimeout(
                  resolve,
                  Math.max(delay, (getRetryAfterSeconds(error) ?? 0) * 1000),
                ),
              );
            else
              // Máy khác vừa quét cùng phiếu: lấy version mới rồi gửi lại.
              ifMatch = await reload().catch(() => ifMatch);
          }
        }
        if (stopRef.current || stopReason) break;
        publish("running");
        if (processed % REFRESH_EVERY === 0) void onRefresh(false);
      }

      publish(processed === items.length ? "done" : "stopped");
      await onRefresh(true);
    },
    [send, reload, onRefresh, fallbackError],
  );

  const stop = useCallback(() => {
    stopRef.current = true;
  }, []);
  const clear = useCallback(() => setRun(null), []);

  return { run, start, stop, clear };
}

export function useInboundScanImport(
  documentId: string,
  t: TranslateFn,
  onRefresh: (final: boolean) => Promise<unknown>,
) {
  const send = useCallback<SendRow<ScanImportItem>>(
    async (item, { ifMatch, runId }) => {
      const [result] = await scanInboundDocument(documentId, [item.payload], {
        ifMatch,
        includeCodeValue: true,
        quantity: item.quantity,
        lotNo: item.lotNo || undefined,
        cartonCode: item.cartonCode || undefined,
        entrySource: "EXCEL_IMPORT",
        // Gửi lại cùng dòng phải dùng lại đúng key để server không cộng hai lần.
        idempotencyKey: `inbound-import-${runId}-${item.row}`,
      });
      return result.version;
    },
    [documentId],
  );
  const reload = useCallback(
    () =>
      fetchInboundDetail(documentId).then((detail) => detail.document.version),
    [documentId],
  );
  return useScanImportRun({
    send,
    reload,
    onRefresh,
    fallbackError: t("inbound.scan.invalidCode"),
  });
}
