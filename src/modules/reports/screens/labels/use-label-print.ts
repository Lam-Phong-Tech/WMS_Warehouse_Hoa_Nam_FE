import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";
import {
  hasAnyWmsPermission,
  WMS_ACTION_PERMISSIONS,
} from "@/shared/constants/wms-permissions";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import { useAuthStore } from "@/shared/store/auth.store";
import {
  printLabelSnapshot,
  reprintLabelSnapshot,
} from "@/modules/outbound/services/mvpOutboundService";
import type { PackingLabelEvent } from "@/modules/reports/packing-label/packing-label-api";
import {
  printGate,
  snapshotMissing,
  snapshotPayload,
} from "@/modules/reports/packing-label/packing-label-view";

export type PrintTarget = {
  labelId: string;
  labelCode: string;
  outboundNo: string;
  printerId?: string;
};

export type PrintContext = PrintTarget & {
  documentId: string;
  version: number;
  action: "PRINT" | "REPRINT";
  attempts: number;
  eventIds: string[];
};

export type PrintNotice = {
  tone: "success" | "warning" | "error";
  /** Hàm chứ không phải chuỗi, để đổi ngôn ngữ thì câu đổi theo. */
  text: (translate: TranslateFn) => string;
};

type Raw = Record<string, unknown>;

const readSnapshot = (labelId: string) =>
  http.get<Raw>(API_ENDPOINTS.LABEL_SNAPSHOT.replace(":id", labelId));
const eventsOf = (raw: Raw) =>
  Array.isArray(raw.print_events) ? (raw.print_events as Raw[]) : [];
const say =
  (...args: Parameters<TranslateFn>): PrintNotice["text"] =>
  (translate) =>
    translate(...args);
const failedResult = (value: string) =>
  value === "PRINT_FAILED" || value === "FAILED";

/** Lỗi mạng hoặc máy chủ: lệnh in có thể đã chạy, không được gửi lại ngay. */
function unknownOutcome(error: unknown): boolean {
  const { code = "", response } = error as {
    code?: string;
    response?: { status?: number };
  };
  return (
    !navigator.onLine ||
    (response?.status !== undefined && response.status >= 500) ||
    ["ECONNABORTED", "ERR_NETWORK", "ETIMEDOUT"].includes(code) ||
    /network|timeout|connection/i.test(
      error instanceof Error ? error.message : "",
    )
  );
}

/**
 * In và in lại nhãn ngay trên báo cáo (chuyển nguyên quy trình của RPT-05 cũ):
 * đọc lại bản lưu trước khi in, gửi kèm phiên bản và khóa chống in trùng, và
 * khóa mọi lệnh in khi chưa biết kết quả lần trước.
 */
export function useLabelPrint({
  online,
  onOpenDetail,
  onChanged,
}: {
  online: boolean;
  onOpenDetail: (labelId: string) => void;
  onChanged: () => void;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const permissions = useAuthStore((state) => state.permissionCodes);
  const superAdmin = useAuthStore((state) => state.isSuperAdmin);
  const canPrint = hasAnyWmsPermission(
    permissions,
    WMS_ACTION_PERMISSIONS.PACKING_LABEL_PRINT,
    superAdmin,
  );
  const canReprint = hasAnyWmsPermission(
    permissions,
    WMS_ACTION_PERMISSIONS.PACKING_LABEL_REPRINT,
    superAdmin,
  );
  const [context, setContext] = useState<PrintContext | null>(null);
  const [printerId, setPrinterId] = useState("");
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<PrintNotice | null>(null);
  const [uncertain, setUncertain] = useState<{
    labelId: string;
    previousIds: string[];
  } | null>(null);
  const lock = useRef(false);
  const allowed = (action: PrintContext["action"]) =>
    action === "REPRINT" ? canReprint : canPrint;
  const refreshSnapshot = (labelId: string) =>
    queryClient.invalidateQueries({
      queryKey: ["rpt-05", "label-snapshot", labelId],
    });

  const guarded = async (work: () => Promise<void>) => {
    if (lock.current || !online) return;
    lock.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const prepare = (target: PrintTarget) =>
    uncertain
      ? Promise.resolve()
      : guarded(async () => {
          setNotice(null);
          try {
            const raw = await readSnapshot(target.labelId);
            const payload = snapshotPayload(raw.label_payload);
            const attempts = eventsOf(raw);
            const waiting = attempts
              .filter((row) =>
                ["PENDING", "SENT", "PENDING_PRINT"].includes(
                  String(row.status),
                ),
              )
              .map(() => ({ result: "PENDING_PRINT" }) as PackingLabelEvent);
            const gate = (translate: TranslateFn) =>
              printGate(
                String(raw.status),
                waiting,
                snapshotMissing(payload, translate),
                translate,
              );
            const { action } = gate(t);
            if (!action) {
              setNotice({
                tone: "warning",
                text: (translate) => gate(translate).reason,
              });
              void refreshSnapshot(target.labelId);
              onOpenDetail(target.labelId);
              return;
            }
            if (!allowed(action)) {
              setNotice({
                tone: "warning",
                text: say("packingLabelReport.noPrintPermission"),
              });
              return;
            }
            const version = Number(raw.version);
            if (
              !raw.outbound_document_id ||
              raw.version == null ||
              !Number.isFinite(version)
            ) {
              setNotice({
                tone: "error",
                text: say("packingLabelReport.missingVersion"),
              });
              return;
            }
            setContext({
              ...target,
              documentId: String(raw.outbound_document_id),
              version,
              action,
              attempts: attempts.length,
              eventIds: attempts.map((row) => String(row.id)),
            });
            setPrinterId(target.printerId || "");
            setReason("");
            setInvalid(false);
          } catch (error) {
            setNotice({
              tone: "error",
              text: (translate) =>
                getApiErrorMessage(
                  error,
                  translate("packingLabelReport.loadSnapshotError"),
                ),
            });
          }
        });

  const submit = async () => {
    if (!context || uncertain || !allowed(context.action)) return;
    if (!printerId || (context.action === "REPRINT" && !reason.trim())) {
      setInvalid(true);
      return;
    }
    await guarded(async () => {
      setNotice(null);
      try {
        const input = {
          documentId: context.documentId,
          labelId: context.labelId,
          printerConfigId: printerId,
          ifMatch: context.version,
          idempotencyKey: `rpt05-${context.action.toLowerCase()}-${crypto.randomUUID()}`,
        };
        const response =
          context.action === "REPRINT"
            ? await reprintLabelSnapshot({ ...input, reason: reason.trim() })
            : await printLabelSnapshot(input);
        const result = String(response.status ?? response.result ?? "");
        setNotice({
          tone: failedResult(result) ? "error" : "success",
          text: say(
            result === "PRINTED"
              ? "packingLabelReport.printerConfirmed"
              : failedResult(result)
                ? "packingLabelReport.printerFailed"
                : "packingLabelReport.printAccepted",
          ),
        });
      } catch (error) {
        if (unknownOutcome(error)) {
          setUncertain({
            labelId: context.labelId,
            previousIds: context.eventIds,
          });
          setNotice({
            tone: "warning",
            text: say("packingLabelReport.printUncertain"),
          });
        } else {
          setNotice({
            tone: "error",
            text: (translate) =>
              getApiErrorMessage(
                error,
                translate("packingLabelReport.submitPrintError"),
              ),
          });
        }
      }
      setContext(null);
      void refreshSnapshot(context.labelId);
      onChanged();
    });
  };

  /** Hỏi lại máy chủ kết quả của lệnh in chưa rõ, không gửi lệnh mới. */
  const reconcile = async () => {
    if (!uncertain) return;
    await guarded(async () => {
      try {
        const raw = await readSnapshot(uncertain.labelId);
        const at = (row: Raw) => String(row.requested_at ?? row.created_at);
        const latest = eventsOf(raw)
          .filter((row) => !uncertain.previousIds.includes(String(row.id)))
          .sort((a, b) => at(b).localeCompare(at(a)))[0];
        if (
          !latest ||
          !["PRINTED", "FAILED", "PRINT_FAILED"].includes(String(latest.status))
        ) {
          setNotice({
            tone: "warning",
            text: say("packingLabelReport.noFinalResult"),
          });
          return;
        }
        setUncertain(null);
        setNotice({
          tone: "success",
          text: say("packingLabelReport.reconciled"),
        });
        void refreshSnapshot(uncertain.labelId);
        onChanged();
      } catch (error) {
        setNotice({
          tone: "error",
          text: (translate) =>
            getApiErrorMessage(
              error,
              translate("packingLabelReport.reconcileError"),
            ),
        });
      }
    });
  };

  return {
    canPrint,
    canReprint,
    allowed,
    online,
    busy,
    notice,
    uncertain: uncertain !== null,
    context,
    printerId,
    reason,
    invalid,
    setPrinterId: (value: string) => {
      setPrinterId(value);
      setInvalid(false);
    },
    setReason: (value: string) => {
      setReason(value);
      setInvalid(false);
    },
    prepare: (target: PrintTarget) => void prepare(target),
    submit: () => void submit(),
    reconcile: () => void reconcile(),
    cancel: () => {
      if (!busy) setContext(null);
    },
  };
}

export type LabelPrint = ReturnType<typeof useLabelPrint>;
