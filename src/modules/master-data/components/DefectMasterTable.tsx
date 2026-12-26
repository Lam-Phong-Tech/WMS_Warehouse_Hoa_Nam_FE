import { useRef, type ReactNode } from "react";
import { ColumnMenuTh } from "@/shared/components/data-display/ColumnMenuTh";
import { TruncatedText } from "@/shared/components/data-display/TruncatedText";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { useClientSort } from "@/shared/components/data-display/useClientSort";
import {
  pinnedCellProps,
  usePinnedColumns,
  usePinnedOffsets,
} from "@/shared/components/data-display/usePinnedColumns";
import {
  MASTER_STATUS_LABELS,
  businessLabel,
} from "@/shared/constants/business-labels";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import type { DefectRecord } from "@/modules/master-data/types/mvp-master.types";

const DEFAULT_PINNED = ["index", "code"] as const;
const COLUMN_KEYS = ["index", "code", "name", "description", "status"] as const;

interface Column {
  key: (typeof COLUMN_KEYS)[number];
  label: string;
  thClass: string;
  tdClass?: string;
  cell: (record: DefectRecord) => ReactNode;
}

/** Bảng Danh mục bệnh / lỗi, theo khung bảng Phiếu nhập kho (inbound-list.css). */
export function DefectMasterTable({
  rows,
  offset,
  canEdit,
  disabled,
  onEdit,
}: {
  rows: DefectRecord[];
  /** Số dòng của các trang trước. */
  offset: number;
  canEdit: boolean;
  /** Đang tải hoặc dữ liệu có thể đã cũ: vẫn xem được nhưng chưa cho sửa. */
  disabled: boolean;
  onEdit: (record: DefectRecord) => void;
}) {
  const t = useT();
  const { sortedRows, sortState, setSort, originalIndexOf } = useClientSort(
    rows,
    {
      code: (record) => record.defect_code,
      name: (record) => record.defect_name,
      description: (record) => record.description,
      status: (record) => record.status,
    },
  );
  const columns: Column[] = [
    {
      key: "index",
      label: "#",
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (record) => offset + originalIndexOf(record) + 1,
    },
    {
      key: "code",
      label: t("masterData.defect.colCode"),
      thClass: "hn-defect-col-code",
      tdClass: "hn-inbound-code",
      cell: (record) =>
        canEdit ? (
          <button
            type="button"
            title={record.defect_code}
            disabled={disabled}
            onClick={() => onEdit(record)}
          >
            {record.defect_code}
          </button>
        ) : (
          <strong>{record.defect_code}</strong>
        ),
    },
    {
      key: "name",
      label: t("masterData.defect.colName"),
      thClass: "hn-defect-col-name",
      tdClass: "hn-defect-name",
      cell: (record) => record.defect_name,
    },
    {
      key: "description",
      label: t("masterData.common.description"),
      thClass: "hn-defect-col-description",
      cell: (record) =>
        record.description ? (
          <TruncatedText lines={2} maxWidth={520}>
            {record.description}
          </TruncatedText>
        ) : (
          <span className="hn-defect-muted">{EMPTY_TEXT}</span>
        ),
    },
    {
      key: "status",
      label: t("masterData.status.label"),
      thClass: "hn-defect-col-status",
      cell: (record) => (
        <span
          className={`hn-inbound-status${record.status === "ACTIVE" ? " hn-inbound-status--posted" : ""}`}
        >
          <i />
          {businessLabel(
            MASTER_STATUS_LABELS,
            record.status,
            t("masterData.status.other"),
          )}
        </span>
      ),
    },
  ];

  const tableRef = useRef<HTMLTableElement>(null);
  const pins = usePinnedColumns(
    "hn.defect.list.pinnedColumns",
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  usePinnedOffsets(tableRef, pins.pinned);
  const orderedColumns = pins.order
    .map((key) => columns.find((column) => column.key === key))
    .filter((column): column is Column => Boolean(column));

  return (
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
          {canEdit ? (
            <th className="hn-inbound-col-actions hn-col-pinned-right">
              {t("shared.table.actionsColumn")}
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {sortedRows.map((record) => (
          <tr
            key={record.defect_id}
            {...rowActivationProps(() => onEdit(record), canEdit && !disabled)}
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
                    [column.tdClass, pin.className].filter(Boolean).join(" ") ||
                    undefined
                  }
                >
                  {column.cell(record)}
                </td>
              );
            })}
            {canEdit ? (
              <td className="hn-inbound-actions-cell hn-col-pinned-right">
                <div className="hn-inbound-row-view">
                  <button
                    type="button"
                    aria-label={`${t("masterData.common.edit")}: ${record.defect_code}`}
                    disabled={disabled}
                    onClick={() => onEdit(record)}
                  >
                    {t("masterData.common.edit")}
                  </button>
                </div>
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
