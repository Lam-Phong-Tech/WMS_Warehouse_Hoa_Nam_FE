import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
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
import {
  UiDialog,
  UiIcon,
  UiPagination,
  UiSelect,
  UiTextField,
  useUiConfirm,
} from "@/shared/ui";
import { usePageVisible } from "@/shared/ui/page-visibility";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { resolveFormErrors } from "@/shared/api/api-error";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/shared/constants/table-pagination";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { useAuthStore } from "@/shared/store/auth.store";
import {
  hasAnyWmsPermission,
  WMS_PERMISSION_CATALOG as P,
} from "@/shared/constants/wms-permissions";
import {
  createSupplier,
  listSuppliers,
  SUPPLIER_DESCRIPTION_MAX_LENGTH,
  updateSupplier,
  type Supplier,
  type SupplierPayload,
  type SupplierStatus,
} from "../services/supplier.service";
import { useSupplierCopy } from "./supplier-copy";
import { useT } from "@/shared/i18n/useT";
import "@/modules/inbound/pages/inbound-list.css";
import "./directory-list.css";
import "./supplier-list.css";

const supplierKeys = ["mvp-master", "suppliers"] as const;
const COLUMN_KEYS = [
  "index",
  "code",
  "name",
  "description",
  "status",
  "updated",
] as const;
const NO_ROWS: Supplier[] = [];
const DEFAULT_PINNED = ["index", "code"] as const;
/** Sắp xếp các dòng của trang đang xem, như danh sách phiếu nhập. */
const SORT_ACCESSORS = {
  code: (row: Supplier) => row.code,
  name: (row: Supplier) => row.name,
  description: (row: Supplier) => row.description,
  status: (row: Supplier) => row.status,
  updated: (row: Supplier) => Date.parse(row.updated_at) || null,
};

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
/** Ngày ở trên, giờ ở dưới như cột Ngày hạch toán của danh sách phiếu nhập. */
function UpdatedAt({ value, locale }: { value: string; locale: string }) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return <span>—</span>;
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, options).format(date);
  return (
    <>
      <time dateTime={value}>
        {part({ day: "2-digit", month: "2-digit", year: "numeric" })}
      </time>
      <span className="hn-inbound-posting-by">
        {part({ hour: "2-digit", minute: "2-digit" })}
      </span>
    </>
  );
}

export default function SupplierListPage() {
  const t = useT();
  const visible = usePageVisible();
  const { copy, locale } = useSupplierCopy();
  const permissionCodes = useAuthStore((state) => state.permissionCodes);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const canRead = hasAnyWmsPermission(
    permissionCodes,
    [P.SUPPLIER_VIEW],
    isSuperAdmin,
  );
  const canCreate = hasAnyWmsPermission(
    permissionCodes,
    [P.SUPPLIER_CREATE],
    isSuperAdmin,
  );
  const canUpdate = hasAnyWmsPermission(
    permissionCodes,
    [P.SUPPLIER_UPDATE],
    isSuperAdmin,
  );
  const online = useOnline();
  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<SupplierStatus>("ACTIVE");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [form, setForm] = useState<{ supplier?: Supplier } | null>(null);
  const client = useQueryClient();
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(keyword.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);
  const params = { q: search || undefined, status, page, per_page: perPage };
  const query = useQuery({
    queryKey: [...supplierKeys, params],
    queryFn: ({ signal }) => listSuppliers(params, signal),
    enabled: visible && canRead && online,
    staleTime: 0,
    // Giữ dòng cũ khi đổi trang/lọc để bảng không chớp trống.
    placeholderData: keepPreviousData,
  });
  const result = query.data;
  useEffect(() => {
    if (result && page > result.lastPage) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Reconcile an out-of-range page after server mutations.
      setPage(result.lastPage);
    }
  }, [result, page]);
  const { sortedRows, sortState, setSort } = useClientSort(
    result?.rows ?? NO_ROWS,
    SORT_ACCESSORS,
  );
  const pageRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  useFitPageToViewport(pageRef, canRead);
  const pins = usePinnedColumns(
    "hn.supplier.list.pinnedColumns",
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  usePinnedOffsets(tableRef, pins.pinned);
  const busy = query.isFetching || keyword.trim() !== search;
  const canOpenEditor = canUpdate && online;
  const hasFilters = keyword !== "" || status !== "ACTIVE";
  const clearFilters = () => {
    setKeyword("");
    setStatus("ACTIVE");
    setPage(1);
  };
  const refresh = () => {
    void query.refetch();
  };
  const closeAndRefresh = (checkCreation?: SupplierPayload) => {
    setForm(null);
    if (checkCreation) {
      setKeyword(checkCreation.name);
      setStatus(checkCreation.status);
      setPage(1);
    }
    void client.invalidateQueries({ queryKey: supplierKeys });
  };
  const onSaved = (supplier: Supplier, created: boolean) => {
    setForm(null);
    if (created) {
      setKeyword(supplier.code ?? supplier.name);
      setStatus(supplier.status);
      setPage(1);
    }
    void client.invalidateQueries({ queryKey: supplierKeys });
    toast.success(created ? copy.created : copy.edited);
  };
  if (!canRead)
    return (
      <div role="alert" className="hn-ncc-notice">
        {copy.denied}
      </div>
    );

  const offset = result ? (result.page - 1) * result.perPage : 0;
  const total = result?.total ?? 0;
  const loading = online && query.isPending;
  const columns: Array<{
    key: (typeof COLUMN_KEYS)[number];
    label: string;
    thClass: string;
    tdClass?: string;
    cell: (row: Supplier, index: number) => ReactNode;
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
      label: copy.code,
      thClass: "hn-ncc-col-code",
      tdClass: "hn-inbound-code",
      cell: (row) => {
        const code = row.code ?? copy.unknownCode;
        return canUpdate ? (
          <button
            type="button"
            title={code}
            disabled={!canOpenEditor}
            onClick={() => setForm({ supplier: row })}
          >
            {code}
          </button>
        ) : (
          <strong>{code}</strong>
        );
      },
    },
    {
      key: "name",
      label: copy.name,
      thClass: "hn-ncc-col-name",
      tdClass: "hn-ncc-name",
      cell: (row) => row.name,
    },
    {
      key: "description",
      label: copy.description,
      thClass: "hn-ncc-col-description",
      cell: (row) => (
        <span
          className={row.description ? "hn-ncc-description" : "hn-ncc-muted"}
          title={row.description ?? undefined}
        >
          {row.description ?? copy.noDescription}
        </span>
      ),
    },
    {
      key: "status",
      label: copy.status,
      thClass: "hn-ncc-col-status",
      cell: (row) => (
        <span
          className={`hn-inbound-status${row.status === "ACTIVE" ? " hn-inbound-status--posted" : ""}`}
        >
          <i />
          {row.status === "ACTIVE" ? copy.active : copy.inactive}
        </span>
      ),
    },
    {
      key: "updated",
      label: copy.updated,
      thClass: "hn-ncc-col-updated",
      tdClass: "hn-inbound-posting-cell hn-ncc-updated",
      cell: (row) => <UpdatedAt value={row.updated_at} locale={locale} />,
    },
  ];
  const orderedColumns = pins.order
    .map((key) => columns.find((column) => column.key === key))
    .filter((column): column is (typeof columns)[number] => Boolean(column));

  return (
    <div
      ref={pageRef}
      className="hn-mvp-source-screen hn-inbound-list hn-directory-list hn-supplier-list"
      data-screen="NCC-01"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{copy.title}</h1>
        </div>
        {canCreate ? (
          <div className="hn-inbound-header-actions">
            <ActionButton
              kind="create"
              icon={<UiIcon name="plus" />}
              className="hn-inbound-create"
              onClick={() => setForm({})}
              disabled={!online}
            >
              {copy.create}
            </ActionButton>
          </div>
        ) : !canUpdate ? (
          <span className="hn-ncc-muted">{copy.readonly}</span>
        ) : null}
      </header>
      {!online && (
        <div role="status" className="hn-ncc-notice">
          {copy.offline}
        </div>
      )}
      <section className="hn-inbound-search-panel" aria-label={copy.filters}>
        <div className="hn-inbound-filters">
          <div className="hn-inbound-filter hn-inbound-search">
            <div className="hn-inbound-search-field">
              <UiIcon name="search" />
              <UiTextField
                fullWidth
                value={keyword}
                placeholder={copy.searchPlaceholder}
                slotProps={{
                  htmlInput: { "aria-label": copy.search, maxLength: 200 },
                }}
                onChange={(event) => {
                  setKeyword(event.target.value);
                  setPage(1);
                }}
              />
              {keyword ? (
                <button
                  type="button"
                  className="hn-inbound-search-clear"
                  aria-label={t("shared.table.clearSearch")}
                  onClick={() => {
                    setKeyword("");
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
              fullWidth
              aria-label={copy.status}
              filterLabel={copy.status}
              menuClassName="hn-inbound-menu"
              value={status}
              onChange={(value) => {
                setStatus(value as SupplierStatus);
                setPage(1);
              }}
              options={[
                { value: "ACTIVE", label: copy.active },
                { value: "INACTIVE", label: copy.inactive },
              ]}
            />
          </div>
          {hasFilters ? (
            <button
              type="button"
              className="hn-inbound-clear-filters"
              onClick={clearFilters}
            >
              {copy.reset}
            </button>
          ) : null}
        </div>
      </section>
      <section className="hn-inbound-list-card" aria-label={copy.title}>
        {query.error ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={query.error}
              title={copy.error}
              onRetry={refresh}
            />
          </div>
        ) : null}
        <div
          className={`hn-inbound-table-region${loading ? " is-loading" : ""}`}
          aria-busy={busy}
        >
          {loading ? (
            <div
              className="hn-inbound-loading"
              role="status"
              {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
            >
              {copy.loading}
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
                    sortable={column.key !== "index"}
                    sortState={sortState}
                    onSort={setSort}
                    pinned={pins.isPinned(column.key)}
                    pinEdge={pins.lastPinned === column.key}
                    onPin={pins.pin}
                    onUnpin={pins.unpin}
                  />
                ))}
                {canUpdate ? (
                  <th className="hn-inbound-col-actions hn-col-pinned-right">
                    {t("shared.table.actionsColumn")}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row, index) => (
                <tr
                  key={row.id}
                  {...rowActivationProps(
                    () => setForm({ supplier: row }),
                    canOpenEditor,
                  )}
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
                  {canUpdate ? (
                    <td className="hn-inbound-actions-cell hn-col-pinned-right">
                      <div className="hn-inbound-row-view">
                        <button
                          type="button"
                          aria-label={`${copy.editAction} ${row.code ?? row.name}`}
                          disabled={!canOpenEditor || busy}
                          onClick={() => setForm({ supplier: row })}
                        >
                          {copy.editAction}
                        </button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
          {result && !sortedRows.length && !query.error ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name="document" size="lg" />
              <strong>{hasFilters ? copy.noResults : copy.empty}</strong>
              <span>{hasFilters ? copy.noResultsHelp : copy.emptyHelp}</span>
            </div>
          ) : null}
        </div>
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {copy.showing} {total ? offset + 1 : 0} –{" "}
              {offset + sortedRows.length} / {total.toLocaleString(locale)}{" "}
              {copy.unit}
            </span>
            <UiSelect
              kind="page-size"
              aria-label={copy.size}
              menuClassName="hn-inbound-menu"
              value={perPage}
              onChange={(value) => {
                setPerPage(Number(value));
                setPage(1);
              }}
              options={TABLE_PAGE_SIZE_OPTIONS.map((size) => ({
                value: size,
                label: t("shared.table.perPage", { size }),
              }))}
            />
          </div>
          <div className="hn-inbound-pagination-controls">
            <UiPagination
              page={page}
              pageSize={perPage}
              total={total}
              onPageChange={setPage}
              showTotal={false}
              disabled={busy || !online}
            />
          </div>
        </footer>
      </section>
      {form && (form.supplier ? canUpdate : canCreate) && (
        <SupplierForm
          key={form.supplier?.id ?? "new"}
          supplier={form.supplier}
          online={online}
          onClose={() => setForm(null)}
          onReload={closeAndRefresh}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}

function SupplierForm({
  supplier,
  online,
  onClose,
  onReload,
  onSaved,
}: {
  supplier?: Supplier;
  online: boolean;
  onClose: () => void;
  onReload: (checkCreation?: SupplierPayload) => void;
  onSaved: (row: Supplier, created: boolean) => void;
}) {
  const t = useT();
  const { copy } = useSupplierCopy();
  const { confirm, confirmDialog } = useUiConfirm();
  const [name, setName] = useState(supplier?.name ?? "");
  const [description, setDescription] = useState(supplier?.description ?? "");
  const [status, setStatus] = useState<SupplierStatus>(
    supplier?.status ?? "ACTIVE",
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const mutation = useMutation({
    retry: false,
    onError: () => {
      /* The form owns persistent error feedback. */
    },
    mutationFn: () =>
      supplier
        ? updateSupplier(supplier.id, supplier.version, {
            name: name.trim(),
            status,
            description: description.trim() || null,
          })
        : createSupplier({
            name: name.trim(),
            status,
            description: description.trim() || null,
          }),
  });
  const dirty =
    name !== (supplier?.name ?? "") ||
    description !== (supplier?.description ?? "") ||
    status !== (supplier?.status ?? "ACTIVE");
  const requestClose = async () => {
    if (mutation.isPending) return;
    if (dirty) {
      const accepted = await confirm({
        title: copy.discardTitle,
        content: copy.discard,
        confirmText: copy.discardConfirm,
        cancelText: copy.keepEditing,
        tone: "danger",
      });
      if (!accepted) return;
    }
    onClose();
  };
  const close = () => {
    void requestClose();
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (mutation.isPending || blocked || !online) return;
    if (!name.trim() || [...name.trim()].length > 200) {
      setErrors({ name: !name.trim() ? copy.nameRequired : copy.nameLong });
      return;
    }
    if ([...description.trim()].length > SUPPLIER_DESCRIPTION_MAX_LENGTH) {
      setErrors({ description: copy.descriptionLong });
      return;
    }
    setErrors({});
    setMessage(null);
    try {
      onSaved(await mutation.mutateAsync(), !supplier);
    } catch (error) {
      const statusCode = (error as { response?: { status?: number } } | null)
        ?.response?.status;
      if (statusCode === 412) {
        setBlocked(true);
        setMessage(copy.stale);
      } else if (!supplier && (statusCode === undefined || statusCode >= 500)) {
        setBlocked(true);
        setMessage(copy.ambiguous);
      } else {
        const resolved = resolveFormErrors(error, [
          "name",
          "description",
          "status",
        ]);
        setErrors(resolved.fieldErrors);
        setMessage(resolved.message);
      }
    }
  };
  return (
    <UiDialog
      open
      title={supplier ? copy.edit : copy.create}
      onClose={close}
      closeButton={{
        label: t("common.close"),
        onClick: close,
        disabled: mutation.isPending,
      }}
      className="hn-ncc-dialog"
      actions={
        <>
          <ActionButton
            kind="cancel"
            appearance="tonal"
            onClick={close}
            disabled={mutation.isPending}
          >
            {copy.cancel}
          </ActionButton>
          {blocked && (
            <ActionButton
              kind="refresh"
              onClick={() =>
                onReload(
                  supplier
                    ? undefined
                    : {
                        name: name.trim(),
                        status,
                        description: description.trim() || null,
                      },
                )
              }
            >
              {copy.reloadClose}
            </ActionButton>
          )}
          <ActionButton
            kind="save"
            className="hn-ncc-primary"
            type="submit"
            form="supplier-form"
            loading={mutation.isPending}
            disabled={!online || blocked}
          >
            {supplier ? copy.saveEdit : copy.saveCreate}
          </ActionButton>
        </>
      }
    >
      <form
        id="supplier-form"
        className="hn-ncc-form"
        onSubmit={(event) => {
          void submit(event);
        }}
        noValidate
      >
        {message && (
          <div className="hn-ncc-notice hn-ncc-error" role="alert">
            {message}
          </div>
        )}
        {!online && (
          <div className="hn-ncc-notice" role="status">
            {copy.offline}
          </div>
        )}
        <UiTextField
          label={copy.code}
          value={
            supplier ? (supplier.code ?? copy.unknownCode) : copy.automatic
          }
          fullWidth
          slotProps={{ input: { readOnly: true } }}
          helperText={copy.codeHelp}
        />
        <UiTextField
          autoFocus
          required
          label={copy.name}
          value={name}
          fullWidth
          onChange={(event) => {
            setName(event.target.value);
            setErrors((previous) => ({ ...previous, name: "" }));
          }}
          error={Boolean(errors.name)}
          helperText={errors.name}
          disabled={mutation.isPending}
          slotProps={{ htmlInput: { maxLength: 200 } }}
        />
        <UiTextField
          label={copy.description}
          value={description}
          fullWidth
          multiline
          rows={3}
          onChange={(event) => {
            setDescription(event.target.value);
            setErrors((previous) => ({ ...previous, description: "" }));
          }}
          error={Boolean(errors.description)}
          helperText={errors.description || copy.descriptionHelp}
          disabled={mutation.isPending}
          slotProps={{
            htmlInput: { maxLength: SUPPLIER_DESCRIPTION_MAX_LENGTH },
          }}
        />
        <UiSelect
          label={copy.status}
          value={status}
          onChange={(value) => setStatus(value as SupplierStatus)}
          fullWidth
          disabled={mutation.isPending}
          error={Boolean(errors.status)}
          helperText={errors.status}
          options={[
            { value: "ACTIVE", label: copy.active },
            { value: "INACTIVE", label: copy.inactive },
          ]}
        />
      </form>
      {confirmDialog}
    </UiDialog>
  );
}
