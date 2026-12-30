import { useMemo, useRef, type ReactNode } from "react";
import { UiIcon } from "@/shared/ui";
import { ColumnMenuTh } from "@/shared/components/data-display/ColumnMenuTh";
import { SkuThumbnail } from "@/shared/components/data-display/SkuThumbnail";
import {
  pinnedCellProps,
  usePinnedColumns,
  usePinnedOffsets,
} from "@/shared/components/data-display/usePinnedColumns";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import type {
  ClientSortState,
  SortDirection,
} from "@/shared/components/data-display/useClientSort";
import {
  WARRANTY_IDENTIFICATION_STATUS_SHORT_LABELS,
  WARRANTY_STATUS_LABELS,
  warrantyPiiText,
} from "@/modules/warranty/constants";
import type { WarrantyCase } from "@/modules/warranty/types";
import { businessLabel } from "@/shared/constants/business-labels";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import { useT, tStatic as tUi } from "@/shared/i18n/useT";
import { formatDate } from "@/shared/utils/format-date";

const COLUMN_KEYS = [
  "index",
  "received",
  "code",
  "product",
  "serial",
  "customer",
  "due",
] as const;
type ColumnKey = (typeof COLUMN_KEYS)[number];

const dueDate = (row: WarrantyCase) =>
  row.expected_completion_date ||
  row.estimated_completion_date ||
  row.expected_return_at;
const serialOf = (row: WarrantyCase) =>
  row.serial_number || row.item_code || row.temporary_item_code || "";
const defectOf = (row: WarrantyCase) =>
  (row.defects ?? [])
    .map((defect) => defect.defect_name)
    .filter(Boolean)
    .join(", ") ||
  row.defect ||
  row.reported_defect ||
  "";
const dateText = (value?: string) => formatDate(value).replaceAll("-", "/");

/** Cột sắp được trong trang đang xem; "defect" và "identification" chọn ở bộ lọc. */
const SORT_ACCESSORS: Record<string, (row: WarrantyCase) => string> = {
  received: (row) => row.received_at || "",
  code: (row) => row.case_code || "",
  product: (row) => row.sku || row.sku_name || "",
  serial: serialOf,
  customer: (row) => row.customer_name || "",
  due: (row) => dueDate(row) || "",
  defect: (row) => row.defect_code || row.defect || "",
  identification: (row) => row.identification_type || "",
};

/** Bảng hồ sơ bảo hành, cùng kiểu với danh sách phiếu nhập kho. */
export function WarrantyListTable({
  rows,
  offset,
  sortState,
  onSort,
  canViewPii,
  onOpen,
}: {
  rows: WarrantyCase[];
  offset: number;
  sortState: ClientSortState;
  onSort: (key: string, direction: SortDirection) => void;
  canViewPii: boolean;
  onOpen: (id: string) => void;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  const tableRef = useRef<HTMLTableElement>(null);
  const pins = usePinnedColumns("hn.warranty.list.pinnedColumns", COLUMN_KEYS, [
    "index",
    "received",
    "code",
  ]);
  usePinnedOffsets(tableRef, pins.pinned);
  const sortedRows = useMemo(() => {
    const accessor = SORT_ACCESSORS[sortState.key ?? ""];
    if (!accessor || !sortState.direction) return rows;
    const sign = sortState.direction === "asc" ? 1 : -1;
    return [...rows].sort(
      (a, b) =>
        sign *
        accessor(a).localeCompare(accessor(b), "vi", {
          numeric: true,
          sensitivity: "base",
        }),
    );
  }, [rows, sortState.key, sortState.direction]);

  const columns: Record<
    ColumnKey,
    {
      label: string;
      thClass?: string;
      tdClass?: string;
      cell: (row: WarrantyCase, index: number) => ReactNode;
    }
  > = {
    index: {
      label: "#",
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (_row, index) => offset + index + 1,
    },
    received: {
      label: copy("Ngày tiếp nhận", "Received"),
      thClass: "hn-warranty-col-date",
      cell: (row) => dateText(row.received_at),
    },
    code: {
      label: tUi("updatedUi.text_7f401d2e3891"),
      thClass: "hn-inbound-col-code",
      tdClass: "hn-inbound-code",
      cell: (row) => (
        <>
          <button
            type="button"
            title={row.case_code}
            onClick={() => onOpen(row.id)}
          >
            {row.case_code || EMPTY_TEXT}
          </button>
          <div className="hn-inbound-code-status hn-warranty-badges">
            <span
              className={`hn-inbound-status hn-warranty-status--${row.status.toLowerCase()}`}
            >
              <i />
              {/* Trạng thái lạ (BE thêm enum mới) phải ra "Chưa xác định". */}
              {businessLabel(WARRANTY_STATUS_LABELS, row.status)}
            </span>
            {row.identification_type === "TEMP_ONLY" ? (
              <span className="hn-inbound-status hn-inbound-status--short">
                <i />
                {businessLabel(
                  WARRANTY_IDENTIFICATION_STATUS_SHORT_LABELS,
                  row.identification_type,
                  EMPTY_TEXT,
                )}
              </span>
            ) : null}
          </div>
        </>
      ),
    },
    product: {
      label: tUi("updatedUi.text_82730807e057"),
      thClass: "hn-warranty-col-product",
      cell: (row) => (
        <div className="hn-warranty-product">
          {row.image_url ? (
            <SkuThumbnail
              url={row.image_url}
              name={row.sku_name || row.sku}
              size={40}
            />
          ) : (
            <span className="hn-warranty-product__icon" aria-hidden="true">
              <UiIcon name="cube" />
            </span>
          )}
          <div>
            <b>
              {row.sku ||
                row.sku_name ||
                (row.identification_type === "TEMP_ONLY"
                  ? t("warranty.list.manualDescription")
                  : EMPTY_TEXT)}
            </b>
            <small title={defectOf(row) || undefined}>
              {(row.sku && row.sku_name) ||
                (row.sku ? "" : row.manual_product_description)}
            </small>
          </div>
        </div>
      ),
    },
    serial: {
      label: copy("Mã máy", "Machine code"),
      thClass: "hn-warranty-col-serial",
      cell: (row) => serialOf(row) || EMPTY_TEXT,
    },
    customer: {
      label: t("warranty.list.colCustomer"),
      thClass: "hn-inbound-col-supplier",
      tdClass: "hn-warranty-customer",
      // §13.8: che lại ở tầng hiển thị, không tin dữ liệu đã được che sẵn.
      cell: (row) => (
        <>
          <span>
            {warrantyPiiText(row.customer_name, canViewPii, "name") ||
              EMPTY_TEXT}
          </span>
          <small>
            {warrantyPiiText(row.customer_phone, canViewPii, "phone")}
          </small>
        </>
      ),
    },
    due: {
      label: tUi("updatedUi.text_61151ea4d85c"),
      thClass: "hn-warranty-col-date",
      cell: (row) => dateText(dueDate(row)),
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

  return (
    <table
      className="hn-inbound-table"
      ref={tableRef}
      aria-label={tUi("updatedUi.text_158cb245bd0c")}
    >
      <thead>
        <tr>
          {order.map((key) => (
            <ColumnMenuTh
              key={key}
              colKey={key}
              label={columns[key].label}
              className={columns[key].thClass}
              sortable={key !== "index"}
              sortState={sortState}
              onSort={onSort}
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
          <tr key={row.id} {...rowActivationProps(() => onOpen(row.id))}>
            {order.map((key) => (
              <td key={key} {...cellProps(key)}>
                {columns[key].cell(row, index)}
              </td>
            ))}
            <td className="hn-inbound-actions-cell hn-col-pinned-right">
              <div className="hn-inbound-row-view">
                <button type="button" onClick={() => onOpen(row.id)}>
                  {copy("Xem", "View")}
                </button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
