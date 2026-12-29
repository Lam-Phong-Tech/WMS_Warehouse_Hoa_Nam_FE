import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import { UiAutocomplete, UiSelect } from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import { MisaAccountCombo } from "@/modules/inbound/components/InboundAccountField";
import { InboundPriceInput } from "@/modules/inbound/components/InboundPriceInput";
import {
  SkuCell,
  type InboundWarehouseChoice,
} from "@/modules/inbound/components/InboundLinesEditor";
import { LinesPager } from "@/modules/inbound/components/LinesPager";
import { useLinesScrollbar } from "@/modules/inbound/hooks/use-lines-scrollbar";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import {
  searchInvoiceCustomers,
  type CustomerOption,
  type DiscountKind,
  type GiftOption,
  type PendingGiftChoice,
  type SalesInvoiceLine,
  type SalesLineAccount,
  type SalesMisaAccounts,
} from "@/modules/sales/services/sales-invoice.service";
import {
  applySalesSku,
  newSalesLine,
  newSalesNote,
  VAT_CHOICES,
  type SalesLineDraft,
  type SalesLineErrors,
  type VatChoice,
} from "./sales-draft";
import "@/modules/inbound/components/inbound-lines-editor.css";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
const rateNumber = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const fmt = (value: number | null | undefined) =>
  value === null || value === undefined ? "" : number.format(value);

/** % chiết khấu gộp mà MISA nhận cho dòng này; di chuột thấy đủ số lẻ. */
function MisaRate({ line }: { line: SalesInvoiceLine | undefined }) {
  const copy = usePromotionCopy();
  const rate = line?.misa_discount_rate;
  if (rate === undefined || line?.is_gift) return null;
  return (
    <small className="hn-sales-lines__misa" title={`${rate}%`}>
      {copy("Gửi MISA", "Sent to MISA")}: <b>{rateNumber.format(rate)}%</b>
    </small>
  );
}

const ACCOUNT_FALLBACK: Record<SalesLineAccount, string[]> = {
  receivable_account: ["131"],
  revenue_account: ["5111"],
  vat_account: ["33311"],
  cost_account: ["632"],
  stock_account: ["156"],
};
/** Đầu số của nhóm hiện ra khi mới mở ô; gõ số khác vẫn tìm được mọi tài khoản. */
const ACCOUNT_PREFIX: Record<SalesLineAccount, string> = {
  receivable_account: "13",
  revenue_account: "51",
  vat_account: "333",
  cost_account: "632",
  stock_account: "15",
};

/** Ô Đối tượng: mặc định theo khách hàng của chứng từ, chọn được đối tượng khác trong danh mục. */
function ObjectCell({
  line,
  customer,
  label,
  warehouseId,
  disabled,
  onChange,
}: {
  line: SalesLineDraft;
  customer: CustomerOption | null;
  label: string;
  warehouseId: string;
  disabled: boolean;
  onChange: (code: string, name: string) => void;
}) {
  const copy = usePromotionCopy();
  const [keyword, setKeyword] = useState("");
  const search = useQuery({
    meta: { loading: "background" },
    queryKey: ["sales-invoice-customers", warehouseId, keyword.trim()],
    queryFn: () => searchInvoiceCustomers(warehouseId, keyword.trim()),
    enabled: Boolean(warehouseId) && !disabled,
    staleTime: 30_000,
    retry: false,
  });
  const code = line.objectCode || customer?.code || "";
  const name = line.objectCode ? line.objectName : (customer?.name ?? "");
  const rows = (search.data?.items ?? []).filter((row) => row.code);
  return (
    <div className="hn-inbound-lines__pick obj" title={name || undefined}>
      <UiAutocomplete
        aria-label={label}
        value={code || null}
        placeholder={copy("Theo khách hàng", "Same as customer")}
        disabled={disabled}
        loading={search.isFetching}
        filterMode="server"
        onInputChange={(text) =>
          setKeyword(text === `${code} · ${name}` ? "" : text)
        }
        options={[
          ...(code && !rows.some((row) => row.code === code)
            ? [{ value: code, label: `${code} · ${name}` }]
            : []),
          ...rows.map((row) => ({
            value: String(row.code),
            label: `${row.code} · ${row.name}`,
          })),
        ]}
        onChange={(value) => {
          const picked = rows.find((row) => row.code === value);
          // Chọn lại đúng khách của chứng từ hoặc xóa ô: quay về chế độ tự theo khách hàng.
          if (!picked || picked.code === customer?.code) onChange("", "");
          else onChange(String(picked.code), picked.name);
        }}
      />
    </div>
  );
}

export interface SalesLinesEditorProps {
  lines: SalesLineDraft[];
  onChange: (lines: SalesLineDraft[]) => void;
  /** Kết quả máy chủ tính cho từng dòng, theo `key` của dòng. */
  calculated: ReadonlyMap<string, SalesInvoiceLine>;
  /** Quà khuyến mại tự sinh (sau các dòng hàng) và quà còn chờ chọn mã. */
  gifts: SalesInvoiceLine[];
  pendingGifts: PendingGiftChoice[];
  giftOptions: Record<number, GiftOption[]>;
  onPickGift: (rewardId: number, skuId: string) => void;
  onRemoveGift: (rewardId: number) => void;
  promotionCode: (promotionId: string | null) => string;
  tab: "money" | "cost";
  /** Bảng của phiếu xuất kho theo MISA: cột Hàng khuyến mại, TK Nợ, TK Có; không có hàng tặng. */
  outward?: boolean;
  /** Nút thêm vào hàng nút dưới bảng. */
  extraActions?: ReactNode;
  discountKind: DiscountKind;
  showAccounts: boolean;
  readOnly: boolean;
  /** Người kho xem: chỉ còn mã, tên, kho, ĐVT và số lượng. */
  priceHidden: boolean;
  /** Đã có phiếu xuất: thêm cột số thực xuất. */
  showIssued: boolean;
  accounts: SalesMisaAccounts | undefined;
  customer: CustomerOption | null;
  warehouses: InboundWarehouseChoice[];
  defaultWarehouseId: string;
  errors: Record<string, SalesLineErrors>;
  busy: boolean;
  barSlot: HTMLElement | null;
}

type Row =
  | { key: string; kind: "line"; line: SalesLineDraft; no: number }
  | { key: string; kind: "note"; line: SalesLineDraft }
  | { key: string; kind: "gift"; gift: SalesInvoiceLine; no: number }
  | { key: string; kind: "pending"; choice: PendingGiftChoice; no: number };

interface Column {
  key: string;
  head: ReactNode;
  className?: string;
  /** Ô của dòng hàng khi sửa được. */
  edit?: (
    line: SalesLineDraft,
    calc: SalesInvoiceLine | undefined,
    no: number,
  ) => ReactNode;
  /** Ô khi chỉ xem, và của dòng quà tự sinh. */
  view: (
    calc: SalesInvoiceLine | undefined,
    line?: SalesLineDraft,
  ) => ReactNode;
  foot?: ReactNode;
}

/**
 * Bảng hàng của chứng từ bán hàng, cùng khung với bảng dòng của phiếu nhập kho: # và Mã hàng
 * ghim trái, nút xóa ghim phải, phần giữa cuộn ngang. Tiền từng dòng do máy chủ tính.
 */
export function SalesLinesEditor({
  lines,
  onChange,
  calculated,
  gifts,
  pendingGifts,
  giftOptions,
  onPickGift,
  onRemoveGift,
  promotionCode,
  tab,
  outward = false,
  extraActions,
  discountKind,
  showAccounts,
  readOnly,
  priceHidden,
  showIssued,
  accounts,
  customer,
  warehouses,
  defaultWarehouseId,
  errors,
  busy,
  barSlot,
}: SalesLinesEditorProps) {
  const t = useT();
  const copy = usePromotionCopy();
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);
  const [focusKey, setFocusKey] = useState<string | null>(null);

  const goodsCount = lines.filter((line) => !line.isNote).length;
  let no = 0;
  const rows: Row[] = [
    ...lines.map(
      (line): Row =>
        line.isNote
          ? { key: line.key, kind: "note", line }
          : { key: line.key, kind: "line", line, no: ++no },
    ),
    ...gifts.map(
      (gift): Row => ({
        key: `gift-${gift.reward_id}`,
        kind: "gift",
        gift,
        no: ++no,
      }),
    ),
    ...pendingGifts.map(
      (choice): Row => ({
        key: `gift-${choice.reward_id}`,
        kind: "pending",
        choice,
        no: ++no,
      }),
    ),
  ];
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);

  // Có lỗi mới ở trang khác thì chuyển tới trang của dòng lỗi đầu tiên.
  const errorKey = rows.find((row) => errors[row.key])?.key ?? null;
  const [seenError, setSeenError] = useState(errorKey);
  if (seenError !== errorKey) {
    setSeenError(errorKey);
    const index = rows.findIndex((row) => row.key === errorKey);
    if (index >= 0) setPage(Math.floor(index / pageSize) + 1);
  }

  const patch = (key: string, next: Partial<SalesLineDraft>) =>
    onChange(
      lines.map((line) => (line.key === key ? { ...line, ...next } : line)),
    );
  const append = (line: SalesLineDraft) => {
    onChange([...lines, line]);
    setPage(Math.ceil((lines.length + 1) / pageSize));
    setFocusKey(line.key);
  };
  const remove = (key: string) => {
    const next = lines.filter((line) => line.key !== key);
    // Bảng luôn còn ít nhất một dòng hàng trống để nhập ngay, như MISA.
    onChange(
      next.some((line) => !line.isNote)
        ? next
        : [newSalesLine(defaultWarehouseId), ...next],
    );
  };

  const cost = tab === "cost";
  const slip = discountKind === "SLIP";
  const byItem = discountKind === "ITEM" || discountKind === "ITEM_PERCENT";
  const all = [...calculated.values(), ...gifts];
  const sum = (pick: (line: SalesInvoiceLine) => number | null | undefined) =>
    fmt(all.reduce((total, line) => total + Number(pick(line) ?? 0), 0));
  const totalQty = readOnly
    ? sum((line) => line.qty)
    : fmt(
        lines.reduce((total, line) => total + (Number(line.qty) || 0), 0) +
          gifts.reduce((total, gift) => total + Number(gift.qty), 0),
      );
  const vatText = (rate: number | null | undefined) =>
    rate === null || rate === undefined
      ? ""
      : Number(rate) === -1
        ? copy("Không chịu thuế", "VAT exempt")
        : `${fmt(Number(rate))}%`;
  const lineLabel = (name: string, index: number) =>
    copy(`${name} dòng ${index}`, `${name} line ${index}`);

  const accountColumn = (field: SalesLineAccount, head: string): Column => ({
    key: field,
    head,
    className: "acc",
    view: (calc) => calc?.[field] || accounts?.defaults[field] || "—",
    edit: (line, calc, index) => (
      <MisaAccountCombo
        accounts={accounts?.accounts ?? []}
        fallback={ACCOUNT_FALLBACK[field]}
        common={(row) => row.number.startsWith(ACCOUNT_PREFIX[field])}
        shown={
          line.accounts[field] ||
          calc?.[field] ||
          accounts?.defaults[field] ||
          ACCOUNT_FALLBACK[field][0]
        }
        value={line.accounts[field] ?? ""}
        onChange={(value) =>
          patch(line.key, { accounts: { ...line.accounts, [field]: value } })
        }
        aria-label={lineLabel(head, index)}
        disabled={busy}
      />
    ),
  });

  const columns: Array<Column | false> = [
    {
      key: "name",
      head: copy("Tên hàng", "Item name"),
      view: (calc) => (
        <div className="hn-inbound-lines__name" title={calc?.sku_name}>
          {calc?.sku_name}
        </div>
      ),
      edit: (line) => (
        <div className="hn-inbound-lines__name" title={line.skuName}>
          {line.skuName}
        </div>
      ),
    },
    outward && {
      key: "promotion",
      head: copy("Hàng khuyến mại", "Promotional goods"),
      className: "chk",
      view: (calc) => (calc?.is_gift ? copy("Có", "Yes") : null),
      edit: (line, _calc, index) => (
        <input
          type="checkbox"
          aria-label={lineLabel(
            copy("Hàng khuyến mại", "Promotional goods"),
            index,
          )}
          checked={line.isGift}
          disabled={busy}
          onChange={(event) =>
            patch(line.key, { isGift: event.target.checked })
          }
        />
      ),
    },
    {
      key: "warehouse",
      className: "wh-code",
      head: (
        <>
          {copy("Kho", "Warehouse")}
          {readOnly ? null : <i className="req"> *</i>}
        </>
      ),
      view: (calc) =>
        calc?.warehouse_code ??
        warehouses.find((item) => item.value === calc?.warehouse_id)?.code ??
        "",
      edit: (line, _calc, index) => (
        <>
          <div className="hn-inbound-lines__pick wh">
            <UiSelect
              fullWidth
              searchable={false}
              displayEmpty
              aria-label={lineLabel(copy("Kho", "Warehouse"), index)}
              columns={[
                t("masterData.warehouse.fieldCode"),
                t("masterData.warehouse.fieldName"),
              ]}
              value={line.warehouseId}
              disabled={busy}
              onChange={(value) => patch(line.key, { warehouseId: value })}
              options={[
                ...(line.warehouseId
                  ? []
                  : [
                      {
                        value: "",
                        label: copy("— Chọn kho —", "— Choose warehouse —"),
                      },
                    ]),
                ...warehouses.map((item) => ({
                  value: item.value,
                  label: item.code,
                  description: item.name,
                })),
              ]}
            />
          </div>
          <CellError text={errors[line.key]?.warehouse} />
        </>
      ),
    },
    cost &&
      showAccounts &&
      accountColumn(
        "cost_account",
        outward
          ? copy("TK Nợ", "Debit account")
          : copy("TK giá vốn", "COGS account"),
      ),
    cost &&
      showAccounts &&
      accountColumn(
        "stock_account",
        outward
          ? copy("TK Có", "Credit account")
          : copy("TK kho", "Stock account"),
      ),
    {
      key: "unit",
      head: copy("ĐVT", "Unit"),
      className: "unit",
      view: (calc) => calc?.unit,
      edit: (line) => line.unit,
    },
    {
      key: "qty",
      head: (
        <>
          {copy("Số lượng", "Quantity")}
          {readOnly ? null : <i className="req"> *</i>}
        </>
      ),
      className: "num",
      view: (calc) => fmt(calc?.qty),
      foot: totalQty,
      edit: (line, _calc, index) => (
        <>
          <input
            className="hn-inbound-lines__in num"
            inputMode="numeric"
            aria-label={lineLabel(copy("Số lượng", "Quantity"), index)}
            value={line.qty}
            disabled={busy}
            onFocus={(event) => event.target.select()}
            onChange={(event) =>
              patch(line.key, { qty: event.target.value.replace(/[^\d]/g, "") })
            }
          />
          <CellError text={errors[line.key]?.qty} />
        </>
      ),
    },
    showIssued && {
      key: "issued",
      head: copy("SL thực xuất", "Issued qty"),
      className: "num",
      view: (calc) => (calc?.issued_qty == null ? "—" : fmt(calc.issued_qty)),
      foot: all.some((line) => line.issued_qty != null)
        ? sum((line) => line.issued_qty)
        : null,
    },
    ...(priceHidden || cost
      ? []
      : ([
          {
            key: "price",
            head: copy("Đơn giá", "Unit price"),
            className: "num",
            view: (calc) => fmt(calc?.unit_price),
            edit: (line, calc, index) =>
              line.isGift ? (
                "0"
              ) : (
                <>
                  <InboundPriceInput
                    className="wide is-default"
                    value={line.price}
                    placeholder={fmt(calc?.unit_price)}
                    disabled={busy}
                    onChange={(price) => patch(line.key, { price })}
                    aria-label={lineLabel(copy("Đơn giá", "Unit price"), index)}
                  />
                  <CellError text={errors[line.key]?.price} />
                </>
              ),
          },
          slip && {
            key: "promoCash",
            head: copy("Số tiền KM", "Promo amount"),
            className: "num",
            view: (calc) => calc && (fmt(calc.promo_cash_per_unit) || "—"),
          },
          slip && {
            key: "promoPercent",
            head: copy("Số tiền CK bán hàng/SP", "Promo discount/item"),
            className: "num",
            view: (calc) =>
              calc &&
              (calc.promo_percents
                ? calc.promo_percents
                    .map((value) => `${fmt(Number(value))}%`)
                    .join(" + ") || "0%"
                : "—"),
          },
          slip && {
            key: "promo",
            head: copy("KM/chiếc", "Promo/unit"),
            className: "num",
            view: (calc) => fmt(calc?.promo_per_unit),
          },
          slip && {
            key: "ck",
            head: copy("% CK bán hàng", "Sales discount %"),
            className: "num",
            view: (calc) => (
              <>
                {calc && Number(calc.ck_bh_rate) ? fmt(calc.ck_bh_rate) : null}
                <MisaRate line={calc} />
              </>
            ),
            edit: (line, calc, index) =>
              line.isGift ? null : (
                <>
                  <InboundPriceInput
                    className=""
                    value={line.ckBhRate}
                    placeholder="0"
                    disabled={busy}
                    onChange={(ckBhRate) => patch(line.key, { ckBhRate })}
                    aria-label={lineLabel(
                      copy("% CK bán hàng", "Sales discount %"),
                      index,
                    )}
                  />
                  <MisaRate line={calc} />
                </>
              ),
          },
          slip && {
            key: "net",
            head: copy("Đơn giá TT", "Net price"),
            className: "num",
            view: (calc) => fmt(calc?.net_unit_price),
          },
          {
            key: "amount",
            head: copy("Thành tiền", "Amount"),
            className: "num",
            view: (calc) => fmt(slip ? calc?.amount : calc?.gross_amount),
            foot: sum((line) => (slip ? line.amount : line.gross_amount)),
          },
          slip &&
            all.some((line) => Number(line.invoice_discount_amount) > 0) && {
              key: "orderPromo",
              head: (
                <span
                  title={copy(
                    "Phần khuyến mại trên tổng đơn chia về dòng này, trừ trước khi tính thuế. Gửi MISA gộp chung với KM và CK của dòng.",
                    "This line's share of the order promotion, deducted before VAT. Sent to MISA together with the line's other discounts.",
                  )}
                >
                  {copy("KM tổng đơn", "Order promo share")}
                </span>
              ),
              className: "num",
              view: (calc: SalesInvoiceLine | undefined) =>
                fmt(calc?.invoice_discount_amount),
              foot: sum((line) => line.invoice_discount_amount),
            },
          byItem && {
            key: "discountRate",
            head: copy("% chiết khấu", "Discount %"),
            className: "num",
            view: (calc) => fmt(calc?.discount_rate),
            edit: (line, _calc, index) =>
              line.isGift ? null : (
                <InboundPriceInput
                  className=""
                  value={line.discountRate}
                  placeholder="0"
                  disabled={busy}
                  onChange={(discountRate) =>
                    patch(line.key, { discountRate, discountAmount: "" })
                  }
                  aria-label={lineLabel(
                    copy("% chiết khấu", "Discount %"),
                    index,
                  )}
                />
              ),
          },
          byItem && {
            key: "discountAmount",
            head: copy("Tiền chiết khấu", "Discount amount"),
            className: "num",
            view: (calc) => fmt(calc?.discount_amount),
            foot: sum((line) => line.discount_amount),
            edit: (line, calc, index) =>
              line.isGift ? null : (
                <InboundPriceInput
                  className="wide is-default"
                  value={line.discountAmount}
                  placeholder={fmt(calc?.discount_amount) || "0"}
                  disabled={busy}
                  onChange={(discountAmount) =>
                    patch(line.key, { discountAmount, discountRate: "" })
                  }
                  aria-label={lineLabel(
                    copy("Tiền chiết khấu", "Discount amount"),
                    index,
                  )}
                />
              ),
          },
          {
            key: "vat",
            head: copy("% Thuế GTGT", "VAT %"),
            view: (calc) => vatText(calc?.vat_rate),
            edit: (line, calc, index) => (
              <div className="hn-inbound-lines__pick vat">
                <UiSelect
                  fullWidth
                  searchable={false}
                  displayEmpty
                  aria-label={lineLabel(copy("% Thuế GTGT", "VAT %"), index)}
                  value={
                    line.vat ||
                    (calc
                      ? calc.vat_rate == null
                        ? "none"
                        : String(Number(calc.vat_rate))
                      : "")
                  }
                  disabled={busy}
                  onChange={(value) =>
                    patch(line.key, { vat: value as VatChoice })
                  }
                  options={[
                    ...(line.vat || calc ? [] : [{ value: "", label: "—" }]),
                    ...VAT_CHOICES.map((value) => ({
                      value,
                      label:
                        value === "none"
                          ? copy("Không ghi thuế", "No VAT")
                          : vatText(Number(value)),
                    })),
                  ]}
                />
              </div>
            ),
          },
          {
            key: "vatAmount",
            head: copy("Tiền thuế GTGT", "VAT amount"),
            className: "num",
            view: (calc) => fmt(calc?.vat_amount),
            foot: sum((line) => line.vat_amount),
          },
          showAccounts &&
            accountColumn(
              "receivable_account",
              copy("TK công nợ", "Receivable account"),
            ),
          showAccounts &&
            accountColumn(
              "revenue_account",
              copy("TK doanh thu", "Revenue account"),
            ),
          showAccounts &&
            accountColumn("vat_account", copy("TK thuế GTGT", "VAT account")),
          showAccounts && {
            key: "object",
            head: (
              <span
                title={copy(
                  "Người ghi công nợ của dòng. Mặc định là khách hàng của chứng từ.",
                  "Who the receivable of this line is booked to. Defaults to the customer.",
                )}
              >
                {copy("Đối tượng", "Party")}
              </span>
            ),
            view: (calc) => calc?.object_code || customer?.code || "—",
            edit: (line, _calc, index) => (
              <>
                <ObjectCell
                  line={line}
                  customer={customer}
                  warehouseId={line.warehouseId || defaultWarehouseId}
                  label={lineLabel(copy("Đối tượng", "Party"), index)}
                  disabled={busy}
                  onChange={(objectCode, objectName) =>
                    patch(line.key, { objectCode, objectName })
                  }
                />
                <CellError text={errors[line.key]?.object} />
              </>
            ),
          },
        ] as Array<Column | false>)),
  ];
  const shown = columns.filter((column): column is Column => Boolean(column));
  const { scrollProps, scrollbar } = useLinesScrollbar(
    barSlot,
    `${rows.length}|${shown.map((column) => column.key).join()}`,
  );
  const giftTag = (code: string) => (
    <>
      <span className="hn-sales-gift">{copy("Quà tặng", "Gift")}</span>
      {code ? (
        <div className="hn-inbound-lines__hint">
          {copy(`Theo ${code}`, `From ${code}`)}
        </div>
      ) : null}
    </>
  );
  const giftPicker = (
    rewardId: number,
    value: string,
    options: GiftOption[],
    index: number,
  ) => (
    <div className="hn-inbound-lines__pick gift">
      <UiSelect
        fullWidth
        displayEmpty
        aria-label={lineLabel(copy("Quà tặng", "Gift"), index)}
        value={value}
        disabled={busy}
        onChange={(skuId) => skuId && onPickGift(rewardId, skuId)}
        options={[
          ...(value
            ? []
            : [{ value: "", label: copy("— Chọn quà —", "— Choose gift —") }]),
          ...options.map((option) => ({
            value: option.id,
            label: `${option.code} · ${option.name}`,
          })),
        ]}
      />
    </div>
  );

  return (
    <section
      className={`hn-inbound-lines hn-sales-lines${readOnly ? " is-view" : ""}`}
      aria-label={copy("Danh sách hàng", "Items")}
    >
      <div className="hn-inbound-lines__frame">
        <div {...scrollProps}>
          <table className="hn-inbound-lines__table">
            <thead>
              <tr>
                <th className="stk stk-0">#</th>
                <th className="stk stk-1">
                  {copy("Mã hàng", "Item code")}
                  {readOnly ? null : <i className="req"> *</i>}
                </th>
                {shown.map((column) => (
                  <th key={column.key} className={column.className}>
                    {column.head}
                  </th>
                ))}
                {readOnly ? null : (
                  <th
                    className="stk stk-r"
                    aria-label={copy("Xóa dòng", "Remove line")}
                  />
                )}
              </tr>
            </thead>
            <tbody>
              {rows
                .slice((currentPage - 1) * pageSize, currentPage * pageSize)
                .map((row) => {
                  const error = errors[row.key];
                  if (row.kind === "note")
                    return (
                      <tr key={row.key} className="is-note">
                        <td className="stk stk-0" />
                        <td className="stk stk-1" />
                        <td colSpan={shown.length}>
                          {readOnly ? (
                            <i>{row.line.noteText}</i>
                          ) : (
                            <input
                              className="hn-inbound-lines__in hn-inbound-lines__note"
                              aria-label={copy("Nội dung ghi chú", "Note text")}
                              placeholder={copy("Nhập ghi chú", "Enter a note")}
                              maxLength={500}
                              autoFocus={focusKey === row.key}
                              value={row.line.noteText ?? ""}
                              disabled={busy}
                              onChange={(event) =>
                                patch(row.key, { noteText: event.target.value })
                              }
                            />
                          )}
                        </td>
                        {readOnly ? null : (
                          <td className="stk stk-r">
                            <ActionIconButton
                              kind="delete"
                              label={copy("Xóa dòng ghi chú", "Remove note")}
                              disabled={busy}
                              onClick={() => remove(row.key)}
                            />
                          </td>
                        )}
                      </tr>
                    );
                  const auto = row.kind !== "line";
                  const calc =
                    row.kind === "gift"
                      ? row.gift
                      : row.kind === "line"
                        ? calculated.get(row.key)
                        : undefined;
                  const rewardId =
                    row.kind === "gift"
                      ? Number(row.gift.reward_id)
                      : row.kind === "pending"
                        ? row.choice.reward_id
                        : 0;
                  const options = giftOptions[rewardId] ?? [];
                  return (
                    <tr
                      key={row.key}
                      className={
                        [error && "is-error", auto && "is-gift"]
                          .filter(Boolean)
                          .join(" ") || undefined
                      }
                    >
                      <td className="stk stk-0">{row.no}</td>
                      <td className="stk stk-1">
                        {row.kind === "line" && !readOnly ? (
                          <>
                            <SkuCell
                              line={row.line}
                              warehouseId={
                                row.line.warehouseId || defaultWarehouseId
                              }
                              disabled={busy}
                              locked={false}
                              invalid={Boolean(error?.sku)}
                              autoFocus={focusKey === row.key}
                              label={lineLabel(
                                copy("Mã hàng", "Item code"),
                                row.no,
                              )}
                              onPick={(sku) => {
                                onChange(
                                  lines.map((line) =>
                                    line.key === row.key
                                      ? applySalesSku(line, sku)
                                      : line,
                                  ),
                                );
                                setFocusKey(null);
                              }}
                              onText={(skuText) =>
                                patch(row.key, {
                                  skuText,
                                  productId: "",
                                  skuCode: "",
                                  skuName: "",
                                  unit: "",
                                })
                              }
                              onLeave={() => undefined}
                            />
                            {row.line.isGift && !outward ? (
                              <span className="hn-sales-gift">
                                {copy("Tặng", "Gift")}
                              </span>
                            ) : null}
                          </>
                        ) : row.kind === "pending" ? (
                          <>
                            {giftPicker(
                              rewardId,
                              "",
                              row.choice.options,
                              row.no,
                            )}
                            {giftTag(promotionCode(row.choice.promotion_id))}
                          </>
                        ) : (
                          <>
                            {row.kind === "gift" &&
                            !readOnly &&
                            options.length > 1 ? (
                              giftPicker(
                                rewardId,
                                row.gift.sku_id,
                                options,
                                row.no,
                              )
                            ) : (
                              <b>{calc?.sku_code}</b>
                            )}
                            {row.kind === "gift"
                              ? giftTag(promotionCode(row.gift.promotion_id))
                              : calc?.is_gift && !outward
                                ? giftTag("")
                                : null}
                          </>
                        )}
                        <CellError text={error?.sku} />
                      </td>
                      {shown.map((column) => (
                        <td key={column.key} className={column.className}>
                          {row.kind === "pending"
                            ? column.key === "qty"
                              ? fmt(row.choice.qty)
                              : column.key === "name"
                                ? copy(
                                    "Khách được tặng, chưa chọn mã",
                                    "Gift earned, not chosen yet",
                                  )
                                : null
                            : row.kind === "line" && !readOnly && column.edit
                              ? column.edit(row.line, calc, row.no)
                              : column.view(calc)}
                          {auto && column.key === "qty" ? (
                            <CellError text={error?.qty} />
                          ) : null}
                        </td>
                      ))}
                      {readOnly ? null : (
                        <td className="stk stk-r">
                          <ActionIconButton
                            kind="delete"
                            label={
                              auto
                                ? copy(
                                    `Bỏ quà dòng ${row.no}`,
                                    `Drop gift line ${row.no}`,
                                  )
                                : copy(
                                    `Xóa dòng ${row.no}`,
                                    `Remove line ${row.no}`,
                                  )
                            }
                            disabled={busy}
                            onClick={() =>
                              auto ? onRemoveGift(rewardId) : remove(row.key)
                            }
                          />
                        </td>
                      )}
                    </tr>
                  );
                })}
            </tbody>
            <tfoot>
              <tr>
                <td className="stk stk-0" />
                <td className="stk stk-1" />
                {shown.map((column) => (
                  <td key={column.key} className={column.className}>
                    {column.foot}
                  </td>
                ))}
                {readOnly ? null : <td className="stk stk-r" />}
              </tr>
            </tfoot>
          </table>
        </div>
        <LinesPager
          summary={
            <>
              {copy("Tổng số:", "Total:")}{" "}
              <b>{goodsCount + gifts.length + pendingGifts.length}</b>
            </>
          }
          page={currentPage}
          pageCount={pageCount}
          pageSize={pageSize}
          onPage={setPage}
          onPageSize={setPageSize}
        />
      </div>
      {readOnly ? null : (
        <div className="hn-inbound-lines__actions">
          <ActionButton
            kind="create"
            appearance="tonal"
            disabled={busy}
            onClick={() => append(newSalesLine(defaultWarehouseId))}
          >
            {copy("Thêm dòng", "Add line")}
          </ActionButton>
          <ActionButton
            kind="delete"
            appearance="tonal"
            disabled={busy}
            onClick={() => onChange([newSalesLine(defaultWarehouseId)])}
          >
            {copy("Xóa hết dòng", "Clear lines")}
          </ActionButton>
          {outward ? null : (
            <ActionButton
              kind="create"
              appearance="tonal"
              disabled={busy}
              onClick={() =>
                append({ ...newSalesLine(defaultWarehouseId), isGift: true })
              }
            >
              {copy("Thêm hàng tặng", "Add gift line")}
            </ActionButton>
          )}
          <ActionButton
            kind="create"
            appearance="tonal"
            disabled={busy}
            onClick={() => append(newSalesNote())}
          >
            {copy("Thêm ghi chú", "Add note")}
          </ActionButton>
          {extraActions}
        </div>
      )}
      {cost ? (
        <p className="hn-inbound-lines__help">
          {copy(
            "Đơn giá vốn và tiền vốn do MISA tính khi ghi sổ.",
            "Unit cost and total cost are calculated by MISA when posting.",
          )}
        </p>
      ) : null}
      {scrollbar}
    </section>
  );
}

function CellError({ text }: { text?: string }) {
  return text ? (
    <div className="hn-inbound-lines__err" role="alert">
      {text}
    </div>
  ) : null;
}
