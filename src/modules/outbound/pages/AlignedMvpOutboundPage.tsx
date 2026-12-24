/**
 * OUT-01 · Phiếu xuất kho: danh sách việc quét của kho, cùng kiểu bảng với phiếu nhập kho.
 * Màn này không có giá. Phiếu sinh từ chứng từ bán hàng hoặc từ toa nhập Excel.
 */
/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Dayjs } from "dayjs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  UiIcon,
  UiPagination,
  UiSelect,
  UiStatusBadge,
  UiTabs,
  UiTextField,
} from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { ColumnMenuTh } from "@/shared/components/data-display/ColumnMenuTh";
import {
  pinnedCellProps,
  usePinnedColumns,
  usePinnedOffsets,
} from "@/shared/components/data-display/usePinnedColumns";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { useClientSort } from "@/shared/components/data-display/useClientSort";
import { MVP_PAGE_SIZE_OPTIONS } from "@/shared/components/mvp/mvp-pagination";
import { useHasPermission } from "@/shared/components/permission";
import { WMS_ACTION_PERMISSIONS } from "@/shared/constants/wms-permissions";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { invalidateStockDerived } from "@/shared/cache/invalidation";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useOverlayBackDismiss } from "@/shared/hooks/useOverlayBackDismiss";
import { useT } from "@/shared/i18n/useT";
import { formatDate } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import { ReportDateRangePicker } from "@/modules/reports/components/ReportDateRangePicker";
import { AlignedOutboundDetailModal } from "@/modules/outbound/components/AlignedOutboundDetailModal";
import { OutboundIntakeModal } from "@/modules/outbound/components/OutboundIntakeModal";
import {
  useIssueStatus,
  useIssueStatusLabels,
} from "@/modules/outbound/components/outbound-status";
import {
  fetchOutboundDocuments,
  type OutboundDocumentRecord,
  type OutboundStatus,
} from "@/modules/outbound/services/alignedOutboundService";
import "@/modules/inbound/pages/inbound-list.css";
import "./outbound-list.css";

const SEARCH_DEBOUNCE_MS = 250;
const DETAIL_SCREENS = new Set(["OUT-03", "OUT-02", "LBL-01", "RFID-01"]);
const TABS: Array<OutboundStatus | "ALL"> = [
  "ALL",
  "DRAFT",
  "SCANNING",
  "POSTED",
  "CANCELLED",
];
const COLUMN_KEYS = [
  "date",
  "code",
  "source",
  "recipient",
  "warehouse",
  "quantity",
  "progress",
  "status",
] as const;
type ColumnKey = (typeof COLUMN_KEYS)[number];

const SORT_ACCESSORS = {
  date: (row: OutboundDocumentRecord) => row.date,
  code: (row: OutboundDocumentRecord) => row.code,
  recipient: (row: OutboundDocumentRecord) => row.recipientName,
  quantity: (row: OutboundDocumentRecord) => row.expected,
  progress: (row: OutboundDocumentRecord) =>
    row.expected > 0 ? row.scanned / row.expected : 0,
};

export default function AlignedMvpOutboundPage() {
  const t = useT();
  const copy = usePromotionCopy();
  const statusLabels = useIssueStatusLabels();
  const statusOf = useIssueStatus();
  const can = useHasPermission();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<OutboundStatus | "ALL">("ALL");
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const [dateOrder, setDateOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(MVP_PAGE_SIZE_OPTIONS[0]);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const canImport =
    WMS_ACTION_PERMISSIONS.OUTBOUND_REQUEST_IMPORT.some(can) ||
    WMS_ACTION_PERMISSIONS.OUTBOUND_REQUEST_MANUAL_CREATE.some(can);
  const canScan = can("outbound.scan");
  const canAttach = canScan || can("outbound.post");
  const fromDate = range?.[0]?.format("YYYY-MM-DD");
  const toDate = range?.[1]?.format("YYYY-MM-DD");

  const listQuery = useQuery({
    queryKey: [
      "mvp-outbound",
      "list",
      search,
      status,
      fromDate,
      toDate,
      dateOrder,
      page,
      perPage,
    ],
    queryFn: () =>
      fetchOutboundDocuments({
        search: search || undefined,
        status: status === "ALL" ? undefined : status,
        fromDate,
        toDate,
        sortOrder: dateOrder,
        page,
        per_page: perPage,
      }),
    placeholderData: (previous) => previous,
  });
  const rows = listQuery.data?.data ?? [];
  const total = Number(listQuery.data?.meta.total ?? 0);
  const counts = listQuery.data?.statusCounts;
  const allCount = Object.values(counts ?? {}).reduce(
    (sum, value) => sum + value,
    0,
  );
  const { sortedRows, sortState, setSort } = useClientSort(
    rows,
    SORT_ACCESSORS,
  );
  // Ngày sắp ở máy chủ trên cả danh sách, các cột khác sắp trong trang đang xem.
  const sortBy: typeof setSort = (key, direction) => {
    setSort(key, direction);
    const next = key === "date" && direction === "asc" ? "asc" : "desc";
    if (next === dateOrder) return;
    setDateOrder(next);
    setPage(1);
  };
  const pins = usePinnedColumns("hn.outbound.list.pinnedColumns", COLUMN_KEYS, [
    "date",
    "code",
  ]);
  const tableRef = useRef<HTMLTableElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  usePinnedOffsets(tableRef, pins.pinned);
  const hasFilters = Boolean(searchInput || fromDate || toDate);
  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setRange(null);
    setPage(1);
  };

  useEffect(() => {
    const next = searchInput.trim();
    if (next === search) return;
    const timer = window.setTimeout(() => {
      setSearch(next);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, search]);
  useEffect(() => {
    const screen = searchParams.get("screen");
    if (!screen || screen === "OUT-01") return;
    if (screen === "OUT-REQ-01") setIntakeOpen(true);
    else if (DETAIL_SCREENS.has(screen)) {
      const id = searchParams.get("id");
      if (id) setDetailId(id);
    } else return;
    const next = new URLSearchParams(searchParams);
    next.set("screen", "OUT-01");
    next.delete("id");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  useOverlayBackDismiss(
    intakeOpen || detailId !== null,
    () => {
      setIntakeOpen(false);
      setDetailId(null);
    },
    "OUT-01-overlay",
  );
  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["mvp-outbound"] });
    void invalidateStockDerived(queryClient);
  };

  const progress = (row: OutboundDocumentRecord) => {
    const percent =
      row.expected > 0
        ? Math.min(100, Math.round((row.scanned * 100) / row.expected))
        : 0;
    return (
      <div className="hn-outbound-progress">
        <span
          className={`hn-outbound-progress__track${percent >= 100 ? " is-full" : ""}`}
          role="progressbar"
          aria-label={`${copy("Đã quét", "Scanned")} ${row.code}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${row.scanned}/${row.expected}`}
        >
          <i style={{ width: `${percent}%` }} />
        </span>
        {row.scanned}/{row.expected}
      </div>
    );
  };
  const actionText = (row: OutboundDocumentRecord) =>
    canScan && row.status === "DRAFT"
      ? copy("Quét hàng", "Scan goods")
      : canScan && row.status === "SCANNING"
        ? copy("Quét tiếp", "Keep scanning")
        : copy("Xem", "View");

  const columns: Record<
    ColumnKey,
    {
      label: string;
      thClass?: string;
      tdClass?: string;
      cell: (row: OutboundDocumentRecord) => ReactNode;
    }
  > = {
    date: {
      label: copy("Ngày", "Date"),
      thClass: "hn-outbound-col-date",
      cell: (row) => formatDate(row.date),
    },
    code: {
      label: copy("Số phiếu xuất", "Issue slip no."),
      thClass: "hn-inbound-col-purchase-type",
      cell: (row) => <b>{row.code}</b>,
    },
    source: {
      label: copy("Nguồn", "Source"),
      thClass: "hn-inbound-col-supplier",
      cell: (row) =>
        row.salesInvoice
          ? `${copy("Chứng từ bán hàng", "Sales voucher")} ${row.salesInvoice.invoiceNo}`
          : copy("Toa, không gửi MISA", "Request, not sent to MISA"),
    },
    recipient: {
      label: copy("Người nhận", "Recipient"),
      thClass: "hn-inbound-col-supplier",
      cell: (row) => row.recipientName || EMPTY_TEXT,
    },
    warehouse: {
      label: copy("Kho", "Warehouse"),
      thClass: "hn-inbound-col-supplier",
      cell: (row) => row.warehouseLabel || EMPTY_TEXT,
    },
    quantity: {
      label: copy("Số lượng", "Quantity"),
      thClass: "hn-outbound-col-quantity",
      tdClass: "hn-inbound-amount-cell",
      cell: (row) => formatQuantity(row.expected),
    },
    progress: {
      label: copy("Đã quét", "Scanned"),
      thClass: "hn-outbound-col-progress",
      cell: progress,
    },
    status: {
      label: copy("Trạng thái", "Status"),
      thClass: "hn-inbound-col-purchase-type",
      cell: (row) => {
        const { tone, label } = statusOf(row);
        return <UiStatusBadge size="small" tone={tone} label={label} />;
      },
    },
  };
  const order = pins.order as ColumnKey[];
  const cellProps = (key: ColumnKey) => {
    const pin = pinnedCellProps(
      key,
      pins.isPinned(key),
      pins.lastPinned === key,
    );
    return {
      "data-col": pin["data-col"],
      style: pin.style,
      className:
        [columns[key].tdClass, pin.className].filter(Boolean).join(" ") ||
        undefined,
    };
  };
  const first = rows.length ? (page - 1) * perPage + 1 : 0;
  const last = first ? first + rows.length - 1 : 0;

  return (
    <div
      ref={pageRef}
      className="outbound-page hn-mvp-source-screen hn-inbound-list hn-outbound-issues"
      data-screen="OUT-01"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{copy("Phiếu xuất kho", "Issue slips")}</h1>
          <p>
            {copy(
              "Quét hàng theo phiếu rồi xác nhận xuất. Màn này không hiện giá.",
              "Scan goods against the slip, then confirm the issue. No prices are shown here.",
            )}
          </p>
        </div>
        <div className="hn-inbound-header-actions">
          {canImport ? (
            <ActionButton
              kind="create"
              className="hn-inbound-create"
              onClick={() => setIntakeOpen(true)}
            >
              {t("outbound.list.intake")}
            </ActionButton>
          ) : null}
        </div>
      </header>
      <section
        className="hn-inbound-search-panel"
        aria-label={copy("Lọc phiếu xuất", "Filter issue slips")}
      >
        <form
          className="hn-inbound-filters"
          onSubmit={(event) => event.preventDefault()}
        >
          <div className="hn-inbound-filter hn-inbound-search">
            <div className="hn-inbound-search-field">
              <UiIcon name="search" />
              <UiTextField
                value={searchInput}
                placeholder={copy(
                  "Tìm số phiếu, số chứng từ bán hàng, người nhận",
                  "Search slip no., sales voucher no. or recipient",
                )}
                fullWidth
                slotProps={{
                  htmlInput: { "aria-label": t("outbound.list.searchAria") },
                }}
                onChange={(event) => setSearchInput(event.target.value)}
              />
              {searchInput ? (
                <button
                  type="button"
                  className="hn-inbound-search-clear"
                  aria-label={copy("Xóa từ khóa", "Clear search")}
                  onClick={() => setSearchInput("")}
                >
                  <UiIcon name="cross-small" size="sm" />
                </button>
              ) : null}
            </div>
          </div>
          <div className="hn-inbound-filter hn-outbound-dates">
            <ReportDateRangePicker
              value={range}
              aria-label={t("outbound.list.dateFilterAria")}
              showFieldPrefixes={false}
              onChange={(value) => {
                setRange(value);
                setPage(1);
              }}
            />
          </div>
          {hasFilters ? (
            <button
              type="button"
              className="hn-inbound-clear-filters"
              onClick={resetFilters}
            >
              {t("outbound.list.clearFilters")}
            </button>
          ) : null}
        </form>
      </section>
      <section
        className="hn-inbound-list-card"
        aria-label={copy("Danh sách phiếu xuất kho", "Issue slip list")}
      >
        <div className="hn-outbound-tabs">
          <UiTabs
            aria-label={copy("Trạng thái phiếu xuất", "Issue slip status")}
            value={status}
            onChange={(value) => {
              setStatus(value as OutboundStatus | "ALL");
              setPage(1);
            }}
            items={TABS.map((key) => ({
              key,
              label: `${key === "ALL" ? copy("Tất cả", "All") : statusLabels[key]}${
                counts
                  ? ` (${formatQuantity(key === "ALL" ? allCount : (counts[key] ?? 0))})`
                  : ""
              }`,
            }))}
          />
        </div>
        {listQuery.isError ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={listQuery.error}
              title={t("outbound.list.loadError")}
              hideDetails
              onRetry={() => listQuery.refetch()}
            />
          </div>
        ) : null}
        <div
          className="hn-inbound-table-region"
          aria-busy={listQuery.isFetching}
        >
          {listQuery.isLoading ? (
            <div
              className="hn-inbound-loading"
              role="status"
              {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
            >
              {t("shared.states.loadingData")}
            </div>
          ) : null}
          <table className="hn-inbound-table" ref={tableRef}>
            <thead>
              <tr>
                {order.map((key) => (
                  <ColumnMenuTh
                    key={key}
                    colKey={key}
                    label={columns[key].label}
                    className={columns[key].thClass}
                    sortable={key in SORT_ACCESSORS}
                    sortState={sortState}
                    onSort={sortBy}
                    pinned={pins.isPinned(key)}
                    pinEdge={pins.lastPinned === key}
                    onPin={pins.pin}
                    onUnpin={pins.unpin}
                  />
                ))}
                <th className="hn-inbound-col-actions hn-col-pinned-right">
                  {t("shared.table.actionsColumn")}
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row) => (
                <tr
                  key={row.id}
                  {...rowActivationProps(() => setDetailId(row.id))}
                >
                  {order.map((key) => (
                    <td key={key} {...cellProps(key)}>
                      {columns[key].cell(row)}
                    </td>
                  ))}
                  <td className="hn-inbound-actions-cell hn-col-pinned-right">
                    <div className="hn-inbound-row-view">
                      <button type="button" onClick={() => setDetailId(row.id)}>
                        {actionText(row)}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && !listQuery.isLoading && !listQuery.isError ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name="document" size="lg" />
              <strong>
                {hasFilters || status !== "ALL"
                  ? copy(
                      "Không có phiếu xuất phù hợp",
                      "No issue slips match the filters",
                    )
                  : t("outbound.list.empty")}
              </strong>
              {hasFilters ? (
                <ActionButton kind="reset" onClick={resetFilters}>
                  {t("outbound.list.clearFilters")}
                </ActionButton>
              ) : null}
            </div>
          ) : null}
        </div>
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {copy(
                `Hiển thị ${first}–${last} trong ${total}`,
                `Showing ${first}–${last} of ${total}`,
              )}
            </span>
            <UiSelect
              kind="page-size"
              value={perPage}
              aria-label={t("outbound.list.pageSizeAria")}
              menuClassName="hn-inbound-menu"
              options={MVP_PAGE_SIZE_OPTIONS.map((size) => ({
                value: size,
                label: t("shared.table.perPage", { size }),
              }))}
              onChange={(value) => {
                setPerPage(Number(value));
                setPage(1);
              }}
            />
          </div>
          <div className="hn-inbound-pagination-controls">
            <UiPagination
              page={page}
              pageSize={perPage}
              total={total}
              showTotal={false}
              onPageChange={setPage}
            />
          </div>
        </footer>
      </section>
      {intakeOpen ? (
        <OutboundIntakeModal
          open
          canImport={canImport}
          canAttach={canAttach}
          onClose={() => setIntakeOpen(false)}
          onConsumed={(documentIds) => {
            setIntakeOpen(false);
            refreshAll();
            if (documentIds[0]) setDetailId(documentIds[0]);
          }}
        />
      ) : null}
      {detailId ? (
        <AlignedOutboundDetailModal
          key={detailId}
          documentId={detailId}
          onClose={() => setDetailId(null)}
          onChanged={refreshAll}
        />
      ) : null}
    </div>
  );
}
