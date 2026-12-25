/**
 * Danh sách hàng hóa MISA chưa đồng bộ của trang Vật tư hàng hóa (GĐ5 kế hoạch MISA ở BE).
 * Mỗi dòng là một mã VTHH gộp qua HN/HCM. "Tạo SKU" mở drawer Thêm SKU đã điền
 * sẵn; chọn nhiều dòng thì tạo SKU nháp, người dùng bổ sung Hãng/Dòng SP sau.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import { ColumnMenuTh } from "@/shared/components/data-display/ColumnMenuTh";
import { useClientSort } from "@/shared/components/data-display/useClientSort";
import {
  pinnedCellProps,
  usePinnedColumns,
  usePinnedOffsets,
} from "@/shared/components/data-display/usePinnedColumns";
import {
  Checkbox,
  UiAlert,
  UiPagination,
  UiSelect,
  UiTextField,
  useUiConfirm,
} from "@/shared/ui";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { localizedEnglish } from "@/shared/i18n/localized-english";
import { useT } from "@/shared/i18n/useT";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import {
  useBulkCreateFromMisa,
  useMisaUnlinkedItems,
} from "@/modules/master-data/hooks/use-sku-misa";
import type {
  MisaBulkCreateResult,
  MisaUnlinkedItem,
} from "@/modules/master-data/services/sku-misa.service";
import "./sku-misa.css";

type Copy = (vi: string, en: string) => string;

/** BE nhận tối đa 50 VTHH mỗi lần tạo. */
const BULK_LIMIT = 50;
const PAGE_SIZES = [20, 50, 100];
/** Ô chọn luôn ghim đầu bảng nên không nằm trong danh sách cột ghim được. */
const SELECT_KEY = "select";
const COLUMN_KEYS = [
  "index",
  "code",
  "name",
  "unit",
  "group",
  "sources",
  "price",
] as const;
type ColumnKey = (typeof COLUMN_KEYS)[number];
const DEFAULT_PINNED: ColumnKey[] = ["index", "code"];

function useCopy(): Copy {
  const language = useLanguageStore((state) => state.language);
  return (vi, en) => (language === "vi" ? vi : localizedEnglish(en));
}

function useDebounced<T>(value: T, delay = 300): T {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setCurrent(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return current;
}

const rowKey = (item: MisaUnlinkedItem) => item.code.toUpperCase();
const sourceNames = (item: MisaUnlinkedItem) =>
  item.sources.map((source) => source.connection).join(", ");

export function SkuMisaUnlinkedPanel({
  offline,
  onCreateFrom,
  onCreated,
}: {
  offline: boolean;
  /** Mở drawer Thêm SKU và điền từ VTHH của kết nối này. */
  onCreateFrom: (source: { connection: string; amis_id: string }) => void;
  /** Đã tạo SKU nháp: màn cha làm mới danh sách SKU. */
  onCreated: () => void;
}) {
  const copy = useCopy();
  const t = useT();
  const language = useLanguageStore((state) => state.language);
  const { confirm, confirmDialog } = useUiConfirm();
  const [keyword, setKeyword] = useState("");
  const q = useDebounced(keyword.trim());
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(PAGE_SIZES[0]);
  // Giữ cả VTHH để vẫn tạo được dòng đã chọn ở trang khác.
  const [selected, setSelected] = useState<Map<string, MisaUnlinkedItem>>(
    () => new Map(),
  );
  const [lastResult, setLastResult] = useState<MisaBulkCreateResult | null>(
    null,
  );
  const query = useMisaUnlinkedItems({ q, page, perPage }, true);
  const bulk = useBulkCreateFromMisa(onCreated);
  const rows = useMemo(() => query.data?.data ?? [], [query.data]);
  const total = query.data?.total ?? 0;
  const money = useMemo(
    () =>
      new Intl.NumberFormat(
        language === "vi" ? "vi-VN" : language === "zh" ? "zh-CN" : "en-US",
      ),
    [language],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Đổi từ khóa thì về trang đầu.
    setPage(1);
  }, [q]);

  const allOnPage =
    rows.length > 0 && rows.every((item) => selected.has(rowKey(item)));
  const toggle = (item: MisaUnlinkedItem, checked: boolean) =>
    setSelected((current) => {
      const next = new Map(current);
      if (checked) next.set(rowKey(item), item);
      else next.delete(rowKey(item));
      return next;
    });
  const togglePage = (checked: boolean) =>
    setSelected((current) => {
      const next = new Map(current);
      for (const item of rows) {
        if (checked) next.set(rowKey(item), item);
        else next.delete(rowKey(item));
      }
      return next;
    });

  const createSelected = async () => {
    const items = [...selected.values()];
    if (!items.length) return;
    if (items.length > BULK_LIMIT) {
      toast.warning(
        copy(
          `Mỗi lần tạo tối đa ${BULK_LIMIT} SKU. Hãy bỏ bớt dòng đã chọn.`,
          `You can create at most ${BULK_LIMIT} SKUs at a time.`,
        ),
      );
      return;
    }
    const confirmed = await confirm({
      title: copy(
        `Tạo ${items.length} SKU từ MISA?`,
        `Create ${items.length} SKUs from MISA?`,
      ),
      content: copy(
        "SKU được tạo với mã, tên, đơn vị tính, giá và thuế theo MISA và liên kết luôn với VTHH. Hãng, Nhóm hàng, Dòng sản phẩm, Nguồn điện để trống: SKU sẽ ở trạng thái Chờ hoàn thiện cho tới khi bạn bổ sung.",
        "SKUs get the MISA code, name, unit, prices and taxes and are linked right away. Brand, category, model and power source stay empty until you complete them.",
      ),
      confirmText: copy("Tạo SKU", "Create SKUs"),
    });
    if (!confirmed) return;
    try {
      const result = await bulk.mutateAsync(
        // VTHH có trên nhiều kết nối: tạo từ kết nối đầu, BE liên kết luôn các kết nối còn lại.
        items.map((item) => item.sources[0]),
      );
      setLastResult(result);
      const done = new Set(
        result.results
          .filter((item) => !item.error)
          .map((item) => `${item.connection}:${item.amis_id}`),
      );
      setSelected((current) => {
        const next = new Map(current);
        for (const [key, item] of current) {
          const source = item.sources[0];
          if (done.has(`${source.connection}:${source.amis_id.toLowerCase()}`))
            next.delete(key);
        }
        return next;
      });
      if (result.created) {
        toast.success(
          copy(
            `Đã tạo ${result.created} SKU từ MISA.`,
            `Created ${result.created} SKUs from MISA.`,
          ),
        );
      }
      if (result.failed) {
        toast.warning(
          copy(
            `${result.failed} VTHH chưa tạo được SKU — xem chi tiết phía trên bảng.`,
            `${result.failed} items were not created — see details above the table.`,
          ),
        );
      }
    } catch (error) {
      toast.error(getMutationErrorMessage(error));
    }
  };

  const columns: Record<
    ColumnKey,
    {
      label: string;
      className?: string;
      sortable: boolean;
      cell: (item: MisaUnlinkedItem, rowIndex: number) => ReactNode;
    }
  > = {
    index: {
      label: "#",
      className: "stt-col",
      sortable: false,
      cell: (_item, rowIndex) => (page - 1) * perPage + rowIndex + 1,
    },
    code: {
      label: copy("Mã MISA", "MISA code"),
      className: "code-col",
      sortable: true,
      cell: (item) => (
        <span className="hn-sku-misa-unlinked-code">{item.code}</span>
      ),
    },
    name: {
      label: copy("Tên VTHH", "Item name"),
      className: "name-col",
      sortable: true,
      cell: (item) => (
        <>
          {item.name}
          {item.inactive ? (
            <span className="hn-sku-misa-muted">
              {" "}
              · {copy("ngừng theo dõi", "inactive")}
            </span>
          ) : null}
        </>
      ),
    },
    unit: {
      label: copy("ĐVT", "Unit"),
      sortable: true,
      cell: (item) => item.unit_name ?? "—",
    },
    group: {
      label: copy("Nhóm VTHH", "Item group"),
      className: "group-col",
      sortable: true,
      cell: (item) => item.category_names ?? "—",
    },
    sources: {
      label: copy("Có trên", "On"),
      sortable: true,
      cell: (item) => sourceNames(item),
    },
    price: {
      label: copy("Giá bán 1", "Sale price 1"),
      className: "price-col",
      sortable: true,
      cell: (item) =>
        item.sale_price1 === null ? "—" : money.format(item.sale_price1),
    },
  };
  // Sắp xếp các dòng của trang đang xem, như Danh sách SKU.
  const sort = useClientSort(rows, {
    code: (item) => item.code,
    name: (item) => item.name,
    unit: (item) => item.unit_name,
    group: (item) => item.category_names,
    sources: sourceNames,
    price: (item) => item.sale_price1,
  });
  const pins = usePinnedColumns(
    "hn.sku.misaUnlinked.pinnedColumns",
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  const order = pins.order as ColumnKey[];
  const tableRef = useRef<HTMLTableElement>(null);
  usePinnedOffsets(tableRef, [SELECT_KEY, ...pins.pinned]);
  const selectCell = pinnedCellProps(SELECT_KEY, true, !pins.pinned.length);
  const selectClass = `select-col ${selectCell.className}`;

  const failures = lastResult?.results.filter((item) => item.error) ?? [];
  const warnings = lastResult?.results.filter((item) => item.warning) ?? [];

  return (
    <section
      className="hn-sku-misa-unlinked"
      aria-label={copy("Hàng hóa MISA chưa đồng bộ", "MISA items not synced")}
    >
      {confirmDialog}
      <div className="hn-sku-misa-unlinked-bar">
        <UiTextField
          className="hn-sku-misa-unlinked-search"
          placeholder={copy(
            "Tìm theo mã hoặc tên VTHH",
            "Search by item code or name",
          )}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          slotProps={{
            htmlInput: {
              "aria-label": copy(
                "Tìm VTHH chưa có SKU",
                "Search unlinked items",
              ),
            },
          }}
        />
        <ActionButton
          kind="create"
          className="hn-sku-primary"
          disabled={!selected.size || bulk.isPending || offline}
          loading={bulk.isPending}
          onClick={() => void createSelected()}
        >
          {copy(
            `Tạo ${selected.size} SKU từ mục đã chọn`,
            `Create ${selected.size} SKUs from selection`,
          )}
        </ActionButton>
      </div>

      {failures.length || warnings.length ? (
        <UiAlert tone={failures.length ? "warning" : "info"}>
          <ul className="hn-sku-misa-unlinked-result">
            {failures.map((item) => (
              <li key={`${item.connection}:${item.amis_id}`}>
                {item.sku_code ?? item.amis_id} ({item.connection}):{" "}
                {item.error?.message}
              </li>
            ))}
            {warnings.map((item) => (
              <li key={`w-${item.connection}:${item.amis_id}`}>
                {item.sku_code}: {item.warning}
              </li>
            ))}
          </ul>
        </UiAlert>
      ) : null}
      {query.isError ? (
        <UiAlert tone="error">{getMutationErrorMessage(query.error)}</UiAlert>
      ) : null}

      <div className="hn-sku-list-card">
        <div
          className="hn-sku-table-scroll"
          role="region"
          aria-label={copy(
            "Bảng VTHH chưa có SKU, cuộn ngang để xem đầy đủ",
            "Unlinked items table, scroll horizontally to view all columns",
          )}
          tabIndex={0}
          aria-busy={query.isLoading}
        >
          <table
            ref={tableRef}
            className="sku-table hn-sku-list-table hn-misa-unlinked-table"
          >
            <thead>
              <tr>
                <th {...selectCell} className={selectClass}>
                  <Checkbox
                    size="small"
                    checked={allOnPage}
                    indeterminate={
                      !allOnPage &&
                      rows.some((item) => selected.has(rowKey(item)))
                    }
                    disabled={!rows.length}
                    onChange={(event) => togglePage(event.target.checked)}
                    slotProps={{
                      input: {
                        "aria-label": copy(
                          "Chọn tất cả trên trang",
                          "Select all on page",
                        ),
                      },
                    }}
                  />
                </th>
                {order.map((key) => (
                  <ColumnMenuTh
                    key={key}
                    colKey={key}
                    label={columns[key].label}
                    className={columns[key].className}
                    sortable={columns[key].sortable}
                    sortState={sort.sortState}
                    onSort={sort.setSort}
                    pinned={pins.isPinned(key)}
                    pinEdge={pins.lastPinned === key}
                    onPin={pins.pin}
                    onUnpin={pins.unpin}
                  />
                ))}
                <th className="actions-col hn-col-pinned-right">
                  {t("shared.table.actionsColumn")}
                </th>
              </tr>
            </thead>
            <tbody>
              {sort.sortedRows.map((item) => (
                <tr key={rowKey(item)}>
                  <td {...selectCell} className={selectClass}>
                    <Checkbox
                      size="small"
                      checked={selected.has(rowKey(item))}
                      onChange={(event) => toggle(item, event.target.checked)}
                      slotProps={{
                        input: {
                          "aria-label": copy(
                            `Chọn ${item.code}`,
                            `Select ${item.code}`,
                          ),
                        },
                      }}
                    />
                  </td>
                  {order.map((key) => {
                    const pin = pinnedCellProps(
                      key,
                      pins.isPinned(key),
                      pins.lastPinned === key,
                    );
                    return (
                      <td
                        key={key}
                        data-col={pin["data-col"]}
                        style={pin.style}
                        className={
                          [columns[key].className, pin.className]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                      >
                        {columns[key].cell(item, sort.originalIndexOf(item))}
                      </td>
                    );
                  })}
                  <td className="actions-col hn-col-pinned-right">
                    <button
                      type="button"
                      className="hn-sku-row-action"
                      disabled={offline || bulk.isPending}
                      onClick={() => onCreateFrom(item.sources[0])}
                    >
                      {copy("Tạo SKU", "Create SKU")}
                    </button>
                  </td>
                </tr>
              ))}
              {!rows.length ? (
                <tr>
                  <td
                    colSpan={COLUMN_KEYS.length + 2}
                    className="hn-sku-misa-unlinked-empty"
                  >
                    {query.isLoading
                      ? copy("Đang tải…", "Loading…")
                      : q
                        ? copy(
                            "Không có VTHH nào khớp từ khóa.",
                            "No items match the keyword.",
                          )
                        : copy(
                            "Mọi VTHH trên MISA đều đã có SKU. Bấm “Nhập dữ liệu” rồi chọn “Đồng bộ từ MISA” để cập nhật.",
                            "Every MISA item already has a SKU. Sync items from MISA to refresh.",
                          )}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="hn-sku-pagination">
          <div className="hn-sku-page-info">
            <span>
              {copy("Hiển thị", "Showing")}{" "}
              {total ? (page - 1) * perPage + 1 : 0}–
              {Math.min(page * perPage, total)} / {total} VTHH
              {selected.size
                ? ` · ${copy(`đã chọn ${selected.size}`, `${selected.size} selected`)}`
                : ""}
            </span>
            <UiSelect
              kind="page-size"
              aria-label={t("masterData.common.pageSizeAria")}
              value={perPage}
              onChange={(value) => {
                setPerPage(Number(value));
                setPage(1);
              }}
              menuClassName="hn-sku-menu"
              options={PAGE_SIZES.map((size) => ({
                value: size,
                label: t("shared.table.perPage", { size }),
              }))}
            />
          </div>
          <UiPagination
            page={page}
            pageSize={perPage}
            total={total}
            onPageChange={setPage}
            showTotal={false}
            disabled={query.isLoading}
          />
        </div>
      </div>
    </section>
  );
}
