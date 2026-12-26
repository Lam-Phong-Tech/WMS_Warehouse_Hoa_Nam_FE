import {
  UiAlert,
  UiButton,
  UiDialog,
  UiSelect,
  UiTextField,
} from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import type { SelectOption } from "@/modules/reports/operations/report-format";
import "@/modules/reports/packing-label/packing-label-report.css";
import type { LabelPrint } from "./use-label-print";

/** Kết quả lệnh in gần nhất; có nút kiểm tra lại khi chưa rõ kết quả. */
export function LabelPrintNotice({ print }: { print: LabelPrint }) {
  const t = useT();
  if (!print.notice) return null;
  return (
    <div className="hn-pkg-label__notice" role="status">
      <UiAlert tone={print.notice.tone}>{print.notice.text(t)}</UiAlert>
      {print.uncertain ? (
        <UiButton
          appearance="outlined"
          disabled={print.busy || !print.online}
          onClick={print.reconcile}
        >
          {t("packingLabelReport.checkStatus")}
        </UiButton>
      ) : null}
    </div>
  );
}

/** Xác nhận in hoặc in lại một nhãn. */
export function LabelPrintDialog({
  print,
  printers,
}: {
  print: LabelPrint;
  printers: SelectOption[];
}) {
  const t = useT();
  const { context, busy, invalid, notice } = print;
  const reprint = context?.action === "REPRINT";
  const missingReason = invalid && !print.reason.trim();
  return (
    <UiDialog
      open={context !== null}
      onClose={print.cancel}
      title={t(
        reprint
          ? "packingLabelReport.reprintLabel"
          : "packingLabelReport.confirmPrint",
      )}
      actions={
        <>
          <UiButton
            appearance="outlined"
            disabled={busy}
            onClick={print.cancel}
          >
            {t("packingLabelReport.cancel")}
          </UiButton>
          <UiButton
            appearance="filled"
            loading={busy}
            disabled={busy || !print.online || print.uncertain}
            onClick={print.submit}
          >
            {t(
              reprint
                ? "packingLabelReport.confirmReprint"
                : "packingLabelReport.confirmPrint",
            )}
          </UiButton>
        </>
      }
    >
      <div className="hn-pkg-label__confirm">
        <strong>{context?.labelCode}</strong>
        <span>
          {t("packingLabelReport.outboundCaption", {
            number: context?.outboundNo ?? "",
          })}
        </span>
        <span>
          {t("packingLabelReport.attemptsRecorded", {
            count: context?.attempts ?? 0,
          })}
        </span>
      </div>
      {notice && notice.tone !== "success" ? (
        <UiAlert tone={notice.tone}>{notice.text(t)}</UiAlert>
      ) : null}
      <label className="hn-pkg-label__form-label">
        {t("packingLabelReport.printer")} *
        <UiSelect
          fullWidth
          displayEmpty
          searchable={false}
          aria-label={t("packingLabelReport.commandPrinter")}
          value={print.printerId}
          disabled={busy}
          onChange={print.setPrinterId}
          options={[
            { value: "", label: t("packingLabelReport.choosePrinter") },
            ...printers,
          ]}
        />
      </label>
      {invalid && !print.printerId ? (
        <p role="alert" className="hn-pkg-label__error-text">
          {t("packingLabelReport.choosePrinterError")}
        </p>
      ) : null}
      {reprint ? (
        <UiTextField
          fullWidth
          required
          multiline
          minRows={3}
          label={t("packingLabelReport.reprintReason")}
          value={print.reason}
          error={missingReason}
          disabled={busy}
          slotProps={{ htmlInput: { maxLength: 500 } }}
          helperText={t(
            missingReason
              ? "packingLabelReport.reasonRequired"
              : "packingLabelReport.reasonHint",
          )}
          onChange={(event) => print.setReason(event.target.value)}
        />
      ) : null}
      <UiAlert tone="info">{t("packingLabelReport.confirmHint")}</UiAlert>
    </UiDialog>
  );
}
