import { useMemo, useRef, useState, type ReactNode } from "react";
import { AppPageHeader } from "@/app/layouts/AppPageHeader";
import "@/shared/ui/sku-aligned-settings.css";
import "@/modules/inbound/pages/inbound-list.css";
import "./directory-list.css";
import "./warehouse-list.css";
import { InboundMisaSettingsPanel } from "@/modules/inbound/components/InboundMisaSettingsPanel";
import { SalesMisaSettingsPanel } from "@/modules/sales/components/SalesMisaSettingsPanel";
import { WarehouseCreateDialog } from "@/modules/master-data/components/WarehouseCreateDialog";
import {
  WarehouseDetailDialog,
  type WarehouseDialogMode,
} from "@/modules/master-data/components/WarehouseDetailDialog";
import { WarehouseMisaCell } from "@/modules/master-data/components/WarehouseMisaCell";
import { WarehouseMisaSyncButton } from "@/modules/master-data/components/WarehouseMisaSyncButton";
import {
  statusOptions,
  toWarehouse,
  warehouseAddressText,
  type WarehouseRecord,
} from "@/modules/master-data/components/warehouse-form";
import { ActionButton } from "@/shared/components/actions";
import { ColumnMenuTh } from "@/shared/components/data-display/ColumnMenuTh";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { useClientSort } from "@/shared/components/data-display/useClientSort";
import {
  pinnedCellProps,
  usePinnedColumns,
  usePinnedOffsets,
} from "@/shared/components/data-display/usePinnedColumns";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { useCan } from "@/shared/components/permission";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/shared/constants/table-pagination";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import { useWarehouseDirectory } from "@/shared/data/reference-queries";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { normalizeVietnamese } from "@/shared/lib/vn-address/vn-address.format";
import { useT } from "@/shared/i18n/useT";
import {
  Menu,
  MenuItem,
  UiIcon,
  UiPagination,
  UiSelect,
  UiTabs,
  UiTextField,
} from "@/shared/ui";

const COLUMN_KEYS = [
  "index",
  "code",
  "name",
  "status",
  "misa",
  "prefix",
  "address",
  "contact",
  "phone",
] as const;
const DEFAULT_PINNED = ["index", "code"] as const;
const ROW_MENU_MODES = ["view", "edit"] as const;
/** Cột không sắp xếp được: số thứ tự và ô chọn kho MISA. */
const UNSORTABLE: readonly string[] = ["index", "misa"];
const SORT_ACCESSORS = {
  code: (row: WarehouseRecord) => row.code,
  name: (row: WarehouseRecord) => row.name,
  status: (row: WarehouseRecord) => row.status,
  prefix: (row: WarehouseRecord) => row.doc_prefix,
  address: (row: WarehouseRecord) => warehouseAddressText(row.address),
  contact: (row: WarehouseRecord) => row.contact_person,
  phone: (row: WarehouseRecord) => row.phone,
};

export function WarehouseConfigScreen() {
  const t = useT();
  const canManage = useCan(P.WAREHOUSE_MANAGE);
  /** Kế toán, quản lý (quyền giá nhập) cấu hình gửi phiếu nhập sang MISA. */
  const canInboundMisa = useCan("inbound.price.manage");
  const canSalesMisa = useCan("sales_invoice.manage");
  const canMisa = canInboundMisa || canSalesMisa;
  const [tab, setTab] = useState<"warehouse" | "misa">("warehouse");
  const tabs = canMisa ? (
    <UiTabs
      aria-label={t("inbound.misa.config.tab")}
      value={tab}
      onChange={(key) => setTab(key === "misa" ? "misa" : "warehouse")}
      items={[
        { key: "warehouse", label: t("inbound.misa.config.tabWarehouse") },
        { key: "misa", label: t("inbound.misa.config.tab") },
      ]}
    />
  ) : null;

  if (tab === "misa") {
    return (
      <div className="hn-settings-screen hn-warehouse-settings">
        <AppPageHeader
          showEyebrow={false}
          showDescription={false}
          showContextBadges={false}
        />
        {tabs}
        {canInboundMisa ? <InboundMisaSettingsPanel /> : null}
        {canSalesMisa ? <SalesMisaSettingsPanel /> : null}
      </div>
    );
  }
  return <WarehouseList canManage={canManage} tabs={tabs} />;
}

/**
 * Danh sách kho theo đúng khung của Phiếu nhập kho (IN-01). Trang chỉ hiển thị; mọi
 * việc sửa nằm trong form mở từ nút "Sửa" của từng dòng.
 *
 * KHÔNG lặp lại cảnh báo "kho đang tạm dừng" ở đây: nó là trạng thái TOÀN HỆ THỐNG do
 * shell dựng một lần (AppLayout -> WarehousePausedBanner). Trạng thái từng kho đọc ở
 * cột Trạng thái.
 */
function WarehouseList({
  canManage,
  tabs,
}: {
  canManage: boolean;
  tabs: ReactNode;
}) {
  const t = useT();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [createOpen, setCreateOpen] = useState(false);
  const [opened, setOpened] = useState<{
    row: WarehouseRecord;
    mode: WarehouseDialogMode;
  } | null>(null);
  const [rowMenu, setRowMenu] = useState<{
    anchor: HTMLElement;
    row: WarehouseRecord;
  } | null>(null);

  // Danh mục dùng chung (tối đa 200 kho) nên tìm, lọc, sắp xếp và chia trang tại chỗ.
  const query = useWarehouseDirectory();
  const warehouses = useMemo(
    () => (query.data ?? []).map(toWarehouse).filter((row) => row.id),
    [query.data],
  );
  const filtered = useMemo(() => {
    const keyword = normalizeVietnamese(search.trim());
    return warehouses.filter(
      (row) =>
        (!status || row.status === status) &&
        (!keyword ||
          [
            row.code,
            row.name,
            row.doc_prefix,
            warehouseAddressText(row.address),
            row.contact_person,
            row.phone,
          ].some((value) => normalizeVietnamese(value).includes(keyword))),
    );
  }, [warehouses, search, status]);
  const { sortedRows, sortState, setSort } = useClientSort(
    filtered,
    SORT_ACCESSORS,
  );
  const total = sortedRows.length;
  const currentPage = Math.min(page, Math.max(1, Math.ceil(total / perPage)));
  const offset = (currentPage - 1) * perPage;
  const rows = sortedRows.slice(offset, offset + perPage);

  const pageRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  useFitPageToViewport(pageRef);
  const pins = usePinnedColumns(
    "hn.warehouse.list.pinnedColumns",
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  usePinnedOffsets(tableRef, pins.pinned);

  const loading = query.isLoading;
  const hasFilters = Boolean(search || status);
  const resetFilters = () => {
    setSearch("");
    setStatus("");
    setPage(1);
  };
  const open = (row: WarehouseRecord, mode: WarehouseDialogMode) =>
    setOpened({ row, mode });
  const statusLabel = (value: string) =>
    statusOptions(t).find((option) => option.value === value)?.label;

  const columns: Array<{
    key: (typeof COLUMN_KEYS)[number];
    label: string;
    thClass: string;
    tdClass?: string;
    cell: (row: WarehouseRecord, index: number) => ReactNode;
  }> = [
    {
      key: "index",
      label: "#",
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (_row, index) => offset + index + 1,
    },
    {
      key: "code",
      label: t("masterData.warehouse.fieldCode"),
      thClass: "hn-warehouse-col-code",
      tdClass: "hn-inbound-code",
      cell: (row) => (
        <button
          type="button"
          title={row.code}
          onClick={() => open(row, "view")}
        >
          {row.code || EMPTY_TEXT}
        </button>
      ),
    },
    {
      key: "name",
      label: t("masterData.warehouse.fieldName"),
      thClass: "hn-warehouse-col-name",
      tdClass: "hn-warehouse-name",
      cell: (row) => row.name || EMPTY_TEXT,
    },
    {
      key: "status",
      label: t("masterData.status.label"),
      thClass: "hn-warehouse-col-status",
      cell: (row) => (
        <span
          className={`hn-inbound-status${row.status === "ACTIVE" ? " hn-inbound-status--posted" : ""}`}
        >
          <i />
          {statusLabel(row.status)}
        </span>
      ),
    },
    {
      key: "misa",
      label: t("masterData.warehouse.misaColumn"),
      thClass: "hn-warehouse-col-misa",
      cell: (row) => <WarehouseMisaCell row={row} canManage={canManage} />,
    },
    {
      key: "prefix",
      label: t("masterData.warehouse.fieldDocPrefix"),
      thClass: "hn-warehouse-col-prefix",
      cell: (row) => row.doc_prefix || EMPTY_TEXT,
    },
    {
      key: "address",
      label: t("masterData.warehouse.fieldAddress"),
      thClass: "hn-warehouse-col-address",
      cell: (row) => warehouseAddressText(row.address) || EMPTY_TEXT,
    },
    {
      key: "contact",
      label: t("masterData.warehouse.fieldContact"),
      thClass: "hn-warehouse-col-contact",
      cell: (row) => row.contact_person || EMPTY_TEXT,
    },
    {
      key: "phone",
      label: t("masterData.warehouse.fieldPhone"),
      thClass: "hn-warehouse-col-phone",
      tdClass: "hn-warehouse-phone",
      cell: (row) => row.phone || EMPTY_TEXT,
    },
  ];
  const orderedColumns = pins.order
    .map((key) => columns.find((column) => column.key === key))
    .filter((column): column is (typeof columns)[number] => Boolean(column));

  return (
    <div
      ref={pageRef}
      className="hn-mvp-source-screen hn-inbound-list hn-directory-list hn-warehouse-list"
      data-screen="WH-01"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{t("masterData.warehouse.listTitle")}</h1>
        </div>
        {canManage ? (
          <div className="hn-inbound-header-actions">
            <WarehouseMisaSyncButton />
            <ActionButton
              kind="create"
              icon={<UiIcon name="plus" />}
              className="hn-inbound-create"
              data-testid="warehouse-create-open"
              onClick={() => setCreateOpen(true)}
            >
              {t("masterData.warehouse.createButton")}
            </ActionButton>
          </div>
        ) : null}
      </header>
      {tabs}
      <section
        className="hn-inbound-search-panel"
        aria-label={t("masterData.warehouse.searchAria")}
      >
        <div className="hn-inbound-filters">
          <div className="hn-inbound-filter hn-inbound-search">
            <div className="hn-inbound-search-field">
              <UiIcon name="search" />
              <UiTextField
                id="hn-warehouse-search"
                value={search}
                placeholder={t("masterData.warehouse.searchPlaceholder")}
                fullWidth
                slotProps={{
                  htmlInput: {
                    "aria-label": t("masterData.warehouse.searchAria"),
                  },
                }}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
              {search ? (
                <button
                  type="button"
                  className="hn-inbound-search-clear"
                  aria-label={t("shared.table.clearSearch")}
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                >
                  <UiIcon name="cross-small" size="sm" />
                </button>
              ) : null}
            </div>
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              id="hn-warehouse-status-filter"
              fullWidth
              value={status}
              aria-label={t("masterData.warehouse.statusFilterAria")}
              filterLabel={t("masterData.status.label")}
              placeholder={t("shared.table.filterAll")}
              menuClassName="hn-inbound-menu"
              options={statusOptions(t)}
              onChange={(value) => {
                setStatus(value ? String(value) : "");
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
        </div>
      </section>
      <section
        className="hn-inbound-list-card"
        aria-label={t("masterData.warehouse.listAria")}
      >
        {query.error ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={query.error}
              title={t("masterData.warehouse.errLoadList")}
              hideDetails
              onRetry={() => query.refetch()}
            />
          </div>
        ) : null}
        <div
          className={`hn-inbound-table-region${loading ? " is-loading" : ""}`}
          aria-busy={loading}
        >
          {loading ? (
            <div
              className="hn-inbound-loading"
              role="status"
              {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
            >
              {t("masterData.warehouse.listLoading")}
            </div>
          ) : null}
          <table className="hn-inbound-table" ref={tableRef}>
            <thead>
              <tr>
                {orderedColumns.map((column) => (
                  <ColumnMenuTh
                    key={column.key}
                    colKey={column.key}
                    label={column.label}
                    className={column.thClass}
                    sortable={!UNSORTABLE.includes(column.key)}
                    sortState={sortState}
                    onSort={setSort}
                    pinned={pins.isPinned(column.key)}
                    pinEdge={pins.lastPinned === column.key}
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
              {rows.map((row, index) => (
                <tr
                  key={row.id}
                  {...rowActivationProps(() => open(row, "view"))}
                >
                  {orderedColumns.map((column) => {
                    const pin = pinnedCellProps(
                      column.key,
                      pins.isPinned(column.key),
                      pins.lastPinned === column.key,
                    );
                    return (
                      <td
                        key={column.key}
                        data-col={pin["data-col"]}
                        data-label={
                          column.key === "index" || column.key === "code"
                            ? undefined
                            : column.label
                        }
                        style={pin.style}
                        className={
                          [column.tdClass, pin.className]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                      >
                        {column.cell(row, index)}
                      </td>
                    );
                  })}
                  <td className="hn-inbound-actions-cell hn-col-pinned-right">
                    <div className="hn-inbound-row-view">
                      <button
                        type="button"
                        onClick={() => open(row, canManage ? "edit" : "view")}
                      >
                        {canManage
                          ? t("masterData.common.edit")
                          : t("masterData.warehouse.view")}
                      </button>
                      {canManage ? (
                        <button
                          type="button"
                          className="hn-inbound-row-more"
                          aria-label={`${t("masterData.warehouse.moreActions")} · ${row.code}`}
                          title={t("masterData.warehouse.moreActions")}
                          aria-haspopup="menu"
                          aria-expanded={rowMenu?.row.id === row.id}
                          onClick={(event) =>
                            setRowMenu({ anchor: event.currentTarget, row })
                          }
                        >
                          <UiIcon name="angle-small-down" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Menu
            anchorEl={rowMenu?.anchor ?? null}
            open={Boolean(rowMenu)}
            onClose={() => setRowMenu(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "top", horizontal: "right" }}
            slotProps={{
              paper: { className: "hn-col-menu" },
              list: { "aria-label": t("masterData.warehouse.moreActions") },
            }}
          >
            {ROW_MENU_MODES.map((mode) => (
              <MenuItem
                key={mode}
                className="hn-col-menu__item"
                onClick={() => {
                  if (rowMenu) open(rowMenu.row, mode);
                  setRowMenu(null);
                }}
              >
                {mode === "view"
                  ? t("masterData.warehouse.view")
                  : t("masterData.common.edit")}
              </MenuItem>
            ))}
          </Menu>
          {!rows.length && !loading && !query.error ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name="document" size="lg" />
              <strong>
                {hasFilters
                  ? t("masterData.warehouse.noMatch")
                  : t("masterData.warehouse.noneTitle")}
              </strong>
              <span>
                {hasFilters
                  ? t("masterData.warehouse.noMatchHint")
                  : t("masterData.warehouse.noneBody")}
              </span>
            </div>
          ) : null}
        </div>
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {t("masterData.warehouse.listSummary", {
                first: total ? offset + 1 : 0,
                last: offset + rows.length,
                total,
              })}
            </span>
            <UiSelect
              kind="page-size"
              value={perPage}
              aria-label={t("shared.table.rowsPerPageAria")}
              menuClassName="hn-inbound-menu"
              options={TABLE_PAGE_SIZE_OPTIONS.map((size) => ({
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
              page={currentPage}
              pageSize={perPage}
              total={total}
              showTotal={false}
              onPageChange={setPage}
            />
          </div>
        </footer>
      </section>
      {createOpen ? (
        <WarehouseCreateDialog onClose={() => setCreateOpen(false)} />
      ) : null}
      {opened ? (
        <WarehouseDetailDialog
          key={`${opened.row.id}:${opened.mode}`}
          row={opened.row}
          mode={opened.mode}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </div>
  );
}
