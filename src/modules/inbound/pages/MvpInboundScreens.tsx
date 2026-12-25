/* eslint-disable react-hooks/set-state-in-effect */
import { rowIndexOfBy } from "@/shared/components/data-display/row-index";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  Box,
  Drawer,
  Stack,
  UiAlert,
  UiDialog,
  UiIcon,
  UiNumberField,
  UiPagination,
  UiStatusBadge,
  UiTextField,
  useUiConfirm,
  UiTabs,
} from "@/shared/ui";
import { SEMANTIC_LIGHT as S } from "@/shared/ui/tokens";
import {
  ResponsiveDataTable,
  type ResponsiveTableColumn,
} from "@/shared/components/data-display/ResponsiveDataTable";
import { CopyableId } from "@/shared/components/data-display/CopyableId";
import { SkuLink } from "@/shared/components/data-display/SkuLink";
import { toast } from "sonner";
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  InboxOutlined,
  DownloadOutlined,
  BarcodeOutlined,
  UnorderedListOutlined,
} from "@/shared/components/icons";
import {
  getApiErrorMessage,
  getErrorRequestId,
  normalizeError,
} from "@/shared/api/api-error";
import { guardBackdropClose } from "@/shared/utils/dialogGuard";
import { getCameraErrorMessage } from "@/shared/utils/camera-error";
import { useDialogExit } from "@/shared/utils/useDialogExit";
import {
  classifyConcurrencyError,
  isRetryableAfterReload,
  WmsConcurrencyError,
} from "@/shared/api/concurrency-contract";
import {
  hasAnyWmsPermission,
  WMS_ACTION_PERMISSIONS,
  WMS_PERMISSION_CATALOG as P,
} from "@/shared/constants/wms-permissions";
import {
  QR_RESOLUTION_STATUS_LABELS,
  SKU_TYPE_LABELS,
  businessLabel,
} from "@/shared/constants/business-labels";
import { ScanInput } from "@/shared/components/forms/ScanInput";
import { DocumentAttachmentsPanel } from "@/shared/components/DocumentAttachmentsPanel";
import { mvpRowNumber } from "@/shared/components/mvp/MvpSelectionCell";
import { useAuthStore } from "@/shared/store/auth.store";
import { useWarehouseDirectory } from "@/shared/data/reference-queries";
import { useMvpSkus } from "@/modules/master-data/hooks/use-mvp-master";
import { InboundSkuInfoModal } from "@/modules/inbound/components/InboundSkuInfoModal";
import { InboundReceiptPrintDocument } from "@/modules/inbound/components/InboundReceiptPrintDocument";
import { printElement } from "@/shared/utils/print-html";
import type { SkuRecord } from "@/modules/master-data/types/mvp-master.types";
import { classifyScanCodes } from "@/modules/scan/services/scanService";
import type { ScanClassifyResponse } from "@/modules/scan/types";
import {
  useCancelInbound,
  useCompleteInboundCartonScan,
  useInboundDetail,
  useInboundScanEntries,
  usePostInboundReceipt,
  useScanInbound,
  useUnscanInbound,
} from "@/modules/inbound/hooks/use-inbound";
import type {
  ActiveCarton,
  InboundLine,
  InboundMisaAccounting,
  InboundMisaAction,
  InboundScanEntry,
  ReceiptEvidence,
} from "@/modules/inbound/types";
import {
  isMisaEditable,
  misaAccountingPayload,
  misaFooterActions,
  misaLinesTotal,
  resolveMisaDraft,
  type InboundMisaDraft,
  type InboundMisaDraftOverride,
} from "@/modules/inbound/utils/misaAccounting";
import {
  useInboundMisaSummary,
  useResolveInboundMisaDiff,
  useSaveInboundMisaAccounting,
} from "@/modules/inbound/hooks/use-inbound-misa";
import {
  inboundMisaFailure,
  type InboundMisaFailure,
} from "@/modules/inbound/services/inboundMisaService";
import {
  InboundMisaCreatedDialog,
  InboundMisaFailDialog,
} from "@/modules/inbound/components/InboundMisaDialogs";
import {
  ActionButton,
  ActionIconButton,
  RowActionButton,
} from "@/shared/components/actions";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import { localizeMessage } from "@/shared/i18n/localize-message";
import { NUMBER_RULES, checkNumber } from "@/shared/validation/number-rules";
import {
  InboundReceiptOverview,
  InboundReceiptMisaOverview,
  InboundReceiptStatus,
  InboundSectionHeading,
} from "../components/InboundReceiptPresentation";
import { InboundReceiptHistory } from "../components/InboundReceiptHistory";
import { inboundHistory } from "../components/inbound-receipt-history";
import {
  InboundReconcileTable,
  RichText,
  ScanNotice,
} from "../components/InboundScanParts";
import {
  InboundPostConfirmDialog,
  InboundPostedDialog,
  InboundShortDialog,
} from "../components/InboundScanDialogs";
import {
  InboundScanExcelImport,
  InboundScanImportBanner,
} from "../components/InboundScanExcelImport";
import { useInboundScanImport } from "../hooks/use-inbound-scan-import";
import {
  CARTON_CODE_MAX,
  LOT_NO_MAX,
  isValidCartonCode,
  isValidLotNo,
  parseBoxCode,
} from "../utils/scan-codes";
import "./inbound-scan-drawer.css";

/** Lý do hủy phiếu phải đủ ý — dưới ngưỡng này là "ok"/"x" vô nghĩa cho tra soát. */
const CANCEL_REASON_MIN = 5;
const CANCEL_REASON_MAX = 1000;

type BarcodeResult = { rawValue?: string };
type BarcodeDetectorInstance = {
  detect: (source: HTMLVideoElement) => Promise<BarcodeResult[]>;
};
type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorInstance;

/** Loại lỗi camera — dịch lúc render để effect không phụ thuộc `t`. */
type CameraError =
  | { kind: "unsupported" | "httpsRequired" | "noDevice" }
  | { kind: "text"; text: string };

type CameraScanModalProps = {
  open: boolean;
  title: string;
  onDetected: (code: string) => void;
  onClose: () => void;
};

type InboundScanModalProps = {
  documentId: string;
  onClose: () => void;
  onChanged?: () => void;
  onEdit?: () => void;
  onReverse?: () => void;
  onMisaAction?: (action: InboundMisaAction, draft: InboundMisaDraft) => void;
};

const MISA_FOOT_NOTE_KEY = {
  MISSING: "inbound.misa.footNote.missing",
  READY: "inbound.misa.footNote.ready",
  SENT: "inbound.misa.footNote.sent",
  CREATED: "inbound.misa.footNote.created",
  DIFF: "inbound.misa.footNote.diff",
  ERROR: "inbound.misa.footNote.error",
  IMPORT: "inbound.misa.footNote.import",
  REMOVED: "inbound.misa.footNote.removed",
} as const;

function misaFooterActionLabel(action: InboundMisaAction, t: TranslateFn) {
  switch (action) {
    case "SAVE_DRAFT":
      return t("inbound.misa.footer.saveDraft");
    case "SAVE_AND_SCAN":
      return t("inbound.misa.footer.saveAndScan");
    case "SAVE_AND_RESUBMIT":
      return t("inbound.misa.footer.saveAndResubmit");
    case "MARK_DIFF_RESOLVED":
      return t("inbound.misa.footer.markDiffResolved");
    case "RETRY_SYNC":
      return t("inbound.misa.footer.retrySync");
    default:
      return t("inbound.misa.empty");
  }
}

type MisaEditSession = {
  accounting: InboundMisaAccounting;
  editing: boolean;
  override: InboundMisaDraftOverride | null;
};

type ScanLogRow = {
  key: string;
  code: string;
  result: string;
  success: boolean;
  lineId?: string;
  errorCode?: string;
  /** Để dựng dòng kết quả ngay dưới ô quét (mã · SKU · lô). */
  sku?: string;
  lotNo?: string;
};

// STT (số thứ tự) cần cộng theo trang hiện tại — page size cố định cho 2 bảng
// phân trang trong modal quét (mã đã quét / diễn biến quét phiên).
const SCAN_ENTRY_PAGE_SIZE = 5;
const SCAN_LOG_PAGE_SIZE = 8;

function looksCompositeProductQr(code: string): boolean {
  return /^HN\d+\|/i.test(code.trim());
}

/** Trích sku_code từ QR composite HN…|SKU=<code>|ITEM=… để hiển thị khi hỏi loại. */
function parseCompositeSkuCode(code: string): string | null {
  const matched = /\|SKU=([^|]+)/i.exec(code.trim());
  return matched ? matched[1].trim().toUpperCase() : null;
}

/** QR composite dài khó đọc: chỉ hiện phần mã sản phẩm (ITEM=…). */
function displayScanCode(code: string): string {
  return /\|ITEM=([^|]+)/i.exec(code)?.[1].trim() ?? code;
}

function makeKey(prefix: string) {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`;
}

function shouldReuseScanKey(error: unknown): boolean {
  if (error instanceof WmsConcurrencyError) {
    return isRetryableAfterReload(error.outcome);
  }
  const outcome = classifyConcurrencyError(error);
  if (outcome !== null) return isRetryableAfterReload(outcome);
  const status = (error as { response?: { status?: unknown } } | null)?.response
    ?.status;
  return status === undefined || status === null;
}

function useInboundPermission(code: string | readonly string[]) {
  const permissionCodes = useAuthStore((state) => state.permissionCodes);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const codes = Array.isArray(code) ? code : [code];
  return hasAnyWmsPermission(permissionCodes, codes, isSuperAdmin);
}

function getBarcodeDetector(): BarcodeDetectorConstructor | null {
  return (
    (
      globalThis as typeof globalThis & {
        BarcodeDetector?: BarcodeDetectorConstructor;
      }
    ).BarcodeDetector ?? null
  );
}

function CameraScanModal({
  open,
  title,
  onDetected,
  onClose,
}: CameraScanModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const detectedRef = useRef(false);
  const callbackRef = useRef(onDetected);
  const t = useT();
  // Giữ LOẠI lỗi, không giữ câu đã dịch: effect camera không phụ thuộc `t` nên
  // đổi ngôn ngữ không khởi động lại luồng camera; câu chữ dịch lúc render.
  const [cameraError, setCameraError] = useState<CameraError | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  useEffect(() => {
    callbackRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    if (!open) return;
    let disposed = false;
    detectedRef.current = false;
    setCameraError(null);
    setCameraReady(false);

    const stop = () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };

    const start = async () => {
      const Detector = getBarcodeDetector();
      if (!Detector) {
        setCameraError({ kind: "unsupported" });
        return;
      }
      if (!window.isSecureContext) {
        setCameraError({ kind: "httpsRequired" });
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError({ kind: "noDevice" });
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (disposed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stop();
          return;
        }
        video.srcObject = stream;
        await video.play();
        setCameraReady(true);

        const detector = new Detector({
          formats: [
            "qr_code",
            "code_128",
            "code_39",
            "ean_13",
            "ean_8",
            "upc_a",
            "upc_e",
          ],
        });

        const detectFrame = async () => {
          if (disposed || detectedRef.current) return;
          try {
            if (video.readyState >= 2) {
              const results = await detector.detect(video);
              const code = results
                .map((result) => result.rawValue?.trim() ?? "")
                .find(Boolean);
              if (code) {
                detectedRef.current = true;
                stop();
                callbackRef.current(code);
                return;
              }
            }
          } catch {
            // Lỗi đọc khung hình có thể xảy ra tạm thời; người dùng luôn có thể nhập tay.
          }
          frameRef.current = requestAnimationFrame(() => void detectFrame());
        };

        frameRef.current = requestAnimationFrame(() => void detectFrame());
      } catch (error) {
        // DOMException của trình duyệt mang message tiếng Anh kỹ thuật —
        // dịch sang câu tiếng Việt nêu nguyên nhân + cách xử lý.
        setCameraError({ kind: "text", text: getCameraErrorMessage(error) });
        stop();
      }
    };

    void start();
    return () => {
      disposed = true;
      stop();
    };
  }, [open]);

  return (
    <UiDialog
      open={open}
      onClose={guardBackdropClose(onClose)}
      maxWidth="sm"
      fullWidth
      title={title}
      actions={
        <ActionButton kind="close" onClick={onClose}>
          {t("inbound.camera.closeManual")}
        </ActionButton>
      }
    >
      {cameraError ? (
        <UiAlert tone="warning">
          {cameraError.kind === "text"
            ? localizeMessage(cameraError.text)
            : t(`inbound.camera.${cameraError.kind}`)}
        </UiAlert>
      ) : (
        <>
          <video
            ref={videoRef}
            muted
            playsInline
            autoPlay
            style={{
              width: "100%",
              minHeight: 260,
              borderRadius: 12,
              // Nền tối khi camera chưa lên hình — dùng token mực Vuexy thay
              // hex literal (Part 4 Vuexy sync).
              background: S.textStrong,
            }}
          />
          <Box sx={{ mt: 1.5 }}>
            <UiAlert tone="info">
              <Box sx={{ fontWeight: 700 }}>
                {cameraReady
                  ? t("inbound.camera.ready")
                  : t("inbound.camera.initializing")}
              </Box>
              <Box sx={{ typography: "body2" }}>{t("inbound.camera.hint")}</Box>
            </UiAlert>
          </Box>
        </>
      )}
    </UiDialog>
  );
}

function errorDescription(error: unknown, t: TranslateFn) {
  const normalized = normalizeError(error);
  const requestId = getErrorRequestId(error);
  return [
    normalized.status
      ? t("inbound.error.responseCode", { status: normalized.status })
      : undefined,
    normalized.code
      ? t("inbound.error.errorCode", { code: normalized.code })
      : undefined,
    requestId ? t("inbound.error.requestId", { id: requestId }) : undefined,
  ]
    .filter(Boolean)
    .join(" | ");
}

export function InboundScanModal({
  documentId,
  onClose,
  onChanged,
  onEdit,
  onReverse,
  onMisaAction,
}: InboundScanModalProps) {
  const misaSummary = useInboundMisaSummary();
  const saveMisaMutation = useSaveInboundMisaAccounting();
  const resolveMisaMutation = useResolveInboundMisaDiff();
  const [misaFailure, setMisaFailure] = useState<{
    failure: InboundMisaFailure;
    action: InboundMisaAction;
    draft: InboundMisaDraft;
  } | null>(null);
  const [misaCreatedOpen, setMisaCreatedOpen] = useState(false);
  /** Phiếu có gửi MISA: hỏi lại trước khi ghi nhận và báo kết quả đồng bộ. */
  const dialog = useDialogExit(onClose);
  const t = useT();
  const detailQuery = useInboundDetail(documentId);
  const warehousesQuery = useWarehouseDirectory({
    enabled: Boolean(documentId),
  });
  const skuQuery = useMvpSkus({ status: "ACTIVE", per_page: 100 });
  const scanEntriesQuery = useInboundScanEntries(documentId, "ALL");
  const scanMutation = useScanInbound();
  const unscanMutation = useUnscanInbound();
  const postMutation = usePostInboundReceipt();
  const cancelMutation = useCancelInbound();
  const completeCartonMutation = useCompleteInboundCartonScan();
  const [scanCode, setScanCode] = useState("");
  // Số lô NSX "đang áp dụng": nhiều chiếc cùng lô nên giữ lại sau mỗi lần quét,
  // người dùng nhập một lần rồi quét liên tiếp các serial của lô đó.
  const [lotNo, setLotNo] = useState("");
  const [lotError, setLotError] = useState<string | null>(null);
  // Linh kiện theo hộp đang chờ nhập số lượng: quét mã BOX-<SKU>-<seq> xong,
  // hệ thống mở ô số lượng + nút Xác nhận (mã hộp tự mang SKU linh kiện).
  const [pendingBox, setPendingBox] = useState<{
    boxCode: string;
    skuCode: string;
  } | null>(null);
  // SKU mới (mã item) lần đầu chưa rõ loại: giữ lại lần quét để hỏi Sản phẩm /
  // Linh kiện rồi gửi lại kèm new_sku_type.
  const [pendingNewSku, setPendingNewSku] = useState<{
    code: string;
    quantity: number;
    containerId?: string;
    cartonCode?: string;
    skuCode: string;
  } | null>(null);
  // Giữ CHUỖI người dùng gõ để báo lỗi thay vì ép về 1 im lặng (ô number cũ
  // nhận "-5"/"1e5" rồi Number() || 1 nuốt mất lỗi).
  const [quantity, setQuantity] = useState("1");
  const boxQuantityRef = useRef<HTMLInputElement>(null);
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [scanVersion, setScanVersion] = useState<number | null>(null);
  const [scanLog, setScanLog] = useState<ScanLogRow[]>([]);
  const [cancelOpen, setCancelOpen] = useState(false);
  // Phiếu lập danh sách trước (PLANNED): quét đủ thì xác nhận, thiếu thì hỏi lý do.
  const [postDialog, setPostDialog] = useState<"confirm" | "short" | null>(
    null,
  );
  const [expanded, setExpanded] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  // Kết quả quét tay cũ không còn ý nghĩa sau khi đã import thêm mã từ file.
  const [dismissedScanKey, setDismissedScanKey] = useState<string>();
  const [cancelReason, setCancelReason] = useState("");
  const [cancelReasonError, setCancelReasonError] = useState<string | null>(
    null,
  );
  const [receiptEvidence, setReceiptEvidence] =
    useState<ReceiptEvidence | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [activeCarton, setActiveCarton] = useState<ActiveCarton | null>(null);
  const [cartonInput, setCartonInput] = useState("");
  const [cartonError, setCartonError] = useState<string | null>(null);
  const [scanEntryPage, setScanEntryPage] = useState(1);
  const [scanLogPage, setScanLogPage] = useState(1);
  const [misaEdit, setMisaEdit] = useState<MisaEditSession | null>(null);
  const [printing, setPrinting] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  const postKeyRef = useRef<string | null>(null);
  const scanKeyRef = useRef<{ key: string; fingerprint: string } | null>(null);
  const scanPermission = useInboundPermission(P.INBOUND_SCAN);
  const canPost = useInboundPermission(P.INBOUND_POST);
  const canCancel = useInboundPermission(WMS_ACTION_PERMISSIONS.CANCEL_INBOUND);
  const canReverse = useInboundPermission(P.REVERSAL_POST);
  // Thay xoá 1 click — confirmDialog PHẢI render trong cây bên dưới.
  const { confirm, confirmDialog } = useUiConfirm();

  const detail = detailQuery.data;
  /** Nháp chưa gửi MISA thì phiếu chưa được tạo: BE chặn quét, màn này khóa sẵn. */
  const misaDraftReceipt = Boolean(detail?.document.misaDraft);
  const canScan = scanPermission && !misaDraftReceipt;
  /** Phiếu có đề nghị trên MISA. Người không có quyền giá chỉ biết qua kho đã bật gửi. */
  const misaLinked = detail?.misa
    ? !["IMPORT", "REMOVED"].includes(detail.misa.state)
    : Boolean(
        detail &&
        !detail.document.priceVisible &&
        detail.document.lineMode === "PLANNED" &&
        misaSummary.data?.warehouseIds.includes(detail.document.warehouseId),
      );
  /** Kế toán/quản lý (có quyền giá do BE trả) dùng tab "Tổng quan (MISA)". */
  const isAccountingView = Boolean(detail?.document.priceVisible);
  const overviewTabLabel = isAccountingView
    ? t("inbound.detail.tabOverviewMisa")
    : t("inbound.detail.tabOverview");
  const misaSession =
    detail?.misa && misaEdit?.accounting === detail.misa ? misaEdit : null;
  const misaEditing = misaSession?.editing ?? false;
  const misaDraft = detail?.misa
    ? resolveMisaDraft(detail.misa, misaSession?.override ?? null)
    : null;
  const misaEditable = Boolean(
    detail?.misa && misaEditing && isMisaEditable(detail.misa.state),
  );
  const misaTotal =
    detail?.misa && misaDraft ? misaLinesTotal(detail.misa, misaDraft) : null;
  const misaActions =
    detail?.misa && misaTotal
      ? misaFooterActions(
          detail.misa.state,
          detail.misa.availableActions,
          misaEditing,
          misaTotal.allPriced,
        )
      : [];
  const misaFootNote =
    detail?.misa && !misaEditing
      ? t(MISA_FOOT_NOTE_KEY[detail.misa.state])
      : null;
  const misaStateLabel = detail?.misa
    ? t(
        `inbound.misa.badge.${detail.misa.state.toLowerCase() as Lowercase<typeof detail.misa.state>}`,
      )
    : "";
  const handleMisaRequestEdit = () => {
    if (!detail?.misa) return;
    setMisaEdit({
      accounting: detail.misa,
      editing: true,
      override: misaSession?.override ?? null,
    });
  };
  const handleMisaDraftChange = (next: InboundMisaDraft) => {
    if (!detail?.misa) return;
    setMisaEdit({
      accounting: detail.misa,
      editing: misaEditing,
      override: next,
    });
  };
  const handleMisaAction = async (
    action: InboundMisaAction,
    draft: InboundMisaDraft,
  ) => {
    if (onMisaAction) {
      onMisaAction(action, draft);
      return;
    }
    if (!detail?.misa) return;
    setMisaFailure(null);
    try {
      if (action === "MARK_DIFF_RESOLVED") {
        await resolveMisaMutation.mutateAsync(documentId);
        toast.success(t("inbound.misa.toast.diffResolved"));
      } else {
        const send = action !== "SAVE_DRAFT";
        await saveMisaMutation.mutateAsync({
          id: documentId,
          ifMatch: scanVersion ?? detail.document.version,
          payload: misaAccountingPayload(detail.misa, draft, send),
        });
        if (action === "SAVE_AND_SCAN") setMisaCreatedOpen(true);
        else
          toast.success(
            t(
              send
                ? "inbound.misa.toast.resent"
                : "inbound.misa.toast.draftSaved",
            ),
          );
      }
      setMisaEdit(null);
    } catch (error) {
      const failure = inboundMisaFailure(error);
      // Giữ phần kế toán đã sửa trên màn để sửa tiếp rồi gửi lại.
      if (failure) setMisaFailure({ failure, action, draft });
      else {
        toast.error(getApiErrorMessage(error, t("inbound.misa.toast.error")));
        await detailQuery.refetch();
      }
    }
    onChanged?.();
  };
  const handlePrint = () => {
    if (!detail || printing) return;
    flushSync(() => setPrinting(true));
    const node = printRef.current;
    if (!node) {
      setPrinting(false);
      return;
    }
    printElement(node, { title: `Phieu_nhap_${detail.document.code}` })
      .catch(() => toast.error(t("inbound.print.error")))
      .finally(() => setPrinting(false));
  };
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const warehouse = warehousesQuery.data?.find(
    (row) =>
      String(row.id ?? row.warehouse_id) === detail?.document.warehouseId,
  );
  const warehouseName = String(
    warehouse?.name ?? warehouse?.warehouse_name ?? "",
  ).trim();
  const warehouseCode = String(
    warehouse?.code ?? warehouse?.warehouse_code ?? "",
  ).trim();
  const skuRows = useMemo(
    () => skuQuery.data?.data ?? [],
    [skuQuery.data?.data],
  );
  const skuById = useMemo(
    () => new Map<string, SkuRecord>(skuRows.map((sku) => [sku.sku_id, sku])),
    [skuRows],
  );

  useEffect(() => {
    if (!detail) return;
    setScanVersion(detail.document.version);
  }, [detail]);

  // GĐ1-REQ-004: số lượng nhập đến từ hàng thực quét/đếm — không còn khái niệm
  // "dự kiến/còn lại" làm gate; Post chỉ cần đã ghi nhận ít nhất một đơn vị.
  const totalScanned =
    detail?.lines.reduce((sum, line) => sum + line.scanned, 0) ?? 0;
  const hasScanned = totalScanned > 0;
  const [skuInfoLine, setSkuInfoLine] = useState<InboundLine | null>(null);
  // Dòng có SKU chưa đủ thông tin. Cờ do BE tính (SkuInboundInfoRule) theo ĐÚNG
  // luật mà guard Post Receipt dùng, FE chỉ đọc lại để báo sớm và khoá nút —
  // không tự suy từ danh sách SKU tải sẵn (danh sách đó giới hạn per_page nên
  // thiếu đúng những SKU vừa sinh ra lúc quét).
  const linesMissingInfo = useMemo(
    () => (detail?.lines ?? []).filter((line) => !line.infoComplete),
    [detail?.lines],
  );
  const hasMissingSkuInfo = linesMissingInfo.length > 0;
  const isMutable =
    detail?.document.status === "DRAFT" ||
    detail?.document.status === "SCANNING";
  // Phiếu đã chốt (POSTED/CANCELLED) chỉ còn xem lại: tiêu đề phải là "Chi tiết
  // phiếu nhập kho", không phải lời mời quét & hoàn tất.
  const drawerTitle = detail
    ? t(
        isMutable
          ? "inbound.detail.titleWithCode"
          : "inbound.detail.titleDetailWithCode",
        { code: detail.document.code || t("inbound.list.noCode") },
      )
    : t("inbound.detail.title");
  const refetchDetail = detailQuery.refetch;
  const refetchEntries = scanEntriesQuery.refetch;
  const refreshAfterImport = useCallback(
    async (final: boolean) => {
      // Danh sách mã có thể dài nhiều trang: đang chạy chỉ làm mới bảng đối chiếu.
      await Promise.all(
        final ? [refetchDetail(), refetchEntries()] : [refetchDetail()],
      );
      if (final) onChanged?.();
    },
    [onChanged, refetchDetail, refetchEntries],
  );
  const scanImport = useInboundScanImport(documentId, t, refreshAfterImport);
  const importing = scanImport.run?.status === "running";
  // Import gửi từng dòng nối tiếp theo version của phiếu nên khoá quét tay.
  const busy = scanMutation.isPending || importing;
  const working =
    busy ||
    postMutation.isPending ||
    cancelMutation.isPending ||
    unscanMutation.isPending ||
    saveMisaMutation.isPending ||
    resolveMisaMutation.isPending ||
    completeCartonMutation.isPending;
  const scanEntries = useMemo(
    () => scanEntriesQuery.data ?? [],
    [scanEntriesQuery.data],
  );
  const activeEntries = scanEntries.filter(
    (entry) => entry.status === "ACTIVE",
  );
  const operationHistory = useMemo(
    () => (detail ? inboundHistory(detail, scanEntries) : []),
    [detail, scanEntries],
  );
  const shownTab = activeTab ?? (isMutable ? "items" : "overview");
  useEffect(() => {
    if (shownTab === "items" && pendingBox && canScan && !working) {
      boxQuantityRef.current?.focus();
    }
  }, [shownTab, pendingBox, canScan, working]);
  const activeCartonEntries = activeCarton
    ? activeEntries.filter((entry) =>
        activeCarton.id
          ? entry.containerId === activeCarton.id
          : entry.containerCode?.toUpperCase() === activeCarton.code,
      )
    : [];
  const activeCartonScannedQty = activeCartonEntries.reduce(
    (sum, entry) => sum + entry.quantity,
    0,
  );
  /** Ô "Mã thùng": mở thùng theo mã trên tem, thùng chưa có thì server tự tạo. */
  const openCartonFromField = () => {
    const code = cartonInput.trim().toUpperCase();
    if (!code || activeCarton) return;
    if (!isValidCartonCode(code)) {
      setCartonError(t("inbound.carton.fieldInvalid"));
      return;
    }
    setCartonInput("");
    setActiveCarton({ code });
    toast.success(t("inbound.carton.opened", { code }));
  };
  const handleCartonDetected = (
    classified: ScanClassifyResponse,
    rawCode: string,
  ) => {
    const cartonId = classified.container_id;
    if (!cartonId) return;
    const cartonCode = classified.container_code || rawCode;
    const pushCartonLog = (result: string, success: boolean) => {
      setScanLog((current) =>
        [
          { key: makeKey("carton"), code: rawCode, result, success },
          ...current,
        ].slice(0, 20),
      );
    };

    if (classified.container_type && classified.container_type !== "CARTON") {
      const message = t("inbound.carton.wrongType", {
        code: cartonCode,
        type: classified.container_type,
      });
      pushCartonLog(message, false);
      toast.error(message);
      return;
    }
    const sameCarton = activeCarton?.id
      ? activeCarton.id === cartonId
      : activeCarton?.code === cartonCode.toUpperCase();
    if (activeCarton && !sameCarton) {
      const message = t("inbound.carton.finishFirst", {
        active: activeCarton.code,
        next: cartonCode,
      });
      pushCartonLog(message, false);
      toast.error(message);
      return;
    }
    setScanCode("");
    if (activeCarton) {
      toast.info(t("inbound.carton.alreadyActive", { code: cartonCode }));
      return;
    }
    setActiveCarton({
      id: cartonId,
      code: cartonCode,
      skuId: classified.sku_id ?? undefined,
    });
    pushCartonLog(t("inbound.carton.activeBanner", { code: cartonCode }), true);
    toast.success(t("inbound.carton.opened", { code: cartonCode }));
  };

  const handleCompleteCarton = async () => {
    if (!activeCarton || !canScan || !isMutable) return;
    const containerId = activeCarton.id ?? activeCartonEntries[0]?.containerId;
    if (activeCartonScannedQty <= 0 || !containerId) {
      setActiveCarton(null);
      toast.info(t("inbound.carton.closedEmpty", { code: activeCarton.code }));
      return;
    }
    try {
      const result = await completeCartonMutation.mutateAsync({
        id: documentId,
        containerId,
      });
      setActiveCarton(null);
      toast.success(
        t("inbound.carton.closed", {
          code: result.cartonCode || activeCarton.code,
          qty: result.actualItemQty,
        }),
      );
      await scanEntriesQuery.refetch();
      onChanged?.();
    } catch (error) {
      toast.error(getApiErrorMessage(error, t("inbound.carton.closeError")));
      await Promise.all([detailQuery.refetch(), scanEntriesQuery.refetch()]);
    }
  };

  /**
   * Ghi nhận một lần quét lên server (dùng chung cho sản phẩm/linh kiện dán mã
   * và cho hộp linh kiện đã nhập số lượng). Server tự đối chiếu SKU + tự tạo
   * dòng; với mã hộp còn tự tạo COMPONENT SKU + đăng ký hộp. Trả về true nếu ghi
   * nhận thành công.
   */
  const submitScan = async ({
    code,
    quantity: scanQuantity,
    containerId,
    cartonCode,
    boxSkuCode,
    newSkuType,
  }: {
    code: string;
    quantity: number;
    containerId?: string;
    cartonCode?: string;
    boxSkuCode?: string;
    newSkuType?: "PRODUCT" | "COMPONENT";
  }): Promise<boolean> => {
    if (!detail || scanVersion === null) return false;
    const scanLotNo = lotNo.trim().toUpperCase();
    if (scanLotNo && !isValidLotNo(scanLotNo)) {
      const message = t("inbound.scan.lotInvalid");
      setLotError(message);
      toast.error(message);
      return false;
    }
    const scanFingerprint = [
      code,
      scanQuantity,
      containerId ?? cartonCode ?? "",
      newSkuType ?? "",
      scanLotNo,
    ].join("|");
    const pendingScanKey = scanKeyRef.current;
    const scanAttemptKey =
      pendingScanKey?.fingerprint === scanFingerprint
        ? pendingScanKey.key
        : makeKey(`inbound-scan-${documentId}`);
    scanKeyRef.current = { key: scanAttemptKey, fingerprint: scanFingerprint };
    try {
      const result = await scanMutation.mutateAsync({
        id: documentId,
        code,
        ifMatch: scanVersion,
        // Luôn gửi raw code_value: server parse QR sản phẩm/mã hộp authoritative
        // và tự match/ tạo dòng. Không còn resolve line phía client.
        includeCodeValue: true,
        quantity: scanQuantity,
        containerId,
        cartonCode,
        newSkuType,
        idempotencyKey: scanAttemptKey,
        lotNo: scanLotNo || undefined,
      });
      const first = result[0];
      if (!first) throw new Error(t("inbound.scan.noResult"));
      scanKeyRef.current = null;
      setScanVersion(first.version);
      const identityText = [
        first.sku ? `SKU ${first.sku}` : boxSkuCode ? `SKU ${boxSkuCode}` : "",
        first.item_unique ?? "",
      ]
        .filter(Boolean)
        .join(" · ");
      const candidateText =
        first.resolution_status === "NEW_ITEM_CANDIDATE"
          ? ` · ${QR_RESOLUTION_STATUS_LABELS.NEW_ITEM_CANDIDATE}`
          : "";
      const kindText = boxSkuCode
        ? t("inbound.scan.componentBox")
        : activeCarton
          ? t("inbound.scan.inCarton", { code: activeCarton.code })
          : "";
      setScanLog((current) =>
        [
          {
            key: makeKey("scan"),
            code,
            result: first.replayed
              ? t("inbound.scan.duplicateEntry")
              : t("inbound.scan.validEntry", {
                  qty: scanQuantity,
                  identity: identityText ? ` · ${identityText}` : "",
                  candidate: candidateText,
                  kind: kindText,
                }),
            success: true,
            lineId: first.line_id,
            sku: first.sku ?? boxSkuCode,
            lotNo: scanLotNo || undefined,
          },
          ...current,
        ].slice(0, 20),
      );
      if (first.replayed) {
        toast.success(t("inbound.scan.replayed"));
      }
      setScanCode("");
      await Promise.all([detailQuery.refetch(), scanEntriesQuery.refetch()]);
      onChanged?.();
      return true;
    } catch (error) {
      const errorCode =
        (error instanceof WmsConcurrencyError ? error.code : undefined) ??
        normalizeError(error).code ??
        undefined;
      // 409 mã miền của BE (trùng mã trong phiếu, item đang nhập ở phiếu khác)
      // từng bị lớp concurrency bọc thành "trạng thái phiếu không cho phép" nên
      // người quét tưởng phải tải lại phiếu. Dịch đúng ba trường hợp hay gặp.
      const scanConflictMessage =
        errorCode === "DUPLICATE_ITEM_IN_DOCUMENT"
          ? t("inbound.scan.duplicateCode")
          : errorCode === "ITEM_ALREADY_RECEIVING"
            ? t("inbound.scan.alreadyReceiving")
            : errorCode === "ITEM_ALREADY_REGISTERED"
              ? t("inbound.scan.alreadyRegistered")
              : undefined;
      const errorText =
        scanConflictMessage ??
        getApiErrorMessage(error, t("inbound.scan.invalidCode"));
      scanKeyRef.current = shouldReuseScanKey(error)
        ? { key: scanAttemptKey, fingerprint: scanFingerprint }
        : null;
      // SKU mới lần đầu: chưa xác định được loại từ mã → hỏi người dùng chọn
      // Sản phẩm / Linh kiện rồi gửi lại kèm new_sku_type (không báo lỗi đỏ).
      if (errorCode === "NEW_SKU_TYPE_REQUIRED" && !newSkuType) {
        setPendingNewSku({
          code,
          quantity: scanQuantity,
          containerId,
          cartonCode,
          skuCode: parseCompositeSkuCode(code) ?? code,
        });
        return false;
      }
      setScanLog((current) =>
        [
          {
            key: makeKey("scan-error"),
            code,
            result: errorText,
            success: false,
            errorCode,
            sku: boxSkuCode ?? parseCompositeSkuCode(code) ?? undefined,
          },
          ...current,
        ].slice(0, 20),
      );
      toast.error(errorText);
      await detailQuery.refetch();
      onChanged?.();
      return false;
    }
  };

  /**
   * Một ô quét thống nhất: nhân viên chỉ quét, hệ thống tự nhận diện.
   *  - Mã HỘP linh kiện (BOX-<SKU>-<seq>) → mở ô nhập số lượng + nút Xác nhận.
   *  - Mã thùng carton → đặt làm "thùng đang quét" cho sản phẩm.
   *  - Mã sản phẩm / linh kiện dán mã → ghi nhận +1, server tự đối chiếu SKU.
   */
  const handleScan = async (scannedCode?: string) => {
    if (!detail || scanVersion === null || !canScan || !isMutable) return;
    const normalizedCode = (scannedCode ?? scanCode).trim().toUpperCase();
    if (!normalizedCode) {
      toast.error(t("inbound.scan.emptyInput"));
      return;
    }

    // Linh kiện theo hộp: mã hộp mang sẵn SKU → mở ô nhập số lượng đếm tay.
    const box = parseBoxCode(normalizedCode);
    if (box) {
      setPendingBox({ boxCode: box.boxCode, skuCode: box.skuCode });
      setQuantity("1");
      setQuantityError(null);
      setScanCode("");
      return;
    }

    // Mã sản phẩm dạng thường (không phải QR composite): thử nhận diện thùng carton.
    if (!looksCompositeProductQr(normalizedCode)) {
      let classified: ScanClassifyResponse | null = null;
      try {
        classified = await classifyScanCodes({
          raw_code: normalizedCode,
          context: "INBOUND",
          warehouse_id: detail.document.warehouseId,
        });
      } catch {
        // Không nhận diện được là thùng thì tiếp tục xử lý như mã sản phẩm.
      }
      if (classified?.classification === "CONTAINER") {
        handleCartonDetected(classified, normalizedCode);
        return;
      }
    }

    // Sản phẩm / linh kiện dán mã: +1, gắn vào thùng đang quét nếu có.
    await submitScan({
      code: normalizedCode,
      quantity: 1,
      containerId: activeCarton?.id,
      cartonCode: activeCarton?.id ? undefined : activeCarton?.code,
    });
  };

  // Xác nhận số lượng linh kiện trong hộp đã quét, rồi quay lại chờ quét tiếp.
  const handleConfirmBox = async () => {
    if (!pendingBox || !canScan || !isMutable) return;
    // Cùng NUMBER_RULES.quantity với ô nhập: nguyên, 1…1.000.000.
    const qtyCheck = checkNumber(quantity, {
      ...NUMBER_RULES.quantity,
      required: true,
    });
    if (!qtyCheck.ok) {
      setQuantityError(qtyCheck.message);
      return;
    }
    const ok = await submitScan({
      code: pendingBox.boxCode,
      quantity: qtyCheck.value ?? 1,
      boxSkuCode: pendingBox.skuCode,
    });
    if (ok) {
      setPendingBox(null);
      setQuantity("1");
      setQuantityError(null);
    }
  };

  const handleCancelBox = () => {
    setPendingBox(null);
    setQuantity("1");
    setQuantityError(null);
  };

  // Người dùng đã chọn loại cho SKU mới: gửi lại lần quét kèm new_sku_type.
  const handleChooseNewSkuType = async (type: "PRODUCT" | "COMPONENT") => {
    if (!pendingNewSku) return;
    const pending = pendingNewSku;
    setPendingNewSku(null);
    await submitScan({
      code: pending.code,
      quantity: pending.quantity,
      containerId: pending.containerId,
      cartonCode: pending.cartonCode,
      newSkuType: type,
    });
  };

  const handleUnscan = async (entry: InboundScanEntry) => {
    if (!detail || scanVersion === null || !canScan || !isMutable) return;
    // Gỡ mã là thao tác không hoàn tác được bằng nút bấm: muốn thêm lại phải
    // quét lại sản phẩm thật — bắt buộc xác nhận trước khi gọi server.
    const accepted = await confirm({
      title: t("inbound.removeEntry.title"),
      content: t("inbound.removeEntry.description"),
      confirmText: t("inbound.removeEntry.confirm"),
      cancelText: t("inbound.removeEntry.cancel"),
      tone: "danger",
    });
    if (!accepted) return;
    try {
      const result = await unscanMutation.mutateAsync({
        id: documentId,
        entryId: entry.id,
        ifMatch: scanVersion,
      });
      setScanVersion(result.version);
      toast.success(
        t("inbound.removeEntry.done", { qty: result.scannedQuantity }),
      );
      await Promise.all([detailQuery.refetch(), scanEntriesQuery.refetch()]);
      onChanged?.();
    } catch (error) {
      toast.error(getApiErrorMessage(error, t("inbound.removeEntry.error")));
      await Promise.all([detailQuery.refetch(), scanEntriesQuery.refetch()]);
      onChanged?.();
    }
  };

  const plannedDocument = detail?.document.lineMode === "PLANNED";
  const shortLines = plannedDocument
    ? (detail?.lines ?? []).filter((line) => line.scanned < line.expected)
    : [];

  const lastScan =
    scanLog[0]?.key === dismissedScanKey ? undefined : scanLog[0];
  const lastScanTitle = !lastScan
    ? ""
    : lastScan.success
      ? [
          displayScanCode(lastScan.code),
          lastScan.sku,
          lastScan.lotNo ? `${t("inbound.receive.lot")} ${lastScan.lotNo}` : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : t(
          lastScan.errorCode === "SCAN_EXCEEDS_REQUIRED"
            ? "inbound.receive.rejectedFull"
            : "inbound.receive.rejected",
          { code: displayScanCode(lastScan.code) },
        );
  /** Câu giải thích dưới tiêu đề; thiếu dữ liệu để nói cụ thể thì dùng câu của server. */
  const lastScanText = () => {
    if (!lastScan) return "";
    const lines = detail?.lines ?? [];
    const index = lines.findIndex((line) =>
      lastScan.lineId
        ? line.id === lastScan.lineId
        : line.sku.toUpperCase() === lastScan.sku?.toUpperCase(),
    );
    const line = lines[index];
    if (!plannedDocument) return lastScan.result;
    if (lastScan.success) {
      if (!line) return lastScan.result;
      const values = {
        line: index + 1,
        scanned: line.scanned,
        expected: line.expected,
      };
      return line.scanned < line.expected
        ? t("inbound.receive.okLine", {
            ...values,
            missing: line.expected - line.scanned,
          })
        : t("inbound.receive.okFull", values);
    }
    if (lastScan.errorCode === "WRONG_SKU" && lastScan.sku && !line)
      return t("inbound.receive.wrongSku", { sku: lastScan.sku });
    if (lastScan.errorCode === "SCAN_EXCEEDS_REQUIRED" && line)
      return t("inbound.receive.overDocument", {
        sku: line.sku,
        scanned: line.scanned,
        expected: line.expected,
      });
    return lastScan.result;
  };

  const totalExpected =
    detail?.lines.reduce((sum, line) => sum + line.expected, 0) ?? 0;
  const totalMissing = shortLines.reduce(
    (sum, line) => sum + line.expected - line.scanned,
    0,
  );

  const postedMisaKey =
    detail?.misa?.state === "DIFF"
      ? "inbound.misa.posted.misaDiff"
      : detail?.misa?.state === "CREATED"
        ? "inbound.misa.posted.misaCreated"
        : !isAccountingView
          ? "inbound.misa.posted.misaStaff"
          : detail?.misa?.state === "SENT" && totalMissing === 0
            ? "inbound.receive.misaMatched"
            : "inbound.misa.posted.misaPrice";

  const requestPost = () => {
    if (!plannedDocument) void handlePost();
    else setPostDialog(shortLines.length > 0 ? "short" : "confirm");
  };

  const handlePost = async (shortageReason?: string) => {
    if (
      !detail ||
      scanVersion === null ||
      !hasScanned ||
      !canPost ||
      hasMissingSkuInfo ||
      detail.document.status !== "SCANNING"
    )
      return;
    // Máy khác vừa gỡ mã trong lúc hộp xác nhận đang mở: chuyển sang hỏi lý do.
    if (shortLines.length > 0 && !shortageReason) {
      setPostDialog("short");
      return;
    }
    const idempotencyKey =
      postKeyRef.current ?? makeKey(`post-receipt-${documentId}`);
    postKeyRef.current = idempotencyKey;
    try {
      const evidence = await postMutation.mutateAsync({
        documentId,
        idempotencyKey,
        ifMatch: scanVersion,
        ...(shortageReason ? { shortageReason } : {}),
      });
      postKeyRef.current = null;
      setPostDialog(null);
      setReceiptEvidence(evidence);
      if (evidence.replayed) toast.success(t("inbound.post.replayed"));
      await Promise.all([detailQuery.refetch(), scanEntriesQuery.refetch()]);
      onChanged?.();
    } catch (error) {
      toast.error(getApiErrorMessage(error, t("inbound.post.error")));
      await detailQuery.refetch();
      onChanged?.();
    }
  };

  const handleCancel = async () => {
    if (!detail || scanVersion === null || !cancelReason.trim() || !canCancel)
      return;
    const reason = cancelReason.trim();
    if (reason.length < CANCEL_REASON_MIN) {
      setCancelReasonError(
        t("inbound.scan.cancelReasonShort", { min: CANCEL_REASON_MIN }),
      );
      return;
    }
    if (reason.length > CANCEL_REASON_MAX) {
      setCancelReasonError(
        t("shared.validation.textMaxLength", { max: CANCEL_REASON_MAX }),
      );
      return;
    }
    try {
      await cancelMutation.mutateAsync({
        id: documentId,
        reason: cancelReason.trim(),
        ifMatch: scanVersion,
      });
      toast.success(t("inbound.cancel.success"));
      setCancelOpen(false);
      onChanged?.();
      dialog.close();
    } catch (error) {
      toast.error(getApiErrorMessage(error, t("inbound.cancel.error")));
      await detailQuery.refetch();
      onChanged?.();
    }
  };

  // Phân trang client-side cho 2 bảng trong modal (giữ nguyên page size cũ
  // của antd Table); clamp trang khi dữ liệu co lại để không rơi vào trang rỗng.
  const scanEntryPageCount = Math.max(
    1,
    Math.ceil(scanEntries.length / SCAN_ENTRY_PAGE_SIZE),
  );
  const safeScanEntryPage = Math.min(scanEntryPage, scanEntryPageCount);
  const pagedScanEntries = scanEntries.slice(
    (safeScanEntryPage - 1) * SCAN_ENTRY_PAGE_SIZE,
    safeScanEntryPage * SCAN_ENTRY_PAGE_SIZE,
  );
  const scanLogPageCount = Math.max(
    1,
    Math.ceil(scanLog.length / SCAN_LOG_PAGE_SIZE),
  );
  const safeScanLogPage = Math.min(scanLogPage, scanLogPageCount);
  const pagedScanLog = scanLog.slice(
    (safeScanLogPage - 1) * SCAN_LOG_PAGE_SIZE,
    safeScanLogPage * SCAN_LOG_PAGE_SIZE,
  );

  const lineColumns: ResponsiveTableColumn<InboundLine>[] = [
    {
      key: "stt",
      header: "#",
      width: 36,
      align: "center",
      render: (line) =>
        (detail?.lines
          ? rowIndexOfBy(detail.lines, line, (item) => item.id)
          : 0) + 1,
    },
    {
      key: "sku",
      header: "SKU",
      width: 110,
      truncate: 0,
      render: (line) => {
        // Ưu tiên mã SKU đã gắn sẵn trên dòng (BE trả product_code/product_name
        // qua quan hệ product — luôn đúng, không phụ thuộc trang nào). skuById chỉ
        // là fallback cho dữ liệu cũ chưa qua BE này; bản thân nó bị giới hạn
        // per_page nên KHÔNG chứa hết mọi SKU — không được coi là nguồn chính.
        const skuCode = line.sku || skuById.get(line.productId)?.sku_code;
        return skuCode ? (
          <SkuLink
            id={line.productId}
            code={skuCode}
            sx={{ whiteSpace: "nowrap" }}
          />
        ) : (
          <CopyableId value={line.productId} />
        );
      },
    },
    {
      key: "name",
      header: t("inbound.detail.colName"),
      width: "auto",
      truncate: 0,
      render: (line) =>
        line.skuName || skuById.get(line.productId)?.sku_name || EMPTY_TEXT,
    },
    {
      key: "type",
      header: t("inbound.detail.colType"),
      width: 124,
      truncate: 0,
      render: (line) => {
        const productType =
          line.productType || skuById.get(line.productId)?.sku_type;
        return productType ? (
          <UiStatusBadge
            tone="neutral"
            label={businessLabel(SKU_TYPE_LABELS, productType)}
          />
        ) : (
          EMPTY_TEXT
        );
      },
    },
    {
      key: "unit",
      header: t("inbound.detail.colUnit"),
      width: 72,
      truncate: 0,
      render: (line) => line.productUnit || EMPTY_TEXT,
    },
    {
      key: "scanned",
      header: t("inbound.detail.colScannedQty"),
      width: 40,
      align: "right",
      render: (line) => <strong>{line.scanned}</strong>,
    },
    {
      key: "info",
      // Cột nút: không bọc lớp cắt chữ, tránh xén mất nút.
      truncate: 0,
      header: t("inbound.detail.colInfo"),
      width: 134,
      render: (line) =>
        line.infoComplete ? (
          <UiStatusBadge
            tone="success"
            label={t("inbound.detail.infoComplete")}
          />
        ) : (
          <Stack
            direction="row"
            sx={{ alignItems: "center", gap: 1, flexWrap: "wrap" }}
          >
            <UiStatusBadge
              tone="warning"
              sx={{ flexShrink: 0 }}
              label={t("inbound.detail.infoIncomplete")}
            />
            {canScan && isMutable ? (
              <RowActionButton
                kind="edit"
                disabled={working}
                onClick={() => setSkuInfoLine(line)}
              >
                {t("inbound.detail.fillInfo")}
              </RowActionButton>
            ) : null}
          </Stack>
        ),
    },
    // Ghi chú migrate (Part 4): antd Table cũ có expandable row liệt kê chip
    // mã đã quét theo dòng — ResponsiveDataTable không có expandable row;
    // cùng danh sách mã (kèm SKU) vẫn hiển thị đầy đủ ở bảng "Mã đã quét của
    // phiếu" ngay bên dưới nên không lặp lại ở đây.
  ];

  const allScanEntryColumns: ResponsiveTableColumn<InboundScanEntry>[] = [
    {
      key: "stt",
      header: "#",
      width: 36,
      align: "center",
      render: (entry) =>
        mvpRowNumber(
          safeScanEntryPage,
          SCAN_ENTRY_PAGE_SIZE,
          rowIndexOfBy(pagedScanEntries, entry, (item) => item.id),
        ),
    },
    {
      key: "code",
      header: t("inbound.detail.colCode"),
      width: 200,
      truncate: 0,
      render: (entry) => (
        <span className="hn-scan-mono">
          {entry.itemCode ||
            entry.serialNumber ||
            entry.candidateItemUnique ||
            entry.containerCode ||
            EMPTY_TEXT}
        </span>
      ),
    },
    {
      key: "lot",
      header: t("inbound.detail.colLot"),
      width: 140,
      truncate: 0,
      render: (entry) => (
        <span className="hn-scan-mono">{entry.lotNo || "—"}</span>
      ),
    },
    {
      key: "sku",
      header: "SKU",
      width: "auto",
      truncate: 0,
      render: (entry) => (
        <strong title={entry.skuName}>{entry.sku || EMPTY_TEXT}</strong>
      ),
    },
    {
      key: "quantity",
      header: t("inbound.detail.colScannedQty"),
      width: 48,
      align: "right",
      render: (entry) => <strong>{entry.quantity}</strong>,
    },
    {
      key: "result",
      header: t("inbound.detail.colResult"),
      width: plannedDocument ? 270 : 130,
      truncate: 0,
      render: (entry) =>
        entry.status === "ACTIVE" ? (
          detail?.document.status === "POSTED" ? (
            <UiStatusBadge
              tone="success"
              label={t("inbound.receive.resultPosted")}
            />
          ) : plannedDocument ? (
            <UiStatusBadge
              tone="info"
              label={t("inbound.receive.resultMatched")}
            />
          ) : entry.candidateItemUnique && !entry.itemId ? (
            <UiStatusBadge
              tone="info"
              icon={<CheckCircleOutlined />}
              label={t("inbound.newSku.candidateSuffix")}
            />
          ) : (
            <UiStatusBadge
              tone="success"
              icon={<CheckCircleOutlined />}
              label={t("inbound.detail.resultValid")}
            />
          )
        ) : (
          <UiStatusBadge
            tone="neutral"
            icon={<CloseCircleOutlined />}
            label={t("inbound.detail.resultRemoved")}
          />
        ),
    },
    {
      key: "source",
      header: t("inbound.detail.colSource"),
      width: 130,
      truncate: 0,
      render: (entry) => (
        <span className="hn-inbound-scan-source">
          {entry.scanSource === "EXCEL_IMPORT" ? (
            <>
              <DownloadOutlined />
              {t("inbound.receive.importButton")}
            </>
          ) : entry.scanSource === "CAMERA_OR_MANUAL_CODE" ? (
            t("inbound.detail.sourceCamera")
          ) : (
            t("inbound.detail.sourceManual")
          )}
        </span>
      ),
    },
    {
      key: "actions",
      isAction: true,
      // Cột nút: không bọc lớp cắt chữ, tránh xén mất nút.
      truncate: 0,
      header: t("inbound.detail.colAction"),
      width: 56,
      render: (entry) =>
        entry.status === "ACTIVE" && canScan && isMutable ? (
          <RowActionButton
            kind="delete"
            disabled={working}
            onClick={() => void handleUnscan(entry)}
          >
            {t("inbound.detail.removeAction")}
          </RowActionButton>
        ) : null,
    },
  ];
  const scanEntryColumns = allScanEntryColumns.filter(
    (column) => column.key !== "actions" || (canScan && isMutable),
  );

  const scanLogColumns: ResponsiveTableColumn<ScanLogRow>[] = [
    {
      key: "stt",
      header: "#",
      width: 56,
      align: "center",
      render: (row) =>
        mvpRowNumber(
          safeScanLogPage,
          SCAN_LOG_PAGE_SIZE,
          pagedScanLog.findIndex((item) => item.key === row.key),
        ),
    },
    {
      key: "code",
      header: t("inbound.detail.colCode"),
      width: 220,
      render: (row) => row.code,
    },
    {
      key: "result",
      header: t("inbound.detail.colResult"),
      width: "58%",
      // Kết quả có thể là câu lỗi dài; tự clamp 2 dòng bên trong thay vì để
      // lớp cắt chung bọc cả flex (flex không xuống dòng nên chữ bị xén ngang).
      truncate: 0,
      render: (row) => (
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: "flex-start", minWidth: 0 }}
        >
          {row.success ? (
            <CheckCircleOutlined style={{ color: S.success }} />
          ) : (
            <CloseCircleOutlined style={{ color: S.error }} />
          )}
          <span className="hn-scan-log-result" title={row.result}>
            {row.result}
          </span>
        </Stack>
      ),
    },
  ];

  return (
    <>
      <Drawer
        {...dialog.dialogProps}
        onClose={(event, reason) => {
          // Đóng màn là dừng import giữa chừng: bắt buộc bấm "Dừng" trước.
          if (!importing) dialog.dialogProps.onClose(event, reason);
        }}
        anchor="right"
        className={`hn-inbound-scan-drawer${expanded ? " is-expanded" : ""}`}
        slotProps={{
          paper: { "aria-label": drawerTitle },
        }}
      >
        <button
          type="button"
          className="hn-inbound-scan-expand"
          aria-expanded={expanded}
          title={t(
            expanded ? "inbound.receive.collapse" : "inbound.receive.expand",
          )}
          onClick={() => setExpanded((current) => !current)}
        >
          <span aria-hidden="true" className="hn-inbound-scan-expand__chev">
            <UiIcon name="angle-left" size="sm" />
          </span>
          <span className="hn-inbound-scan-expand__text">
            {t(
              expanded ? "inbound.receive.collapse" : "inbound.receive.expand",
            )}
          </span>
        </button>
        <div className="hn-inbound-scan-shell">
          <header className="hn-inbound-scan-header">
            <h2>{drawerTitle}</h2>
            <div className="hn-inbound-scan-header-actions">
              {detail ? (
                <InboundReceiptStatus status={detail.document.status} />
              ) : null}
              <ActionIconButton
                kind="close"
                label={t("common.close")}
                onClick={dialog.close}
                disabled={working}
              />
            </div>
          </header>
          {detail ? (
            <div className="hn-inbound-receipt-navigation">
              <UiTabs
                aria-label={t("inbound.detail.titleDetailWithCode", {
                  code: detail.document.code,
                })}
                value={shownTab}
                onChange={setActiveTab}
                items={[
                  {
                    key: "overview",
                    label: overviewTabLabel,
                  },
                  {
                    key: "items",
                    label: t(
                      isMutable
                        ? "inbound.detail.tabScan"
                        : "inbound.detail.tabGoods",
                    ),
                  },
                  {
                    key: "history",
                    label: t("inbound.detail.tabHistory", {
                      count: operationHistory.length,
                    }),
                  },
                ]}
              />
            </div>
          ) : null}
          <div className="hn-inbound-scan-body">
            {detailQuery.isError ? (
              <Box sx={{ mb: 2 }}>
                <UiAlert tone="error">
                  <Box sx={{ fontWeight: 700 }}>
                    {getApiErrorMessage(
                      detailQuery.error,
                      t("inbound.detail.loadError"),
                    )}
                  </Box>
                  <Box sx={{ typography: "body2" }}>
                    {errorDescription(detailQuery.error, t)}
                  </Box>
                </UiAlert>
              </Box>
            ) : null}

            {detail ? (
              <>
                {detail.document.status === "CANCELLED" ? (
                  <div className="hn-inbound-cancel-notice">
                    <UiAlert tone="error">
                      <strong>{t("inbound.detail.cancelledTitle")}</strong>
                      <div>{t("inbound.post.cancelledNote")}</div>
                    </UiAlert>
                  </div>
                ) : null}
                <section
                  role="tabpanel"
                  aria-label={overviewTabLabel}
                  hidden={shownTab !== "overview"}
                  className="hn-inbound-tab-panel"
                  tabIndex={0}
                >
                  {isAccountingView ? (
                    <InboundReceiptMisaOverview
                      detail={detail}
                      warehouse={{ code: warehouseCode, name: warehouseName }}
                      events={operationHistory}
                      misa={
                        detail.misa && misaDraft
                          ? {
                              accounting: detail.misa,
                              draft: misaDraft,
                              editable: misaEditable,
                              busy: working,
                              onDraftChange: handleMisaDraftChange,
                              onRequestEdit: handleMisaRequestEdit,
                            }
                          : undefined
                      }
                      attachments={
                        <DocumentAttachmentsPanel
                          documentType="INBOUND"
                          documentId={documentId}
                          disabled
                        />
                      }
                    />
                  ) : (
                    <>
                      <InboundReceiptOverview
                        detail={detail}
                        warehouseName={warehouseName}
                        events={operationHistory}
                      />
                      {/* Chứng từ đính kèm: chỉ xem/tải ngay trong drawer quét và chỉ
                      hiện khi phiếu thật sự có tệp (hideWhenEmpty). */}
                      <Box className="hn-inbound-scan-attachments">
                        <DocumentAttachmentsPanel
                          documentType="INBOUND"
                          documentId={documentId}
                          disabled
                          hideWhenEmpty
                        />
                      </Box>
                    </>
                  )}
                </section>
                <section
                  role="tabpanel"
                  aria-label={t(
                    isMutable
                      ? "inbound.detail.tabScan"
                      : "inbound.detail.tabGoods",
                  )}
                  hidden={shownTab !== "items"}
                  className="hn-inbound-tab-panel"
                  tabIndex={0}
                >
                  {misaDraftReceipt ? (
                    <Box sx={{ mb: 2 }}>
                      <UiAlert
                        tone="warning"
                        title={t("inbound.misa.scan.draftTitle")}
                        action={
                          onEdit ? (
                            <ActionButton
                              kind="edit"
                              disabled={working}
                              onClick={onEdit}
                            >
                              {t("inbound.misa.scan.draftAction")}
                            </ActionButton>
                          ) : undefined
                        }
                      >
                        {t("inbound.misa.scan.draftBody")}
                      </UiAlert>
                    </Box>
                  ) : null}
                  {isMutable &&
                  !misaDraftReceipt &&
                  isAccountingView &&
                  misaLinked &&
                  detail.misa ? (
                    <ScanNotice
                      tone="info"
                      title={t("inbound.receive.misaTitle", {
                        state: misaStateLabel,
                      })}
                      action={
                        <ActionButton
                          kind="view"
                          appearance="tonal"
                          className="hn-scan-noicon"
                          onClick={() => setActiveTab("overview")}
                        >
                          {t("inbound.receive.misaOpen")}
                        </ActionButton>
                      }
                    >
                      {detail.misa.state === "SENT" ? (
                        <div>
                          {t("inbound.receive.misaSent", {
                            count: totalExpected,
                          })}
                        </div>
                      ) : null}
                    </ScanNotice>
                  ) : null}
                  {isMutable && !misaDraftReceipt ? (
                    <section className="hn-scan-card hn-inbound-scan-input-card">
                      <h3>{t("inbound.scan.sectionTitle")}</h3>
                      <p className="hn-scan-help">
                        {t("inbound.scan.hint")}
                        {plannedDocument
                          ? ` ${t("inbound.receive.plannedHint")}`
                          : null}
                      </p>
                      {activeCarton ? (
                        <Box sx={{ mb: 1.5 }}>
                          <UiAlert tone="info">
                            <Stack
                              direction="row"
                              spacing={0.75}
                              sx={{ alignItems: "center" }}
                            >
                              <InboxOutlined />
                              <Box sx={{ fontWeight: 700 }}>
                                {t("inbound.carton.activeLabel", {
                                  code: activeCarton.code,
                                })}
                              </Box>
                            </Stack>
                            <Box sx={{ typography: "body2" }}>
                              {t("inbound.carton.scannedPrefix")}{" "}
                              <strong>{activeCartonScannedQty}</strong>{" "}
                              {t("inbound.carton.scannedSuffix")}{" "}
                              {t("inbound.carton.scannedInto", {
                                code: activeCarton.code,
                              })}
                            </Box>
                            <ActionButton
                              kind="scan"
                              sx={{ mt: 1 }}
                              disabled={!canScan || working}
                              onClick={() => void handleCompleteCarton()}
                            >
                              {completeCartonMutation.isPending
                                ? t("inbound.detail.posting")
                                : t("inbound.carton.finishButton")}
                            </ActionButton>
                          </UiAlert>
                        </Box>
                      ) : null}

                      {pendingBox ? (
                        /* Đã quét một mã HỘP linh kiện: hiện ô nhập số lượng đếm tay
                       + nút Xác nhận. Xác nhận xong quay lại chờ quét mã tiếp. */
                        <Box
                          sx={{
                            border: "1px solid",
                            borderColor: "primary.main",
                            borderRadius: "var(--ops-radius-card)",
                            p: 2,
                            mb: 1.5,
                          }}
                        >
                          <Stack
                            direction="row"
                            spacing={0.75}
                            sx={{ alignItems: "center", mb: 1 }}
                          >
                            <InboxOutlined color="primary" />
                            <Box sx={{ fontWeight: 700 }}>
                              {t("inbound.box.title", {
                                sku: pendingBox.skuCode,
                              })}
                            </Box>
                          </Stack>
                          <Box
                            sx={{
                              typography: "body2",
                              color: "text.secondary",
                              mb: 1.5,
                            }}
                          >
                            {t("inbound.box.codePrefix")}{" "}
                            <strong>{pendingBox.boxCode}</strong>{" "}
                            {t("inbound.box.description", {
                              sku: pendingBox.skuCode,
                            })}
                          </Box>
                          <Stack
                            direction={{ xs: "column", sm: "row" }}
                            spacing={1.5}
                            sx={{ alignItems: { sm: "flex-end" } }}
                          >
                            <Box sx={{ minWidth: 0 }}>
                              <Box
                                sx={{
                                  typography: "caption",
                                  color: "text.secondary",
                                  mb: 0.5,
                                }}
                              >
                                {t("inbound.box.qtyLabel")}
                              </Box>
                              <UiNumberField
                                autoFocus={shownTab === "items"}
                                inputRef={boxQuantityRef}
                                value={quantity}
                                rule={NUMBER_RULES.quantity}
                                disabled={!canScan || busy}
                                onChange={(next) => {
                                  setQuantity(next);
                                  if (quantityError) setQuantityError(null);
                                }}
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") {
                                    event.preventDefault();
                                    void handleConfirmBox();
                                  }
                                }}
                                sx={{ width: "100%", maxWidth: 220 }}
                                slotProps={{
                                  htmlInput: {
                                    "aria-label": t("inbound.box.qtyLabel"),
                                  },
                                }}
                                error={Boolean(quantityError)}
                                helperText={quantityError ?? undefined}
                              />
                            </Box>
                            <ActionButton
                              kind="scan"
                              disabled={!canScan || busy}
                              onClick={() => void handleConfirmBox()}
                            >
                              {busy
                                ? t("inbound.detail.posting")
                                : t("inbound.box.confirm")}
                            </ActionButton>
                            <ActionButton
                              kind="cancel"
                              disabled={busy}
                              onClick={handleCancelBox}
                            >
                              {t("inbound.box.cancel")}
                            </ActionButton>
                          </Stack>
                        </Box>
                      ) : (
                        <div className="hn-scan-row">
                          <div className="hn-scan-row__code">
                            <ScanInput
                              value={scanCode}
                              autoFocus={shownTab === "items" && !importOpen}
                              size="large"
                              disabled={!canScan || busy}
                              placeholder={t("inbound.scan.inputPlaceholder")}
                              onChange={setScanCode}
                              onScan={(code) => void handleScan(code)}
                            />
                          </div>
                          <UiTextField
                            className="hn-scan-row__lot"
                            value={lotNo}
                            disabled={!canScan || busy}
                            label={t("inbound.scan.lotLabel")}
                            placeholder={t("inbound.scan.lotPlaceholder")}
                            onChange={(event) => {
                              setLotNo(event.target.value.toUpperCase());
                              if (lotError) setLotError(null);
                            }}
                            slotProps={{
                              inputLabel: { shrink: true },
                              htmlInput: {
                                maxLength: LOT_NO_MAX,
                                "aria-label": t("inbound.scan.lotLabel"),
                              },
                            }}
                            error={Boolean(lotError)}
                            helperText={lotError ?? t("inbound.scan.lotHint")}
                          />
                          <UiTextField
                            className="hn-scan-row__lot"
                            value={activeCarton?.code ?? cartonInput}
                            disabled={!canScan || busy || Boolean(activeCarton)}
                            label={t("inbound.carton.fieldLabel")}
                            placeholder={t("inbound.carton.fieldPlaceholder")}
                            onChange={(event) => {
                              setCartonInput(event.target.value.toUpperCase());
                              if (cartonError) setCartonError(null);
                            }}
                            onBlur={openCartonFromField}
                            onKeyDown={(event) => {
                              if (event.key !== "Enter") return;
                              event.preventDefault();
                              // Rời ô là mở thùng, con trỏ sang ô quét máy.
                              (event.target as HTMLElement)
                                .closest(".hn-scan-row")
                                ?.querySelector<HTMLInputElement>(
                                  ".hn-scan-row__code input",
                                )
                                ?.focus();
                            }}
                            slotProps={{
                              inputLabel: { shrink: true },
                              htmlInput: {
                                maxLength: CARTON_CODE_MAX,
                                "aria-label": t("inbound.carton.fieldLabel"),
                              },
                            }}
                            error={Boolean(cartonError)}
                            helperText={
                              cartonError ?? t("inbound.carton.fieldHint")
                            }
                          />
                          {plannedDocument ? (
                            <ActionButton
                              kind="download"
                              appearance="tonal"
                              className="hn-scan-row__import"
                              disabled={!canScan || (working && !importing)}
                              onClick={() => setImportOpen(true)}
                            >
                              {t("inbound.receive.importButton")}
                            </ActionButton>
                          ) : null}
                        </div>
                      )}
                      {scanImport.run && !importOpen ? (
                        <InboundScanImportBanner
                          run={scanImport.run}
                          onView={() => setImportOpen(true)}
                          onStop={scanImport.stop}
                        />
                      ) : null}
                      {lastScan && !pendingBox ? (
                        <ScanNotice
                          key={lastScan.key}
                          live
                          tone={lastScan.success ? "ok" : "error"}
                          title={lastScanTitle}
                        >
                          <RichText text={lastScanText()} />
                        </ScanNotice>
                      ) : null}
                    </section>
                  ) : null}

                  <section className="hn-scan-card hn-inbound-scan-table">
                    <InboundSectionHeading
                      icon={<UnorderedListOutlined />}
                      count={
                        plannedDocument
                          ? t("inbound.receive.lineCount", {
                              count: detail.lines.length,
                            })
                          : detail.lines.length
                      }
                    >
                      {t(
                        !plannedDocument
                          ? "inbound.detail.receivedTitle"
                          : detail.document.status === "POSTED"
                            ? "inbound.receive.matchTitlePosted"
                            : "inbound.receive.matchTitle",
                      )}
                    </InboundSectionHeading>
                    {plannedDocument && detail.document.shortageReason ? (
                      <ScanNotice
                        tone="warning"
                        title={t("inbound.receive.shortReceived")}
                      >
                        {detail.document.shortageReason}
                      </ScanNotice>
                    ) : null}
                    {hasMissingSkuInfo ? (
                      <Box sx={{ mb: 2 }}>
                        <UiAlert tone="warning">
                          <Box sx={{ fontWeight: 700 }}>
                            {t("inbound.detail.infoBlockedTitle", {
                              count: linesMissingInfo.length,
                            })}
                          </Box>
                          <Box sx={{ typography: "body2" }}>
                            {t("inbound.detail.infoBlockedBody")}
                          </Box>
                        </UiAlert>
                      </Box>
                    ) : null}
                    {plannedDocument && detail.lines.length > 0 ? (
                      <InboundReconcileTable
                        lines={detail.lines}
                        posted={detail.document.status === "POSTED"}
                        renderSku={(line) => (
                          <SkuLink id={line.productId} code={line.sku} />
                        )}
                        renderExtra={(line) =>
                          !line.infoComplete && isMutable ? (
                            <div className="hn-scan-missing-info">
                              <UiStatusBadge
                                tone="warning"
                                label={t("inbound.detail.infoIncomplete")}
                              />
                              {canScan ? (
                                <RowActionButton
                                  kind="edit"
                                  disabled={working}
                                  onClick={() => setSkuInfoLine(line)}
                                >
                                  {t("inbound.detail.fillInfo")}
                                </RowActionButton>
                              ) : null}
                            </div>
                          ) : null
                        }
                      />
                    ) : (
                      <div className="hn-inbound-scan-frame">
                        <ResponsiveDataTable<InboundLine>
                          columns={lineColumns}
                          rows={detail.lines}
                          rowKey={(line) => line.id}
                          loading={detailQuery.isFetching}
                          emptyText={t(
                            detail.document.status === "CANCELLED"
                              ? "inbound.detail.cancelledGoodsEmpty"
                              : "inbound.detail.receivedEmpty",
                          )}
                          mobileBreakpoint="lg"
                          headerCellStyle={{ whiteSpace: "normal" }}
                        />
                        {detail.lines.length > 0 ? (
                          <div className="hn-scan-pager">
                            <span>
                              {t("inbound.receiptView.lineTotal", {
                                count: detail.lines.length,
                              })}
                            </span>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </section>

                  <section className="hn-scan-card hn-inbound-scan-table">
                    <InboundSectionHeading
                      icon={<BarcodeOutlined />}
                      count={scanEntries.length}
                    >
                      {t(
                        detail.document.status === "POSTED"
                          ? "inbound.receive.entriesTitlePosted"
                          : "inbound.detail.entriesTitle",
                      )}
                    </InboundSectionHeading>
                    {scanEntriesQuery.isError ? (
                      <UiAlert tone="error">
                        <Box sx={{ fontWeight: 700 }}>
                          {getApiErrorMessage(
                            scanEntriesQuery.error,
                            t("inbound.detail.entriesLoadError"),
                          )}
                        </Box>
                        <Box sx={{ typography: "body2" }}>
                          {errorDescription(scanEntriesQuery.error, t)}
                        </Box>
                      </UiAlert>
                    ) : (
                      <div className="hn-inbound-scan-frame">
                        <ResponsiveDataTable<InboundScanEntry>
                          columns={scanEntryColumns}
                          rows={pagedScanEntries}
                          rowKey={(entry) => entry.id}
                          loading={scanEntriesQuery.isLoading}
                          emptyText={t(
                            detail.document.status === "CANCELLED"
                              ? "inbound.detail.cancelledEntriesEmpty"
                              : "inbound.detail.entriesEmpty",
                          )}
                          mobileBreakpoint="lg"
                          headerCellStyle={{ whiteSpace: "normal" }}
                        />
                        {scanEntries.length > 0 ? (
                          <div className="hn-scan-pager">
                            <span>
                              {t("inbound.receive.entriesPage", {
                                shown: pagedScanEntries.length,
                                total: scanEntries.length,
                                page: safeScanEntryPage,
                                pages: scanEntryPageCount,
                              })}
                            </span>
                            {scanEntryPageCount > 1 ? (
                              <UiPagination
                                page={safeScanEntryPage}
                                pageSize={SCAN_ENTRY_PAGE_SIZE}
                                total={scanEntries.length}
                                onPageChange={setScanEntryPage}
                                showTotal={false}
                              />
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </section>
                </section>
                <section
                  role="tabpanel"
                  aria-label={t("inbound.detail.historyTitle")}
                  hidden={shownTab !== "history"}
                  className="hn-inbound-tab-panel"
                  tabIndex={0}
                >
                  <InboundReceiptHistory
                    events={operationHistory}
                    entries={scanEntries}
                  />
                  {scanLog.length ? (
                    <Box
                      sx={{
                        border: "1px solid",
                        borderColor: "divider",
                        borderRadius: "var(--ops-radius-card)",
                        p: 2,
                        mt: 2,
                      }}
                    >
                      <Box
                        sx={{ typography: "subtitle2", fontWeight: 700, mb: 1 }}
                      >
                        {t("inbound.detail.sessionTitle")}
                      </Box>
                      {/* Nhật ký phiên là state cục bộ (không có query) nên không có
                      cờ loading tương ứng; chỉ bổ sung emptyText. */}
                      <ResponsiveDataTable<ScanLogRow>
                        columns={scanLogColumns}
                        rows={pagedScanLog}
                        rowKey={(row) => row.key}
                        emptyText={t("inbound.detail.sessionEmpty")}
                      />
                      {scanLog.length > SCAN_LOG_PAGE_SIZE ? (
                        <Box sx={{ mt: 1.5 }}>
                          <UiPagination
                            page={safeScanLogPage}
                            pageSize={SCAN_LOG_PAGE_SIZE}
                            total={scanLog.length}
                            onPageChange={setScanLogPage}
                            showTotal={false}
                          />
                        </Box>
                      ) : null}
                    </Box>
                  ) : null}
                </section>
              </>
            ) : null}
          </div>
          {detail &&
          isAccountingView &&
          detail.misa &&
          shownTab === "overview" ? (
            <footer className="hn-inbound-scan-footer hn-inbound-misa-footer">
              {misaFootNote ? (
                <span className="hn-inbound-misa-footer__note">
                  {misaFootNote}
                </span>
              ) : null}
              <div className="hn-inbound-misa-footer__actions">
                {misaEditing ? (
                  <ActionButton
                    kind="cancel"
                    disabled={busy || working}
                    onClick={() => setMisaEdit(null)}
                  >
                    {t("inbound.misa.footer.cancelEdit")}
                  </ActionButton>
                ) : null}
                {misaActions.map(({ action, disabled }) => (
                  <ActionButton
                    key={action}
                    kind={
                      action === "SAVE_DRAFT"
                        ? "save"
                        : action === "SAVE_AND_SCAN"
                          ? "scan"
                          : "confirm"
                    }
                    disabled={disabled || busy || working}
                    onClick={() => {
                      if (!misaDraft) return;
                      void handleMisaAction(action, misaDraft);
                    }}
                  >
                    {misaFooterActionLabel(action, t)}
                  </ActionButton>
                ))}
              </div>
            </footer>
          ) : null}
          {detail && isMutable ? (
            <footer className="hn-inbound-scan-footer">
              {plannedDocument ? (
                <span
                  className={`hn-inbound-scan-footer__note${totalMissing ? " is-short" : ""}`}
                >
                  {totalMissing
                    ? t("inbound.receive.footShort", {
                        missing: totalMissing,
                        total: totalExpected,
                      })
                    : t("inbound.receive.footFull")}
                </span>
              ) : null}
              {onEdit ? (
                <ActionButton
                  kind="edit"
                  appearance="tonal"
                  className="hn-scan-soft"
                  disabled={working}
                  onClick={onEdit}
                >
                  {t("inbound.list.editInfo")}
                </ActionButton>
              ) : null}
              {canCancel ? (
                <ActionButton
                  kind="deactivate"
                  appearance="tonal"
                  className="hn-scan-danger"
                  disabled={working}
                  onClick={() => setCancelOpen(true)}
                >
                  {t("inbound.cancel.trigger")}
                </ActionButton>
              ) : null}
              <ActionButton
                kind="confirm"
                className="hn-scan-primary"
                disabled={
                  importing ||
                  !canPost ||
                  !hasScanned ||
                  hasMissingSkuInfo ||
                  detail.document.status !== "SCANNING" ||
                  postMutation.isPending
                }
                onClick={requestPost}
              >
                {postMutation.isPending
                  ? t("inbound.detail.posting")
                  : t("inbound.detail.post")}
              </ActionButton>
            </footer>
          ) : null}
          {detail && !isMutable && detail.document.status === "POSTED" ? (
            <footer className="hn-inbound-scan-footer">
              {canReverse ? (
                <ActionButton
                  kind="reverse"
                  appearance="tonal"
                  className="hn-scan-danger"
                  disabled={working}
                  onClick={() => onReverse?.()}
                >
                  {t("inbound.detail.actionReverse")}
                </ActionButton>
              ) : null}
              <ActionButton
                kind="print"
                appearance="tonal"
                className="hn-scan-soft"
                disabled={working || printing}
                onClick={handlePrint}
              >
                {t("inbound.print.action")}
              </ActionButton>
            </footer>
          ) : null}
          {printing && detail ? (
            <div className="hn-inbound-print-host" aria-hidden="true">
              <div ref={printRef}>
                <InboundReceiptPrintDocument
                  detail={detail}
                  warehouseName={warehouseName}
                />
              </div>
            </div>
          ) : null}
        </div>
      </Drawer>

      <CameraScanModal
        open={cameraOpen}
        title={t("inbound.camera.title")}
        onClose={() => setCameraOpen(false)}
        onDetected={(code) => {
          setCameraOpen(false);
          void handleScan(code);
        }}
      />

      <UiDialog
        open={pendingNewSku !== null}
        onClose={guardBackdropClose(() => setPendingNewSku(null))}
        maxWidth="xs"
        fullWidth
        title={t("inbound.newSku.title")}
        actions={
          <>
            <ActionButton
              kind="cancel"
              disabled={busy}
              onClick={() => setPendingNewSku(null)}
            >
              {t("inbound.newSku.cancel")}
            </ActionButton>
            <ActionButton
              kind="confirm"
              disabled={busy}
              onClick={() => void handleChooseNewSkuType("COMPONENT")}
            >
              {t("inbound.newSku.component")}
            </ActionButton>
            <ActionButton
              kind="confirm"
              disabled={busy}
              onClick={() => void handleChooseNewSkuType("PRODUCT")}
            >
              {t("inbound.newSku.product")}
            </ActionButton>
          </>
        }
      >
        <Stack spacing={1.5}>
          <UiAlert tone="info">
            <Box sx={{ fontWeight: 700 }}>
              {t("inbound.newSku.heading", {
                code: pendingNewSku?.skuCode ?? "",
              })}
            </Box>
            <Box sx={{ typography: "body2" }}>
              {t("inbound.newSku.description")}
            </Box>
          </UiAlert>
        </Stack>
      </UiDialog>

      {detail && postDialog === "confirm" ? (
        <InboundPostConfirmDialog
          documentCode={detail.document.code}
          warehouseName={warehouseName}
          lines={detail.lines}
          misaConnected={misaLinked}
          pending={postMutation.isPending}
          onClose={() => setPostDialog(null)}
          onConfirm={() => void handlePost()}
        />
      ) : null}
      {detail && postDialog === "short" ? (
        <InboundShortDialog
          lines={detail.lines}
          misaConnected={misaLinked}
          pending={postMutation.isPending}
          onClose={() => setPostDialog(null)}
          onConfirm={(reason) => void handlePost(reason)}
        />
      ) : null}
      {detail && receiptEvidence ? (
        <InboundPostedDialog
          documentCode={receiptEvidence.receiptCode ?? detail.document.code}
          quantity={totalScanned}
          skuCount={
            new Set(
              detail.lines
                .filter((line) => line.scanned > 0)
                .map((line) => line.productId),
            ).size
          }
          codeCount={activeEntries.length}
          movementCodes={receiptEvidence.movements.map(
            (movement) => movement.code ?? movement.id,
          )}
          misa={
            misaLinked
              ? {
                  title: detail.misa
                    ? t("inbound.receive.misaTitle", { state: misaStateLabel })
                    : t("inbound.misa.posted.misaTitle"),
                  body: t(postedMisaKey),
                  warning:
                    detail.misa?.state === "ERROR" ||
                    detail.misa?.state === "DIFF",
                }
              : undefined
          }
          onClose={() => setReceiptEvidence(null)}
          onView={
            isAccountingView
              ? () => {
                  setReceiptEvidence(null);
                  setActiveTab("overview");
                }
              : undefined
          }
        />
      ) : null}
      {detail && importOpen ? (
        <InboundScanExcelImport
          detail={detail}
          entries={scanEntries}
          defaultLot={lotNo}
          run={scanImport.run}
          onStart={(items) => {
            setDismissedScanKey(scanLog[0]?.key);
            void scanImport.start(
              items,
              scanVersion ?? detail.document.version,
            );
          }}
          onStop={scanImport.stop}
          onReset={scanImport.clear}
          onClose={() => setImportOpen(false)}
        />
      ) : null}
      {misaFailure ? (
        <InboundMisaFailDialog
          failure={misaFailure.failure}
          mode={misaFailure.action === "SAVE_AND_SCAN" ? "draft" : "edit"}
          canPrice={isAccountingView}
          busy={working}
          onBack={() => setMisaFailure(null)}
          onRetry={() =>
            void handleMisaAction(misaFailure.action, misaFailure.draft)
          }
          skuIdOf={(code) =>
            detail?.lines.find((line) => line.sku === code)?.productId
          }
        />
      ) : null}
      {misaCreatedOpen && detail ? (
        <InboundMisaCreatedDialog
          code={detail.document.code}
          lineCount={detail.lines.length}
          quantity={detail.lines.reduce((sum, line) => sum + line.expected, 0)}
          onStart={() => {
            setMisaCreatedOpen(false);
            setActiveTab("items");
          }}
        />
      ) : null}

      <UiDialog
        open={cancelOpen}
        onClose={guardBackdropClose(() => setCancelOpen(false))}
        maxWidth="xs"
        fullWidth
        title={t("inbound.cancel.title")}
        actions={
          <>
            <ActionButton
              kind="back"
              onClick={() => setCancelOpen(false)}
              disabled={cancelMutation.isPending}
            >
              {t("inbound.cancel.back")}
            </ActionButton>
            <ActionButton
              kind="deactivate"
              disabled={!cancelReason.trim() || cancelMutation.isPending}
              onClick={() => void handleCancel()}
            >
              {cancelMutation.isPending
                ? t("inbound.cancel.pending")
                : t("inbound.cancel.confirm")}
            </ActionButton>
          </>
        }
      >
        <Stack spacing={1.5}>
          <UiAlert tone="warning">
            <Box sx={{ fontWeight: 700 }}>{t("inbound.cancel.warning")}</Box>
            <Box sx={{ typography: "body2" }}>{t("inbound.cancel.note")}</Box>
            {misaLinked && !misaDraftReceipt ? (
              <Box sx={{ typography: "body2" }}>
                {t("inbound.misa.cancelNote")}
              </Box>
            ) : null}
          </UiAlert>
          <UiTextField
            fullWidth
            multiline
            minRows={4}
            value={cancelReason}
            onChange={(event) => {
              setCancelReason(event.target.value);
              if (cancelReasonError) setCancelReasonError(null);
            }}
            label={t("inbound.cancel.reasonLabel")}
            placeholder={t("inbound.cancel.reasonPlaceholder")}
            slotProps={{ htmlInput: { maxLength: CANCEL_REASON_MAX } }}
            error={Boolean(cancelReasonError)}
            helperText={
              cancelReasonError ?? `${cancelReason.length}/${CANCEL_REASON_MAX}`
            }
          />
        </Stack>
      </UiDialog>

      {skuInfoLine ? (
        <InboundSkuInfoModal
          documentId={documentId}
          line={skuInfoLine}
          onClose={() => setSkuInfoLine(null)}
          onSaved={() => {
            setSkuInfoLine(null);
            void detailQuery.refetch();
          }}
        />
      ) : null}

      {confirmDialog}
    </>
  );
}

type LegacyScreenId = "IN-01" | "IN-02" | "IN-03";

export function InboundSourceScreen({
  screenId,
}: {
  screenId: LegacyScreenId;
}) {
  const t = useT();
  return (
    <>
      <Box
        sx={{
          border: "1px solid",
          borderColor: "divider",
          borderRadius: "var(--ops-radius-card)",
          p: 2,
        }}
      >
        {screenId === "IN-03"
          ? t("inbound.placeholder.scanModal")
          : t("inbound.placeholder.list")}
      </Box>
    </>
  );
}
