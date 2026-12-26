/**
 * OUT-01 · Phiếu xuất kho: danh sách việc quét của kho, cùng kiểu bảng với phiếu nhập kho.
 * Màn này không có giá. Phiếu lập ngay ở đây rồi gửi MISA, hoặc sinh từ chứng từ bán hàng.
 */
/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Dayjs } from "dayjs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  UiIcon,
  UiPagination,
  UiSelect,
  UiTextField,
  UiVuexyDateField,
} from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { FilterOutlined } from "@/shared/components/icons";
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
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { invalidateStockDerived } from "@/shared/cache/invalidation";
import { useActiveWarehouses } from "@/shared/data/reference-queries";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useOverlayBackDismiss } from "@/shared/hooks/useOverlayBackDismiss";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { useT } from "@/shared/i18n/useT";
import { businessToday } from "@/shared/utils/date-time";
import { formatDate } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import { AlignedOutboundDetailModal } from "@/modules/outbound/components/AlignedOutboundDetailModal";
import { OutwardDraftTable } from "@/modules/outbound/components/OutwardDraftTable";
import { OutwardVoucherForm } from "@/modules/outbound/components/OutwardVoucherForm";
import { useCanIssue } from "@/modules/outbound/components/useOutwardActions";
import {
  getOutwardVoucher,
  listOutwardDrafts,
  type OutwardVoucher,
} from "@/modules/outbound/services/outward-voucher.service";
import {
  useSalesBadge,
  useSalesLabels,
} from "@/modules/sales/components/sales-invoice-status";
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
import "@/modules/master-data/pages/customer-list.css";
import "./outbound-list.css";

const SEARCH_DEBOUNCE_MS = 250;
const DETAIL_SCREENS = new Set(["OUT-03", "OUT-02", "LBL-01", "RFID-01"]);
const STATUSES: OutboundStatus[] = ["DRAFT", "SCANNING", "POSTED", "CANCELLED"];
const MISA_STATUSES = ["SENT", "CREATED", "DIFF", "ERROR"] as const;
const COLUMN_KEYS = [
  "index",
  "date",
  "code",
  "source",
  "misa",
  "recipient",
  "warehouse",
  "quantity",
  "progress",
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
  const [status, setStatus] = useState<OutboundStatus | "">("");
  const [warehouseId, setWarehouseId] = useState("");
  const [misaStatus, setMisaStatus] = useState("");
  const [createdFrom, setCreatedFrom] = useState<Dayjs | null>(null);
  const [createdTo, setCreatedTo] = useState<Dayjs | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dateOrder, setDateOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(MVP_PAGE_SIZE_OPTIONS[0]);
  /** Phiếu đang soạn; `voucher: null` là lập mới. */
  const [composing, setComposing] = useState<{
    voucher: OutwardVoucher | null;
  } | null>(null);
  const [draftsShown, setDraftsShown] = useState(false);
  const [draftPage, setDraftPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const canIssue = useCanIssue();
  const misaBadge = useSalesBadge();
  const { misa: misaLabels } = useSalesLabels();
  const warehouses = useActiveWarehouses();
  const canScan = can("outbound.scan");
  const fromDate = createdFrom?.format("YYYY-MM-DD");
  const toDate = createdTo?.format("YYYY-MM-DD");

  const listQuery = useQuery({
    queryKey: [
      "mvp-outbound",
      "list",
      search,
      status,
      warehouseId,
      misaStatus,
      fromDate,
      toDate,
      dateOrder,
      page,
      perPage,
    ],
    queryFn: () =>
      fetchOutboundDocuments({
        search: search || undefined,
        status: status || undefined,
        warehouseId: warehouseId || undefined,
        misaStatus: misaStatus || undefined,
        fromDate,
        toDate,
        sortOrder: dateOrder,
        page,
        per_page: perPage,
      }),
    placeholderData: (previous) => previous,
  });
  const draftsQuery = useQuery({
    queryKey: ["outward-vouchers", "drafts", search, draftPage, perPage],
    queryFn: () =>
      listOutwardDrafts({
        keyword: search || undefined,
        page: draftPage,
        per_page: perPage,
      }),
    enabled: canIssue,
    placeholderData: (previous) => previous,
  });
  const showDrafts = canIssue && draftsShown;
  const drafts = draftsQuery.data?.data ?? [];
  const draftTotal = Number(draftsQuery.data?.meta.total ?? 0);
  const rows = listQuery.data?.data ?? [];
  const total = Number(listQuery.data?.meta.total ?? 0);
  const counts = listQuery.data?.statusCounts;
  const { sortedRows, sortState, setSort } = useClientSort(
    rows,
    SORT_ACCESSORS,
  );
  // Ngày sắp ở máy chủ trên cả danh sách, các cột khác sắp trong trang đang xem.
  const orderByDate = (next: "asc" | "desc") => {
    if (next === dateOrder) return;
    setDateOrder(next);
    setPage(1);
  };
  const sortBy: typeof setSort = (key, direction) => {
    setSort(key, direction);
    orderByDate(key === "date" && direction === "asc" ? "asc" : "desc");
  };
  const pins = usePinnedColumns("hn.outbound.list.pinnedColumns", COLUMN_KEYS, [
    "index",
    "date",
    "code",
  ]);
  const tableRef = useRef<HTMLTableElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  usePinnedOffsets(tableRef, pins.pinned);
  const hasFilters = Boolean(
    searchInput ||
    (!showDrafts &&
      (status || warehouseId || misaStatus || fromDate || toDate)),
  );
  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setStatus("");
    setWarehouseId("");
    setMisaStatus("");
    setCreatedFrom(null);
    setCreatedTo(null);
    setPage(1);
    setDraftPage(1);
  };

  useEffect(() => {
    const next = searchInput.trim();
    if (next === search) return;
    const timer = window.setTimeout(() => {
      setSearch(next);
      setPage(1);
      setDraftPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, search]);
  useEffect(() => {
    const screen = searchParams.get("screen");
    if (!screen || screen === "OUT-01") return;
    if (screen === "OUT-REQ-01") setComposing({ voucher: null });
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
    composing !== null || detailId !== null,
    () => {
      setComposing(null);
      setDetailId(null);
    },
    "OUT-01-overlay",
  );
  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["mvp-outbound"] });
    void queryClient.invalidateQueries({ queryKey: ["outward-vouchers"] });
    void invalidateStockDerived(queryClient);
  };

  const [openingDraft, setOpeningDraft] = useState(false);
  const openDraft = async (id: string) => {
    if (openingDraft) return;
    setOpeningDraft(true);
    try {
      setComposing({ voucher: await getOutwardVoucher(id) });
    } catch (error) {
      toast.error(getMutationErrorMessage(error));
      refreshAll();
    } finally {
      setOpeningDraft(false);
    }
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
      cell: (row: OutboundDocumentRecord, index: number) => ReactNode;
    }
  > = {
    index: {
      label: "#",
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (_row, index) => (page - 1) * perPage + index + 1,
    },
    date: {
      label: copy("Ngày", "Date"),
      thClass: "hn-outbound-col-date",
      cell: (row) => formatDate(row.date),
    },
    code: {
      label: copy("Số phiếu xuất", "Issue slip no."),
      thClass: "hn-outbound-col-code",
      tdClass: "hn-inbound-code",
      cell: (row) => {
        const { tone, label } = statusOf(row);
        return (
          <>
            <button
              type="button"
              title={row.code}
              onClick={() => setDetailId(row.id)}
            >
              {row.code}
            </button>
            <div className="hn-inbound-code-status">
              <span
                className={`hn-inbound-status hn-inbound-status--${
                  tone === "warning" ? "short" : row.status.toLowerCase()
                }`}
              >
                <i />
                {label}
              </span>
            </div>
          </>
        );
      },
    },
    source: {
      label: copy("Nguồn", "Source"),
      thClass: "hn-inbound-col-supplier",
      cell: (row) =>
        row.salesInvoice
          ? `${copy("Chứng từ bán hàng", "Sales voucher")} ${row.salesInvoice.invoiceNo}`
          : row.outwardVoucher
            ? row.outwardVoucher.type === "SALE"
              ? copy("Phiếu xuất bán hàng", "Sales issue slip")
              : copy("Phiếu xuất khác", "Other issue slip")
            : copy("Yêu cầu xuất", "Issue request"),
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
    misa: {
      label: "MISA",
      thClass: "hn-inbound-col-purchase-type",
      cell: (row) => {
        if (row.outwardVoucher) {
          const { misa } = row.outwardVoucher;
          return (
            <span
              className={`hn-inbound-misa-state hn-inbound-misa-state--${(misa.status ?? "none").toLowerCase()}`}
            >
              {misaBadge({ status: "CONFIRMED", misa }).label}
            </span>
          );
        }
        return row.salesInvoice
          ? copy("Theo chứng từ bán hàng", "Via sales voucher")
          : copy("Không gửi", "Not sent");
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
      // Tên cột cho thẻ trên điện thoại.
      "data-label":
        key === "index" || key === "code" ? undefined : columns[key].label,
      style: pin.style,
      className:
        [columns[key].tdClass, pin.className].filter(Boolean).join(" ") ||
        undefined,
    };
  };
  const shownQuery = showDrafts ? draftsQuery : listQuery;
  const shownPage = showDrafts ? draftPage : page;
  const shownTotal = showDrafts ? draftTotal : total;
  const shownCount = showDrafts ? drafts.length : rows.length;
  const first = shownCount ? (shownPage - 1) * perPage + 1 : 0;
  const last = first ? first + shownCount - 1 : 0;

  return (
    <div
      ref={pageRef}
      className="outbound-page hn-mvp-source-screen hn-inbound-list hn-outbound-issues"
      data-screen="OUT-01"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>
            {showDrafts
              ? copy("Phiếu xuất kho chưa gửi", "Unsent issue slips")
              : copy("Phiếu xuất kho", "Issue slips")}
          </h1>
        </div>
        <div className="hn-inbound-header-actions">
          {showDrafts ? (
            <ActionButton
              kind="back"
              className="hn-kh-sync"
              onClick={() => setDraftsShown(false)}
            >
              {copy("Danh sách phiếu xuất", "Issue slip list")}
            </ActionButton>
          ) : canIssue && draftTotal ? (
            <ActionButton
              kind="edit"
              className="hn-kh-sync"
              title={copy(
                "Xem phiếu còn nháp hoặc bị MISA từ chối",
                "Show drafts and slips MISA rejected",
              )}
              onClick={() => setDraftsShown(true)}
            >
              {copy("Nháp, chưa gửi", "Drafts, not sent")}
              <span className="hn-kh-count">{formatQuantity(draftTotal)}</span>
            </ActionButton>
          ) : null}
          {canIssue ? (
            <ActionButton
              kind="create"
              className="hn-inbound-create"
              onClick={() => setComposing({ voucher: null })}
            >
              {copy("Lập phiếu xuất kho", "New issue slip")}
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
          {showDrafts ? null : (
            <>
              <div className="hn-inbound-filter">
                <UiSelect
                  fullWidth
                  value={status}
                  aria-label={t("outbound.list.statusFilterAria")}
                  filterLabel={t("outbound.list.colStatus")}
                  placeholder={t("shared.table.filterAll")}
                  menuClassName="hn-inbound-menu"
                  options={STATUSES.map((value) => ({
                    value,
                    label: counts
                      ? `${statusLabels[value]} (${formatQuantity(counts[value] ?? 0)})`
                      : statusLabels[value],
                  }))}
                  onChange={(value) => {
                    setStatus(value as OutboundStatus | "");
                    setPage(1);
                  }}
                />
              </div>
              <div className="hn-inbound-filter">
                <UiSelect
                  fullWidth
                  value={warehouseId}
                  aria-label={copy(
                    "Lọc phiếu xuất theo kho",
                    "Filter issue slips by warehouse",
                  )}
                  filterLabel={copy("Kho", "Warehouse")}
                  placeholder={t("shared.table.filterAll")}
                  menuClassName="hn-inbound-menu"
                  options={(warehouses.data ?? []).map((warehouse) => ({
                    value: String(warehouse.id),
                    label: `${warehouse.code} - ${warehouse.name}`,
                  }))}
                  onChange={(value) => {
                    setWarehouseId(value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="hn-inbound-filter hn-inbound-filter-misa">
                <UiSelect
                  fullWidth
                  value={misaStatus}
                  aria-label={copy(
                    "Lọc theo trạng thái MISA",
                    "Filter by MISA status",
                  )}
                  filterLabel="MISA"
                  placeholder={t("shared.table.filterAll")}
                  menuClassName="hn-inbound-menu"
                  options={MISA_STATUSES.map((value) => ({
                    value,
                    label: misaLabels[value],
                  }))}
                  onChange={(value) => {
                    setMisaStatus(value);
                    setPage(1);
                  }}
                />
              </div>
              <button
                type="button"
                className="hn-inbound-more-filters"
                aria-expanded={filtersOpen}
                aria-controls="hn-outbound-extra-filters"
                onClick={() => setFiltersOpen((current) => !current)}
              >
                <FilterOutlined aria-hidden="true" />
                {t("outbound.list.filterButton")}
              </button>
            </>
          )}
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
        <div
          id="hn-outbound-extra-filters"
          className="hn-inbound-extra-filters"
          hidden={showDrafts || !filtersOpen}
        >
          <UiSelect
            value={dateOrder}
            aria-label={t("outbound.list.sortAria")}
            filterLabel={t("shared.table.sortLabel")}
            menuClassName="hn-inbound-menu"
            options={[
              { value: "desc", label: t("outbound.list.sortNewest") },
              { value: "asc", label: t("outbound.list.sortOldest") },
            ]}
            onChange={(value) => orderByDate(value === "asc" ? "asc" : "desc")}
          />
          <div className="hn-inbound-date-filter">
            <UiVuexyDateField
              id="hn-outbound-created-from"
              field="outbound-created-from"
              filterLabel={t("inbound.list.dateFrom")}
              aria-label={copy(
                "Lọc phiếu xuất từ ngày tạo",
                "Filter issue slips created from",
              )}
              value={createdFrom}
              maxDate={createdTo ?? businessToday()}
              onChange={(next) => {
                setCreatedFrom(next);
                if (next && createdTo && next.isAfter(createdTo, "day"))
                  setCreatedTo(next);
                setPage(1);
              }}
            />
          </div>
          <div className="hn-inbound-date-filter">
            <UiVuexyDateField
              id="hn-outbound-created-to"
              field="outbound-created-to"
              filterLabel={t("inbound.list.dateTo")}
              aria-label={copy(
                "Lọc phiếu xuất đến ngày tạo",
                "Filter issue slips created to",
              )}
              value={createdTo}
              minDate={createdFrom}
              maxDate={businessToday()}
              onChange={(next) => {
                setCreatedTo(next);
                if (next && createdFrom && next.isBefore(createdFrom, "day"))
                  setCreatedFrom(next);
                setPage(1);
              }}
            />
          </div>
        </div>
      </section>
      <section
        className="hn-inbound-list-card"
        aria-label={copy("Danh sách phiếu xuất kho", "Issue slip list")}
      >
        {shownQuery.isError ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={shownQuery.error}
              title={t("outbound.list.loadError")}
              hideDetails
              onRetry={() => shownQuery.refetch()}
            />
          </div>
        ) : null}
        <div
          className="hn-inbound-table-region"
          aria-busy={shownQuery.isFetching || openingDraft}
        >
          {shownQuery.isLoading ? (
            <div
              className="hn-inbound-loading"
              role="status"
              {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
            >
              {t("shared.states.loadingData")}
            </div>
          ) : null}
          {showDrafts ? (
            <OutwardDraftTable
              rows={drafts}
              offset={(draftPage - 1) * perPage}
              onOpen={(id) => void openDraft(id)}
            />
          ) : (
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
                {sortedRows.map((row, index) => (
                  <tr
                    key={row.id}
                    {...rowActivationProps(() => setDetailId(row.id))}
                  >
                    {order.map((key) => (
                      <td key={key} {...cellProps(key)}>
                        {columns[key].cell(row, index)}
                      </td>
                    ))}
                    <td className="hn-inbound-actions-cell hn-col-pinned-right">
                      <div className="hn-inbound-row-view">
                        <button
                          type="button"
                          onClick={() => setDetailId(row.id)}
                        >
                          {actionText(row)}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!(showDrafts ? drafts : rows).length &&
          !shownQuery.isLoading &&
          !shownQuery.isError ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name="document" size="lg" />
              <strong>
                {showDrafts
                  ? copy("Không có phiếu nháp nào", "There are no draft slips")
                  : hasFilters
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
              {`${copy("Hiển thị", "Showing")} ${first} – ${last} / ${shownTotal} ${copy("phiếu", "issue slips")}`}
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
                setDraftPage(1);
              }}
            />
          </div>
          <div className="hn-inbound-pagination-controls">
            <UiPagination
              page={shownPage}
              pageSize={perPage}
              total={shownTotal}
              showTotal={false}
              onPageChange={showDrafts ? setDraftPage : setPage}
            />
          </div>
        </footer>
      </section>
      {composing ? (
        <OutwardVoucherForm
          voucher={composing.voucher}
          onClose={() => setComposing(null)}
          onChanged={refreshAll}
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
