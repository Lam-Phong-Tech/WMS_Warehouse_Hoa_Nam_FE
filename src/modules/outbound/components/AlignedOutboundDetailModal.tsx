import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Box,
  Drawer,
  UiAlert,
  UiDialog,
  UiIcon,
  UiStatusBadge,
  UiTabs,
  UiTextField,
  useUiConfirm,
} from "@/shared/ui";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import { UnorderedListOutlined } from "@/shared/components/icons";
import { DocumentAttachmentsPanel } from "@/shared/components/DocumentAttachmentsPanel";
import { SkuLink } from "@/shared/components/data-display/SkuLink";
import { ScanInput } from "@/shared/components/forms/ScanInput";
import { useHasPermission } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import { getApiErrorMessage, normalizeError } from "@/shared/api/api-error";
import {
  classifyPostIssueError,
  shouldReuseIdempotencyKey,
} from "@/shared/api/post-issue-contract";
import { invalidateStockDerived } from "@/shared/cache/invalidation";
import { guardBackdropClose } from "@/shared/utils/dialogGuard";
import { printElement } from "@/shared/utils/print-html";
import { useDialogExit } from "@/shared/utils/useDialogExit";
import { useT } from "@/shared/i18n/useT";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import { InboundReceiptHistory } from "@/modules/inbound/components/InboundReceiptHistory";
import { InboundSectionHeading } from "@/modules/inbound/components/InboundReceiptPresentation";
import { InboundScanImportBanner } from "@/modules/inbound/components/InboundScanExcelImport";
import {
  InboundReconcileTable,
  ScanDialog,
  ScanNotice,
} from "@/modules/inbound/components/InboundScanParts";
import { SalesInvoiceForm } from "@/modules/sales/components/SalesInvoiceForm";
import { invoiceFromWarehouseView } from "@/modules/sales/components/sales-draft";
import {
  getSalesInvoiceForWarehouse,
  type SalesInvoice,
} from "@/modules/sales/services/sales-invoice.service";
import {
  getOutwardVoucher,
  type OutwardVoucher,
} from "@/modules/outbound/services/outward-voucher.service";
import { useOutboundScanImport } from "@/modules/outbound/hooks/use-outbound-scan-import";
import {
  cancelOutboundDocument,
  fetchAvailableQtyBySku,
  fetchOutboundDetail,
  findOutboundCarton,
  postOutboundIssue,
  scanOutboundCarton,
  scanOutboundItem,
  unmatchOutboundItem,
  type OutboundItemMatchRecord,
} from "@/modules/outbound/services/alignedOutboundService";
import { OutboundEditInfoModal } from "./OutboundEditInfoModal";
import { OutboundIssueOverview } from "./OutboundIssueOverview";
import { OutboundIssuePrintDocument } from "./OutboundIssuePrintDocument";
import { OutboundScanExcelImport } from "./OutboundScanExcelImport";
import { OutboundScannedCodes } from "./OutboundScannedCodes";
import { OutwardVoucherForm } from "./OutwardVoucherForm";
import { codeOf, historyEntryOf } from "./outbound-match";
import { useOutboundLabel } from "./useOutboundLabel";
import {
  useAllowedOutwardActions,
  useOutwardActionLabels,
  useOutwardActions,
} from "./useOutwardActions";
import { useIssueStatus } from "./outbound-status";
import "@/modules/inbound/pages/inbound-scan-drawer.css";
import "./outbound-detail-drawer.css";

/** Lý do hủy phải đủ ý cho tra soát; trần khớp BE cancel `reason` max:1000. */
const CANCEL_REASON_MIN = 5;
const CANCEL_REASON_MAX = 1000;
/** Trần cột stock_documents.shortage_reason. */
const SHORTAGE_REASON_MAX = 500;

type DetailTab = "overview" | "items" | "history";

/** Câu ngắn ở chân phiếu theo trạng thái MISA, cùng lời với phiếu nhập kho. */
const MISA_FOOT_NOTE = {
  SENT: "inbound.misa.footNote.sent",
  CREATED: "inbound.misa.footNote.created",
  DIFF: "inbound.misa.footNote.diff",
  REMOVED: "inbound.misa.footNote.removed",
} as const;

interface Props {
  documentId: string;
  onClose: () => void;
  onChanged?: () => void;
}

const makeKey = (prefix: string) =>
  `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`;

/**
 * Phiếu xuất kho, cùng khuôn với phiếu nhập kho: Tổng quan (MISA) · Quét hàng / Hàng hóa · Lịch sử.
 * Quét hoặc nhập từ Excel theo phiếu, đối chiếu, xác nhận để trừ tồn rồi in nhãn. Màn này không có
 * giá; chứng từ bán hàng gốc mở ở chế độ chỉ xem, máy chủ đã bỏ giá.
 */
export function AlignedOutboundDetailModal({
  documentId,
  onClose,
  onChanged,
}: Props) {
  const can = useHasPermission();
  const t = useT();
  const copy = usePromotionCopy();
  const statusOf = useIssueStatus();
  const dialog = useDialogExit(onClose);
  const queryClient = useQueryClient();
  const { confirm, confirmDialog } = useUiConfirm();
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<DetailTab | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [scanCode, setScanCode] = useState("");
  const [notice, setNotice] = useState<{
    tone: "ok" | "error" | "info";
    text: string;
    key: number;
  } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [shortOpen, setShortOpen] = useState(false);
  const [shortReason, setShortReason] = useState("");
  const [shortError, setShortError] = useState("");
  const [source, setSource] = useState<SalesInvoice | null>(null);
  const [printing, setPrinting] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  const postKeyRef = useRef<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ["mvp-outbound", "detail", documentId],
    queryFn: () => fetchOutboundDetail(documentId),
  });
  const detail = detailQuery.data;
  const doc = detail?.document;
  const mutable = doc?.status === "DRAFT" || doc?.status === "SCANNING";
  const posted = doc?.status === "POSTED";
  const outward = doc?.outwardVoucher ?? null;
  /** Phiếu có chứng từ đứng sau: được xuất thiếu kèm lý do, sửa và hủy qua chứng từ đó. */
  const fromSales = Boolean(doc?.salesInvoice || outward);
  const canScan = can(P.OUTBOUND_SCAN);
  const canPost = can(P.OUTBOUND_POST);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Version theo dữ liệu máy chủ vừa trả.
    if (detail) setVersion(detail.document.version);
  }, [detail]);

  const refresh = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["mvp-outbound", "detail", documentId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["mvp-outbound", "packing-labels"],
      }),
      queryClient.invalidateQueries({ queryKey: ["mvp-outbound", "list"] }),
      queryClient.invalidateQueries({ queryKey: ["outward-vouchers"] }),
      invalidateStockDerived(queryClient),
    ]);
    onChanged?.();
  }, [queryClient, documentId, onChanged]);
  const label = useOutboundLabel(doc, documentId, refresh);

  const refreshImport = useCallback(
    (final: boolean) =>
      final
        ? refresh()
        : queryClient.invalidateQueries({
            queryKey: ["mvp-outbound", "detail", documentId],
          }),
    [refresh, queryClient, documentId],
  );
  const scanImport = useOutboundScanImport(
    documentId,
    refreshImport,
    t("outbound.detail.scanError"),
  );
  const importing = scanImport.run?.status === "running";

  const matches = useMemo(
    () =>
      (detail?.itemMatches ?? [])
        .filter((match) => match.status !== "REMOVED")
        .sort((a, b) => (b.matchedAt ?? "").localeCompare(a.matchedAt ?? "")),
    [detail],
  );
  const lines = useMemo(
    () =>
      (detail?.lines ?? []).map((line) => ({
        id: line.id,
        productId: line.productId,
        sku: line.skuCode || line.productId,
        skuName: line.skuName ?? "",
        productType: "",
        productUnit: line.unit ?? "",
        expected: line.expected,
        scanned: line.scanned,
        posted: line.scanned,
      })),
    [detail],
  );
  const total = lines.reduce((sum, line) => sum + line.expected, 0);
  const done = lines.reduce((sum, line) => sum + line.scanned, 0);
  const missing = lines.reduce(
    (sum, line) => sum + Math.max(line.expected - line.scanned, 0),
    0,
  );
  const skuOf = new Map(lines.map((line) => [line.id, line]));
  const historyEntries = useMemo(() => {
    const skus = new Map(lines.map((line) => [line.id, line.sku]));
    return (detail?.itemMatches ?? []).map((match) =>
      historyEntryOf(match, skus.get(match.lineId) ?? ""),
    );
  }, [detail, lines]);

  const skuIds = useMemo(
    () => [...new Set(lines.map((line) => line.productId).filter(Boolean))],
    [lines],
  );
  const availability = useQuery({
    queryKey: ["mvp-outbound", "availability", documentId, skuIds],
    enabled: mutable && skuIds.length > 0,
    retry: false,
    queryFn: () => fetchAvailableQtyBySku(skuIds),
    meta: { loading: "background" },
  });
  const lowStock =
    mutable && availability.isSuccess
      ? lines.filter(
          (line) => (availability.data[line.productId] ?? 0) < line.expected,
        )
      : [];

  const say = (tone: "ok" | "error" | "info", text: string) =>
    setNotice({ tone, text, key: Date.now() });

  const scanMutation = useMutation({
    mutationFn: async (rawCode: string) => {
      const code = rawCode.trim();
      if (!detail || !code) throw new Error(t("outbound.detail.needScanCode"));
      const input = {
        documentId,
        scanSource: "MANUAL",
        ifMatch: version ?? detail.document.version,
      } as const;
      // Mã trên tem có thể là mã thùng: đưa cả thùng vào phiếu bằng một lần quét.
      const carton =
        /^HN\d+\|/i.test(code) || code.length > 100
          ? null
          : await findOutboundCarton(documentId, code);
      if (carton) {
        const result = await scanOutboundCarton({
          ...input,
          code: carton.code,
        });
        return {
          version: result.version,
          text: `${carton.code}: ${copy("nhận cả thùng", "whole carton")} ${carton.itemCount} × ${carton.skuCode}.`,
        };
      }
      const result = await scanOutboundItem({ ...input, codeValue: code });
      const sku = result.skuCode || skuOf.get(result.lineId)?.sku || "";
      return {
        version: result.version,
        text: `${result.itemUnique || code}: ${copy("nhận", "recorded")} ${result.quantity || 1} × ${sku}.`,
      };
    },
    onSuccess: async (result) => {
      setVersion(result.version || null);
      say("ok", result.text);
      await refresh();
    },
    onError: async (error, code) => {
      say(
        "error",
        `${code}: ${
          normalizeError(error).code === "PHYSICAL_CODE_NOT_FOUND"
            ? copy(
                "không có mã này trong hệ thống.",
                "this code is not in the system.",
              )
            : getApiErrorMessage(error, t("outbound.detail.scanError"))
        }`,
      );
      // Máy khác có thể vừa quét cùng phiếu: lấy số mới để lần quét sau không bị từ chối.
      await detailQuery.refetch();
    },
  });

  /** Quét trùng thì báo ngay tại chỗ, không để máy chủ trả câu lỗi chung chung. */
  const scan = (raw: string) => {
    setScanCode("");
    const code = raw.trim();
    const serial = code.split("|").at(-1)?.toUpperCase();
    if (matches.some((match) => codeOf(match).toUpperCase() === serial))
      say(
        "error",
        `${code}: ${copy("mã này đã quét vào phiếu rồi.", "this code is already on the slip.")}`,
      );
    else scanMutation.mutate(code);
  };

  const unmatchMutation = useMutation({
    mutationFn: (match: OutboundItemMatchRecord) =>
      unmatchOutboundItem({
        documentId,
        matchId: match.id,
        ifMatch: version ?? detail?.document.version ?? 0,
      }),
    onSuccess: async (result, match) => {
      setVersion(result.version || null);
      say("info", `${copy("Đã bỏ mã", "Removed code")} ${codeOf(match)}.`);
      await refresh();
    },
    onError: async (error) => {
      say("error", getApiErrorMessage(error, t("outbound.detail.unscanError")));
      await detailQuery.refetch();
    },
  });
  const removeMatch = async (match: OutboundItemMatchRecord) => {
    const accepted = await confirm({
      title: t("outbound.detail.unscanTitle"),
      content: t("outbound.detail.unscanDescription"),
      confirmText: t("outbound.detail.unscanConfirm"),
      cancelText: t("outbound.detail.unscanCancel"),
      tone: "danger",
    });
    if (accepted) unmatchMutation.mutate(match);
  };

  const postMutation = useMutation({
    mutationFn: async (shortageReason?: string) => {
      if (!detail) throw new Error(t("outbound.detail.notReady"));
      const idempotencyKey =
        postKeyRef.current ?? makeKey(`post-issue-${documentId}`);
      postKeyRef.current = idempotencyKey;
      return postOutboundIssue({
        documentId,
        ifMatch: version ?? detail.document.version,
        idempotencyKey,
        shortageReason,
      });
    },
    onSuccess: async (result) => {
      postKeyRef.current = null;
      setShortOpen(false);
      setNotice(null);
      setVersion(result.version || null);
      toast.success(
        copy("Đã xuất kho và trừ tồn.", "Issued and deducted from stock."),
      );
      if (label.canPrepareLabel)
        try {
          await label.prepareLabel();
        } catch (error) {
          label.setLabelWarning(
            getApiErrorMessage(error, t("outbound.detail.postLabelFailed")),
          );
        }
      await refresh();
    },
    onError: async (error) => {
      if (!shouldReuseIdempotencyKey(error)) postKeyRef.current = null;
      const outcome = classifyPostIssueError(error);
      const message =
        outcome?.message ??
        getApiErrorMessage(error, t("outbound.detail.postError"));
      if (shortOpen) setShortError(message);
      else say("error", message);
      toast.error(message);
      await detailQuery.refetch();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      cancelOutboundDocument(
        documentId,
        cancelReason.trim(),
        version ?? detail?.document.version ?? 0,
      ),
    onSuccess: async () => {
      toast.success(t("outbound.detail.cancelled"));
      setCancelOpen(false);
      await refresh();
      dialog.close();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, t("outbound.detail.cancelError"))),
  });
  const submitCancel = () => {
    if (cancelReason.trim().length < CANCEL_REASON_MIN)
      setCancelError(
        t("outbound.detail.cancelReasonShort", { min: CANCEL_REASON_MIN }),
      );
    else cancelMutation.mutate();
  };
  const submitShort = () => {
    if (shortReason.trim()) postMutation.mutate(shortReason.trim());
    else
      setShortError(
        copy("Nhập lý do xuất thiếu.", "Enter the reason for the short issue."),
      );
  };

  // Phiếu gửi MISA hoặc chứng từ bán hàng gốc: chỉ để dựng tab Tổng quan, lỗi thì vẫn xem được
  // phiếu bằng dữ liệu của kho.
  const voucherQuery = useQuery({
    queryKey: [
      "outward-vouchers",
      "detail",
      outward?.id,
      outward?.version,
      outward?.misa.status,
      doc?.status,
    ],
    queryFn: () => getOutwardVoucher(outward?.id ?? ""),
    enabled: Boolean(outward),
    placeholderData: (previous) => previous,
    meta: { loading: "background" },
  });
  const invoiceQuery = useQuery({
    queryKey: [
      "mvp-outbound",
      "detail",
      documentId,
      "sales-invoice",
      doc?.status,
    ],
    queryFn: () => getSalesInvoiceForWarehouse(documentId),
    enabled: Boolean(doc?.salesInvoice && !outward),
    placeholderData: (previous) => previous,
    meta: { loading: "background" },
  });
  const overviewLoading = voucherQuery.isLoading || invoiceQuery.isLoading;

  const sourceMutation = useMutation({
    mutationFn: () => getSalesInvoiceForWarehouse(documentId),
    onSuccess: (view) => setSource(invoiceFromWarehouseView(view)),
    onError: (error) =>
      toast.error(
        getApiErrorMessage(
          error,
          copy(
            "Không mở được chứng từ bán hàng",
            "Could not open the sales voucher",
          ),
        ),
      ),
  });

  const [voucher, setVoucher] = useState<OutwardVoucher | null>(null);
  const voucherMutation = useMutation({
    mutationFn: () => getOutwardVoucher(outward?.id ?? ""),
    onSuccess: setVoucher,
    onError: (error) =>
      toast.error(
        getApiErrorMessage(
          error,
          copy("Không mở được phiếu xuất", "Could not open the issue slip"),
        ),
      ),
  });
  const outwardActions = useOutwardActions(() => void refresh());
  const outwardLabels = useOutwardActionLabels();
  const allowed = useAllowedOutwardActions()(outward?.actions ?? []);
  const outwardButton = (action: "resend" | "resolve_diff") =>
    outward && doc && allowed.includes(action) ? (
      <ActionButton
        kind={action === "resend" ? "refresh" : "confirm"}
        appearance="tonal"
        disabled={working || outwardActions.busy}
        onClick={() =>
          void outwardActions.run(action, {
            id: outward.id,
            issue_no: doc.code,
            version: outward.version,
          })
        }
      >
        {outwardLabels[action]}
      </ActionButton>
    ) : undefined;

  const print = () => {
    if (!doc || printing) return;
    flushSync(() => setPrinting(true));
    if (!printRef.current) return setPrinting(false);
    printElement(printRef.current, { title: `Phieu_xuat_${doc.code}` })
      .catch(() => toast.error(t("inbound.print.error")))
      .finally(() => setPrinting(false));
  };

  const working =
    importing ||
    scanMutation.isPending ||
    unmatchMutation.isPending ||
    postMutation.isPending ||
    cancelMutation.isPending;
  const drawerTitle = doc
    ? `${
        mutable
          ? copy("Quét & hoàn tất xuất kho", "Scan & complete issue")
          : copy("Chi tiết phiếu xuất kho", "Issue slip details")
      } · ${doc.code}`
    : copy("Phiếu xuất kho", "Issue slip");
  const shownTab = activeTab ?? (mutable ? "items" : "overview");
  const misaStatus = outward?.misa.status ?? null;
  const overviewLabel = t(
    misaStatus
      ? "inbound.detail.tabOverviewMisa"
      : "inbound.detail.tabOverview",
  );
  const itemsLabel = t(
    mutable ? "inbound.detail.tabScan" : "inbound.detail.tabGoods",
  );
  const status = doc ? statusOf(doc) : null;

  const blocked = !doc
    ? ""
    : !fromSales && !doc.outboundRequestId
      ? t("outbound.detail.blockMissingRequest")
      : !label.phoneValid
        ? t("outbound.detail.blockPhone")
        : "";
  const hint = importing
    ? copy(
        "Đang ghi nhận mã từ Excel, xong mới xác nhận xuất được.",
        "Recording codes from Excel; you can confirm when it finishes.",
      )
    : blocked ||
      (done === 0
        ? copy(
            "Tồn kho chỉ bị trừ khi xác nhận xuất.",
            "Stock is deducted only when you confirm the issue.",
          )
        : missing === 0
          ? copy(
              "Đã quét đủ. Xác nhận để trừ tồn kho.",
              "Everything is scanned. Confirm to deduct stock.",
            )
          : fromSales
            ? `${copy("Xác nhận bây giờ thì phải ghi lý do. Còn thiếu", "Confirming now requires a reason. Still short")} ${missing}.`
            : `${copy("Phiếu này phải quét đủ mới xác nhận được. Còn thiếu", "This slip must be fully scanned before confirming. Still short")} ${missing}.`);
  const canConfirm =
    canPost &&
    !blocked &&
    !working &&
    done > 0 &&
    doc?.status === "SCANNING" &&
    (missing === 0 || fromSales);

  const footNote =
    shownTab === "overview" && misaStatus
      ? misaStatus in MISA_FOOT_NOTE
        ? t(MISA_FOOT_NOTE[misaStatus as keyof typeof MISA_FOOT_NOTE])
        : copy("Cập nhật lỗi, cần gửi lại.", "Update failed; resend it.")
      : mutable
        ? hint
        : null;
  const editVoucherButton =
    outward && allowed.includes("edit") ? (
      <ActionButton
        kind="edit"
        disabled={working || voucherMutation.isPending}
        onClick={() => voucherMutation.mutate()}
      >
        {t("inbound.misa.edit")}
      </ActionButton>
    ) : null;

  return (
    <>
      <Drawer
        {...dialog.dialogProps}
        onClose={(event, reason) => {
          // Đóng màn là dừng nhập giữa chừng: bắt buộc bấm "Dừng" trước.
          if (!importing) dialog.dialogProps.onClose(event, reason);
        }}
        anchor="right"
        className={`hn-inbound-scan-drawer hn-outbound-issue${expanded ? " is-expanded" : ""}`}
        slotProps={{ paper: { "aria-label": drawerTitle } }}
      >
        <button
          type="button"
          className="hn-inbound-scan-expand"
          aria-expanded={expanded}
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
              {status ? (
                <UiStatusBadge tone={status.tone} label={status.label} />
              ) : null}
              <ActionIconButton
                kind="close"
                label={t("common.close")}
                onClick={dialog.close}
                disabled={importing}
              />
            </div>
          </header>
          {detail && doc ? (
            <div className="hn-inbound-receipt-navigation">
              <UiTabs
                aria-label={drawerTitle}
                value={shownTab}
                onChange={(value) => setActiveTab(value as DetailTab)}
                items={[
                  { key: "overview", label: overviewLabel },
                  { key: "items", label: itemsLabel },
                  {
                    key: "history",
                    label: t("inbound.detail.tabHistory", {
                      count: detail.operationHistory.length,
                    }),
                  },
                ]}
              />
            </div>
          ) : null}
          <div className="hn-inbound-scan-body">
            {detailQuery.isLoading ? (
              <Box sx={{ p: 3 }} role="status">
                {t("outbound.detail.loading")}
              </Box>
            ) : null}
            {detailQuery.isError && !detail ? (
              <Box sx={{ p: 3 }}>
                <UiAlert tone="error">
                  {getApiErrorMessage(
                    detailQuery.error,
                    t("outbound.detail.loadError"),
                  )}
                </UiAlert>
              </Box>
            ) : null}
            {detail && doc ? (
              <>
                {doc.status === "CANCELLED" ? (
                  <div className="hn-inbound-cancel-notice">
                    <UiAlert tone="error">
                      <strong>
                        {copy(
                          "Phiếu xuất kho đã bị hủy",
                          "This issue slip was cancelled",
                        )}
                      </strong>
                      <div>
                        {copy(
                          "Phiếu đã hủy, tồn kho không thay đổi.",
                          "This slip is cancelled; stock is unchanged.",
                        )}
                      </div>
                    </UiAlert>
                  </div>
                ) : null}
                <section
                  role="tabpanel"
                  aria-label={overviewLabel}
                  hidden={shownTab !== "overview"}
                  className="hn-inbound-tab-panel"
                  tabIndex={0}
                >
                  {overviewLoading ? (
                    <div role="status">{t("outbound.detail.loading")}</div>
                  ) : (
                    <OutboundIssueOverview
                      detail={detail}
                      voucher={voucherQuery.data}
                      invoice={invoiceQuery.data}
                      editButton={editVoucherButton}
                      misaAction={outwardButton}
                      openingInvoice={sourceMutation.isPending}
                      onOpenInvoice={() => sourceMutation.mutate()}
                      attachments={
                        <DocumentAttachmentsPanel
                          documentType="OUTBOUND"
                          documentId={documentId}
                          disabled={!mutable}
                        />
                      }
                    />
                  )}
                </section>
                <section
                  role="tabpanel"
                  aria-label={itemsLabel}
                  hidden={shownTab !== "items"}
                  className="hn-inbound-tab-panel hn-outbound-issue__items"
                  tabIndex={0}
                >
                  {misaStatus === "ERROR" || misaStatus === "DIFF" ? (
                    <ScanNotice
                      tone={misaStatus === "ERROR" ? "error" : "warning"}
                      title={
                        misaStatus === "ERROR"
                          ? copy(
                              "MISA không nhận cập nhật",
                              "MISA rejected the update",
                            )
                          : copy(
                              "Số thực xuất khác MISA",
                              "Issued quantity differs from MISA",
                            )
                      }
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
                      {misaStatus === "ERROR"
                        ? outward?.misa.error
                        : copy(
                            "Sửa số lượng trên MISA theo số thực xuất.",
                            "Correct the quantity in MISA to the issued quantity.",
                          )}
                    </ScanNotice>
                  ) : null}
                  {mutable ? (
                    <section className="hn-scan-card">
                      <h3>{copy("Quét hàng", "Scan goods")}</h3>
                      <div className="hn-scan-row">
                        <div className="hn-scan-row__code">
                          <ScanInput
                            value={scanCode}
                            size="large"
                            autoFocus={shownTab === "items" && !importOpen}
                            disabled={!canScan || working}
                            placeholder={copy(
                              "Quét serial hoặc mã thùng",
                              "Scan a serial or carton code",
                            )}
                            onChange={setScanCode}
                            onScan={scan}
                          />
                        </div>
                        <ActionButton
                          kind="download"
                          appearance="tonal"
                          className="hn-scan-row__import"
                          disabled={!canScan || (working && !importing)}
                          onClick={() => setImportOpen(true)}
                        >
                          {t("inbound.receive.importButton")}
                        </ActionButton>
                      </div>
                      {scanImport.run && !importOpen ? (
                        <InboundScanImportBanner
                          run={scanImport.run}
                          onView={() => setImportOpen(true)}
                          onStop={scanImport.stop}
                        />
                      ) : null}
                      {notice ? (
                        <ScanNotice key={notice.key} live tone={notice.tone}>
                          {notice.text}
                        </ScanNotice>
                      ) : null}
                      {lowStock.length ? (
                        <ScanNotice
                          tone="warning"
                          title={t("outbound.detail.shortStockTitle")}
                        >
                          {t("outbound.detail.shortStockBody", {
                            skus: lowStock.map((line) => line.sku).join(", "),
                          })}
                        </ScanNotice>
                      ) : null}
                    </section>
                  ) : null}

                  <section className="hn-scan-card hn-inbound-scan-table">
                    <InboundSectionHeading
                      icon={<UnorderedListOutlined />}
                      count={t("inbound.receive.lineCount", {
                        count: lines.length,
                      })}
                    >
                      {posted
                        ? copy(
                            "Đối chiếu chứng từ ↔ thực xuất",
                            "Document ↔ issued",
                          )
                        : t("inbound.receive.matchTitle")}
                    </InboundSectionHeading>
                    {doc.shortageReason ? (
                      <ScanNotice
                        tone="warning"
                        title={`${copy("Xuất thiếu", "Issued short")} ${missing}`}
                      >
                        {doc.shortageReason}
                      </ScanNotice>
                    ) : null}
                    <InboundReconcileTable
                      lines={lines}
                      posted={posted}
                      hideType
                      doneLabel={
                        posted
                          ? copy("Thực xuất", "Issued")
                          : copy("Đã quét", "Scanned")
                      }
                      renderSku={(line) => (
                        <SkuLink id={line.productId} code={line.sku} />
                      )}
                    />
                  </section>

                  <OutboundScannedCodes
                    matches={matches}
                    skuOf={(match) => skuOf.get(match.lineId)?.sku ?? ""}
                    posted={posted}
                    disabled={working}
                    onRemove={
                      mutable && canScan
                        ? (match) => void removeMatch(match)
                        : undefined
                    }
                  />

                  {label.card}
                </section>
                <section
                  role="tabpanel"
                  aria-label={t("inbound.detail.historyTitle")}
                  hidden={shownTab !== "history"}
                  className="hn-inbound-tab-panel"
                  tabIndex={0}
                >
                  <InboundReceiptHistory
                    events={detail.operationHistory}
                    entries={historyEntries}
                    labels={{
                      CREATE: copy("Tạo phiếu xuất", "Issue slip created"),
                      POST: copy("Ghi nhận xuất kho", "Issue recorded"),
                      CANCEL: copy("Hủy phiếu xuất", "Cancel issue slip"),
                    }}
                  />
                </section>
              </>
            ) : null}
          </div>
          {doc ? (
            <footer className="hn-inbound-scan-footer">
              <span
                className={`hn-inbound-scan-footer__note${footNote === hint && done > 0 && missing > 0 ? " is-short" : ""}`}
                aria-live="polite"
              >
                {footNote}
              </span>
              {/* Phiếu có chứng từ đứng sau chỉ sửa, hủy qua chứng từ đó. */}
              {doc.status === "DRAFT" &&
              !fromSales &&
              (can(P.OUTBOUND_REQUEST_MANUAL_CREATE) ||
                can(P.OUTBOUND_IMPORT)) ? (
                <ActionButton
                  kind="edit"
                  appearance="tonal"
                  className="hn-scan-soft"
                  disabled={working}
                  onClick={() => setEditOpen(true)}
                >
                  {t("outbound.edit.action")}
                </ActionButton>
              ) : null}
              {mutable && !fromSales && can(P.OUTBOUND_CANCEL) ? (
                <ActionButton
                  kind="deactivate"
                  appearance="tonal"
                  className="hn-scan-danger"
                  disabled={working}
                  onClick={() => setCancelOpen(true)}
                >
                  {t("outbound.detail.cancelTrigger")}
                </ActionButton>
              ) : null}
              {/* Ở tab Tổng quan nút Sửa đã nằm cạnh phần Kế toán (MISA). */}
              {outward &&
              allowed.includes("edit") &&
              !(misaStatus && shownTab === "overview") ? (
                <ActionButton
                  kind="edit"
                  appearance="tonal"
                  className="hn-scan-soft"
                  disabled={working || voucherMutation.isPending}
                  onClick={() => voucherMutation.mutate()}
                >
                  {t("outbound.edit.action")}
                </ActionButton>
              ) : null}
              {outward && allowed.includes("cancel") ? (
                <ActionButton
                  kind="deactivate"
                  appearance="tonal"
                  className="hn-scan-danger"
                  disabled={working || outwardActions.busy}
                  onClick={() =>
                    void outwardActions.run("cancel", {
                      id: outward.id,
                      issue_no: doc.code,
                      version: outward.version,
                    })
                  }
                >
                  {outwardLabels.cancel}
                </ActionButton>
              ) : null}
              {doc.status !== "CANCELLED" ? (
                <ActionButton
                  kind="print"
                  appearance="tonal"
                  className="hn-scan-soft"
                  disabled={printing}
                  onClick={print}
                >
                  {copy("In phiếu xuất", "Print issue slip")}
                </ActionButton>
              ) : null}
              {mutable && canPost ? (
                <ActionButton
                  kind="confirm"
                  className="hn-scan-primary"
                  disabled={!canConfirm}
                  onClick={() => {
                    if (!missing) return postMutation.mutate(undefined);
                    setShortError("");
                    setShortOpen(true);
                  }}
                >
                  {postMutation.isPending
                    ? t("outbound.detail.posting")
                    : copy("Xác nhận xuất kho", "Confirm issue")}
                </ActionButton>
              ) : null}
            </footer>
          ) : null}
          {printing && detail ? (
            <div className="hn-inbound-print-host" aria-hidden="true">
              <div ref={printRef}>
                <OutboundIssuePrintDocument detail={detail} />
              </div>
            </div>
          ) : null}
        </div>
      </Drawer>

      {importOpen && detail ? (
        <OutboundScanExcelImport
          detail={detail}
          run={scanImport.run}
          onStart={(items) => {
            setNotice(null);
            void scanImport.start(items, version ?? detail.document.version);
          }}
          onStop={scanImport.stop}
          onReset={scanImport.clear}
          onClose={() => setImportOpen(false)}
        />
      ) : null}

      {shortOpen ? (
        <ScanDialog
          title={copy("Xác nhận xuất thiếu", "Confirm short issue")}
          busy={postMutation.isPending}
          onClose={() => setShortOpen(false)}
          actions={
            <>
              <ActionButton
                kind="cancel"
                disabled={postMutation.isPending}
                onClick={() => setShortOpen(false)}
              >
                {copy("Quét tiếp", "Keep scanning")}
              </ActionButton>
              <ActionButton
                kind="confirm"
                className="hn-scan-primary hn-scan-noicon"
                disabled={postMutation.isPending}
                onClick={submitShort}
              >
                {copy("Xác nhận xuất thiếu", "Confirm short issue")}
              </ActionButton>
            </>
          }
        >
          <p>
            {copy("Phiếu còn thiếu", "Still short:")} <b>{missing}</b>.{" "}
            {copy(
              "Tồn kho trừ theo số đã quét và MISA được cập nhật theo số này:",
              "Stock is deducted and MISA is updated by the scanned quantity:",
            )}{" "}
            <b>
              {done}/{total}
            </b>
            .
          </p>
          <UiTextField
            fullWidth
            multiline
            minRows={3}
            autoFocus
            required
            label={copy("Lý do xuất thiếu", "Shortage reason")}
            placeholder={copy(
              "Ví dụ: hàng lỗi, giao bù sau",
              "e.g. faulty goods, delivering the rest later",
            )}
            value={shortReason}
            slotProps={{ htmlInput: { maxLength: SHORTAGE_REASON_MAX } }}
            error={Boolean(shortError)}
            helperText={
              shortError || `${shortReason.length}/${SHORTAGE_REASON_MAX}`
            }
            onChange={(event) => {
              setShortReason(event.target.value);
              setShortError("");
            }}
          />
        </ScanDialog>
      ) : null}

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
              onClick={submitCancel}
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
            setCancelError(null);
          }}
          label={t("outbound.detail.cancelReason")}
          placeholder={t("outbound.detail.cancelReason")}
          slotProps={{ htmlInput: { maxLength: CANCEL_REASON_MAX } }}
          error={Boolean(cancelError)}
          helperText={
            cancelError ?? `${cancelReason.length}/${CANCEL_REASON_MAX}`
          }
        />
      </UiDialog>

      {label.dialogs}

      {outwardActions.dialogs}
      {voucher ? (
        <OutwardVoucherForm
          voucher={voucher}
          onClose={() => setVoucher(null)}
          onChanged={() => void refresh()}
        />
      ) : null}
      {source ? (
        <SalesInvoiceForm
          invoice={source}
          mode="warehouse"
          onClose={() => setSource(null)}
        />
      ) : null}

      {editOpen ? (
        <OutboundEditInfoModal
          documentId={documentId}
          canAttach={canScan || canPost}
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
