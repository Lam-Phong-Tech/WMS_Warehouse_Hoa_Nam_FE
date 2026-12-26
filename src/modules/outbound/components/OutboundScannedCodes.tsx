import { useState } from "react";
import { UiPagination } from "@/shared/ui";
import { RowActionButton } from "@/shared/components/actions";
import { BarcodeOutlined, DownloadOutlined } from "@/shared/components/icons";
import {
  ResponsiveDataTable,
  type ResponsiveTableColumn,
} from "@/shared/components/data-display/ResponsiveDataTable";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { inboundTime } from "@/modules/inbound/components/inbound-receipt-history";
import { InboundSectionHeading } from "@/modules/inbound/components/InboundReceiptPresentation";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type { OutboundItemMatchRecord } from "@/modules/outbound/services/alignedOutboundService";
import { codeOf } from "./outbound-match";

const PAGE_SIZE = 10;

/** Mã đã quét vào phiếu xuất, mới nhất trước; cùng kiểu bảng với phiếu nhập kho. */
export function OutboundScannedCodes({
  matches,
  skuOf,
  posted,
  disabled,
  onRemove,
}: {
  matches: OutboundItemMatchRecord[];
  skuOf: (match: OutboundItemMatchRecord) => string;
  posted: boolean;
  disabled: boolean;
  /** Bỏ trống khi phiếu không còn quét được. */
  onRemove?: (match: OutboundItemMatchRecord) => void;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const offset = (current - 1) * PAGE_SIZE;
  const shown = matches.slice(offset, offset + PAGE_SIZE);
  const columns: ResponsiveTableColumn<OutboundItemMatchRecord>[] = [
    {
      key: "stt",
      header: "#",
      width: 44,
      align: "center",
      render: (match) => offset + shown.indexOf(match) + 1,
    },
    {
      key: "code",
      header: "Serial",
      width: 200,
      truncate: 0,
      render: (match) => (
        <span className="hn-scan-mono">
          <b>{codeOf(match)}</b>
        </span>
      ),
    },
    {
      key: "sku",
      header: copy("Mã hàng", "SKU"),
      width: "auto",
      truncate: 0,
      render: (match) => <strong>{skuOf(match) || EMPTY_TEXT}</strong>,
    },
    {
      key: "carton",
      header: copy("Mã thùng", "Carton code"),
      width: 150,
      truncate: 0,
      render: (match) => (
        <span className="hn-scan-mono">{match.cartonCode || "—"}</span>
      ),
    },
    {
      key: "source",
      header: copy("Nguồn", "Source"),
      width: 150,
      truncate: 0,
      render: (match) => (
        <span className="hn-inbound-scan-source">
          {match.fromExcel ? (
            <>
              <DownloadOutlined />
              {copy("Nhập từ Excel", "Excel import")}
            </>
          ) : (
            copy("Quét", "Scan")
          )}
        </span>
      ),
    },
    {
      key: "time",
      header: copy("Thời gian", "Time"),
      width: 150,
      truncate: 0,
      render: (match) => inboundTime(match.matchedAt),
    },
    ...(onRemove
      ? [
          {
            key: "actions",
            isAction: true,
            truncate: 0,
            header: t("inbound.detail.colAction"),
            width: 56,
            render: (match: OutboundItemMatchRecord) => (
              <RowActionButton
                kind="delete"
                aria-label={`${t("outbound.detail.remove")} ${codeOf(match)}`}
                disabled={disabled}
                onClick={() => onRemove(match)}
              >
                {t("inbound.detail.removeAction")}
              </RowActionButton>
            ),
          },
        ]
      : []),
  ];
  return (
    <section className="hn-scan-card hn-inbound-scan-table">
      <InboundSectionHeading icon={<BarcodeOutlined />} count={matches.length}>
        {posted
          ? copy("Mã đã xuất của phiếu", "Codes issued on this slip")
          : copy("Mã đã quét của phiếu", "Codes scanned on this slip")}
      </InboundSectionHeading>
      <div className="hn-inbound-scan-frame">
        <ResponsiveDataTable<OutboundItemMatchRecord>
          columns={columns}
          rows={shown}
          rowKey={(match) => match.id}
          emptyText={copy("Chưa quét mã nào", "No codes scanned yet")}
          mobileBreakpoint="lg"
          headerCellStyle={{ whiteSpace: "normal" }}
        />
        {matches.length ? (
          <div className="hn-scan-pager">
            <span>
              {t("inbound.receive.entriesPage", {
                shown: shown.length,
                total: matches.length,
                page: current,
                pages,
              })}
            </span>
            {pages > 1 ? (
              <UiPagination
                page={current}
                pageSize={PAGE_SIZE}
                total={matches.length}
                onPageChange={setPage}
                showTotal={false}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
