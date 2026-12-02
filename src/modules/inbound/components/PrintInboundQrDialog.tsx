import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { normalizeError } from "@/shared/api/api-error";
import { useT } from "@/shared/i18n/useT";
import {
  UiAlert,
  UiIcon,
  UiButton,
  UiDialog,
  UiIconButton,
  UiSelect,
} from "@/shared/ui";
import {
  inboundQrLabelsService,
  QR_LAYOUTS,
  type InboundQrLabel,
  type PrintQrJob,
  type QrLayout,
} from "../services/inboundQrLabelsService";
import { InboundQrImage } from "./InboundQrImage";

interface Props {
  labels: InboundQrLabel[];
  onClose: () => void;
  onConfirmed: () => void;
}

export function PrintInboundQrDialog({ labels, onClose, onConfirmed }: Props) {
  const t = useT();
  const [layout, setLayout] = useState<QrLayout>("standard");
  const [printerId, setPrinterId] = useState("");
  const [page, setPage] = useState(1);
  const [job, setJob] = useState<PrintQrJob>();
  const printers = useQuery({
    queryKey: ["inbound-qr-labels", "printers"],
    queryFn: ({ signal }) => inboundQrLabelsService.printers(signal),
  });
  const send = useMutation({
    mutationFn: inboundQrLabelsService.print,
    retry: false,
  });
  const confirm = useMutation({
    mutationFn: inboundQrLabelsService.confirm,
    onSuccess() {
      toast.success(t("inboundQr.statusSaved"));
      onConfirmed();
    },
  });
  const error = send.isError ? normalizeError(send.error) : undefined;
  const unexpected = Boolean(
    error &&
    (!error.status ||
      (error.status >= 500 && error.code !== "QR_PRINTER_REJECTED")),
  );
  const unknown = error?.code === "QR_PRINT_OUTCOME_UNKNOWN";
  const sending = error?.code === "QR_PRINT_SENDING";
  const accepted = send.isSuccess;
  const locked = send.isPending || accepted || unknown || unexpected || sending;
  const busy = send.isPending || confirm.isPending;
  const { columns, rows } = QR_LAYOUTS[layout];
  const perPage = columns * rows;
  const pages = Math.ceil(labels.length / perPage);
  const visibleLabels = labels.slice((page - 1) * perPage, page * perPage);
  const selected = printers.data?.find((printer) => printer.id === printerId);

  function print() {
    if (busy || (!selected?.supports_inbound_qr_a4 && !job)) return;
    const pending =
      job && (unexpected || sending)
        ? job
        : {
            job_id: crypto.randomUUID(),
            printer_id: printerId,
            layout,
            label_ids: labels.map((label) => label.id),
          };
    setJob(pending);
    send.mutate(pending);
  }

  function close() {
    if (!busy) onClose();
  }

  return (
    <UiDialog
      open
      maxWidth="md"
      onClose={close}
      title={t("inboundQr.previewPrint")}
      actions={
        <UiButton appearance="outlined" disabled={busy} onClick={close}>
          {t("inboundQr.close")}
        </UiButton>
      }
    >
      <div className="hn-inbound-qr-print">
        <div className="hn-inbound-qr-print-controls">
          <UiSelect
            fullWidth
            label={t("inboundQr.layout")}
            value={layout}
            disabled={locked}
            options={(Object.keys(QR_LAYOUTS) as QrLayout[]).map((value) => {
              const size = QR_LAYOUTS[value];
              return {
                value,
                label: t("inboundQr.layoutChoice", {
                  ...size,
                  count: size.columns * size.rows,
                }),
              };
            })}
            onChange={(value) => {
              setLayout(value as QrLayout);
              setPage(1);
              send.reset();
            }}
          />
          <p>{t("inboundQr.summary", { count: labels.length, pages })}</p>
        </div>
        <div className="hn-inbound-qr-print-stage">
          <div className="hn-inbound-qr-paper">
            <div
              className="hn-inbound-qr-sheet"
              style={{
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
              }}
            >
              {visibleLabels.map((label) => (
                <div
                  className="hn-inbound-qr-sticker"
                  key={label.id}
                  title={label.item_code}
                >
                  <InboundQrImage payload={label.payload} />
                  <strong>{label.item_code}</strong>
                  <span>{label.sku_code}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="hn-inbound-qr-pages">
            <UiIconButton
              disabled={page === 1}
              aria-label={t("inboundQr.previous")}
              onClick={() => setPage(page - 1)}
            >
              <UiIcon name="angle-left" />
            </UiIconButton>
            <span aria-live="polite">
              {t("inboundQr.page", { page, pages })}
            </span>
            <UiIconButton
              disabled={page === pages}
              aria-label={t("inboundQr.next")}
              onClick={() => setPage(page + 1)}
            >
              <UiIcon name="angle-right" />
            </UiIconButton>
          </div>
        </div>
        <div className="hn-inbound-qr-printer">
          <UiSelect
            fullWidth
            displayEmpty
            searchable={false}
            label={t("inboundQr.printer")}
            value={selected?.id ?? ""}
            disabled={locked || printers.isPending}
            options={[
              {
                value: "",
                label: t("inboundQr.choosePrinter"),
                disabled: true,
              },
              ...(printers.data ?? []).map((printer) => ({
                value: printer.id,
                label: `${printer.printer_code} · ${printer.printer_name}${printer.supports_inbound_qr_a4 ? "" : ` · ${t("inboundQr.unsupported")}`}`,
                disabled: !printer.supports_inbound_qr_a4,
              })),
            ]}
            onChange={(id) => {
              setPrinterId(id);
              send.reset();
            }}
          />
          {job && (accepted || unknown) ? (
            <UiButton
              loading={confirm.isPending}
              onClick={() => confirm.mutate(job.job_id)}
            >
              {t("inboundQr.confirm")}
            </UiButton>
          ) : (
            <UiButton
              startIcon={<UiIcon name="print" />}
              loading={send.isPending}
              disabled={
                !selected?.supports_inbound_qr_a4 && !unexpected && !sending
              }
              onClick={print}
            >
              {unexpected || sending
                ? t("inboundQr.retry")
                : t("inboundQr.print", { count: labels.length })}
            </UiButton>
          )}
        </div>
        {printers.isError && (
          <UiAlert tone="error">
            {normalizeError(printers.error).message}
          </UiAlert>
        )}
        {printers.isSuccess &&
          !printers.data.some((printer) => printer.supports_inbound_qr_a4) && (
            <UiAlert tone="info">{t("inboundQr.noPrinter")}</UiAlert>
          )}
        {accepted && (
          <UiAlert tone="success">{t("inboundQr.accepted")}</UiAlert>
        )}
        {unknown && <UiAlert tone="warning">{t("inboundQr.unknown")}</UiAlert>}
        {error && !unknown && (
          <UiAlert tone={unexpected || sending ? "warning" : "error"}>
            {unexpected ? t("inboundQr.unknown") : error.message}
          </UiAlert>
        )}
        {confirm.isError && (
          <UiAlert tone="error">
            {normalizeError(confirm.error).message}
          </UiAlert>
        )}
      </div>
    </UiDialog>
  );
}
