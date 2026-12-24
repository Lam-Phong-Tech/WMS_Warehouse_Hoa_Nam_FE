/**
 * Bảng "Định mức tồn kho" của SKU: dòng đầu là mức chung, mỗi dòng sau là một kho.
 * Ô trống của kho hiện mờ mức chung. Form SKU giữ state và lưu cùng nút "Lưu SKU";
 * không truyền `onGeneralChange`/`onWarehouseChange` thì bảng chỉ để xem.
 */
import { ActionButton } from "@/shared/components/actions";
import { UiNumberField } from "@/shared/ui";
import { NUMBER_RULES } from "@/shared/validation/number-rules";
import {
  effectiveStockPair,
  stockErrorKey,
  stockPairOf,
  useSkuStockLevels,
  type StockEdits,
  type StockPair,
  type WarehouseStockLevel,
} from "./sku-stock-levels";
import "./sku-stock-levels.css";

type Copy = (vi: string, en: string) => string;
type Side = keyof StockPair;
const SIDES = ["min", "max"] as const;
const format = (value: string) => {
  const number = Number(value);
  return value.trim() === "" || Number.isNaN(number)
    ? "—"
    : number.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
};

export function SkuStockLevelTable({
  general,
  levels,
  edits = {},
  errors = {},
  loading = false,
  failed = false,
  onRetry,
  disabled = false,
  onGeneralChange,
  onWarehouseChange,
  copy,
}: {
  general: StockPair;
  levels: WarehouseStockLevel[];
  edits?: StockEdits;
  /** `minStock`/`maxStock` cho mức chung, `stock.<kho>.<min|max>` cho từng kho. */
  errors?: Record<string, string>;
  loading?: boolean;
  failed?: boolean;
  onRetry?: () => void;
  disabled?: boolean;
  onGeneralChange?: (next: StockPair) => void;
  onWarehouseChange?: (warehouseId: string, next: StockPair) => void;
  copy: Copy;
}) {
  const label = {
    min: copy("Tồn tối thiểu", "Min stock"),
    max: copy("Tồn tối đa", "Max stock"),
  };
  const field = (
    /** null = mức chung. */
    warehouseId: string | null,
    name: string,
    side: Side,
    pair: StockPair,
    error: string | undefined,
    placeholder: string,
    change: ((next: StockPair) => void) | undefined,
  ) => {
    const id = warehouseId
      ? `sku-stock-${warehouseId}-${side}`
      : `sku-${side}-stock`;
    return change ? (
      <UiNumberField
        id={id}
        fullWidth
        value={pair[side]}
        rule={side === "min" ? NUMBER_RULES.stockMin : NUMBER_RULES.stockMax}
        placeholder={placeholder}
        disabled={disabled}
        error={Boolean(error)}
        helperText={error}
        slotProps={{
          htmlInput: { "aria-label": `${label[side]} – ${name}` },
        }}
        onChange={(value) => change({ ...pair, [side]: value })}
      />
    ) : pair[side].trim() ? (
      format(pair[side])
    ) : (
      <span className="hn-sku-stock-empty">{placeholder}</span>
    );
  };
  const applied = (own: StockPair, isGeneral: boolean) => {
    const pair = isGeneral ? own : effectiveStockPair(own, general);
    if (!pair.min.trim() && !pair.max.trim())
      return (
        <span className="hn-sku-stock-empty">
          {copy("Chưa đặt định mức", "No stock level set")}
        </span>
      );
    const source = isGeneral
      ? ""
      : own.min.trim() && own.max.trim()
        ? copy("Đặt riêng", "Set for this warehouse")
        : own.min.trim()
          ? copy("Tối thiểu đặt riêng", "Own minimum")
          : own.max.trim()
            ? copy("Tối đa đặt riêng", "Own maximum")
            : copy("Theo mức chung", "Shared level");
    return (
      <>
        <span className="hn-sku-stock-applied">
          {format(pair.min)} – {format(pair.max)}
        </span>
        {source ? <small>{source}</small> : null}
      </>
    );
  };
  const generalName = copy("Mức chung", "Shared level");
  const notSet = copy("Chưa đặt", "Not set");

  return (
    <>
      <div className="hn-sku-stock-frame">
        <table
          className={`hn-sku-stock-table${onGeneralChange ? "" : " is-readonly"}`}
        >
          <thead>
            <tr>
              <th>{copy("Kho", "Warehouse")}</th>
              <th>{label.min}</th>
              <th>{label.max}</th>
              <th>{copy("Đang áp dụng", "In effect")}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="hn-sku-stock-general">
              <td>
                <b>{generalName}</b>
                <small>
                  {copy(
                    "Cho từng kho chưa đặt riêng",
                    "For each warehouse without its own level",
                  )}
                </small>
                <small>
                  {copy("Gửi MISA: tồn tối thiểu", "Sent to MISA: min stock")}
                </small>
              </td>
              {SIDES.map((side) => (
                <td key={side}>
                  {field(
                    null,
                    generalName,
                    side,
                    general,
                    errors[`${side}Stock`],
                    notSet,
                    onGeneralChange,
                  )}
                </td>
              ))}
              <td>{applied(general, true)}</td>
            </tr>
            {levels.map((level) => {
              const own = stockPairOf(level, edits);
              const name = level.warehouse_name || level.warehouse_code;
              const change =
                onWarehouseChange && level.can_write !== false
                  ? (next: StockPair) =>
                      onWarehouseChange(level.warehouse_id, next)
                  : undefined;
              return (
                <tr key={level.warehouse_id}>
                  <td>
                    <b>{name}</b>
                    {level.warehouse_code && level.warehouse_code !== name ? (
                      <small>{level.warehouse_code}</small>
                    ) : null}
                    {onWarehouseChange && level.can_write === false ? (
                      <small>{copy("Chỉ xem", "View only")}</small>
                    ) : null}
                  </td>
                  {SIDES.map((side) => {
                    const error =
                      errors[stockErrorKey(level.warehouse_id, side)];
                    return (
                      <td key={side}>
                        {field(
                          level.warehouse_id,
                          name,
                          side,
                          own,
                          error,
                          general[side].trim() ? format(general[side]) : notSet,
                          change,
                        )}
                        {!change && error ? (
                          <small className="hn-sku-stock-error">{error}</small>
                        ) : null}
                      </td>
                    );
                  })}
                  <td>{applied(own, false)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {loading ? (
        <p className="hn-sku-stock-note" role="status">
          {copy("Đang tải danh sách kho…", "Loading warehouses…")}
        </p>
      ) : failed ? (
        <div className="hn-sku-stock-note" role="alert">
          {copy(
            "Không tải được định mức theo kho.",
            "Could not load warehouse stock levels.",
          )}{" "}
          {onRetry ? (
            <ActionButton kind="refresh" onClick={onRetry}>
              {copy("Thử lại", "Retry")}
            </ActionButton>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/** Bản chỉ xem trong ngăn chi tiết SKU. */
export function SkuStockLevelSummary({
  skuId,
  general,
  copy,
}: {
  skuId: string;
  general: StockPair;
  copy: Copy;
}) {
  const stock = useSkuStockLevels(skuId);
  const title = copy("Định mức tồn kho", "Stock levels");
  return (
    <section className="hn-sku-detail-section" aria-label={title}>
      <h3>{title.toUpperCase()}</h3>
      <SkuStockLevelTable
        general={general}
        levels={stock.levels}
        loading={stock.loading}
        failed={stock.failed}
        onRetry={stock.refetch}
        copy={copy}
      />
    </section>
  );
}
