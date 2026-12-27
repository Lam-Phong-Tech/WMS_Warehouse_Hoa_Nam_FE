/**
 * MST-PV-01 — Sản phẩm trên App PV.
 *
 * Cùng khung danh sách với Đơn hàng App PV (inbound-list.css): hàng lọc, menu tiêu đề
 * cột, ghim cột, danh sách vừa một màn hình. Công tắc "Hiển thị" trên từng dòng lưu
 * ngay; chọn nhiều dòng thì hiện thanh bật/tắt hàng loạt.
 *
 * Trang chỉ gồm sản phẩm đã có hồ sơ App PV. "Thêm sản phẩm" đưa một sản phẩm đang ẩn
 * lên App; tạo mã hàng mới vẫn ở màn Vật tư hàng hóa.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  UiButton,
  UiIcon,
  UiPagination,
  UiSelect,
  UiTextField,
} from "@/shared/ui";
import { useUiConfirm } from "@/shared/ui/components/useUiConfirm";
import { getMutationErrorMessage } from "@/shared/api/api-error";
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
import { PlusOutlined } from "@/shared/components/icons";
import { createFlatIcon } from "@/shared/ui/icons";
import { MVP_PAGE_SIZE_OPTIONS } from "@/shared/components/mvp/mvp-pagination";
import { ROUTES } from "@/shared/constants/routes";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import {
  WMS_PERMISSION_CATALOG as P,
  hasAnyWmsPermission,
} from "@/shared/constants/wms-permissions";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useT } from "@/shared/i18n/useT";
import { useAuthStore } from "@/shared/store/auth.store";
import { PvCatalogImage } from "@/modules/pv/components/PvCatalogImage";
import { PvSwitch } from "@/modules/pv/components/PvSwitch";
import {
  fetchAllPvProfiles,
  usePvAdminIndustries,
  usePvAdminProfiles,
  usePvAdminTags,
  useSetPvPublished,
  useSetPvPublishedMany,
} from "@/modules/pv/hooks/use-pv";
import type {
  PvAdminProfile,
  PvAdminSimpleMaster,
} from "@/modules/pv/types/pv.types";
import {
  isStale,
  useDebounced,
  useFormatters,
} from "@/modules/pv-orders/pages/pv-orders-utils";
import { PvProductDrawer, type PvProductTarget } from "./PvProductDrawer";
import "@/modules/inbound/pages/inbound-list.css";
import "@/modules/pv-orders/pages/pv-orders-list.css";
import "./pv-product-catalog.css";

const PhoneIcon = createFlatIcon("mobile-notch");

const COLUMN_KEYS = [
  "select",
  "product",
  "code",
  "group",
  "price",
  "visible",
] as const;
type ColumnKey = (typeof COLUMN_KEYS)[number];
const DEFAULT_PINNED: readonly ColumnKey[] = ["select", "product"];

const SORT_ACCESSORS = {
  product: (row: PvAdminProfile) => row.display_name,
  code: (row: PvAdminProfile) => row.sku_code,
  price: (row: PvAdminProfile) => row.app_price ?? -1,
  visible: (row: PvAdminProfile) => (row.published ? 0 : 1),
};
const MASTER_QUERY = { status: "ACTIVE", per_page: "100" };
/** Số tên sản phẩm lỗi nêu trong thông báo. */
const MAX_NAMES = 3;

const masterOptions = (rows: PvAdminSimpleMaster[] | undefined) =>
  (rows ?? [])
    .filter((row) => row.status === "ACTIVE")
    .map((row) => ({ value: row.id, label: row.name || row.code }));

export function PvProductCatalogPage() {
  const t = useT();
  const fmt = useFormatters();
  const navigate = useNavigate();
  const { confirm, confirmDialog } = useUiConfirm();
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const codes = useAuthStore((state) => state.permissionCodes);
  const canManage = hasAnyWmsPermission(
    codes,
    [P.PV_MASTER_MANAGE],
    isSuperAdmin,
  );
  const canPublish = hasAnyWmsPermission(codes, [P.PV_PUBLISH], isSuperAdmin);

  const [search, setSearch] = useState("");
  const keyword = useDebounced(search.trim());
  const [group, setGroup] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(MVP_PAGE_SIZE_OPTIONS[0]);
  const [target, setTarget] = useState<PvProductTarget | null>(null);
  const [selected, setSelected] = useState<Map<string, PvAdminProfile>>(
    () => new Map(),
  );
  const [selectingAll, setSelectingAll] = useState(false);
  /** Công tắc đang lưu: hiện giá trị đích và khóa tới khi danh sách tải lại. */
  const [toggling, setToggling] = useState<Record<string, boolean>>({});
  /** Tăng khi bộ lọc hoặc phần chọn đổi, để bỏ kết quả "chọn cả" của bộ lọc cũ. */
  const selectionRun = useRef(0);

  const filters = {
    keyword,
    industry_id: group,
    ...(status ? { published: status } : {}),
  };
  const query = usePvAdminProfiles({
    ...filters,
    page: String(page),
    per_page: String(perPage),
  });
  const industries = usePvAdminIndustries(MASTER_QUERY);
  const tags = usePvAdminTags(MASTER_QUERY);
  const setPublished = useSetPvPublished();
  const bulk = useSetPvPublishedMany();

  const groupOptions = useMemo(
    () => masterOptions(industries.data?.data),
    [industries.data],
  );
  const tagOptions = useMemo(() => masterOptions(tags.data?.data), [tags.data]);
  const groupNames = useMemo(
    () => new Map(groupOptions.map((option) => [option.value, option.label])),
    [groupOptions],
  );

  const rows = query.data?.data ?? [];
  const total = query.data?.meta?.total ?? rows.length;
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  // Ẩn hết sản phẩm của trang cuối thì lùi về trang còn dữ liệu.
  if (query.isSuccess && !query.isPlaceholderData && page > lastPage) {
    setPage(lastPage);
  }
  const { sortedRows, sortState, setSort } = useClientSort(
    rows,
    SORT_ACCESSORS,
  );
  const pins = usePinnedColumns(
    "hn.pvProducts.list.pinnedColumns",
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  const order = (pins.order as ColumnKey[]).filter(
    (column) => canPublish || column !== "select",
  );
  const pinned = canPublish
    ? pins.pinned
    : pins.pinned.filter((column) => column !== "select");
  const tableRef = useRef<HTMLTableElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  usePinnedOffsets(tableRef, pinned);

  const hasFilters = Boolean(search || group || status);
  const canEdit = canManage || canPublish;
  const busy = bulk.progress !== null;

  const clearSelection = () => {
    selectionRun.current += 1;
    setSelected(new Map());
  };
  /** Đổi bộ lọc luôn về trang 1 và bỏ phần đã chọn, vì các dòng đó có thể không còn thấy. */
  const applyFilter = (change: () => void) => {
    change();
    setPage(1);
    clearSelection();
  };
  const resetFilters = () =>
    applyFilter(() => {
      setSearch("");
      setGroup("");
      setStatus("");
    });

  const select = (list: PvAdminProfile[], checked: boolean) => {
    selectionRun.current += 1;
    setSelected((current) => {
      const next = new Map(current);
      for (const row of list) {
        if (checked) next.set(row.sku_id, row);
        else next.delete(row.sku_id);
      }
      return next;
    });
  };
  /** Dòng đang được chọn vừa đổi phiên bản: giữ bản mới để lượt hàng loạt không bị từ chối. */
  const syncSelected = (row: PvAdminProfile) =>
    setSelected((current) =>
      current.has(row.sku_id) ? new Map(current).set(row.sku_id, row) : current,
    );

  const selectAll = async () => {
    const run = ++selectionRun.current;
    setSelectingAll(true);
    try {
      const all = await fetchAllPvProfiles(filters);
      if (run === selectionRun.current) {
        setSelected(new Map(all.map((row) => [row.sku_id, row])));
      }
    } catch (error) {
      toast.error(getMutationErrorMessage(error));
    } finally {
      setSelectingAll(false);
    }
  };

  const toggle = async (row: PvAdminProfile, published: boolean) => {
    setToggling((current) => ({ ...current, [row.sku_id]: published }));
    try {
      const result = await setPublished.mutateAsync({
        skuId: row.sku_id,
        published,
        profileVersion: row.version,
      });
      syncSelected({ ...row, published, version: result.pv_profile_version });
      toast.success(
        t(
          published
            ? "pv.productCatalog.shownOne"
            : "pv.productCatalog.hiddenOne",
          { name: row.display_name },
        ),
      );
    } catch (error) {
      if (isStale(error)) {
        toast.error(t("pv.admin.publishStale"));
        await query.refetch();
      } else {
        toast.error(getMutationErrorMessage(error));
      }
    } finally {
      setToggling(({ [row.sku_id]: _done, ...rest }) => rest);
    }
  };

  const changeMany = async (published: boolean) => {
    // Dòng đang thấy trên trang luôn mới hơn bản chụp lúc chọn.
    const visible = new Map(rows.map((row) => [row.sku_id, row]));
    const targets = [...selected.values()]
      .map((row) => visible.get(row.sku_id) ?? row)
      .filter((row) => row.published !== published);
    if (targets.length === 0) {
      toast.info(
        t(
          published
            ? "pv.productCatalog.allShown"
            : "pv.productCatalog.allHidden",
        ),
      );
      return;
    }
    // Có sản phẩm nằm ngoài trang đang xem thì hỏi lại trước khi đổi.
    if (targets.some((row) => !visible.has(row.sku_id))) {
      const accepted = await confirm({
        title: t(
          published
            ? "pv.productCatalog.confirmShow"
            : "pv.productCatalog.confirmHide",
          { count: targets.length },
        ),
        content: t(
          published
            ? "pv.productCatalog.confirmShowBody"
            : "pv.productCatalog.confirmHideBody",
        ),
        confirmText: t(
          published
            ? "pv.productCatalog.showMany"
            : "pv.productCatalog.hideMany",
        ),
        cancelText: t("pvOrders.common.cancel"),
      });
      if (!accepted) return;
    }
    const { changed, failed } = await bulk.run({ rows: targets, published });
    clearSelection();
    if (changed > 0) {
      toast.success(
        t(
          published
            ? "pv.productCatalog.bulkShown"
            : "pv.productCatalog.bulkHidden",
          { count: changed },
        ),
      );
    }
    if (failed.length > 0) {
      const names = failed.slice(0, MAX_NAMES).map((item) => item.row.sku_code);
      toast.error(
        t("pv.productCatalog.bulkFailed", {
          count: failed.length,
          names: names.join(", ") + (failed.length > MAX_NAMES ? "…" : ""),
          reason: getMutationErrorMessage(failed[0].error),
        }),
      );
    }
  };

  const pageChecked = rows.filter((row) => selected.has(row.sku_id)).length;
  const columns: Record<
    Exclude<ColumnKey, "select">,
    {
      label: string;
      thClass: string;
      tdClass: string;
      sortable?: boolean;
      cell: (row: PvAdminProfile) => ReactNode;
    }
  > = {
    product: {
      label: t("pv.productCatalog.colProduct"),
      thClass: "pv-catalog-col-product",
      tdClass: "pv-catalog-product-cell",
      sortable: true,
      cell: (row) => (
        <div className="pv-catalog-product">
          <PvCatalogImage profile={row} />
          <span title={row.display_name}>{row.display_name}</span>
        </div>
      ),
    },
    code: {
      label: t("pv.productCatalog.colCode"),
      thClass: "hn-pvo-col-code",
      tdClass: "hn-inbound-code",
      sortable: true,
      cell: (row) =>
        canEdit ? (
          <button type="button" onClick={() => setTarget(row)}>
            {row.sku_code}
          </button>
        ) : (
          row.sku_code
        ),
    },
    group: {
      label: t("pv.productCatalog.colGroup"),
      thClass: "pv-catalog-col-group",
      tdClass: "pv-catalog-group-cell",
      cell: (row) =>
        row.industry_ids
          .map((id) => groupNames.get(id))
          .filter(Boolean)
          .join(", ") || (
          <span className="hn-pvo-unassigned">
            {t("pv.productCatalog.noGroup")}
          </span>
        ),
    },
    price: {
      label: t("pv.productCatalog.colAppPrice"),
      thClass: "hn-inbound-col-amount pv-catalog-col-price",
      tdClass: "pv-catalog-price-cell",
      sortable: true,
      cell: (row) => (
        <>
          {row.app_price === null || row.app_price === undefined ? (
            <span className="hn-pvo-unassigned">
              {t("pv.productCatalog.contactPrice")}
            </span>
          ) : (
            <strong>{fmt.money(row.app_price)}</strong>
          )}
          <small>
            {row.warehouse_price === null || row.warehouse_price === undefined
              ? t("pv.productCatalog.noWarehousePriceRow")
              : t("pv.productCatalog.warehousePriceRow", {
                  price: fmt.money(row.warehouse_price),
                })}
          </small>
        </>
      ),
    },
    visible: {
      label: t("pv.productCatalog.colVisible"),
      thClass: "pv-catalog-col-visible",
      tdClass: "pv-catalog-visible-cell",
      sortable: true,
      cell: (row) => (
        <PvSwitch
          checked={toggling[row.sku_id] ?? row.published}
          disabled={!canPublish || busy || row.sku_id in toggling}
          aria-label={t("pv.productCatalog.switchAria", {
            name: row.display_name,
          })}
          data-testid="pv-catalog-row-switch"
          onChange={(value) => void toggle(row, value)}
        />
      ),
    },
  };

  const pinnedCell = (column: string) =>
    pinnedCellProps(
      column,
      pinned.includes(column),
      pinned[pinned.length - 1] === column,
    );
  const first = rows.length ? (page - 1) * perPage + 1 : 0;
  const last = rows.length ? first + rows.length - 1 : 0;

  return (
    <div
      ref={pageRef}
      className="inbound-page hn-mvp-source-screen hn-inbound-list hn-pvo-list pv-catalog-list"
      data-screen="MST-PV-01"
      data-testid="pv-product-catalog-page"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{t("pv.productCatalog.title")}</h1>
        </div>
        <div className="pv-catalog-actions">
          <UiButton
            appearance="outlined"
            startIcon={<PhoneIcon />}
            onClick={() => navigate(ROUTES.PV_CATALOG)}
          >
            {t("pv.productCatalog.preview")}
          </UiButton>
          <UiButton
            appearance="filled"
            className="pv-catalog-filled"
            startIcon={<PlusOutlined />}
            disabled={!canManage || !canPublish}
            data-testid="pv-catalog-add"
            onClick={() => setTarget("new")}
          >
            {t("pv.productCatalog.addAction")}
          </UiButton>
        </div>
      </header>
      <section
        className="hn-inbound-search-panel"
        aria-label={t("pv.productCatalog.filterAria")}
      >
        <form
          className="hn-inbound-filters"
          onSubmit={(event) => event.preventDefault()}
        >
          <div className="hn-inbound-filter hn-inbound-search">
            <div className="hn-inbound-search-field">
              <UiIcon name="search" />
              <UiTextField
                value={search}
                placeholder={t("pv.productCatalog.searchPlaceholder")}
                fullWidth
                slotProps={{
                  htmlInput: {
                    "aria-label": t("pv.productCatalog.searchPlaceholder"),
                  },
                }}
                onChange={(event) =>
                  applyFilter(() => setSearch(event.target.value))
                }
              />
              {search ? (
                <button
                  type="button"
                  className="hn-inbound-search-clear"
                  aria-label={t("shared.table.clearSearch")}
                  onClick={() => applyFilter(() => setSearch(""))}
                >
                  <UiIcon name="cross-small" size="sm" />
                </button>
              ) : null}
            </div>
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              fullWidth
              value={group}
              aria-label={t("pv.productCatalog.filterGroup")}
              filterLabel={t("pv.productCatalog.filterGroup")}
              placeholder={t("shared.table.filterAll")}
              menuClassName="hn-inbound-menu"
              data-testid="pv-catalog-industry-filter"
              options={groupOptions}
              onChange={(value) => applyFilter(() => setGroup(value))}
            />
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              fullWidth
              value={status}
              aria-label={t("pv.productCatalog.filterStatus")}
              filterLabel={t("pv.productCatalog.filterStatus")}
              placeholder={t("shared.table.filterAll")}
              menuClassName="hn-inbound-menu"
              data-testid="pv-catalog-published-filter"
              options={[
                { value: "true", label: t("pv.admin.publishedShown") },
                { value: "false", label: t("pv.admin.publishedHidden") },
              ]}
              onChange={(value) => applyFilter(() => setStatus(value))}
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
        aria-label={t("pv.productCatalog.listAria")}
      >
        {selected.size > 0 ? (
          <div className="pv-catalog-bulk" data-testid="pv-catalog-bulk">
            <strong role="status">
              {bulk.progress
                ? t("pv.productCatalog.bulkProgress", bulk.progress)
                : t("pv.productCatalog.selected", { count: selected.size })}
            </strong>
            {selected.size < total ? (
              <button
                type="button"
                disabled={busy || selectingAll}
                onClick={() => void selectAll()}
              >
                {t("pv.productCatalog.selectAll", { count: total })}
              </button>
            ) : null}
            <button type="button" disabled={busy} onClick={clearSelection}>
              {t("pv.productCatalog.clearSelection")}
            </button>
            <div>
              <UiButton
                appearance="outlined"
                disabled={busy || selectingAll}
                onClick={() => void changeMany(false)}
              >
                {t("pv.productCatalog.hideMany")}
              </UiButton>
              <UiButton
                appearance="filled"
                className="pv-catalog-filled"
                disabled={busy || selectingAll}
                onClick={() => void changeMany(true)}
              >
                {t("pv.productCatalog.showMany")}
              </UiButton>
            </div>
          </div>
        ) : null}
        {query.isError ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={query.error}
              title={t("pv.productCatalog.loadError")}
              hideDetails
              onRetry={() => query.refetch()}
            />
          </div>
        ) : null}
        <div className="hn-inbound-table-region" aria-busy={query.isFetching}>
          {query.isLoading ? (
            <div
              className="hn-inbound-loading"
              role="status"
              {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
            >
              {t("pv.productCatalog.loading")}
            </div>
          ) : null}
          <table
            className="hn-inbound-table"
            ref={tableRef}
            data-testid="pv-catalog-table"
          >
            <thead>
              <tr>
                {order.map((column) => {
                  if (column === "select") {
                    const pin = pinnedCell(column);
                    return (
                      <th
                        key={column}
                        data-col={pin["data-col"]}
                        style={pin.style}
                        className={`pv-catalog-select ${pin.className ?? ""}`}
                      >
                        <input
                          type="checkbox"
                          aria-label={t("pv.productCatalog.selectPage")}
                          checked={
                            rows.length > 0 && pageChecked === rows.length
                          }
                          disabled={busy || rows.length === 0}
                          ref={(input) => {
                            if (input) {
                              input.indeterminate =
                                pageChecked > 0 && pageChecked < rows.length;
                            }
                          }}
                          onChange={(event) =>
                            select(rows, event.target.checked)
                          }
                        />
                      </th>
                    );
                  }
                  return (
                    <ColumnMenuTh
                      key={column}
                      colKey={column}
                      label={columns[column].label}
                      className={columns[column].thClass}
                      sortable={columns[column].sortable}
                      sortState={sortState}
                      onSort={setSort}
                      pinned={pins.isPinned(column)}
                      pinEdge={pins.lastPinned === column}
                      onPin={pins.pin}
                      onUnpin={pins.unpin}
                    />
                  );
                })}
                <th className="hn-inbound-col-actions hn-col-pinned-right">
                  {t("shared.table.actionsColumn")}
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row) => (
                <tr
                  key={row.id}
                  data-selected={selected.has(row.sku_id) || undefined}
                  {...rowActivationProps(() => setTarget(row), canEdit)}
                >
                  {order.map((column) => {
                    const pin = pinnedCell(column);
                    return (
                      <td
                        key={column}
                        data-col={pin["data-col"]}
                        style={pin.style}
                        className={[
                          column === "select"
                            ? "pv-catalog-select"
                            : columns[column].tdClass,
                          pin.className,
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {column === "select" ? (
                          <label>
                            <input
                              type="checkbox"
                              aria-label={t("pv.productCatalog.selectRow", {
                                name: row.display_name,
                              })}
                              checked={selected.has(row.sku_id)}
                              disabled={busy}
                              onChange={(event) =>
                                select([row], event.target.checked)
                              }
                            />
                          </label>
                        ) : (
                          columns[column].cell(row)
                        )}
                      </td>
                    );
                  })}
                  <td className="hn-inbound-actions-cell hn-col-pinned-right">
                    <div className="hn-inbound-row-view">
                      <button
                        type="button"
                        disabled={!canEdit}
                        aria-label={`${t("pv.productCatalog.edit")} ${row.display_name}`}
                        data-testid="pv-catalog-edit"
                        onClick={() => setTarget(row)}
                      >
                        {t("pv.productCatalog.edit")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && !query.isLoading && !query.isError ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name="document" size="lg" />
              <strong>
                {hasFilters
                  ? t("pv.productCatalog.emptyFiltered")
                  : t("pv.productCatalog.emptyTitle")}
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
              {t("pv.productCatalog.range", {
                first,
                last,
                total: fmt.number(total),
              })}
            </span>
            <UiSelect
              kind="page-size"
              value={perPage}
              aria-label={t("shared.table.rowsPerPageAria")}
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

      <PvProductDrawer
        target={target}
        groups={groupOptions}
        tags={tagOptions}
        canManage={canManage}
        canPublish={canPublish}
        onSaved={syncSelected}
        onStale={() => void query.refetch()}
        onClose={() => setTarget(null)}
      />
      {confirmDialog}
    </div>
  );
}

export default PvProductCatalogPage;
