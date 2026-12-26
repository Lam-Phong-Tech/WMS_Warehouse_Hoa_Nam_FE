import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import "./outbound-dialog.css";
import {
  Box,
  Grid,
  MenuItem,
  Stack,
  UiAlert,
  UiAutocomplete,
  UiDialog,
  UiTextField,
} from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { PrinterOutlined } from "@/shared/components/icons";
import { useHasPermission } from "@/shared/components/permission";
import { WMS_ACTION_PERMISSIONS } from "@/shared/constants/wms-permissions";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { validatePhone } from "@/shared/constants/validation.constants";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { guardBackdropClose } from "@/shared/utils/dialogGuard";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import { localizeMessage } from "@/shared/i18n/localize-message";
import type { MessageKey } from "@/shared/i18n/messages";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import { InboundSectionHeading } from "@/modules/inbound/components/InboundReceiptPresentation";
import { ScanNotice } from "@/modules/inbound/components/InboundScanParts";
import {
  createPackingLabel,
  fetchPackingLabels,
  fetchPrinterConfigs,
  previewPackingLabel,
  printLabelSnapshot,
  readyPackingLabel,
  reprintLabelSnapshot,
  type OutboundDocumentRecord,
  type PackingLabelRecord,
} from "@/modules/outbound/services/alignedOutboundService";
import { OutboundDetailField } from "./OutboundDetailField";
import { PackingLabelPreviewDialog } from "./PackingLabelPreviewDialog";

/** Ghi chú lý do in lại nhãn — trần BE `reason` max:500. */
const REPRINT_NOTE_MAX = 500;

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

const makeKey = (prefix: string) =>
  `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`;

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

/**
 * Thẻ "Nhãn đóng gói" của phiếu xuất: tạo nhãn sau khi xác nhận xuất, xem trước, in và in lại.
 * In nhãn là thao tác vận hành riêng, không đụng tồn kho.
 */
export function useOutboundLabel(
  doc: OutboundDocumentRecord | undefined,
  documentId: string,
  refresh: () => Promise<unknown>,
) {
  const can = useHasPermission();
  const t = useT();
  const copy = usePromotionCopy();
  // Chuẩn bị nhãn là chuỗi API có bộ quyền riêng, không đi kèm outbound.post.
  const canPrepareLabel =
    WMS_ACTION_PERMISSIONS.PACKING_LABEL_PREVIEW.some(can) ||
    WMS_ACTION_PERMISSIONS.PACKING_LABEL_READY.some(can);
  const [customerPhone, setCustomerPhone] = useState("");
  const [printerId, setPrinterId] = useState("");
  const [reprintOpen, setReprintOpen] = useState(false);
  const [reprintReasonKey, setReprintReasonKey] = useState("");
  const [reprintReasonNote, setReprintReasonNote] = useState("");
  const [preparedLabel, setPreparedLabel] = useState<PackingLabelRecord | null>(
    null,
  );
  const [labelWarning, setLabelWarning] = useState<string | null>(null);
  const [labelPreviewOpen, setLabelPreviewOpen] = useState(false);
  const posted = doc?.status === "POSTED";
  const labelQuery = useQuery({
    queryKey: ["mvp-outbound", "packing-labels", documentId],
    queryFn: () => fetchPackingLabels(documentId),
    enabled: posted,
    meta: { loading: "background" },
  });
  const printerQuery = useQuery({
    queryKey: ["mvp-outbound", "printers"],
    queryFn: fetchPrinterConfigs,
    enabled: posted,
    meta: { loading: "background" },
  });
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
    if (!printerId && activePrinters[0]?.id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- State follows a changed external input or route.
      setPrinterId(activePrinters[0].id);
    }
  }, [activePrinters, printerId]);

  const phoneCheck = customerPhone === "" ? null : validatePhone(customerPhone);
  const phoneValid = phoneCheck?.isValid ?? true;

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

  const card =
    !doc || doc.status === "CANCELLED" ? null : (
      <section className="hn-scan-card">
        <InboundSectionHeading icon={<PrinterOutlined />}>
          {copy("Nhãn đóng gói", "Packing label")}
        </InboundSectionHeading>
        <Stack spacing={1.5}>
          {labelWarning ? (
            <ScanNotice tone="warning">
              {localizeMessage(labelWarning)}
            </ScanNotice>
          ) : null}
          {posted && packingLabel ? (
            <>
              <Grid container spacing={2}>
                <OutboundDetailField
                  label={t("outbound.detail.fieldLabelCode")}
                  value={packingLabel.labelCode}
                  size={{ xs: 6, sm: 4 }}
                />
                <OutboundDetailField
                  label={t("outbound.detail.fieldStatus")}
                  value={labelStatus(t, packingLabel.status)}
                  size={{ xs: 6, sm: 4 }}
                />
                <OutboundDetailField
                  label={t("outbound.detail.fieldSourceRequest")}
                  value={packingLabel.sourceRequestNo || EMPTY_TEXT}
                  size={{ xs: 6, sm: 4 }}
                />
                <OutboundDetailField
                  label={t("outbound.detail.fieldLabelRecipient")}
                  value={
                    packingLabel.recipientName ||
                    doc.recipientName ||
                    EMPTY_TEXT
                  }
                  size={{ xs: 6, sm: 4 }}
                />
                <OutboundDetailField
                  label={t("outbound.detail.fieldItemCount")}
                  value={packingLabel.itemCount}
                  size={{ xs: 6, sm: 4 }}
                />
                <OutboundDetailField
                  label={t("outbound.detail.fieldSkuCount")}
                  value={packingLabel.skuCount}
                  size={{ xs: 6, sm: 4 }}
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
                  <ActionButton
                    kind="view"
                    onClick={() => setLabelPreviewOpen(true)}
                  >
                    {t("outbound.detail.previewLabel")}
                  </ActionButton>
                </Stack>
              </Box>
            </>
          ) : (
            <>
              <p className="hn-scan-help">
                {posted
                  ? copy("Phiếu chưa có nhãn.", "No label yet.")
                  : copy(
                      "Nhãn được tạo sau khi xác nhận xuất kho.",
                      "The label is created after the issue is confirmed.",
                    )}
              </p>
              {canPrepareLabel ? (
                <Stack
                  direction="row"
                  spacing={1.5}
                  sx={{ flexWrap: "wrap", rowGap: 1, alignItems: "flex-end" }}
                >
                  <UiTextField
                    sx={{ width: { xs: "100%", sm: 280 }, minWidth: 0 }}
                    value={customerPhone}
                    label={t("outbound.detail.labelPhone")}
                    placeholder={t("outbound.detail.labelPhone")}
                    slotProps={{ htmlInput: { maxLength: 10 } }}
                    onChange={(event) =>
                      setCustomerPhone(
                        event.target.value.replace(/\D/g, "").slice(0, 10),
                      )
                    }
                    error={!phoneValid}
                    helperText={
                      phoneValid
                        ? undefined
                        : (phoneCheck?.errorMessage ??
                          t("outbound.detail.blockPhone"))
                    }
                  />
                  {posted ? (
                    <Box>
                      <ActionButton
                        kind="print"
                        disabled={labelPrepareMutation.isPending || !phoneValid}
                        onClick={() => labelPrepareMutation.mutate()}
                      >
                        {labelPrepareMutation.isPending
                          ? t("outbound.detail.preparing")
                          : t("outbound.detail.prepareAgain")}
                      </ActionButton>
                    </Box>
                  ) : null}
                </Stack>
              ) : null}
            </>
          )}
        </Stack>
      </section>
    );

  return {
    canPrepareLabel,
    phoneValid,
    prepareLabel,
    setLabelWarning,
    card,
    dialogs: (
      <>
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
        <PackingLabelPreviewDialog
          open={labelPreviewOpen}
          label={packingLabel ?? null}
          onClose={() => setLabelPreviewOpen(false)}
        />
      </>
    ),
  };
}
