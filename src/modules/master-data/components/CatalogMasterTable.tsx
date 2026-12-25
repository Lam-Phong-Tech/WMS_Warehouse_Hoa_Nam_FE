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
import { useT } from "@/shared/i18n/useT";
import {
  catalogMasterHasMisa,
  catalogMasterSupportsBrand,
  type CatalogMasterKind,
  type CatalogMasterRecord,
} from "@/modules/master-data/services/catalog-master.service";
import { isMisaPendingOverdue } from "@/modules/master-data/services/misa-pending";

const MISA_STATE_LABELS = {
  LINKED: "masterData.catalog.misaLinked",
  PENDING: "masterData.catalog.misaPending",
  MISSING: "masterData.catalog.misaMissing",
} as const;
const DEFAULT_PINNED = ["index", "code"] as const;
const UNSORTABLE = ["index", "misa"];

interface Column {
  key: string;
  label: string;
  thClass: string;
  tdClass?: string;
  cell: (record: CatalogMasterRecord) => ReactNode;
}

const Empty = ({ children = "—" }: { children?: ReactNode }) => (
  <span className="hn-catalog-muted">{children}</span>
);

function Status({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={`hn-inbound-status${active ? " hn-inbound-status--posted" : ""}`}
    >
      <i />
      {children}
    </span>
  );
}

/**
 * Bảng của một tab Danh mục sản phẩm, theo khung bảng Phiếu nhập kho (inbound-list.css).
 * Mỗi tab một bộ cột: màn cha đặt `key={kind}` để sắp xếp và ghim cột nạp lại theo tab.
 */
export function CatalogMasterTable({
  kind,
  codeLabel,
  nameLabel,
  rows,
  offset,
  brandNames,
  onEdit,
  renderActions,
}: {
  kind: CatalogMasterKind;
  codeLabel: string;
  nameLabel: string;
  rows: CatalogMasterRecord[];
  /** Số dòng của các trang trước. */
  offset: number;
  brandNames: ReadonlyMap<string, string>;
  /** Bỏ trống khi không được sửa. */
  onEdit?: (record: CatalogMasterRecord) => void;
  /** Bỏ trống khi không có thao tác nào: bảng không có cột Chức năng. */
  renderActions?: (record: CatalogMasterRecord) => ReactNode;
}) {
  const t = useT();
  const brandName = (record: CatalogMasterRecord) =>
    record.brand_id ? brandNames.get(record.brand_id) : undefined;
  const { sortedRows, sortState, setSort, originalIndexOf } = useClientSort(
    rows,
    {
      code: (record) => record.code,
      name: (record) => record.name,
      brand: brandName,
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
      label: codeLabel,
      thClass: "hn-catalog-col-code",
      tdClass: "hn-inbound-code",
      cell: (record) =>
        onEdit ? (
          <button
            type="button"
            title={record.code}
            onClick={() => onEdit(record)}
          >
            {record.code}
          </button>
        ) : (
          <strong>{record.code}</strong>
        ),
    },
  ];
  // Đơn vị tính chỉ có tên, đã nằm ở cột đầu.
  if (kind !== "UNIT")
    columns.push({
      key: "name",
      label: nameLabel,
      thClass: "hn-catalog-col-name",
      tdClass: "hn-catalog-name",
      cell: (record) => record.name,
    });
  if (catalogMasterSupportsBrand(kind))
    columns.push({
      key: "brand",
      label: t("masterData.catalog.brand"),
      thClass: "hn-catalog-col-brand",
      // KHÔNG rơi xuống brand_id (UUID) khi chưa tra ra tên hãng.
      cell: (record) => brandName(record) ?? <Empty />,
    });
  columns.push({
    key: "description",
    label: t("masterData.common.description"),
    thClass: "hn-catalog-col-description",
    cell: (record) =>
      record.description ? (
        <TruncatedText lines={2} maxWidth={420}>
          {record.description}
        </TruncatedText>
      ) : (
        <Empty />
      ),
  });
  if (catalogMasterHasMisa(kind))
    columns.push({
      key: "misa",
      label: t("masterData.catalog.misaColumn"),
      thClass: "hn-catalog-col-misa",
      cell: (record) =>
        record.misa?.length ? (
          <span className="hn-catalog-misa">
            {record.misa.map((link) => {
              const overdue = isMisaPendingOverdue(link);
              return (
                <span
                  key={link.connection}
                  title={
                    overdue
                      ? t("masterData.catalog.misaOverdueHint")
                      : undefined
                  }
                >
                  <Status active={link.state === "LINKED"}>
                    {link.connection} ·{" "}
                    {t(
                      overdue
                        ? "masterData.catalog.misaOverdue"
                        : MISA_STATE_LABELS[link.state],
                    )}
                  </Status>
                </span>
              );
            })}
          </span>
        ) : (
          <Empty>{t("masterData.catalog.misaNone")}</Empty>
        ),
    });
  columns.push({
    key: "status",
    label: t("masterData.status.label"),
    thClass: "hn-catalog-col-status",
    cell: (record) => (
      <Status active={record.status === "ACTIVE"}>
        {businessLabel(
          MASTER_STATUS_LABELS,
          record.status,
          t("masterData.status.other"),
        )}
      </Status>
    ),
  });

  const tableRef = useRef<HTMLTableElement>(null);
  const pins = usePinnedColumns(
    `hn.catalog.${kind}.pinnedColumns`,
    columns.map((column) => column.key),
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
              sortable={!UNSORTABLE.includes(column.key)}
              sortState={sortState}
              onSort={setSort}
              pinned={pins.isPinned(column.key)}
              pinEdge={pins.lastPinned === column.key}
              onPin={pins.pin}
              onUnpin={pins.unpin}
            />
          ))}
          {renderActions ? (
            <th className="hn-inbound-col-actions hn-col-pinned-right">
              {t("shared.table.actionsColumn")}
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {sortedRows.map((record) => (
          <tr
            key={record.id}
            {...rowActivationProps(() => onEdit?.(record), Boolean(onEdit))}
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
            {renderActions ? (
              <td className="hn-inbound-actions-cell hn-col-pinned-right">
                <div className="hn-inbound-row-view">
                  {renderActions(record)}
                </div>
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
