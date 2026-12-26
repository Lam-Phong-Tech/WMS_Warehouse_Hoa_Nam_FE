import { lazy, Suspense, useMemo, useState } from "react";
import { UiAlert, UiDrawer } from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import {
  usePackingLabelSnapshot,
  type PackingLabelEvent,
  type PackingLabelReport,
} from "@/modules/reports/packing-label/packing-label-api";
import { PackingLabelSnapshotScreen } from "@/modules/reports/packing-label/PackingLabelSnapshotScreen";
import "@/modules/reports/packing-label/packing-label-report.css";
import { LabelPrintNotice } from "./LabelPrintDialog";
import type { LabelPrint } from "./use-label-print";

const AlignedOutboundDetailModal = lazy(() =>
  import("@/modules/outbound/components/AlignedOutboundDetailModal").then(
    (module) => ({ default: module.AlignedOutboundDetailModal }),
  ),
);

export type OpenedLabel = { labelId: string; event: PackingLabelEvent | null };

/** Chi tiết nhãn: bản lưu, xem trước, các lượt in và phiếu xuất nguồn. */
export function LabelDetailDrawer({
  opened,
  report,
  print,
  onClose,
  onChanged,
}: {
  opened: OpenedLabel | null;
  report: PackingLabelReport;
  print: LabelPrint;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useT();
  const labelId = opened?.labelId ?? null;
  // Xem trước chỉ thuộc về nhãn đang mở; mở nhãn khác thì về phần chi tiết.
  const [previewOf, setPreviewOf] = useState<string | null>(null);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const preview = labelId !== null && previewOf === labelId;
  const { labels, printerOptions, events } = report;
  const snapshot = usePackingLabelSnapshot(
    labelId,
    useMemo(
      () => ({
        labels,
        printerNames: new Map(
          printerOptions.map((row) => [row.value, row.label]),
        ),
        actorNames: new Map(
          events
            .filter((row) => row.actorId)
            .map((row) => [row.actorId, row.actorName]),
        ),
      }),
      [labels, printerOptions, events],
    ),
  );
  const { detail } = snapshot;
  const close = () => {
    setPreviewOf(null);
    onClose();
  };
  return (
    <>
      <UiDrawer
        slotProps={{ paper: { role: "dialog", "aria-modal": true } }}
        open={labelId !== null}
        width={820}
        onClose={close}
        title={
          <span className="hn-pkg-label__drawer-title">
            <span>
              {t(
                preview
                  ? "packingLabelReport.previewLabel"
                  : "packingLabelReport.detailTitle",
              )}
            </span>
            <button
              type="button"
              aria-label={t("packingLabelReport.closeDetail")}
              onClick={close}
            >
              ×
            </button>
          </span>
        }
      >
        <LabelPrintNotice print={print} />
        <PackingLabelSnapshotScreen
          detail={detail}
          loading={snapshot.loading}
          error={snapshot.error}
          preview={preview}
          selectedEvent={opened?.event ?? null}
          onBack={close}
          onPreview={() => setPreviewOf(preview ? null : labelId)}
          onRetry={snapshot.refetch}
          onPrint={() => {
            if (detail)
              print.prepare({
                labelId: detail.labelId,
                labelCode: detail.labelCode,
                outboundNo: detail.outboundNo,
                printerId: detail.attempts[0]?.printerId,
              });
          }}
          onOpenSource={() => {
            if (!detail?.outboundDocumentId) return;
            setSourceId(detail.outboundDocumentId);
            close();
          }}
          canPrint={print.canPrint}
          canReprint={print.canReprint}
          busy={print.busy || !print.online}
          locked={print.uncertain}
        />
      </UiDrawer>
      {sourceId ? (
        <Suspense
          fallback={
            <UiAlert tone="info">
              {t("packingLabelReport.loadingOutbound")}
            </UiAlert>
          }
        >
          <AlignedOutboundDetailModal
            documentId={sourceId}
            onClose={() => setSourceId(null)}
            onChanged={onChanged}
          />
        </Suspense>
      ) : null}
    </>
  );
}
