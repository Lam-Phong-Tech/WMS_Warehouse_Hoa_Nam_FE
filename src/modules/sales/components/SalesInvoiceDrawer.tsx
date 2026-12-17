/**
 * Lập/sửa toa hàng trong drawer phải. Mọi số tiền do BE tính (POST /sales-invoices/calculate),
 * FE chỉ gửi dữ liệu nhập và hiển thị. Công thức: MISA_AMIS_Integration_Plan.md §3.2.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs, { type Dayjs } from "dayjs";
import { toast } from "sonner";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import {
  UiAutocomplete,
  UiDrawer,
  UiSelect,
  UiStatusBadge,
  UiTextField,
  UiVuexyDateField,
} from "@/shared/ui";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { useActiveWarehouses } from "@/shared/data/reference-queries";
import {
  PromotionSkuPicker,
  type SkuRef,
} from "@/modules/master-data/components/PromotionComposerDialog";
import {
  formatVnd as vnd,
  usePromotionCopy,
} from "@/modules/master-data/components/promotion-copy";
import {
  calculateSalesInvoice,
  cancelSalesInvoice,
  confirmSalesInvoice,
  saveSalesInvoice,
  searchInvoiceCustomers,
  type CustomerOption,
  type SalesInvoice,
  type SalesInvoiceCalculation,
  type SalesInvoiceInput,
} from "@/modules/sales/services/sales-invoice.service";
import { SalesInvoicePrint } from "./SalesInvoicePrint";
import { STATUS_TONE, useStatusLabel } from "./sales-invoice-status";
import "./sales-invoice.css";

interface LineDraft {
  key: number;
  sku: SkuRef | null;
  qty: string;
  price: string;
  boxQty: string;
  ckBhRate: string;
}

let seed = 1;
const newLine = (): LineDraft => ({
  key: seed++,
  sku: null,
  qty: "1",
  price: "",
  boxQty: "",
  ckBhRate: "",
});

const parse = (value: string): number | null => {
  const cleaned = value.replace(/[.\s]/g, "").replace(",", ".");
  if (cleaned === "") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
};

export function SalesInvoiceDrawer({
  open,
  invoice,
  canManage,
  onClose,
}: {
  open: boolean;
  /** null = lập toa mới. */
  invoice: SalesInvoice | null;
  canManage: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  const statusLabel = useStatusLabel();
  const queryClient = useQueryClient();
  const warehouses = useActiveWarehouses({ enabled: open });
  const editable = canManage && (!invoice || invoice.status === "DRAFT");

  const [warehouseId, setWarehouseId] = useState("");
  const [date, setDate] = useState<Dayjs | null>(dayjs());
  const [customer, setCustomer] = useState<CustomerOption | null>(null);
  const [walkInName, setWalkInName] = useState("");
  const [customerKeyword, setCustomerKeyword] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);
  const [ckBhRate, setCkBhRate] = useState("");
  const [payNow, setPayNow] = useState(false);
  const [ckTtRate, setCkTtRate] = useState("");
  const [freightBoxes, setFreightBoxes] = useState("");
  const [freightPerBox, setFreightPerBox] = useState("");
  const [previousDebt, setPreviousDebt] = useState("");
  const [note, setNote] = useState("");
  const [giftChoices, setGiftChoices] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState<string | null>(null);
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCancelReason(null);
    if (!invoice) {
      setWarehouseId("");
      setDate(dayjs());
      setCustomer(null);
      setWalkInName("");
      setLines([newLine()]);
      setCkBhRate("");
      setPayNow(false);
      setCkTtRate("");
      setFreightBoxes("");
      setFreightPerBox("");
      setPreviousDebt("");
      setNote("");
      setGiftChoices({});
      return;
    }
    setWarehouseId(invoice.warehouse.id);
    setDate(dayjs(invoice.invoice_date));
    setCustomer(
      invoice.customer.source === "WALK_IN" ? null : invoice.customer,
    );
    setWalkInName(
      invoice.customer.source === "WALK_IN" ? invoice.customer.name : "",
    );
    setLines(
      invoice.lines
        .filter((line) => !line.is_gift)
        .map((line) => ({
          key: seed++,
          sku: {
            id: line.sku_id,
            code: line.sku_code,
            name: line.sku_name,
            unit: line.unit,
          },
          qty: String(line.qty),
          price: String(line.unit_price),
          boxQty: line.box_qty == null ? "" : String(line.box_qty),
          ckBhRate: line.ck_bh_rate ? String(line.ck_bh_rate) : "",
        })),
    );
    setCkBhRate(invoice.ck_bh_rate ? String(invoice.ck_bh_rate) : "");
    setPayNow(invoice.pay_now);
    setCkTtRate(invoice.ck_tt_rate ? String(invoice.ck_tt_rate) : "");
    setFreightBoxes(invoice.freight_boxes ? String(invoice.freight_boxes) : "");
    setFreightPerBox(
      invoice.freight_per_box ? String(invoice.freight_per_box) : "",
    );
    setPreviousDebt(invoice.previous_debt ? String(invoice.previous_debt) : "");
    setNote(invoice.note ?? "");
    setGiftChoices(
      Object.fromEntries(
        invoice.lines
          .filter((line) => line.is_gift && line.reward_id != null)
          .map((line) => [line.reward_id!, line.sku_id]),
      ),
    );
  }, [open, invoice]);

  // Kho mặc định: kho đầu tiên người dùng được ghi.
  useEffect(() => {
    if (open && !invoice && !warehouseId && warehouses.data?.length) {
      setWarehouseId(String(warehouses.data[0].id));
    }
  }, [open, invoice, warehouseId, warehouses.data]);

  const input: SalesInvoiceInput | null = useMemo(() => {
    const valid = lines.filter(
      (line) => line.sku && (parse(line.qty) ?? 0) > 0,
    );
    if (!warehouseId || !valid.length) return null;
    return {
      warehouse_id: warehouseId,
      invoice_date: (date ?? dayjs()).format("YYYY-MM-DD"),
      customer: customer
        ? { source: customer.source, ref: customer.ref }
        : { source: "WALK_IN", name: walkInName.trim() || null },
      ck_bh_rate: parse(ckBhRate) ?? 0,
      pay_now: payNow,
      ck_tt_rate: parse(ckTtRate) ?? 0,
      freight_boxes: parse(freightBoxes) ?? 0,
      freight_per_box: parse(freightPerBox) ?? 0,
      previous_debt: parse(previousDebt) ?? 0,
      note: note.trim() || null,
      lines: valid.map((line) => ({
        sku_id: line.sku!.id,
        qty: parse(line.qty)!,
        unit_price: parse(line.price),
        box_qty: parse(line.boxQty),
        ck_bh_rate: parse(line.ckBhRate),
      })),
      gift_choices: Object.entries(giftChoices).map(([rewardId, skuId]) => ({
        reward_id: Number(rewardId),
        sku_id: skuId,
      })),
    };
  }, [
    warehouseId,
    date,
    customer,
    walkInName,
    lines,
    ckBhRate,
    payNow,
    ckTtRate,
    freightBoxes,
    freightPerBox,
    previousDebt,
    note,
    giftChoices,
  ]);

  const [debouncedInput, setDebouncedInput] =
    useState<SalesInvoiceInput | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedInput(input), 400);
    return () => window.clearTimeout(timer);
  }, [input]);

  const calc = useQuery({
    queryKey: ["sales-invoice-calc", debouncedInput],
    queryFn: () => calculateSalesInvoice(debouncedInput!),
    enabled: open && editable && debouncedInput !== null,
    placeholderData: (previous) => previous,
    retry: false,
  });
  // Toa đã chốt/hủy: hiển thị đúng số đã lưu.
  const shown: SalesInvoiceCalculation | null = editable
    ? debouncedInput
      ? (calc.data ?? null)
      : null
    : invoice
      ? {
          lines: invoice.lines,
          totals: invoice.totals,
          promotions: { applied: invoice.promotions, not_met: [] },
          other_gifts: invoice.other_gifts,
          pending_gift_choices: [],
          warnings: [],
        }
      : null;

  const customers = useQuery({
    queryKey: ["sales-invoice-customers", warehouseId, customerKeyword.trim()],
    queryFn: () => searchInvoiceCustomers(warehouseId, customerKeyword.trim()),
    enabled: open && editable && Boolean(warehouseId),
    staleTime: 30_000,
    retry: false,
  });
  const customerOptions = useMemo(() => {
    const rows = customers.data?.items ?? [];
    const list =
      customer &&
      !rows.some((c) => c.source === customer.source && c.ref === customer.ref)
        ? [customer, ...rows]
        : rows;
    return list;
  }, [customers.data, customer]);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["sales-invoices"] });
  const save = useMutation({
    mutationFn: () =>
      saveSalesInvoice(
        input!,
        invoice ? { id: invoice.id, version: invoice.version } : undefined,
      ),
    onSuccess: (saved) => {
      toast.success(
        copy(
          `Đã lưu toa nháp ${saved.invoice_no}.`,
          `Saved draft ${saved.invoice_no}.`,
        ),
      );
      void invalidate();
      onClose();
    },
    onError: (failure) => setError(getMutationErrorMessage(failure)),
  });
  const confirm = useMutation({
    mutationFn: () => confirmSalesInvoice(invoice!.id, invoice!.version),
    onSuccess: (saved) => {
      toast.success(
        copy(
          `Đã chốt toa ${saved.invoice_no}.`,
          `Confirmed ${saved.invoice_no}.`,
        ),
      );
      void invalidate();
      onClose();
    },
    onError: (failure) => setError(getMutationErrorMessage(failure)),
  });
  const cancel = useMutation({
    mutationFn: (reason: string) =>
      cancelSalesInvoice(invoice!.id, invoice!.version, reason),
    onSuccess: (saved) => {
      toast.success(
        copy(
          `Đã hủy toa ${saved.invoice_no}.`,
          `Cancelled ${saved.invoice_no}.`,
        ),
      );
      void invalidate();
      onClose();
    },
    onError: (failure) => setError(getMutationErrorMessage(failure)),
  });
  const busy = save.isPending || confirm.isPending || cancel.isPending;
  // Chốt dùng số đã lưu: dữ liệu trên form phải trùng bản đã lưu.
  const dirty = Boolean(
    invoice &&
    input &&
    debouncedInput &&
    calc.data &&
    Math.round(calc.data.totals.total_payment) !==
      Math.round(invoice.totals.total_payment),
  );

  const patchLine = (key: number, next: Partial<LineDraft>) =>
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...next } : line)),
    );
  const computed = (skuId: string | undefined) =>
    shown?.lines.find((line) => !line.is_gift && line.sku_id === skuId);

  const title = invoice
    ? `${copy("Toa", "Invoice")} ${invoice.invoice_no}`
    : copy("Lập toa hàng", "New sales invoice");

  return (
    <UiDrawer
      open={open}
      onClose={busy ? undefined : onClose}
      width={820}
      title={title}
      headerEnd={
        <>
          {invoice ? (
            <UiStatusBadge
              size="small"
              tone={STATUS_TONE[invoice.status]}
              label={statusLabel(invoice.status)}
            />
          ) : null}
          <ActionIconButton
            kind="close"
            label={t("common.close")}
            disabled={busy}
            onClick={onClose}
          />
        </>
      }
      actions={
        <div className="si-actions">
          {error ? (
            <p className="si-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="si-actions__buttons">
            {invoice ? (
              <ActionButton
                kind="print"
                onClick={() => window.print()}
                disabled={busy}
              />
            ) : null}
            {invoice && invoice.status !== "CANCELLED" && canManage ? (
              <ActionButton
                kind="cancel"
                label={copy("Hủy toa", "Cancel invoice")}
                disabled={busy}
                onClick={() => setCancelReason("")}
              />
            ) : null}
            <span className="si-spacer" />
            {editable ? (
              <ActionButton
                kind="save"
                label={copy("Lưu nháp", "Save draft")}
                loading={save.isPending}
                disabled={!input || busy}
                onClick={() => {
                  setError(null);
                  save.mutate();
                }}
              />
            ) : null}
            {editable && invoice ? (
              <ActionButton
                kind="confirm"
                label={copy("Chốt toa", "Confirm invoice")}
                loading={confirm.isPending}
                disabled={busy || dirty}
                title={
                  dirty
                    ? copy(
                        "Lưu nháp trước khi chốt.",
                        "Save the draft before confirming.",
                      )
                    : undefined
                }
                onClick={() => {
                  setError(null);
                  confirm.mutate();
                }}
              />
            ) : null}
          </div>
        </div>
      }
    >
      <div className="si-drawer">
        {cancelReason !== null ? (
          <section
            className="si-cancel"
            aria-label={copy("Hủy toa", "Cancel invoice")}
          >
            <UiTextField
              fullWidth
              label={copy("Lý do hủy", "Reason")}
              required
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
            <p className="promo-muted">
              {copy(
                "Hủy toa sẽ trả lại số suất khuyến mại đã dùng. Toa đã hủy không sửa được.",
                "Cancelling returns the promotion quota. A cancelled invoice cannot be edited.",
              )}
            </p>
            <div className="si-row">
              <ActionButton
                kind="back"
                label={copy("Không hủy", "Keep invoice")}
                onClick={() => setCancelReason(null)}
              />
              <ActionButton
                kind="delete"
                label={copy("Xác nhận hủy toa", "Confirm cancellation")}
                disabled={!cancelReason.trim() || busy}
                loading={cancel.isPending}
                onClick={() => cancel.mutate(cancelReason.trim())}
              />
            </div>
          </section>
        ) : null}

        <section
          className="si-group"
          aria-label={copy("Thông tin chung", "General")}
        >
          <div className="si-grid3">
            <UiSelect
              label={copy("Kho", "Warehouse")}
              required
              value={warehouseId}
              disabled={!editable || Boolean(invoice)}
              onChange={(value) => {
                setWarehouseId(value);
                setCustomer(null);
              }}
              options={(warehouses.data ?? []).map((w) => ({
                value: String(w.id),
                label: String(w.code ?? w.name),
              }))}
              fullWidth
            />
            <div className="si-date">
              <span className="si-date__label">
                {copy("Ngày toa", "Invoice date")}
              </span>
              <UiVuexyDateField
                aria-label={copy("Ngày toa", "Invoice date")}
                value={date}
                disabled={!editable}
                onChange={setDate}
              />
            </div>
            <UiTextField
              label={copy("Công nợ cũ (đ)", "Previous debt")}
              value={previousDebt}
              disabled={!editable}
              inputMode="numeric"
              onChange={(e) => setPreviousDebt(e.target.value)}
              helperText={copy(
                "Lấy từ MISA khi đã đồng bộ công nợ",
                "From MISA once debt sync is ready",
              )}
            />
          </div>
          <div className="si-grid2">
            <UiAutocomplete
              label={copy("Khách hàng", "Customer")}
              placeholder={copy(
                "Tìm khách MISA hoặc đại lý; để trống = khách lẻ",
                "Search MISA customer or agency; empty = walk-in",
              )}
              disabled={!editable}
              options={customerOptions.map((c) => ({
                value: `${c.source}:${c.ref}`,
                label: `${c.code ? `${c.code} · ` : ""}${c.name}${c.source === "AGENCY" ? copy(" (đại lý)", " (agency)") : ""}`,
              }))}
              value={customer ? `${customer.source}:${customer.ref}` : null}
              loading={customers.isFetching}
              filterMode="server"
              onInputChange={setCustomerKeyword}
              onChange={(value) =>
                setCustomer(
                  customerOptions.find(
                    (c) => `${c.source}:${c.ref}` === value,
                  ) ?? null,
                )
              }
            />
            {customer ? (
              <p className="si-customer">
                {customer.address
                  ? `${customer.address}`
                  : copy("Chưa có địa chỉ", "No address")}
                {customer.source === "MISA"
                  ? ` · MISA ${customer.connection ?? customers.data?.connection ?? ""}`
                  : ""}
              </p>
            ) : (
              <UiTextField
                label={copy("Tên khách lẻ", "Walk-in name")}
                placeholder={copy("Khách hàng lẻ", "Walk-in customer")}
                value={walkInName}
                disabled={!editable}
                onChange={(e) => setWalkInName(e.target.value)}
              />
            )}
          </div>
        </section>

        <section className="si-group" aria-labelledby="si-lines-title">
          <h3 className="si-title" id="si-lines-title">
            {copy("Hàng hóa", "Items")}
          </h3>
          {lines.map((line, index) => {
            const result = computed(line.sku?.id);
            return (
              <div className="si-line" key={line.key}>
                <div className="si-line__inputs">
                  <div className="si-line__sku">
                    {editable ? (
                      <PromotionSkuPicker
                        ariaLabel={copy(
                          `SKU dòng ${index + 1}`,
                          `Line ${index + 1} SKU`,
                        )}
                        placeholder={copy("Tìm mã hoặc tên SKU", "Search SKU")}
                        value={line.sku}
                        exclude={lines
                          .filter((l) => l.key !== line.key && l.sku)
                          .map((l) => l.sku!.id)}
                        onChange={(sku) =>
                          patchLine(line.key, { sku, price: "" })
                        }
                      />
                    ) : (
                      <b>
                        {line.sku?.code} · {line.sku?.name}
                      </b>
                    )}
                  </div>
                  <UiTextField
                    className="si-num"
                    label={copy("SL (chiếc)", "Qty")}
                    value={line.qty}
                    disabled={!editable}
                    inputMode="decimal"
                    onChange={(e) =>
                      patchLine(line.key, { qty: e.target.value })
                    }
                  />
                  <UiTextField
                    className="si-num"
                    label={copy("Thùng", "Boxes")}
                    value={line.boxQty}
                    disabled={!editable}
                    inputMode="decimal"
                    onChange={(e) =>
                      patchLine(line.key, { boxQty: e.target.value })
                    }
                  />
                  <UiTextField
                    className="si-money"
                    label={copy("Đơn giá", "Price")}
                    placeholder={
                      result
                        ? vnd(result.unit_price)
                        : copy("Giá bán", "List price")
                    }
                    value={line.price}
                    disabled={!editable}
                    inputMode="numeric"
                    onChange={(e) =>
                      patchLine(line.key, { price: e.target.value })
                    }
                  />
                  <UiTextField
                    className="si-num"
                    label="% CK BH"
                    placeholder={ckBhRate || "0"}
                    value={line.ckBhRate}
                    disabled={!editable}
                    inputMode="decimal"
                    onChange={(e) =>
                      patchLine(line.key, { ckBhRate: e.target.value })
                    }
                  />
                  {editable ? (
                    <ActionButton
                      kind="remove"
                      iconOnly
                      aria-label={copy(
                        `Xóa dòng ${index + 1}`,
                        `Remove line ${index + 1}`,
                      )}
                      disabled={lines.length === 1}
                      onClick={() =>
                        setLines((current) =>
                          current.filter((l) => l.key !== line.key),
                        )
                      }
                    />
                  ) : null}
                </div>
                {result ? (
                  <p
                    className="si-line__calc"
                    data-testid={`si-line-calc-${index + 1}`}
                  >
                    {copy("Đơn giá", "Price")} {vnd(result.unit_price)} − KM{" "}
                    {vnd(result.promo_per_unit)} − CK BH{" "}
                    {vnd(result.ck_bh_per_unit)} ={" "}
                    <b>{vnd(result.net_unit_price)}</b> × {result.qty} ={" "}
                    <b>{vnd(result.amount)}</b>
                  </p>
                ) : null}
              </div>
            );
          })}
          {editable ? (
            <button
              type="button"
              className="promo-addl"
              onClick={() => setLines((current) => [...current, newLine()])}
            >
              ＋ {copy("Thêm dòng", "Add line")}
            </button>
          ) : null}
          {shown?.lines.some((line) => line.is_gift) ||
          shown?.other_gifts.length ? (
            <div className="si-gifts">
              <span className="si-label">
                {copy(
                  "Hàng khuyến mại (không thu tiền)",
                  "Free promotional items",
                )}
              </span>
              <ul>
                {shown.lines
                  .filter((line) => line.is_gift)
                  .map((line) => (
                    <li key={`${line.reward_id}-${line.sku_id}`}>
                      {line.sku_code} · {line.sku_name} × {line.qty}
                    </li>
                  ))}
                {shown.other_gifts.map((gift) => (
                  <li key={gift.reward_id}>
                    {gift.name} × {gift.qty} {gift.unit ?? ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {editable && shown?.pending_gift_choices.length ? (
            <div className="si-choices">
              {shown.pending_gift_choices.map((choice) => (
                <UiSelect
                  key={choice.reward_id}
                  label={copy(
                    `Khách chọn quà tặng (×${choice.qty})`,
                    `Gift of choice (×${choice.qty})`,
                  )}
                  value={giftChoices[choice.reward_id] ?? ""}
                  placeholder={copy("Chọn sản phẩm tặng", "Choose gift")}
                  onChange={(value) =>
                    setGiftChoices((current) => ({
                      ...current,
                      [choice.reward_id]: value,
                    }))
                  }
                  options={choice.options.map((o) => ({
                    value: o.id,
                    label: `${o.code} · ${o.name}`,
                  }))}
                  fullWidth
                />
              ))}
            </div>
          ) : null}
        </section>

        <section
          className="si-group"
          aria-label={copy("Chiết khấu và cước", "Discounts and freight")}
        >
          <div className="si-grid3">
            <UiTextField
              label={copy("% CK bán hàng mặc định", "Default sales discount %")}
              value={ckBhRate}
              disabled={!editable}
              inputMode="decimal"
              onChange={(e) => setCkBhRate(e.target.value)}
            />
            <UiTextField
              label={copy("Số thùng tính cước", "Freight boxes")}
              value={freightBoxes}
              disabled={!editable}
              inputMode="decimal"
              onChange={(e) => setFreightBoxes(e.target.value)}
            />
            <UiTextField
              label={copy("Tiền cước / thùng (đ)", "Freight per box")}
              value={freightPerBox}
              disabled={!editable}
              inputMode="numeric"
              onChange={(e) => setFreightPerBox(e.target.value)}
            />
          </div>
          <div className="si-row">
            <label className="promo-check">
              <input
                type="checkbox"
                checked={payNow}
                disabled={!editable}
                onChange={(e) => setPayNow(e.target.checked)}
              />
              {copy("Thanh toán ngay", "Paid now")}
            </label>
            {payNow ? (
              <UiTextField
                className="si-num"
                label="% CK TT"
                value={ckTtRate}
                disabled={!editable}
                inputMode="decimal"
                onChange={(e) => setCkTtRate(e.target.value)}
              />
            ) : null}
          </div>
          <UiTextField
            fullWidth
            multiline
            minRows={2}
            label={copy("Ghi chú", "Note")}
            value={note}
            disabled={!editable}
            onChange={(e) => setNote(e.target.value)}
          />
        </section>

        <section className="si-group" aria-labelledby="si-totals-title">
          <h3 className="si-title" id="si-totals-title">
            {copy("Tổng cộng", "Totals")}
            {calc.isFetching ? (
              <span className="promo-muted">
                {" "}
                · {copy("đang tính…", "calculating…")}
              </span>
            ) : null}
          </h3>
          {calc.isError && editable ? (
            <p className="si-error" role="alert">
              {getMutationErrorMessage(calc.error)}
            </p>
          ) : null}
          {shown ? (
            <>
              {shown.promotions.applied.length ? (
                <ul className="si-promos">
                  {shown.promotions.applied.map((p) => (
                    <li key={p.promotion_id}>
                      <span className="promo-count">{p.code}</span>{" "}
                      {p.summary ?? p.name} · ×{p.times}
                    </li>
                  ))}
                </ul>
              ) : null}
              {shown.warnings.map((w) => (
                <p key={`${w.code}-${w.line_no ?? ""}`} className="si-warning">
                  {w.message}
                </p>
              ))}
              <dl className="si-totals" data-testid="si-totals">
                <dt>
                  {copy("Cộng tiền hàng (đã trừ KM, CK BH)", "Goods amount")}
                </dt>
                <dd>{vnd(shown.totals.goods_amount)}</dd>
                {shown.totals.promo_order_amount ? (
                  <>
                    <dt>{copy("KM trên tổng đơn", "Order promotion")}</dt>
                    <dd>−{vnd(shown.totals.promo_order_amount)}</dd>
                  </>
                ) : null}
                {shown.totals.promo_pay_now_amount ? (
                  <>
                    <dt>{copy("KM thanh toán ngay", "Pay-now promotion")}</dt>
                    <dd>−{vnd(shown.totals.promo_pay_now_amount)}</dd>
                  </>
                ) : null}
                <dt>{copy("Chiết khấu thanh toán", "Payment discount")}</dt>
                <dd>−{vnd(shown.totals.ck_tt_amount)}</dd>
                <dt>{copy("Cước vận chuyển", "Freight")}</dt>
                <dd>−{vnd(shown.totals.freight_amount)}</dd>
                <dt>{copy("Công nợ cũ", "Previous debt")}</dt>
                <dd>{vnd(shown.totals.previous_debt)}</dd>
                <dt className="si-totals__grand">
                  {copy("Tổng tiền thanh toán", "Total payment")}
                </dt>
                <dd className="si-totals__grand">
                  {vnd(shown.totals.total_payment)}
                </dd>
              </dl>
              <p className="promo-muted">
                {shown.totals.total_payment_in_words}
              </p>
            </>
          ) : (
            <p className="promo-muted">
              {copy(
                "Chọn kho và thêm ít nhất một dòng hàng để tính tiền.",
                "Pick a warehouse and add a line to calculate.",
              )}
            </p>
          )}
        </section>
        {invoice ? (
          <div ref={printRef}>
            <SalesInvoicePrint invoice={invoice} />
          </div>
        ) : null}
      </div>
    </UiDrawer>
  );
}
