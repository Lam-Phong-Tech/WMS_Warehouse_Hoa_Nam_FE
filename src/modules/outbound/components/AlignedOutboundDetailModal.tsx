import { parseDateTime } from "@/shared/utils/date-time";
import { useEffect, useMemo, useRef, useState } from "react";
import "./outbound-dialog.css";
import "./outbound-detail-drawer.css";
import dayjs from "dayjs";
import { OutboundNfcProducts } from "./OutboundNfcProducts";
import { OutboundEditInfoModal } from "./OutboundEditInfoModal";
import {
  Box,
  Grid,
  MenuItem,
  Stack,
  UiAlert,
  UiAutocomplete,
  UiDialog,
  UiDrawer,
  UiStatusBadge,
  type UiStatusTone,
  UiTextField,
  useUiConfirm,
} from "@/shared/ui";
import { CheckOutlined } from "@/shared/components/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invalidateStockDerived } from "@/shared/cache/invalidation";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/shared/api/api-error";
import {
  classifyPostIssueError,
  shouldReuseIdempotencyKey,
} from "@/shared/api/post-issue-contract";
import { guardBackdropClose } from "@/shared/utils/dialogGuard";
import { useDialogExit } from "@/shared/utils/useDialogExit";
import { DocumentAttachmentsPanel } from "@/shared/components/DocumentAttachmentsPanel";
import { CameraScanModal } from "@/shared/components/forms/CameraScanModal";
import {
  ResponsiveDataTable,
  type ResponsiveTableColumn,
} from "@/shared/components/data-display/ResponsiveDataTable";
import { CopyableId } from "@/shared/components/data-display/CopyableId";
import { SkuLink } from "@/shared/components/data-display/SkuLink";
import { useHasPermission } from "@/shared/components/permission";
import { WMS_ACTION_PERMISSIONS } from "@/shared/constants/wms-permissions";
import {
  OUTBOUND_STATUS_LABELS,
  businessLabel,
} from "@/shared/constants/business-labels";
import {
  cancelOutboundDocument,
  createPackingLabel,
  fetchAvailableQtyBySku,
  fetchOutboundDetail,
  fetchPackingLabels,
  fetchPrinterConfigs,
  findOutboundCarton,
  postOutboundIssue,
  previewPackingLabel,
  printLabelSnapshot,
  readyPackingLabel,
  reprintLabelSnapshot,
  scanOutboundCarton,
  scanOutboundItem,
  unmatchOutboundItem,
  type IssueEvidence,
  type OutboundItemMatchRecord,
  type OutboundLineRecord,
  type PackingLabelRecord,
} from "@/modules/outbound/services/alignedOutboundService";
import type { ReactNode } from "react";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import { localizeMessage } from "@/shared/i18n/localize-message";
import type { MessageKey } from "@/shared/i18n/messages";
import { PackingLabelPreviewDialog } from "@/modules/outbound/components/PackingLabelPreviewDialog";
import { validatePhone } from "@/shared/constants/validation.constants";

/** Lý do hủy phải đủ ý cho tra soát; trần khớp BE cancel `reason` max:1000. */
const CANCEL_REASON_MIN = 5;
const CANCEL_REASON_MAX = 1000;
/** Ghi chú lý do in lại nhãn — trần BE `reason` max:500. */
const REPRINT_NOTE_MAX = 500;

const OUTBOUND_STATUS_TONES: Record<string, UiStatusTone> = {
  DRAFT: "neutral",
  SCANNING: "info",
  POSTED: "success",
  CANCELLED: "error",
};

/**
 * Lý do in lại nhãn thường gặp (mục 9) + "Khác" cho phép nhập tay.
 *
 * CHUỖI Ở ĐÂY LÀ GIÁ TRỊ GỬI BE (`printMutation.mutate(reason)`) và được ghi
 * vào nhật ký in — KHÔNG dịch, nếu không nhật ký sẽ lẫn hai thứ tiếng tuỳ theo
 * ngôn ngữ người thao tác đang chọn. Chỉ phần HIỂN THỊ được dịch, qua
 * `REPRINT_REASON_LABELS` bên dưới.
 */
const REPRINT_REASONS = [
  "Máy in hết mực",
  "Lỗi máy in",
  "Nhãn bị hỏng / rách",
  "In lại chứng từ",
  "Khác",
] as const;

const OTHER_REPRINT_REASON = "Khác";

const REPRINT_REASON_LABELS: Record<
  (typeof REPRINT_REASONS)[number],
  MessageKey
> = {
  "Máy in hết mực": "outbound.reprint.tonerEmpty",
  "Lỗi máy in": "outbound.reprint.printerError",
  "Nhãn bị hỏng / rách": "outbound.reprint.damagedLabel",
  "In lại chứng từ": "outbound.reprint.reprintDocument",
  Khác: "outbound.reprint.other",
};

interface Props {
  documentId: string;
  onClose: () => void;
  onChanged?: () => void;
}

type DetailPanel = "scan" | "post" | "label" | "attachments" | "nfc";

function makeKey(prefix: string): string {
  const random =
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  return `${prefix}-${random}`;
}

function short(value?: string | null): string {
  if (!value) return EMPTY_TEXT;
  return value.length > 18 ? `${value.slice(0, 14)}…` : value;
}

function labelStatus(t: TranslateFn, value?: string | null): string {
  const labels: Record<string, MessageKey> = {
    DRAFT: "outbound.detail.labelStatusDraft",
    PENDING_PRINT: "outbound.detail.labelStatusPendingPrint",
    PREVIEWED: "outbound.detail.labelStatusPreviewed",
    READY_TO_PRINT: "outbound.detail.labelStatusReadyToPrint",
    PRINTED: "outbound.detail.labelStatusPrinted",
    PRINT_FAILED: "outbound.detail.labelStatusPrintFailed",
  };
  if (!value) return t("outbound.detail.labelStatusNone");
  const key = labels[value];
  return key ? t(key) : value;
}

/** Khung viền section dùng chung trong modal (thay Box sx lặp lại). */
const SECTION_SX = {
  border: "1px solid",
  borderColor: "divider",
  borderRadius: "var(--ops-radius-card)",
  p: 2,
} as const;

function DetailField({
  label,
  value,
  size,
}: {
  label: ReactNode;
  value: ReactNode;
  size?: { xs?: number; sm?: number };
}) {
  return (
    <Grid
      className="hn-outbound-detail__field"
      size={size ?? { xs: 12, sm: 6 }}
    >
      <Box
        sx={{
          typography: "caption",
          color: "text.secondary",
          display: "block",
        }}
      >
        {label}
      </Box>
      <Box sx={{ typography: "body2" }}>{value}</Box>
    </Grid>
  );
}

/**
 * GĐ1: Quét đủ -> Ghi nhận xuất kho & In nhãn -> Post Issue trừ tồn đúng một
 * lần -> chuẩn bị preview nhãn. In/in lại là thao tác vận hành độc lập và không
 * tồn tại trạng thái nghiệp vụ "đã dán".
 */
export function AlignedOutboundDetailModal({
  documentId,
  onClose,
  onChanged,
}: Props) {
  const can = useHasPermission();
  const t = useT();
  // Bước "chuẩn bị nhãn" (tạo snapshot -> preview -> ready) là một chuỗi API
  // riêng với bộ quyền riêng, không đi kèm outbound.post. Tách cờ ra để nút và
  // luồng sau khi Post nói đúng những gì người dùng thực sự làm được.
  const canPrepareLabel =
    WMS_ACTION_PERMISSIONS.PACKING_LABEL_PREVIEW.some(can) ||
    WMS_ACTION_PERMISSIONS.PACKING_LABEL_READY.some(can);
  const canEditHeader =
    can("outbound.request.manual_create") || can("outbound.import");
  const canAttach = can("outbound.scan") || can("outbound.post");
  const dialog = useDialogExit(onClose);
  const queryClient = useQueryClient();
  const [version, setVersion] = useState<number | null>(null);
  const [lineId, setLineId] = useState("");
  const [scanCode, setScanCode] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [customerPhone, setCustomerPhone] = useState("");
  const [printerId, setPrinterId] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelReasonError, setCancelReasonError] = useState<string | null>(
    null,
  );
  // Lý do in lại nhãn (mục 9): bắt buộc chọn trước khi reprint.
  const [reprintOpen, setReprintOpen] = useState(false);
  const [reprintReasonKey, setReprintReasonKey] = useState("");
  const [reprintReasonNote, setReprintReasonNote] = useState("");
  const [evidence, setEvidence] = useState<IssueEvidence | null>(null);
  const [preparedLabel, setPreparedLabel] = useState<PackingLabelRecord | null>(
    null,
  );
  const [labelWarning, setLabelWarning] = useState<string | null>(null);
  const [labelPreviewOpen, setLabelPreviewOpen] = useState(false);
  const [selectedPanel, setSelectedPanel] = useState<DetailPanel | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [postConfirmOpen, setPostConfirmOpen] = useState(false);
  const postKeyRef = useRef<string | null>(null);
  // Xác nhận trước khi gỡ đối chiếu — confirmDialog PHẢI render trong cây bên dưới.
  const { confirm, confirmDialog } = useUiConfirm();

  const detailQuery = useQuery({
    queryKey: ["mvp-outbound", "detail", documentId],
    queryFn: () => fetchOutboundDetail(documentId),
  });
  const labelQuery = useQuery({
    // Khoá PHẢI mang documentId vì truy vấn nay chỉ lấy nhãn của đúng phiếu này.
    // Giữ khoá chung cũ thì phiếu mở sau sẽ đọc trúng cache nhãn của phiếu trước.
    queryKey: ["mvp-outbound", "packing-labels", documentId],
    queryFn: () => fetchPackingLabels(documentId),
  });
  const printerQuery = useQuery({
    queryKey: ["mvp-outbound", "printers"],
    queryFn: fetchPrinterConfigs,
  });

  const detail = detailQuery.data;
  const doc = detail?.document;
  const lineSkuIds = useMemo(
    () => [
      ...new Set(
        (detail?.lines ?? []).map((line) => line.productId).filter(Boolean),
      ),
    ],
    [detail],
  );
  const availabilityQuery = useQuery({
    queryKey: ["mvp-outbound", "availability", documentId, lineSkuIds],
    enabled: lineSkuIds.length > 0,
    retry: false,
    queryFn: () => fetchAvailableQtyBySku(lineSkuIds),
  });

  const activeMatches = useMemo(
    () =>
      (detail?.itemMatches ?? []).filter((match) => match.status !== "REMOVED"),
    [detail],
  );
  const serverLabel = useMemo(
    () =>
      (labelQuery.data ?? []).find(
        (label) => label.documentId === documentId,
      ) ?? null,
    [documentId, labelQuery.data],
  );
  // Local preparation can finish ahead of the list response. Keep that newer
  // revision, then return to the server row once it catches up or replaces it.
  const packingLabel =
    preparedLabel &&
    (!serverLabel ||
      (serverLabel.id === preparedLabel.id &&
        serverLabel.version < preparedLabel.version))
      ? preparedLabel
      : serverLabel;
  const activePrinters = (printerQuery.data ?? []).filter(
    (printer) => printer.status === "ACTIVE",
  );

  useEffect(() => {
    if (!detail) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- State follows a changed external input or route.
    setVersion(detail.document.version);
    if (
      lineId &&
      !detail.lines.some(
        (line) => line.id === lineId && line.scanned < line.expected,
      )
    ) {
      setLineId("");
    }
  }, [detail, lineId]);

  useEffect(() => {
    postKeyRef.current = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- State follows a changed external input or route.
    setPreparedLabel(null);
    setLabelWarning(null);
  }, [documentId]);

  useEffect(() => {
    if (!printerId && activePrinters[0]?.id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- State follows a changed external input or route.
      setPrinterId(activePrinters[0].id);
    }
  }, [activePrinters, printerId]);

  const totalExpected =
    detail?.lines.reduce((sum, line) => sum + line.expected, 0) ?? 0;
  const totalScanned =
    detail?.lines.reduce((sum, line) => sum + line.scanned, 0) ?? 0;
  const fullScan = Boolean(
    detail?.lines.length &&
    detail.lines.every(
      (line) => line.expected > 0 && line.scanned === line.expected,
    ),
  );
  const mutable = doc?.status === "DRAFT" || doc?.status === "SCANNING";
  const posted = doc?.status === "POSTED";
  const activePanel: DetailPanel = selectedPanel ?? (posted ? "label" : "scan");

  const stepPanels = [
    { key: "scan" as const, label: t("outbound.detail.step1") },
    { key: "post" as const, label: t("outbound.detail.step2") },
    { key: "label" as const, label: t("outbound.detail.step3") },
  ];
  /** Trạng thái từng bước cho stepper: done (xanh nhạt + dấu tích),
   * current (tô primary), upcoming (viền line, chữ muted). */
  const stepState = (key: "scan" | "post" | "label") => {
    if (key === "scan") {
      if (fullScan) return "done" as const;
      return activePanel === "scan"
        ? ("current" as const)
        : ("upcoming" as const);
    }
    if (key === "post") {
      if (posted) return "done" as const;
      return activePanel === "post"
        ? ("current" as const)
        : ("upcoming" as const);
    }
    return activePanel === "label"
      ? ("current" as const)
      : ("upcoming" as const);
  };

  // Tự nhảy bước MỘT LẦN cho từng phiếu: vừa quét đủ && phiếu đang SCANNING
  // && người dùng đang ở bước 1 → sang bước 2. Nhớ id phiếu đã nhảy để đổi
  // sang phiếu khác vẫn cho nhảy tiếp; không bao giờ kéo bước ngược lại.
  const autoAdvancedRef = useRef<string | null>(null);
  useEffect(() => {
    if (autoAdvancedRef.current === documentId) return;
    if (
      fullScan &&
      doc?.status === "SCANNING" &&
      (selectedPanel === null || selectedPanel === "scan")
    ) {
      autoAdvancedRef.current = documentId;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Panel tự nhảy khi điều kiện "đã quét đủ" vừa chuyển true (sự kiện bên ngoài), cùng mẫu với các setState theo dữ liệu bên ngoài ở trên.
      setSelectedPanel("post");
      toast.success(t("outbound.detail.autoAdvanceToPost"));
    }
  }, [fullScan, doc?.status, selectedPanel, t, documentId]);
  // Dùng validatePhone chung (đầu số VN hợp lệ) thay vì regex 0+9 số tại chỗ.
  const customerPhoneCheck =
    customerPhone === "" ? null : validatePhone(customerPhone);
  const customerPhoneValid = customerPhoneCheck?.isValid ?? true;
  const availability = availabilityQuery.data ?? {};
  // Chỉ có ý nghĩa TRƯỚC khi ghi nhận xuất kho ("sắp xuất, tồn có đủ không?").
  // Sau khi POSTED, tồn kho đã bị trừ đúng bằng số đã xuất nên tồn khả dụng
  // giảm là kết quả bình thường, không phải cảnh báo thiếu hàng.
  const shortStockLines = posted
    ? []
    : (detail?.lines ?? []).filter(
        (line) =>
          availabilityQuery.isSuccess &&
          (availability[line.productId] ?? 0) < line.expected,
      );

  const postBlockReason = !doc
    ? ""
    : !doc.outboundRequestId
      ? t("outbound.detail.blockMissingRequest")
      : !fullScan
        ? t("outbound.detail.blockNotScanned", {
            scanned: totalScanned,
            expected: totalExpected,
          })
        : doc.status !== "SCANNING"
          ? t("outbound.detail.blockNotReady")
          : !customerPhoneValid
            ? t("outbound.detail.blockPhone")
            : "";
  const postReady = Boolean(doc && !postBlockReason);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["mvp-outbound", "detail", documentId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["mvp-outbound", "packing-labels"],
      }),
      queryClient.invalidateQueries({ queryKey: ["mvp-outbound", "list"] }),
      // Ghi sổ phiếu xuất trừ tồn -> làm mới cả tồn kho/dashboard/báo cáo.
      invalidateStockDerived(queryClient),
    ]);
    onChanged?.();
  };

  const prepareLabel = async (
    existing?: PackingLabelRecord | null,
  ): Promise<PackingLabelRecord> => {
    let label = existing ?? packingLabel;
    if (!label) {
      label = await createPackingLabel({ documentId, customerPhone });
    }
    if (["DRAFT", "PENDING_PRINT"].includes(label.status)) {
      label = await previewPackingLabel({
        documentId,
        labelId: label.id,
        ifMatch: label.version,
      });
    }
    if (label.status === "PREVIEWED") {
      label = await readyPackingLabel({
        documentId,
        labelId: label.id,
        ifMatch: label.version,
        idempotencyKey: makeKey(`label-ready-${label.id}`),
      });
    }
    setPreparedLabel(label);
    return label;
  };

  const scanMutation = useMutation({
    mutationFn: async (input: {
      rawCode: string;
      scanSource: "CAMERA" | "MANUAL";
    }) => {
      const codeValue = input.rawCode.trim();
      if (!detail || !codeValue) {
        throw new Error(t("outbound.detail.needScanCode"));
      }
      const ifMatch = version ?? detail.document.version;
      // Mã trên tem có thể là mã thùng: hỏi lại rồi đưa cả thùng vào phiếu.
      const carton =
        /^HN\d+\|/i.test(codeValue) || codeValue.length > 100
          ? null
          : await findOutboundCarton(documentId, codeValue);
      if (carton) {
        const accepted = await confirm({
          title: t("outbound.detail.cartonTitle", { code: carton.code }),
          content: t("outbound.detail.cartonBody", {
            count: carton.itemCount,
            sku: [carton.skuCode, carton.skuName].filter(Boolean).join(" · "),
          }),
          confirmText: t("outbound.detail.cartonConfirm", {
            count: carton.itemCount,
          }),
          cancelText: t("outbound.detail.unscanCancel"),
        });
        if (!accepted) return null;
        const { version: next } = await scanOutboundCarton({
          documentId,
          code: carton.code,
          scanSource: input.scanSource,
          ifMatch,
        });
        return {
          version: next,
          message: t("outbound.detail.cartonDone", {
            count: carton.itemCount,
            code: carton.code,
          }),
        };
      }
      const { version: next } = await scanOutboundItem({
        documentId,
        lineId: lineId || undefined,
        codeValue,
        scanSource: input.scanSource,
        ifMatch,
      });
      return { version: next, message: t("outbound.detail.scanned") };
    },
    onSuccess: async (result) => {
      if (!result) return;
      setVersion(result.version || null);
      setScanCode("");
      toast.success(result.message);
      await refresh();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, t("outbound.detail.scanError"))),
  });

  const unmatchMutation = useMutation({
    mutationFn: async (matchId: string) => {
      if (!detail) throw new Error(t("outbound.detail.notLoaded"));
      return unmatchOutboundItem({
        documentId,
        matchId,
        ifMatch: version ?? detail.document.version,
      });
    },
    onSuccess: async (result) => {
      setVersion(result.version || null);
      toast.success(t("outbound.detail.unscanned"));
      await refresh();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, t("outbound.detail.unscanError"))),
  });

  const postAndLabelMutation = useMutation({
    mutationFn: async () => {
      if (!detail || !postReady) {
        throw new Error(postBlockReason || t("outbound.detail.notReady"));
      }
      const idempotencyKey =
        postKeyRef.current ?? makeKey(`post-issue-${documentId}`);
      postKeyRef.current = idempotencyKey;
      return postOutboundIssue({
        documentId,
        ifMatch: version ?? detail.document.version,
        idempotencyKey,
      });
    },
    onSuccess: async (result) => {
      postKeyRef.current = null;
      setEvidence(result);
      setVersion(result.version || null);
      setLabelWarning(null);
      // Ghi nhận xong → tự nhảy bước 3 (Xem và in nhãn).
      setSelectedPanel("label");
      // Không cố chuẩn bị nhãn khi người dùng không có quyền nhãn: bước này gọi
      // POST /label-snapshots + preview + ready (label.print / packing_label.*).
      // WAREHOUSE_APPROVER có outbound.post nhưng không có nhóm quyền nhãn, nên
      // trước đây MỌI lần xuất kho của vai này đều kết thúc bằng cảnh báo
      // "chưa chuẩn bị được nhãn" — đúng về kỹ thuật nhưng đọc như một lỗi.
      if (!canPrepareLabel) {
        toast.success(
          result.replayed
            ? t("outbound.detail.postReplayed")
            : t("outbound.detail.postSuccess"),
        );
        await refresh();
        return;
      }
      try {
        await prepareLabel();
        toast.success(
          result.replayed
            ? t("outbound.detail.postReplayedWithLabel")
            : t("outbound.detail.postSuccessWithLabel"),
        );
      } catch (error) {
        const message = getApiErrorMessage(
          error,
          t("outbound.detail.postLabelFailed"),
        );
        setLabelWarning(message);
        toast.warning(message);
      }
      await refresh();
    },
    onError: async (error) => {
      if (!shouldReuseIdempotencyKey(error)) postKeyRef.current = null;
      const outcome = classifyPostIssueError(error);
      toast.error(
        outcome?.message ??
          getApiErrorMessage(error, t("outbound.detail.postError")),
      );
      if (outcome !== null) await refresh();
    },
  });

  const labelPrepareMutation = useMutation({
    mutationFn: () => prepareLabel(),
    onSuccess: async () => {
      setLabelWarning(null);
      toast.success(t("outbound.detail.labelReady"));
      await refresh();
    },
    onError: (error) => {
      const message = getApiErrorMessage(
        error,
        t("outbound.detail.labelPrepareError"),
      );
      setLabelWarning(message);
      toast.error(message);
    },
  });

  const printMutation = useMutation({
    mutationFn: async (reprintReason?: string) => {
      if (!printerId) throw new Error(t("outbound.detail.needPrinter"));
      let label = packingLabel;
      if (
        !label ||
        !["READY_TO_PRINT", "PRINT_FAILED", "PRINTED"].includes(label.status)
      ) {
        label = await prepareLabel(label);
      }
      const payload = {
        documentId,
        labelId: label.id,
        printerConfigId: printerId,
        ifMatch: label.version,
        idempotencyKey: makeKey(`label-print-${label.id}`),
      };
      // In lại (nhãn đã PRINTED) phải kèm lý do để BE ghi vào nhật ký in.
      return label.status === "PRINTED"
        ? reprintLabelSnapshot({ ...payload, reason: reprintReason })
        : printLabelSnapshot(payload);
    },
    onSuccess: async () => {
      toast.success(t("outbound.detail.printSent"));
      setPreparedLabel(null);
      setReprintOpen(false);
      setReprintReasonKey("");
      setReprintReasonNote("");
      await refresh();
    },
    onError: async (error) => {
      toast.error(
        `${getApiErrorMessage(error, t("outbound.detail.printError"))} ${t("outbound.detail.printErrorSuffix")}`,
      );
      // BE bump version của label_snapshot kể cả khi PRINT_FAILED; giữ preparedLabel
      // cũ sẽ làm lần in lại kế tiếp gửi If-Match version lỗi thời → 412.
      setPreparedLabel(null);
      await refresh();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!detail || !cancelReason.trim())
        throw new Error(t("outbound.detail.needCancelReason"));
      return cancelOutboundDocument(
        documentId,
        cancelReason.trim(),
        version ?? detail.document.version,
      );
    },
    onSuccess: async () => {
      toast.success(t("outbound.detail.cancelled"));
      setCancelOpen(false);
      await refresh();
      dialog.close();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, t("outbound.detail.cancelError"))),
  });

  // Gỡ đối chiếu là thao tác không hoàn tác được bằng nút bấm: muốn tính lại
  // vào phiếu phải quét lại sản phẩm thật — bắt buộc xác nhận trước khi gọi server.
  const handleUnmatch = async (match: OutboundItemMatchRecord) => {
    const accepted = await confirm({
      title: t("outbound.detail.unscanTitle"),
      content: t("outbound.detail.unscanDescription"),
      confirmText: t("outbound.detail.unscanConfirm"),
      cancelText: t("outbound.detail.unscanCancel"),
      tone: "danger",
    });
    if (!accepted) return;
    unmatchMutation.mutate(match.id);
  };

  // Gom mã đã quét theo dòng để gộp bảng còn MỘT bảng: mỗi hàng là một dòng
  // SKU và mã QR/serial nó đại diện (trước đây tách thành hai bảng rời:
  // dòng hàng và mã đã quét, người dùng phải tự đối chiếu với nhau).
  const matchesByLine = useMemo(() => {
    const map = new Map<string, OutboundItemMatchRecord[]>();
    for (const match of activeMatches) {
      const list = map.get(match.lineId);
      if (list) list.push(match);
      else map.set(match.lineId, [match]);
    }
    return map;
  }, [activeMatches]);

  const canRemoveMatch = mutable && can("outbound.scan");
  const renderMatchChips = (lineId: string) => {
    const items = matchesByLine.get(lineId) ?? [];
    if (!items.length) {
      return <span className="hn-match-empty">{EMPTY_TEXT}</span>;
    }
    return (
      <div className="hn-match-chip-list">
        {items.map((match) => {
          const code =
            match.itemCode || match.serialNumber || short(match.itemId);
          return (
            <span key={match.id} className="hn-match-chip">
              <span className="hn-match-chip-code" title={code}>
                {code}
              </span>
              {canRemoveMatch ? (
                <ActionIconButton
                  kind="delete"
                  label={`${t("outbound.detail.remove")} ${code}`}
                  sx={{ width: 20, height: 20 }}
                  onClick={() => void handleUnmatch(match)}
                />
              ) : null}
            </span>
          );
        })}
      </div>
    );
  };

  const lineColumns: ResponsiveTableColumn<OutboundLineRecord>[] = [
    {
      key: "productId",
      header: "SKU",
      width: 170,
      render: (row) =>
        row.skuCode ? (
          <SkuLink id={row.productId} code={row.skuCode} />
        ) : (
          short(row.productId)
        ),
    },
    /*
     * UAT TC_UI_09 (Ảnh 1): hai cột số này từng căn phải — tiêu đề dạt về mép
     * phải trong khi mọi cột khác căn trái, người dùng đọc thành "lệch cột".
     * Đồng bộ căn trái theo yêu cầu UAT.
     */
    {
      key: "expected",
      header: t("outbound.detail.colExpected"),
      width: 100,
      render: (row) => row.expected,
    },
    {
      key: "scanned",
      header: t("outbound.detail.colScanned"),
      width: 100,
      render: (row) => row.scanned,
    },
    // Cột tự dựng JSX — không cắt chữ (chip mã + nút gỡ dính vào chip).
    {
      key: "matches",
      header: t("outbound.detail.colProduct"),
      truncate: 0,
      render: (row) => renderMatchChips(row.id),
    },
  ];

  // Header gom title (chữ thuần — giữ nguyên tên accessible của drawer) +
  // headerEnd: nhóm chuyển tab phụ (Chứng từ đính kèm / Sản phẩm & NFC) —
  // theo yêu cầu người dùng, nút này nằm trên cùng một hàng với tiêu đề,
  // không nằm cạnh bước nghiệp vụ. Chỉ hiện khi phiếu đã sẵn sàng
  // (loading/lỗi không có panel nào để chuyển sang).
  const showPanelUtility =
    !detailQuery.isLoading &&
    !detailQuery.isError &&
    Boolean(detail) &&
    Boolean(doc);
  const panelUtility = showPanelUtility ? (
    <div className="hn-step-utility hn-step-utility--header">
      <button
        type="button"
        className="hn-step-utility-btn"
        aria-pressed={activePanel === "attachments"}
        onClick={() => setSelectedPanel("attachments")}
      >
        {t("shared.attachments.title")}
      </button>
      <button
        type="button"
        className="hn-step-utility-btn"
        aria-pressed={activePanel === "nfc"}
        onClick={() => setSelectedPanel("nfc")}
      >
        {t("nfc.outboundNfcTab")}
      </button>
    </div>
  ) : null;

  const headerEnd = (
    <>
      {panelUtility}
      <ActionIconButton
        kind="close"
        label={t("common.close")}
        onClick={dialog.close}
      />
    </>
  );
  const drawerTitle = t("outbound.detail.title");

  if (detailQuery.isLoading) {
    return (
      <UiDrawer
        className="hn-outbound-dialog hn-outbound-detail-drawer"
        {...dialog.dialogProps}
        width={820}
        title={drawerTitle}
        headerEnd={headerEnd}
      >
        {t("outbound.detail.loading")}
      </UiDrawer>
    );
  }

  if (detailQuery.isError || !detail || !doc) {
    return (
      <UiDrawer
        className="hn-outbound-dialog hn-outbound-detail-drawer"
        {...dialog.dialogProps}
        width={820}
        title={drawerTitle}
        headerEnd={headerEnd}
      >
        <UiAlert tone="error">
          {getApiErrorMessage(
            detailQuery.error,
            t("outbound.detail.loadError"),
          )}
        </UiAlert>
      </UiDrawer>
    );
  }

  return (
    <>
      <UiDrawer
        className="hn-outbound-dialog hn-outbound-detail-drawer"
        {...dialog.dialogProps}
        width={820}
        title={drawerTitle}
        headerEnd={headerEnd}
        actions={
          (doc?.status === "DRAFT" && canEditHeader) ||
          (can("outbound.cancel") && mutable) ? (
            <Stack
              direction="row"
              spacing={1.5}
              sx={{ justifyContent: "flex-end" }}
            >
              {can("outbound.cancel") && mutable ? (
                <ActionButton
                  kind="deactivate"
                  onClick={() => setCancelOpen(true)}
                >
                  {t("outbound.detail.cancelTrigger")}
                </ActionButton>
              ) : null}
              {doc?.status === "DRAFT" && canEditHeader ? (
                <ActionButton kind="edit" onClick={() => setEditOpen(true)}>
                  {t("outbound.edit.action")}
                </ActionButton>
              ) : null}
            </Stack>
          ) : undefined
        }
      >
        <Stack spacing={2}>
          <Box className="hn-outbound-dialog__section" sx={SECTION_SX}>
            <Grid container spacing={2}>
              <DetailField
                label={t("outbound.detail.fieldDocument")}
                value={doc.code}
              />
              <DetailField
                label={t("outbound.detail.fieldStatus")}
                value={
                  <UiStatusBadge
                    tone={OUTBOUND_STATUS_TONES[doc.status] ?? "neutral"}
                    label={businessLabel(OUTBOUND_STATUS_LABELS, doc.status)}
                  />
                }
              />
              <DetailField
                label={t("outbound.detail.fieldRecipient")}
                value={doc.recipientName || EMPTY_TEXT}
              />
              <DetailField
                label={t("outbound.detail.fieldScanned")}
                value={`${totalScanned}/${totalExpected}`}
              />
              <DetailField
                label={t("outbound.detail.fieldCreatedBy")}
                value={
                  doc.createdBy && doc.createdBy !== "-"
                    ? doc.createdBy
                    : EMPTY_TEXT
                }
              />
              <DetailField
                label={t("outbound.detail.fieldScannedBy")}
                value={doc.scannedByNames?.join(", ") || EMPTY_TEXT}
              />
              <DetailField
                label={t("outbound.detail.fieldPostedBy")}
                value={doc.postedBy || EMPTY_TEXT}
              />
              {doc.cancelledBy ? (
                <DetailField
                  label={t("outbound.detail.fieldCancelledBy")}
                  value={doc.cancelledBy}
                />
              ) : null}
            </Grid>
            <details
              className="hn-outbound-detail__additional"
              open={
                Boolean(doc.postedAt) ||
                !doc.outboundRequestId ||
                !doc.requestNo
              }
            >
              <summary>{t("outbound.detail.additionalInfo")}</summary>
              <Grid container spacing={2}>
                <DetailField
                  label={t("outbound.list.colRequestNo")}
                  value={
                    !doc.outboundRequestId ? (
                      <span
                        className="hn-outbound-data-warning"
                        data-tone="error"
                      >
                        {t("outbound.list.missingRequest")}
                      </span>
                    ) : (
                      doc.requestNo || (
                        <span className="hn-outbound-data-warning">
                          {t("outbound.list.noRequestNo")}
                        </span>
                      )
                    )
                  }
                />
                <DetailField
                  label={t("outbound.list.colCreated")}
                  value={
                    dayjs(doc.createdAt ?? doc.date).isValid()
                      ? parseDateTime(doc.createdAt ?? doc.date).format(
                          "DD/MM/YYYY HH:mm",
                        )
                      : EMPTY_TEXT
                  }
                />
                <DetailField
                  label={t("outbound.detail.fieldPostedAt")}
                  value={
                    doc.postedAt && parseDateTime(doc.postedAt).isValid()
                      ? parseDateTime(doc.postedAt).format("DD/MM/YYYY HH:mm")
                      : EMPTY_TEXT
                  }
                />
                <DetailField
                  label={t("outbound.list.colNote")}
                  value={doc.note || EMPTY_TEXT}
                />
              </Grid>
            </details>
          </Box>

          <div className="hn-stepper-row">
            <div
              className="hn-stepper"
              role="tablist"
              aria-label={t("outbound.detail.title")}
            >
              {stepPanels.map((step, index) => {
                const state = stepState(step.key);
                return (
                  <button
                    key={step.key}
                    type="button"
                    role="tab"
                    id={`outbound-step-${step.key}`}
                    aria-selected={state === "current"}
                    aria-controls={`outbound-panel-${step.key}`}
                    className={`hn-stepper-item is-${state}`}
                    onClick={() => setSelectedPanel(step.key)}
                  >
                    <span className="hn-stepper-number" aria-hidden="true">
                      {state === "done" ? <CheckOutlined /> : index + 1}
                    </span>
                    <span className="hn-stepper-label">{step.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activePanel === "nfc" ? (
            <Box role="region" aria-label={t("nfc.outboundNfcTab")}>
              <OutboundNfcProducts documentId={documentId} />
            </Box>
          ) : null}

          {activePanel === "attachments" ? (
            <Box
              className="hn-outbound-dialog__section"
              sx={SECTION_SX}
              role="region"
              aria-label={t("shared.attachments.title")}
            >
              <DocumentAttachmentsPanel
                documentType="OUTBOUND"
                documentId={documentId}
                disabled={!mutable}
              />
            </Box>
          ) : null}

          {activePanel === "scan" ? (
            <Box
              className="hn-outbound-dialog__section"
              sx={SECTION_SX}
              role="tabpanel"
              id="outbound-panel-scan"
              aria-labelledby="outbound-step-scan"
            >
              <Box sx={{ typography: "subtitle2", fontWeight: 700, mb: 1.5 }}>
                {t("outbound.detail.step1")}
              </Box>
              <Stack spacing={1.5}>
                <Stack
                  direction="row"
                  spacing={1.5}
                  sx={{ flexWrap: "wrap", rowGap: 1, alignItems: "flex-end" }}
                >
                  {/* Phiếu nhiều dòng thì danh sách này dài — cho gõ mã SKU
                    để nhảy thẳng tới dòng cần quét. */}
                  <UiAutocomplete
                    sx={{ width: { xs: "100%", sm: 300 }, minWidth: 0 }}
                    fullWidth={false}
                    label={t("outbound.detail.autoSku")}
                    value={lineId || null}
                    onChange={(next) =>
                      setLineId(next == null ? "" : String(next))
                    }
                    placeholder={t("outbound.detail.autoSku")}
                    options={detail.lines
                      .filter((line) => line.scanned < line.expected)
                      .map((line) => ({
                        value: line.id,
                        label: `${line.skuCode ?? short(line.productId)} · ${line.scanned}/${line.expected}`,
                      }))}
                  />
                  <UiTextField
                    sx={{ width: { xs: "100%", sm: 330 }, minWidth: 0 }}
                    value={scanCode}
                    label={t("outbound.detail.scanField")}
                    placeholder={t("outbound.detail.scanField")}
                    onChange={(event) => setScanCode(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        scanMutation.mutate({
                          rawCode: scanCode,
                          scanSource: "MANUAL",
                        });
                      }
                    }}
                    disabled={!mutable || !can("outbound.scan")}
                  />
                  <ActionButton
                    kind="scan"
                    disabled={
                      !mutable ||
                      !can("outbound.scan") ||
                      !scanCode.trim() ||
                      scanMutation.isPending
                    }
                    onClick={() =>
                      scanMutation.mutate({
                        rawCode: scanCode,
                        scanSource: "MANUAL",
                      })
                    }
                  >
                    {scanMutation.isPending
                      ? t("outbound.detail.scanning")
                      : t("outbound.detail.scanAction")}
                  </ActionButton>
                </Stack>
                <Box className="hn-outbound-lines-table">
                  <ResponsiveDataTable<OutboundLineRecord>
                    columns={lineColumns}
                    rows={detail.lines}
                    rowKey={(row) => row.id}
                    loading={detailQuery.isFetching}
                    emptyText={t("outbound.detail.linesEmpty")}
                  />
                </Box>
              </Stack>
            </Box>
          ) : null}

          {activePanel === "post" ? (
            <Box
              className="hn-outbound-dialog__section"
              sx={SECTION_SX}
              role="tabpanel"
              id="outbound-panel-post"
              aria-labelledby="outbound-step-post"
            >
              <Box sx={{ typography: "subtitle2", fontWeight: 700, mb: 1.5 }}>
                {t("outbound.detail.step2")}
              </Box>
              <Stack spacing={1.5}>
                {shortStockLines.length ? (
                  <UiAlert
                    tone="warning"
                    title={t("outbound.detail.shortStockTitle")}
                  >
                    {t("outbound.detail.shortStockBody", {
                      skus: shortStockLines
                        .map((line) => line.skuCode ?? short(line.productId))
                        .join(", "),
                    })}
                  </UiAlert>
                ) : null}
                {!posted ? (
                  <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{ flexWrap: "wrap", rowGap: 1, alignItems: "flex-end" }}
                  >
                    <UiTextField
                      sx={{ width: { xs: "100%", sm: 260 }, minWidth: 0 }}
                      value={customerPhone}
                      label={t("outbound.detail.labelPhone")}
                      placeholder={t("outbound.detail.labelPhone")}
                      slotProps={{ htmlInput: { maxLength: 10 } }}
                      onChange={(event) =>
                        setCustomerPhone(
                          event.target.value.replace(/\D/g, "").slice(0, 10),
                        )
                      }
                      error={!customerPhoneValid}
                      helperText={
                        customerPhoneValid
                          ? undefined
                          : (customerPhoneCheck?.errorMessage ??
                            t("outbound.detail.blockPhone"))
                      }
                    />
                    <ActionButton
                      kind="print"
                      disabled={
                        !can("outbound.post") ||
                        !postReady ||
                        postAndLabelMutation.isPending
                      }
                      onClick={() => setPostConfirmOpen(true)}
                    >
                      {canPrepareLabel
                        ? t("outbound.detail.postWithLabel")
                        : t("outbound.detail.post")}
                    </ActionButton>
                  </Stack>
                ) : (
                  <UiAlert
                    tone="success"
                    title={t("outbound.detail.postedTitle")}
                  >
                    {t("outbound.detail.postedBody")}
                  </UiAlert>
                )}
                {postBlockReason && !posted ? (
                  <Box sx={{ typography: "body2", color: "text.secondary" }}>
                    {postBlockReason}
                  </Box>
                ) : null}
                {/* Hiện mã chứng từ/biến động đọc được. KHÔNG hiện request_id ở
                trạng thái thành công: đó là UUID đối chiếu log sinh cho mỗi lượt
                gọi API, không phải chứng từ nghiệp vụ — chỉ có ích khi báo lỗi,
                và ApiErrorAlert đã hiển thị đúng chỗ đó. */}
                {evidence ? (
                  <Box
                    sx={{
                      typography: "body2",
                      color: "text.secondary",
                      display: "flex",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 0.5,
                    }}
                  >
                    {t("outbound.detail.evidenceMovements", {
                      count: evidence.movements.length,
                    })}
                    {evidence.movements.map((movement, index) => (
                      <Box
                        key={movement.id}
                        component="span"
                        sx={{ display: "inline-flex", alignItems: "center" }}
                      >
                        {movement.code ? (
                          <strong>{movement.code}</strong>
                        ) : (
                          <CopyableId value={movement.id} />
                        )}
                        {index < evidence.movements.length - 1 ? "," : ""}
                      </Box>
                    ))}
                  </Box>
                ) : null}
              </Stack>
            </Box>
          ) : null}

          {activePanel === "label" ? (
            <Grid
              container
              spacing={2}
              role="tabpanel"
              id="outbound-panel-label"
              aria-labelledby="outbound-step-label"
            >
              <Grid size={12}>
                <Box className="hn-outbound-dialog__section" sx={SECTION_SX}>
                  <Box
                    component="header"
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      flexWrap: "wrap",
                      gap: 1,
                      mt: -1,
                      mr: -1,
                      mb: 1.5,
                    }}
                  >
                    <Box
                      sx={{ typography: "subtitle2", fontWeight: 700, pt: 1 }}
                    >
                      {t("outbound.detail.step3")}
                    </Box>
                    {posted && packingLabel ? (
                      <ActionButton
                        kind="view"
                        onClick={() => setLabelPreviewOpen(true)}
                      >
                        {t("outbound.detail.previewLabel")}
                      </ActionButton>
                    ) : null}
                  </Box>
                  <Stack spacing={1.5}>
                    {labelWarning ? (
                      <UiAlert tone="warning">
                        {localizeMessage(labelWarning)}
                      </UiAlert>
                    ) : null}
                    {!posted ? (
                      <Box
                        sx={{ typography: "body2", color: "text.secondary" }}
                      >
                        {t("outbound.detail.labelPending")}
                      </Box>
                    ) : packingLabel ? (
                      <>
                        <Grid container spacing={2}>
                          <DetailField
                            label={t("outbound.detail.fieldLabelCode")}
                            value={packingLabel.labelCode}
                            size={{ xs: 12, sm: 4 }}
                          />
                          <DetailField
                            label={t("outbound.detail.fieldStatus")}
                            value={labelStatus(t, packingLabel.status)}
                            size={{ xs: 12, sm: 4 }}
                          />
                          <DetailField
                            label={t("outbound.detail.fieldSourceRequest")}
                            value={packingLabel.sourceRequestNo || EMPTY_TEXT}
                            size={{ xs: 12, sm: 4 }}
                          />
                          <DetailField
                            label={t("outbound.detail.fieldLabelRecipient")}
                            value={
                              packingLabel.recipientName ||
                              doc.recipientName ||
                              EMPTY_TEXT
                            }
                            size={{ xs: 12, sm: 4 }}
                          />
                          <DetailField
                            label={t("outbound.detail.fieldItemCount")}
                            value={packingLabel.itemCount}
                            size={{ xs: 12, sm: 4 }}
                          />
                          <DetailField
                            label={t("outbound.detail.fieldSkuCount")}
                            value={packingLabel.skuCount}
                            size={{ xs: 12, sm: 4 }}
                          />
                        </Grid>
                        <Box className="hn-outbound-detail__label-actions">
                          <Stack
                            className="hn-outbound-detail__printer-actions"
                            direction="row"
                            spacing={1.5}
                            sx={{
                              flexWrap: "wrap",
                              rowGap: 1,
                              alignItems: "flex-end",
                            }}
                          >
                            {/*
                             * CỐ Ý KHÔNG dùng <select>/<option> thuần: trình duyệt vẽ
                             * menu theo kiểu hệ điều hành — phông và màu highlight khác
                             * hẳn phần còn lại của app. Dropdown của design system dùng
                             * menu React ăn theme, và cho gõ để tìm khi danh sách máy in
                             * dài ra.
                             */}
                            <UiAutocomplete
                              label={t("outbound.detail.fieldPrinter")}
                              sx={{
                                width: { xs: "100%", sm: 280 },
                                minWidth: 0,
                              }}
                              fullWidth={false}
                              value={printerId || null}
                              onChange={(next) =>
                                setPrinterId(next == null ? "" : String(next))
                              }
                              placeholder={t("outbound.detail.choosePrinter")}
                              options={activePrinters.map((printer) => ({
                                value: printer.id,
                                label: `${printer.code} · ${printer.name}`,
                              }))}
                            />
                            <ActionButton
                              kind="print"
                              disabled={
                                !printerId ||
                                (!can("packing_label.print") &&
                                  !can("label.print") &&
                                  !can("packing_label.reprint") &&
                                  !can("label.reprint")) ||
                                printMutation.isPending
                              }
                              onClick={() => {
                                // In lại phải nhập lý do trước; in lần đầu thì gửi ngay.
                                if (packingLabel.status === "PRINTED") {
                                  setReprintReasonKey("");
                                  setReprintReasonNote("");
                                  setReprintOpen(true);
                                } else {
                                  printMutation.mutate(undefined);
                                }
                              }}
                            >
                              {printMutation.isPending
                                ? t("outbound.detail.printing")
                                : packingLabel.status === "PRINTED"
                                  ? t("outbound.detail.reprint")
                                  : t("outbound.detail.print")}
                            </ActionButton>
                          </Stack>
                        </Box>
                      </>
                    ) : (
                      <Box>
                        <ActionButton
                          kind="print"
                          disabled={labelPrepareMutation.isPending}
                          onClick={() => labelPrepareMutation.mutate()}
                        >
                          {labelPrepareMutation.isPending
                            ? t("outbound.detail.preparing")
                            : t("outbound.detail.prepareAgain")}
                        </ActionButton>
                      </Box>
                    )}
                  </Stack>
                </Box>
              </Grid>
            </Grid>
          ) : null}
        </Stack>

        <CameraScanModal
          open={cameraOpen}
          title={t("outbound.detail.scanDialogTitle")}
          onDetected={(code) => {
            setCameraOpen(false);
            scanMutation.mutate({ rawCode: code, scanSource: "CAMERA" });
          }}
          onClose={() => setCameraOpen(false)}
        />

        <UiDialog
          className="hn-outbound-dialog"
          open={postConfirmOpen}
          onClose={() => setPostConfirmOpen(false)}
          maxWidth="xs"
          fullWidth
          title={t("outbound.detail.postDialogTitle")}
          actions={
            <>
              <ActionButton
                kind="cancel"
                onClick={() => setPostConfirmOpen(false)}
                disabled={postAndLabelMutation.isPending}
              >
                {t("outbound.detail.postDialogCancel")}
              </ActionButton>
              <ActionButton
                kind="confirm"
                disabled={postAndLabelMutation.isPending}
                onClick={() =>
                  postAndLabelMutation
                    .mutateAsync()
                    .then(() => setPostConfirmOpen(false))
                }
              >
                {postAndLabelMutation.isPending
                  ? t("outbound.detail.posting")
                  : t("outbound.detail.postConfirm")}
              </ActionButton>
            </>
          }
        >
          <Box sx={{ typography: "body2" }}>
            {t("outbound.detail.postDialogBody")}
          </Box>
        </UiDialog>

        <UiDialog
          className="hn-outbound-dialog"
          open={cancelOpen}
          onClose={guardBackdropClose(() => setCancelOpen(false))}
          maxWidth="xs"
          fullWidth
          title={t("outbound.detail.cancelTitle")}
          actions={
            <>
              <ActionButton kind="close" onClick={() => setCancelOpen(false)}>
                {t("common.close")}
              </ActionButton>
              <ActionButton
                kind="deactivate"
                disabled={cancelMutation.isPending || !cancelReason.trim()}
                onClick={() => {
                  const reason = cancelReason.trim();
                  if (reason.length < CANCEL_REASON_MIN) {
                    setCancelReasonError(
                      t("outbound.detail.cancelReasonShort", {
                        min: CANCEL_REASON_MIN,
                      }),
                    );
                    return;
                  }
                  if (reason.length > CANCEL_REASON_MAX) {
                    setCancelReasonError(
                      t("shared.validation.textMaxLength", {
                        max: CANCEL_REASON_MAX,
                      }),
                    );
                    return;
                  }
                  cancelMutation.mutate();
                }}
              >
                {cancelMutation.isPending
                  ? t("outbound.detail.cancelling")
                  : t("outbound.detail.cancelTrigger")}
              </ActionButton>
            </>
          }
        >
          <UiTextField
            fullWidth
            multiline
            minRows={3}
            value={cancelReason}
            onChange={(event) => {
              setCancelReason(event.target.value);
              if (cancelReasonError) setCancelReasonError(null);
            }}
            label={t("outbound.detail.cancelReason")}
            placeholder={t("outbound.detail.cancelReason")}
            slotProps={{ htmlInput: { maxLength: CANCEL_REASON_MAX } }}
            error={Boolean(cancelReasonError)}
            helperText={
              cancelReasonError ?? `${cancelReason.length}/${CANCEL_REASON_MAX}`
            }
          />
        </UiDialog>

        <UiDialog
          className="hn-outbound-dialog"
          open={reprintOpen}
          onClose={guardBackdropClose(() => setReprintOpen(false))}
          maxWidth="xs"
          fullWidth
          title={t("outbound.reprint.title")}
          actions={
            <>
              <ActionButton kind="close" onClick={() => setReprintOpen(false)}>
                {t("common.close")}
              </ActionButton>
              <ActionButton
                kind="print"
                disabled={
                  printMutation.isPending ||
                  !reprintReasonKey ||
                  (reprintReasonKey === OTHER_REPRINT_REASON &&
                    !reprintReasonNote.trim())
                }
                onClick={() => {
                  const reason =
                    reprintReasonKey === OTHER_REPRINT_REASON
                      ? reprintReasonNote.trim()
                      : reprintReasonKey;
                  printMutation.mutate(reason);
                }}
              >
                {printMutation.isPending
                  ? t("outbound.detail.printing")
                  : t("outbound.detail.reprint")}
              </ActionButton>
            </>
          }
        >
          <Stack spacing={2}>
            <UiAlert tone="info">{t("outbound.reprint.hint")}</UiAlert>
            <UiTextField
              select
              fullWidth
              value={reprintReasonKey}
              onChange={(event) => setReprintReasonKey(event.target.value)}
              label={t("outbound.reprint.field")}
            >
              <MenuItem value="" disabled>
                {t("outbound.reprint.choose")}
              </MenuItem>
              {REPRINT_REASONS.map((reason) => (
                <MenuItem key={reason} value={reason}>
                  {t(REPRINT_REASON_LABELS[reason])}
                </MenuItem>
              ))}
            </UiTextField>
            {reprintReasonKey === OTHER_REPRINT_REASON ? (
              <UiTextField
                fullWidth
                multiline
                minRows={2}
                value={reprintReasonNote}
                onChange={(event) => setReprintReasonNote(event.target.value)}
                label={t("outbound.reprint.otherLabel")}
                placeholder={t("outbound.reprint.otherPlaceholder")}
                slotProps={{ htmlInput: { maxLength: REPRINT_NOTE_MAX } }}
                helperText={`${reprintReasonNote.length}/${REPRINT_NOTE_MAX}`}
              />
            ) : null}
          </Stack>
        </UiDialog>
      </UiDrawer>

      <PackingLabelPreviewDialog
        open={labelPreviewOpen}
        label={packingLabel ?? null}
        onClose={() => setLabelPreviewOpen(false)}
      />

      {editOpen ? (
        <OutboundEditInfoModal
          documentId={documentId}
          canAttach={canAttach}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false);
            onChanged?.();
            void detailQuery.refetch();
          }}
        />
      ) : null}

      {confirmDialog}
    </>
  );
}
