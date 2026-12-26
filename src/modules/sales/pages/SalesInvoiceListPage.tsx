/**
 * SAL-01 · Bán hàng: danh sách chứng từ bán hàng, cùng kiểu bảng với trang phiếu nhập kho.
 * Lập, sửa và xem chi tiết đều trong một form bên phải (SalesInvoiceForm).
 * BE: /api/v1/sales-invoices (docs/Sales_Invoice_Backend_Flow.md).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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
import {
  Menu,
  MenuItem,
  UiIcon,
  UiPagination,
  UiSelect,
  UiStatusBadge,
  UiTextField,
} from "@/shared/ui";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { businessToday } from "@/shared/utils/date-time";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import { useT } from "@/shared/i18n/useT";
import { useCan } from "@/lib/permissions";
import {
  formatVnd as vnd,
  usePromotionCopy,
} from "@/modules/master-data/components/promotion-copy";
import {
  getSalesInvoice,
  listSalesInvoices,
  type SalesAction,
  type SalesInvoice,
  type SalesInvoiceListItem,
  type SalesMisaStatus,
} from "@/modules/sales/services/sales-invoice.service";
import { SalesInvoiceForm } from "@/modules/sales/components/SalesInvoiceForm";
import { SalesInvoicePrint } from "@/modules/sales/components/SalesInvoicePrint";
import { SalesPrintDialog } from "@/modules/sales/components/SalesPrintDialog";
import type { SalesPrintTemplate } from "@/modules/sales/components/sales-print-templates";
import {
  ISSUE_TONE,
  useSalesBadge,
  useSalesLabels,
} from "@/modules/sales/components/sales-invoice-status";
import {
  useSalesActionLabels,
  useSalesActions,
} from "@/modules/sales/components/useSalesActions";
import "@/modules/inbound/pages/inbound-list.css";
import "@/modules/sales/components/sales-invoice.css";

type Period = "TODAY" | "MONTH" | "YEAR" | "";

const COLUMN_KEYS = [
  "postingDate",
  "invoiceNo",
  "taxInvoiceNo",
  "customer",
  "warehouse",
  "total",
  "misa",
  "taxInvoice",
  "payment",
  "issue",
  "otherRef",
] as const;
type ColumnKey = (typeof COLUMN_KEYS)[number];

const SORT_ACCESSORS = {
  postingDate: (row: SalesInvoiceListItem) => row.posting_date,
  invoiceNo: (row: SalesInvoiceListItem) => row.invoice_no,
  customer: (row: SalesInvoiceListItem) => row.customer_name,
  total: (row: SalesInvoiceListItem) => Number(row.total_payment),
};

const MISA_STATUSES: SalesMisaStatus[] = [
  "DRAFT",
  "SENT",
  "CREATED",
  "DIFF",
  "ERROR",
  "REMOVED",
];

/** Số hóa đơn, trạng thái hóa đơn và thanh toán nằm bên MISA, WMS chưa có nguồn. */
const NONE = "—";

const dmy = (value: string) => value.split("-").reverse().join("/");

function periodStart(period: Period): string | undefined {
  const today = businessToday();
  if (period === "") return undefined;
  if (period === "MONTH") return today.startOf("month").format("YYYY-MM-DD");
  if (period === "YEAR") return today.startOf("year").format("YYYY-MM-DD");
  return today.format("YYYY-MM-DD");
}

export function SalesInvoiceListPage() {
  const copy = usePromotionCopy();
  const t = useT();
  const labels = useSalesLabels();
  const actionLabels = useSalesActionLabels();
  const badgeOf = useSalesBadge();
  const canManage = useCan(P.SALES_INVOICE_MANAGE);
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [period, setPeriod] = useState<Period>("YEAR");
  const [misaStatus, setMisaStatus] = useState<SalesMisaStatus | "">("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(MVP_PAGE_SIZE_OPTIONS[0]);
  const [selected, setSelected] = useState<string[]>([]);
  const [opened, setOpened] = useState<{
    invoice: SalesInvoice | null;
    mode: "edit" | "view";
  } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [printing, setPrinting] = useState<{
    invoices: SalesInvoice[];
    /** null: đang chọn mẫu in. */
    template: SalesPrintTemplate | null;
  } | null>(null);
  const [rowMenu, setRowMenu] = useState<{
    anchor: HTMLElement;
    row: SalesInvoiceListItem;
  } | null>(null);
  const actions = useSalesActions();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setKeyword(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const query = useQuery({
    queryKey: [
      "sales-invoices",
      "list",
      keyword,
      period,
      misaStatus,
      page,
      perPage,
    ],
    queryFn: () =>
      listSalesInvoices({
        keyword,
        misa_status: misaStatus,
        date_from: periodStart(period),
        date_to:
          period === "TODAY" ? businessToday().format("YYYY-MM-DD") : undefined,
        page,
        per_page: perPage,
      }),
    placeholderData: (previous) => previous,
  });
  const rows = query.data?.data ?? [];
  const meta = query.data?.meta as
    { total?: number; total_payment?: number } | undefined;
  const total = Number(meta?.total ?? 0);
  const { sortedRows, sortState, setSort } = useClientSort(
    rows,
    SORT_ACCESSORS,
  );
  const pins = usePinnedColumns("hn.sales.list.pinnedColumns", COLUMN_KEYS, [
    "postingDate",
    "invoiceNo",
  ]);
  const tableRef = useRef<HTMLTableElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  usePinnedOffsets(tableRef, pins.pinned);
  const hasFilters = Boolean(searchInput || misaStatus || period !== "YEAR");
  const resetFilters = () => {
    setSearchInput("");
    setMisaStatus("");
    setPeriod("YEAR");
    setPage(1);
  };
  const visibleIds = new Set(rows.map((row) => row.id));
  const picked = selected.filter((id) => visibleIds.has(id));
  const printable = rows.filter(
    (row) => picked.includes(row.id) && row.actions.includes("print"),
  );

  const load = (id: string) =>
    queryClient.fetchQuery({
      queryKey: ["sales-invoices", "detail", id],
      queryFn: () => getSalesInvoice(id),
      staleTime: 0,
    });
  const open = async (id: string, mode: "edit" | "view") => {
    setOpening(id);
    try {
      setOpened({ invoice: await load(id), mode });
    } catch (error) {
      toast.error(getMutationErrorMessage(error));
    } finally {
      setOpening(null);
    }
  };
  const print = async (ids: string[]) => {
    try {
      setPrinting({
        invoices: await Promise.all(ids.map(load)),
        template: null,
      });
    } catch (error) {
      toast.error(getMutationErrorMessage(error));
    }
  };

  // Mở thẳng một chứng từ từ thông báo: /sales/invoices?id=…
  const linkedId = searchParams.get("id");
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  useEffect(() => {
    if (!linkedId) return;
    void openRef.current(linkedId, "view");
    setSearchParams({}, { replace: true });
  }, [linkedId, setSearchParams]);

  const run = (action: SalesAction, row: SalesInvoiceListItem) => {
    if (action === "print") void print([row.id]);
    else if (action === "edit") void open(row.id, "edit");
    else void actions.run(action, row);
  };
  const actionText = (action: SalesAction, row: SalesInvoiceListItem) =>
    action === "edit" && row.status === "DRAFT"
      ? copy("Mở nháp", "Open draft")
      : actionLabels[action];
  /** Việc cần làm ngay đứng đầu làm nút, phần còn lại nằm trong menu. */
  const orderedActions = (row: SalesInvoiceListItem): SalesAction[] =>
    (
      [
        "resend",
        "resolve_diff",
        "edit",
        "print",
        "delete",
        "cancel",
      ] satisfies SalesAction[]
    ).filter((action) => row.actions.includes(action));

  const columns: Record<
    ColumnKey,
    {
      label: string;
      thClass?: string;
      tdClass?: string;
      sortable?: boolean;
      cell: (row: SalesInvoiceListItem) => ReactNode;
    }
  > = {
    postingDate: {
      label: copy("Ngày hạch toán", "Posting date"),
      thClass: "hn-inbound-col-posting-date",
      sortable: true,
      cell: (row) => dmy(row.posting_date),
    },
    invoiceNo: {
      label: copy("Số chứng từ", "Voucher no."),
      thClass: "hn-inbound-col-code",
      sortable: true,
      cell: (row) => <b>{row.invoice_no}</b>,
    },
    taxInvoiceNo: {
      label: copy("Số hóa đơn", "Invoice no."),
      thClass: "hn-inbound-col-deliverer",
      cell: () => NONE,
    },
    customer: {
      label: copy("Khách hàng", "Customer"),
      thClass: "hn-inbound-col-supplier",
      sortable: true,
      cell: (row) =>
        [row.customer_code, row.customer_name].filter(Boolean).join(" · ") ||
        NONE,
    },
    warehouse: {
      label: copy("Kho", "Warehouse"),
      thClass: "hn-inbound-col-deliverer",
      cell: (row) => (
        <span style={{ whiteSpace: "nowrap" }} title={row.warehouse.name}>
          {row.warehouse.code}
        </span>
      ),
    },
    total: {
      label: copy("Tổng tiền thanh toán", "Total payable"),
      thClass: "hn-inbound-col-amount",
      tdClass: "hn-inbound-amount-cell",
      sortable: true,
      cell: (row) => vnd(row.total_payment),
    },
    misa: {
      label: "MISA",
      thClass: "hn-sales-col-misa",
      cell: (row) => {
        const badge = badgeOf(row);
        return (
          <UiStatusBadge size="small" tone={badge.tone} label={badge.label} />
        );
      },
    },
    taxInvoice: {
      label: copy("TT lập hóa đơn", "Invoice status"),
      thClass: "hn-inbound-col-purchase-type",
      cell: () => NONE,
    },
    payment: {
      label: copy("TT thanh toán", "Payment status"),
      thClass: "hn-inbound-col-purchase-type",
      cell: () => NONE,
    },
    issue: {
      label: copy("TT xuất hàng", "Issue status"),
      thClass: "hn-inbound-col-purchase-type",
      cell: (row) =>
        row.issue ? (
          <UiStatusBadge
            size="small"
            tone={ISSUE_TONE[row.issue.status]}
            label={labels.issue[row.issue.status]}
          />
        ) : (
          NONE
        ),
    },
    otherRef: {
      label: copy("Số CT PM khác", "Other system no."),
      thClass: "hn-inbound-col-purchase-type",
      cell: (row) => row.other_ref_no || NONE,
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

  return (
    <div
      ref={pageRef}
      className="inbound-page hn-mvp-source-screen hn-inbound-list hn-sales-list"
      data-screen="SAL-01"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{copy("Bán hàng", "Sales")}</h1>
        </div>
        <div className="hn-inbound-header-actions">
          {canManage ? (
            <ActionButton
              kind="create"
              icon={<UiIcon name="plus" />}
              className="hn-inbound-create"
              onClick={() => setOpened({ invoice: null, mode: "edit" })}
            >
              {copy("Thêm chứng từ", "New voucher")}
            </ActionButton>
          ) : null}
        </div>
      </header>
      <section
        className="hn-inbound-search-panel"
        aria-label={copy("Lọc chứng từ", "Filter vouchers")}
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
                  "Tìm số chứng từ, khách hàng",
                  "Search voucher no. or customer",
                )}
                fullWidth
                slotProps={{
                  htmlInput: {
                    "aria-label": copy("Tìm chứng từ", "Search vouchers"),
                  },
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
          <div className="hn-inbound-filter">
            <UiSelect
              fullWidth
              value={period}
              displayEmpty
              aria-label={copy("Khoảng thời gian", "Period")}
              filterLabel={copy("Thời gian", "Period")}
              menuClassName="hn-inbound-menu"
              options={[
                { value: "TODAY", label: copy("Hôm nay", "Today") },
                { value: "MONTH", label: copy("Tháng này", "This month") },
                {
                  value: "YEAR",
                  label: copy("Đầu năm tới hiện tại", "Year to date"),
                },
                { value: "", label: copy("Tất cả", "All") },
              ]}
              onChange={(value) => {
                setPeriod(value as Period);
                setPage(1);
              }}
            />
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              fullWidth
              value={misaStatus}
              aria-label={copy("Trạng thái MISA", "MISA status")}
              filterLabel={copy("Trạng thái MISA", "MISA status")}
              placeholder={t("shared.table.filterAll")}
              menuClassName="hn-inbound-menu"
              options={MISA_STATUSES.map((value) => ({
                value,
                label: labels.misa[value],
              }))}
              onChange={(value) => {
                setMisaStatus(value as SalesMisaStatus | "");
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
              {t("inbound.list.clearFilters")}
            </button>
          ) : null}
        </form>
      </section>
      <section
        className="hn-inbound-list-card"
        aria-label={copy("Danh sách chứng từ bán hàng", "Sales vouchers")}
      >
        {query.isError ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={query.error}
              title={copy(
                "Không tải được danh sách chứng từ",
                "Could not load vouchers",
              )}
              hideDetails
              onRetry={() => query.refetch()}
            />
          </div>
        ) : null}
        {picked.length ? (
          <div className="hn-sales-list__bulk">
            <span>
              {copy(
                `Đã chọn ${picked.length} chứng từ`,
                `${picked.length} selected`,
              )}
            </span>
            <ActionButton
              kind="print"
              disabled={!printable.length}
              onClick={() => void print(printable.map((row) => row.id))}
            >
              {copy(
                `In ${printable.length} chứng từ`,
                `Print ${printable.length} vouchers`,
              )}
            </ActionButton>
          </div>
        ) : null}
        <div className="hn-inbound-table-region" aria-busy={query.isFetching}>
          {query.isLoading ? (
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
                <th className="hn-sales-col-check">
                  <input
                    type="checkbox"
                    aria-label={copy("Chọn cả trang", "Select page")}
                    checked={rows.length > 0 && picked.length === rows.length}
                    onChange={(event) =>
                      setSelected(
                        event.target.checked ? rows.map((row) => row.id) : [],
                      )
                    }
                  />
                </th>
                {order.map((key) => (
                  <ColumnMenuTh
                    key={key}
                    colKey={key}
                    label={columns[key].label}
                    className={columns[key].thClass}
                    sortable={columns[key].sortable}
                    sortState={sortState}
                    onSort={setSort}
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
              {sortedRows.map((row) => {
                const [main, ...rest] = orderedActions(row);
                return (
                  <tr
                    key={row.id}
                    aria-busy={opening === row.id || undefined}
                    {...rowActivationProps(() => void open(row.id, "view"))}
                  >
                    <td className="hn-sales-col-check">
                      <input
                        type="checkbox"
                        aria-label={copy(
                          `Chọn ${row.invoice_no}`,
                          `Select ${row.invoice_no}`,
                        )}
                        checked={picked.includes(row.id)}
                        onChange={(event) =>
                          setSelected(
                            event.target.checked
                              ? [...picked, row.id]
                              : picked.filter((id) => id !== row.id),
                          )
                        }
                      />
                    </td>
                    {order.map((key) => (
                      <td key={key} {...cellProps(key)}>
                        {columns[key].cell(row)}
                      </td>
                    ))}
                    <td className="hn-inbound-actions-cell hn-col-pinned-right">
                      <div className="hn-inbound-row-view">
                        <button
                          type="button"
                          disabled={opening === row.id || actions.busy}
                          onClick={() =>
                            main ? run(main, row) : void open(row.id, "view")
                          }
                        >
                          {main ? actionText(main, row) : copy("Xem", "View")}
                        </button>
                        {rest.length ? (
                          <button
                            type="button"
                            className="hn-inbound-row-more"
                            aria-haspopup="menu"
                            aria-label={copy(
                              `Thao tác khác với ${row.invoice_no}`,
                              `More actions for ${row.invoice_no}`,
                            )}
                            onClick={(event) =>
                              setRowMenu({ anchor: event.currentTarget, row })
                            }
                          >
                            <UiIcon
                              name="angle-small-down"
                              aria-hidden="true"
                            />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {sortedRows.length ? (
              <tfoot>
                <tr>
                  <td className="hn-sales-col-check" />
                  {order.map((key, index) => (
                    <td key={key} {...cellProps(key)}>
                      {index === 0
                        ? copy(`Tổng: ${total} chứng từ`, `Total: ${total}`)
                        : key === "total"
                          ? vnd(Number(meta?.total_payment ?? 0))
                          : null}
                    </td>
                  ))}
                  <td className="hn-col-pinned-right" />
                </tr>
              </tfoot>
            ) : null}
          </table>
          <Menu
            anchorEl={rowMenu?.anchor ?? null}
            open={Boolean(rowMenu)}
            onClose={() => setRowMenu(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "top", horizontal: "right" }}
            slotProps={{
              paper: { className: "hn-col-menu" },
              list: {
                "aria-label": copy("Chức năng chứng từ", "Voucher actions"),
              },
            }}
          >
            {rowMenu
              ? orderedActions(rowMenu.row)
                  .slice(1)
                  .map((action) => (
                    <MenuItem
                      key={action}
                      className="hn-col-menu__item"
                      onClick={() => {
                        setRowMenu(null);
                        run(action, rowMenu.row);
                      }}
                    >
                      {actionText(action, rowMenu.row)}
                    </MenuItem>
                  ))
              : null}
          </Menu>
          {!rows.length && !query.isLoading && !query.isError ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name="document" size="lg" />
              <strong>
                {hasFilters
                  ? copy(
                      "Không có chứng từ khớp điều kiện lọc",
                      "No vouchers match the filters",
                    )
                  : copy("Chưa có chứng từ bán hàng", "No sales vouchers yet")}
              </strong>
              {hasFilters ? (
                <ActionButton kind="reset" onClick={resetFilters}>
                  {t("inbound.list.clearFilters")}
                </ActionButton>
              ) : null}
            </div>
          ) : null}
        </div>
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {copy(
                `Hiển thị ${first}–${first ? first + rows.length - 1 : 0} trong ${total}`,
                `Showing ${first}–${first ? first + rows.length - 1 : 0} of ${total}`,
              )}
            </span>
            <UiSelect
              kind="page-size"
              value={perPage}
              aria-label={t("inbound.list.pageSizeAria")}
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
      {opened ? (
        <SalesInvoiceForm
          key={`${opened.invoice?.id ?? "new"}-${opened.mode}`}
          invoice={opened.invoice}
          mode={opened.mode}
          onClose={() => setOpened(null)}
          onPrint={(ids) => void print(ids)}
        />
      ) : null}
      {printing && !printing.template ? (
        <SalesPrintDialog
          invoices={printing.invoices}
          onClose={() => setPrinting(null)}
          onPrint={(template) => setPrinting({ ...printing, template })}
        />
      ) : null}
      {printing?.template ? (
        <SalesInvoicePrint
          invoices={printing.invoices}
          template={printing.template}
          onDone={() => setPrinting(null)}
        />
      ) : null}
      {actions.dialogs}
    </div>
  );
}

export default SalesInvoiceListPage;
