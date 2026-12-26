/**
 * Hộp soạn "Chương trình khuyến mại" 5 bước theo mockup
 * Hoa_Nam_UIUX_V2/danhmuc_danhsachSKU/them_sku_misa_phuong_an.html (phương án C):
 * 1 Thông tin · 2 Thời gian · 3 Điều kiện mua · 4 Ưu đãi · 5 Thanh toán & áp dụng · Tóm tắt.
 * Chỉ dùng trên WMS khi lập toa; MISA chỉ nhận số tiền KM/CK đã gộp. BE: docs/Promotion_Backend_Flow.md.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import dayjs, { type Dayjs } from "dayjs";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import {
  UiAutocomplete,
  UiDialog,
  UiPriceField,
  UiSelect,
  UiTextField,
  UiVuexyDateField,
} from "@/shared/ui";
import { usePromotionCopy, type PromotionCopy as Copy } from "./promotion-copy";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import {
  normalizeNumberText,
  type NumberRule,
} from "@/shared/validation/number-rules";
import { useActiveWarehouses } from "@/shared/data/reference-queries";
import { getMvpSkus } from "@/modules/master-data/services/mvp-master.service";
import { useSavePromotion } from "@/modules/master-data/hooks/use-promotions";
import type {
  Promotion,
  PromotionDiscountMode,
  PromotionInput,
  PromotionPayNowType,
  PromotionPeriodType,
  PromotionRewardTarget,
  PromotionRewardType,
} from "@/modules/master-data/services/promotion.service";
import {
  DiscountExample,
  DiscountModeToggle,
  DiscountOrderCell,
} from "./PromotionDiscountMode";
import { isDiscount, moveDiscount } from "./promotion-discount-mode";
import "./promotion.css";

export interface SkuRef {
  id: string;
  code: string;
  name?: string | null;
  unit?: string | null;
  /** Đơn giá bán, chỉ để làm ví dụ trong hộp soạn. */
  salePrice?: number | null;
}

interface RewardDraft {
  key: number;
  type: PromotionRewardType;
  qty: string;
  giftSkus: SkuRef[];
  giftName: string;
  giftUnit: string;
  giftValue: string;
  amount: string;
  percent: string;
  maxAmount: string;
  target: PromotionRewardTarget;
}

interface Draft {
  name: string;
  status: "ACTIVE" | "PAUSED";
  periodType: PromotionPeriodType;
  startsOn: Dayjs | null;
  endsOn: Dayjs | null;
  periodYear: string;
  periodIndex: string;
  repeat: boolean;
  primarySkus: SkuRef[];
  buyMinQty: string;
  /** Trống = không giới hạn. */
  buyMaxQty: string;
  withItems: Array<{ key: number; sku: SkuRef | null; minQty: string }>;
  withLogic: "ALL" | "ANY";
  isMultiple: boolean;
  discountMode: PromotionDiscountMode;
  rewards: RewardDraft[];
  payNowType: PromotionPayNowType;
  payNowValue: string;
  stackable: boolean;
  warehouseIds: string[];
  quota: string;
}

let keySeed = 1;
const nextKey = () => keySeed++;

const num = (value: string): number | null => {
  const cleaned = value.replace(/[.\s]/g, "").replace(",", ".");
  if (cleaned === "") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
};
/** Tiền và phần trăm: chuỗi số thuần, dấu chấm là phần lẻ ("2.5" là 2,5 chứ không phải 25). */
const decimal = (value: string): number | null => {
  const text = normalizeNumberText(value);
  const parsed = Number(text);
  return text !== "" && Number.isFinite(parsed) ? parsed : null;
};
const MONEY_RULE = { min: 0, decimals: 2 } satisfies NumberRule;
const fmt = (value: number | null | undefined) =>
  value == null ? "" : String(value);
const money = (value: number) => value.toLocaleString("vi-VN");

function emptyReward(type: PromotionRewardType = "GIFT_SKU"): RewardDraft {
  return {
    key: nextKey(),
    type,
    qty: "1",
    giftSkus: [],
    giftName: "",
    giftUnit: "",
    giftValue: "",
    amount: "",
    percent: "",
    maxAmount: "",
    target: "ITEM",
  };
}

function draftFrom(
  promotion: Promotion | null,
  sku: SkuRef,
  defaultWarehouseIds: string[],
): Draft {
  const today = dayjs();
  if (!promotion) {
    return {
      name: "",
      status: "ACTIVE",
      periodType: "RANGE",
      startsOn: today,
      endsOn: today.endOf("month"),
      periodYear: String(today.year()),
      periodIndex: String(today.month() + 1),
      repeat: false,
      primarySkus: [sku],
      buyMinQty: "1",
      buyMaxQty: "",
      withItems: [],
      withLogic: "ALL",
      isMultiple: true,
      discountMode: "PARALLEL",
      rewards: [emptyReward()],
      payNowType: "NONE",
      payNowValue: "",
      stackable: false,
      warehouseIds: defaultWarehouseIds,
      quota: "",
    };
  }
  const start = promotion.starts_on ? dayjs(promotion.starts_on) : null;
  const index =
    promotion.period_type === "QUARTER"
      ? Math.floor((start?.month() ?? 0) / 3) + 1
      : (start?.month() ?? today.month()) + 1;
  return {
    name: promotion.name,
    status: promotion.status,
    periodType: promotion.period_type,
    startsOn: start,
    endsOn: promotion.ends_on ? dayjs(promotion.ends_on) : null,
    periodYear: String(start?.year() ?? today.year()),
    periodIndex: String(index),
    repeat: promotion.repeat,
    primarySkus: promotion.primary_skus,
    buyMinQty: fmt(promotion.buy_min_qty),
    buyMaxQty: fmt(promotion.buy_max_qty),
    withItems: promotion.with_items.map((item) => ({
      key: nextKey(),
      sku: item,
      minQty: fmt(item.min_qty),
    })),
    withLogic: promotion.with_logic,
    isMultiple: promotion.is_multiple,
    discountMode: promotion.discount_mode ?? "PARALLEL",
    rewards: promotion.rewards.map((reward) => ({
      key: nextKey(),
      type: reward.type,
      qty: fmt(reward.qty ?? 1),
      giftSkus: reward.gift_skus,
      giftName: reward.gift_name ?? "",
      giftUnit: reward.gift_unit ?? "",
      giftValue: fmt(reward.gift_value),
      amount: fmt(reward.amount),
      percent: fmt(reward.percent),
      maxAmount: fmt(reward.max_amount),
      target: reward.target ?? "ITEM",
    })),
    payNowType: promotion.pay_now_type,
    payNowValue: fmt(promotion.pay_now_value),
    stackable: promotion.stackable,
    warehouseIds: promotion.warehouses.map((w) => w.id),
    quota: fmt(promotion.quota),
  };
}

const discountsOf = (draft: Draft) =>
  draft.rewards.filter((reward) => isDiscount(reward.type));
const isSequential = (draft: Draft) =>
  draft.discountMode === "SEQUENTIAL" && discountsOf(draft).length > 1;

/** Kiểm tra trước khi gửi; BE vẫn kiểm lại. Trả về lỗi đầu tiên (đã dịch). */
function validate(draft: Draft, copy: Copy): string | null {
  if (!draft.name.trim())
    return copy("Nhập tên chương trình.", "Enter the program name.");
  if (draft.periodType === "RANGE" && !draft.startsOn)
    return copy("Chọn ngày bắt đầu.", "Choose the start date.");
  if (
    draft.periodType === "RANGE" &&
    draft.startsOn &&
    draft.endsOn &&
    draft.endsOn.isBefore(draft.startsOn, "day")
  )
    return copy(
      "Ngày kết thúc phải sau ngày bắt đầu.",
      "The end date must be after the start date.",
    );
  if (!((num(draft.buyMinQty) ?? 0) > 0))
    return copy("Số lượng mua phải lớn hơn 0.", "Quantity must be above 0.");
  if (
    draft.buyMaxQty.trim() &&
    !((num(draft.buyMaxQty) ?? 0) >= num(draft.buyMinQty)!)
  )
    return copy(
      "Số lượng đến phải bằng hoặc lớn hơn số lượng từ.",
      "Quantity to must not be below quantity from.",
    );
  if (
    draft.withItems.some((item) => !item.sku || !((num(item.minQty) ?? 0) > 0))
  )
    return copy(
      "Chọn sản phẩm và số lượng cho từng dòng mua kèm.",
      "Choose a product and quantity for each add-on line.",
    );
  if (draft.rewards.length === 0 && draft.payNowType === "NONE")
    return copy(
      "Thêm ít nhất một ưu đãi hoặc chiết khấu thanh toán ngay.",
      "Add at least one reward or a pay-now discount.",
    );
  for (const reward of draft.rewards) {
    if (reward.type === "GIFT_SKU" && reward.giftSkus.length === 0)
      return copy("Chọn sản phẩm tặng.", "Choose the gift products.");
    if (reward.type === "GIFT_OTHER" && !reward.giftName.trim())
      return copy("Nhập tên quà tặng.", "Enter the gift name.");
    if (reward.type === "CASH" && !((decimal(reward.amount) ?? 0) > 0))
      return copy("Nhập số tiền chiết khấu.", "Enter the discount amount.");
    if (
      reward.type === "PCT" &&
      !(
        (decimal(reward.percent) ?? 0) > 0 &&
        (decimal(reward.percent) ?? 0) <= 100
      )
    )
      return copy("Phần trăm phải từ 0 đến 100.", "Percent must be 0–100.");
  }
  if (draft.payNowType !== "NONE" && !((decimal(draft.payNowValue) ?? 0) > 0))
    return copy(
      "Nhập mức chiết khấu thanh toán ngay.",
      "Enter the pay-now discount.",
    );
  if (draft.warehouseIds.length === 0)
    return copy("Chọn ít nhất một kho.", "Choose at least one warehouse.");
  return null;
}

function toInput(draft: Draft): PromotionInput {
  const period: Partial<PromotionInput> =
    draft.periodType === "RANGE"
      ? {
          starts_on: draft.startsOn?.format("YYYY-MM-DD") ?? null,
          ends_on: draft.endsOn?.format("YYYY-MM-DD") ?? null,
        }
      : draft.periodType === "NONE"
        ? {}
        : {
            period_year: Number(draft.periodYear),
            period_index: Number(draft.periodIndex),
            repeat: draft.repeat,
          };
  return {
    name: draft.name.trim(),
    status: draft.status,
    period_type: draft.periodType,
    ...period,
    primary_sku_ids: draft.primarySkus.map((s) => s.id),
    buy_min_qty: num(draft.buyMinQty) ?? 1,
    buy_max_qty: num(draft.buyMaxQty),
    with_items: draft.withItems
      .filter((item) => item.sku)
      .map((item) => ({
        sku_id: item.sku!.id,
        min_qty: num(item.minQty) ?? 1,
      })),
    with_logic: draft.withLogic,
    is_multiple: draft.isMultiple,
    // Dưới hai khoản chiết khấu thì không có thứ tự để trừ.
    discount_mode: isSequential(draft) ? "SEQUENTIAL" : "PARALLEL",
    rewards: draft.rewards.map((reward) => {
      switch (reward.type) {
        case "GIFT_SKU":
          return {
            type: reward.type,
            qty: num(reward.qty) ?? 1,
            gift_sku_ids: reward.giftSkus.map((s) => s.id),
          };
        case "GIFT_OTHER":
          return {
            type: reward.type,
            qty: num(reward.qty) ?? 1,
            gift_name: reward.giftName.trim(),
            gift_unit: reward.giftUnit.trim() || null,
            gift_value: decimal(reward.giftValue),
          };
        case "CASH":
          return {
            type: reward.type,
            amount: decimal(reward.amount),
            target: reward.target,
          };
        default:
          return {
            type: reward.type,
            percent: decimal(reward.percent),
            max_amount: decimal(reward.maxAmount),
            target: reward.target,
          };
      }
    }),
    pay_now_type: draft.payNowType,
    pay_now_value:
      draft.payNowType === "NONE" ? null : decimal(draft.payNowValue),
    stackable: draft.stackable,
    warehouse_ids: draft.warehouseIds,
    quota: num(draft.quota),
  };
}

/** Câu tóm tắt cập nhật theo lựa chọn (cùng ý với `summary` của BE). */
function promotionSummary(draft: Draft, copy: Copy): string {
  const unit = draft.primarySkus[0]?.unit ?? copy("Chiếc", "pcs");
  const primary = draft.primarySkus.map((s) => s.code).join(", ");
  const withText = draft.withItems
    .filter((item) => item.sku)
    .map((item) => `${item.minQty} ${item.sku!.code}`)
    .join(
      draft.withLogic === "ALL"
        ? copy(" và ", " and ")
        : copy(" hoặc ", " or "),
    );
  const range = draft.buyMaxQty.trim()
    ? `${copy("từ", "from")} ${draft.buyMinQty || "?"} ${copy("đến", "to")} ${draft.buyMaxQty}`
    : `≥ ${draft.buyMinQty || "?"}`;
  const condition = `${copy("Mua", "Buy")} ${range} ${unit} ${primary}${
    withText ? ` + ${withText}` : ""
  }`;
  const target = (value: PromotionRewardTarget) =>
    value === "ORDER"
      ? copy("tổng đơn", "order total")
      : value === "CONDITION_ITEMS"
        ? copy("hàng trong điều kiện", "condition items")
        : copy("mỗi sản phẩm", "each item");
  const rewards = draft.rewards.map((reward) => {
    switch (reward.type) {
      case "GIFT_SKU":
        return `${copy("tặng", "gift")} ${reward.qty || 1} ${copy("SP khách chọn", "item of choice")} (${
          reward.giftSkus.map((s) => s.code).join(", ") || "…"
        })`;
      case "GIFT_OTHER":
        return `${copy("tặng", "gift")} ${reward.qty || 1} ${reward.giftUnit} ${reward.giftName || "…"}`.replace(
          /\s+/g,
          " ",
        );
      case "CASH":
        return `${copy("giảm", "discount")} ${money(decimal(reward.amount) ?? 0)}đ ${target(reward.target)}`;
      default:
        return `${copy("giảm", "discount")} ${reward.percent || 0}% ${target(reward.target)}${
          decimal(reward.maxAmount)
            ? ` (${copy("tối đa", "max")} ${money(decimal(reward.maxAmount)!)}đ)`
            : ""
        }`;
    }
  });
  if (draft.payNowType !== "NONE") {
    rewards.push(
      `CK ${draft.payNowType === "PCT" ? `${draft.payNowValue || 0}%` : `${money(decimal(draft.payNowValue) ?? 0)}đ`} ${copy(
        "nếu thanh toán ngay",
        "if paid now",
      )}`,
    );
  }
  return `${condition} → ${rewards.join(" + ") || "…"}${
    isSequential(draft) ? ` (${copy("trừ lần lượt", "deducted in order")})` : ""
  }${draft.isMultiple ? ` (${copy("nhân theo bội số", "multiplied")})` : ""}`;
}

/** Ô chọn SKU tìm trên máy chủ; giữ nhãn của SKU đã chọn. */
export function PromotionSkuPicker({
  value,
  onChange,
  exclude = [],
  ariaLabel,
  placeholder,
}: {
  value: SkuRef | null;
  onChange: (sku: SkuRef | null) => void;
  exclude?: string[];
  ariaLabel: string;
  placeholder?: string;
}) {
  const [keyword, setKeyword] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(keyword.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);
  const query = useQuery({
    queryKey: ["promotion-sku-picker", debounced],
    queryFn: () =>
      getMvpSkus({ keyword: debounced || undefined, per_page: 20 }),
    staleTime: 30_000,
    retry: false,
  });
  const rows = useMemo(() => {
    const found: SkuRef[] = (query.data?.data ?? []).map((row) => ({
      id: row.sku_id,
      code: row.sku_code,
      name: row.sku_name,
      unit: row.unit ?? null,
    }));
    const list =
      value && !found.some((s) => s.id === value.id)
        ? [value, ...found]
        : found;
    return list.filter((s) => s.id === value?.id || !exclude.includes(s.id));
  }, [query.data, value, exclude]);
  return (
    <UiAutocomplete
      aria-label={ariaLabel}
      placeholder={placeholder}
      options={rows.map((s) => ({
        value: s.id,
        label: s.name ? `${s.code} · ${s.name}` : s.code,
      }))}
      value={value?.id ?? null}
      loading={query.isFetching}
      filterMode="server"
      onInputChange={setKeyword}
      onChange={(id) => onChange(rows.find((s) => s.id === id) ?? null)}
    />
  );
}

export interface PromotionComposerDialogProps {
  open: boolean;
  onClose: () => void;
  /** SKU đang mở trong form: luôn có trong điều kiện mua. */
  sku: SkuRef;
  /** null = thêm mới. */
  promotion: Promotion | null;
  onSaved?: (promotion: Promotion) => void;
}

export function PromotionComposerDialog({
  open,
  onClose,
  sku,
  promotion,
  onSaved,
}: PromotionComposerDialogProps) {
  const copy = usePromotionCopy();
  const warehouses = useActiveWarehouses({ enabled: open });
  const warehouseRows = useMemo(
    () =>
      (warehouses.data ?? []).map((row) => ({
        id: String(row.id),
        code: String(row.code ?? ""),
        name: String(row.name ?? row.code ?? ""),
      })),
    [warehouses.data],
  );
  const [draft, setDraft] = useState<Draft>(() =>
    draftFrom(promotion, sku, []),
  );
  const [error, setError] = useState<string | null>(null);
  const save = useSavePromotion();

  useEffect(() => {
    if (open) {
      setDraft(draftFrom(promotion, sku, []));
      setError(null);
    }
  }, [open, promotion, sku]);
  // Mặc định chọn mọi kho người soạn được ghi (danh sách đã lọc theo quyền ghi).
  useEffect(() => {
    if (open && !promotion && warehouseRows.length) {
      setDraft((current) =>
        current.warehouseIds.length
          ? current
          : { ...current, warehouseIds: warehouseRows.map((w) => w.id) },
      );
    }
  }, [open, promotion, warehouseRows]);

  const payNowLabel = copy(
    "Mức chiết khấu thanh toán ngay",
    "Pay-now discount value",
  );
  const patch = (next: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...next }));
  const patchReward = (key: number, next: Partial<RewardDraft>) =>
    patch({
      rewards: draft.rewards.map((r) =>
        r.key === key ? { ...r, ...next } : r,
      ),
    });
  const discounts = discountsOf(draft);
  const sequential = isSequential(draft);
  const usedSkuIds = [
    ...draft.primarySkus.map((s) => s.id),
    ...draft.withItems.flatMap((item) => (item.sku ? [item.sku.id] : [])),
  ];

  const submit = () => {
    const problem = validate(draft, copy);
    setError(problem);
    if (problem) return;
    save.mutate(
      { id: promotion?.id, version: promotion?.version, input: toInput(draft) },
      {
        onSuccess: (saved) => {
          toast.success(
            promotion
              ? copy(
                  "Đã cập nhật chương trình khuyến mại.",
                  "Promotion updated.",
                )
              : copy(
                  `Đã tạo chương trình ${saved.code}.`,
                  `Created promotion ${saved.code}.`,
                ),
          );
          onSaved?.(saved);
          onClose();
        },
        // Lỗi hiện tại chỗ trong hộp, không lặp bằng toast (DESIGN_FOUNDATIONS §7).
        onError: (failure) => setError(getMutationErrorMessage(failure)),
      },
    );
  };

  const yearOptions = Array.from({ length: 4 }, (_, i) => {
    const year = String(dayjs().year() - 1 + i);
    return { value: year, label: year };
  });
  const selectedWarehouses = warehouseRows.filter((w) =>
    draft.warehouseIds.includes(w.id),
  ).length;
  const allWarehouses =
    warehouseRows.length > 0 && selectedWarehouses === warehouseRows.length;
  const indexOptions =
    draft.periodType === "QUARTER"
      ? [1, 2, 3, 4].map((q) => ({
          value: String(q),
          label: copy(`Quý ${q}`, `Q${q}`),
        }))
      : Array.from({ length: 12 }, (_, i) => ({
          value: String(i + 1),
          label: copy(`Tháng ${i + 1}`, `Month ${i + 1}`),
        }));
  const targetOptions = [
    { value: "ITEM", label: copy("Mỗi sản phẩm mua", "Each purchased item") },
    {
      value: "CONDITION_ITEMS",
      label: copy("Hàng trong điều kiện", "Condition items"),
    },
    { value: "ORDER", label: copy("Tổng đơn", "Order total") },
  ];

  return (
    <UiDialog
      open={open}
      onClose={save.isPending ? undefined : onClose}
      closeButton={{
        label: copy("Đóng", "Close"),
        onClick: onClose,
        disabled: save.isPending,
      }}
      maxWidth="md"
      className="promo-composer"
      title={
        <span className="promo-composer__title">
          {promotion
            ? copy("Sửa chương trình khuyến mại", "Edit promotion")
            : copy("Thêm chương trình khuyến mại", "Add promotion")}
          <span className="promo-wms-only">
            {copy(
              "Chỉ trên WMS · không gửi MISA",
              "WMS only · not sent to MISA",
            )}
          </span>
        </span>
      }
      actions={
        <div className="promo-composer__footer">
          <span className="promo-muted">
            {copy(
              "Áp dụng khi lập toa hàng trên WMS. MISA chỉ nhận số tiền KM/CK đã gộp vào chứng từ.",
              "Applied when creating sales invoices in WMS. MISA only receives the merged discount amounts.",
            )}
          </span>
          <ActionButton
            kind="cancel"
            onClick={onClose}
            disabled={save.isPending}
          />
          <ActionButton
            kind="save"
            label={copy("Lưu chương trình", "Save promotion")}
            loading={save.isPending}
            onClick={submit}
          />
        </div>
      }
    >
      <div className="promo-composer__body">
        <section className="promo-step" aria-labelledby="promo-step-1">
          <h4 className="promo-step__title" id="promo-step-1">
            <span className="promo-step__n">1</span>
            {copy("Thông tin chương trình", "Program details")}
          </h4>
          <div className="promo-row">
            <UiTextField
              className="promo-grow-2"
              size="small"
              label={copy("Tên chương trình", "Program name")}
              required
              placeholder={copy(
                "VD: Mua 3 tặng 1 – Quý I/2027",
                "e.g. Buy 3 get 1 – Q1/2027",
              )}
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
            <UiTextField
              className="promo-grow-1"
              size="small"
              label={copy("Mã", "Code")}
              value={
                promotion?.code ?? copy("Tự sinh khi lưu", "Generated on save")
              }
              slotProps={{ input: { readOnly: true } }}
            />
            <UiSelect
              label={copy("Trạng thái", "Status")}
              value={draft.status}
              minWidth={170}
              onChange={(v) => patch({ status: v as Draft["status"] })}
              options={[
                { value: "ACTIVE", label: copy("Đang áp dụng", "Active") },
                { value: "PAUSED", label: copy("Tạm dừng", "Paused") },
              ]}
            />
          </div>
        </section>

        <section className="promo-step" aria-labelledby="promo-step-2">
          <h4 className="promo-step__title" id="promo-step-2">
            <span className="promo-step__n">2</span>
            {copy("Thời gian áp dụng", "Period")}
          </h4>
          <div
            className="promo-seg"
            role="radiogroup"
            aria-label={copy("Kiểu thời gian", "Period type")}
          >
            {(
              [
                ["RANGE", copy("Từ ngày – đến ngày", "Date range")],
                ["MONTH", copy("Theo tháng", "By month")],
                ["QUARTER", copy("Theo quý", "By quarter")],
                ["NONE", copy("Không giới hạn", "No limit")],
              ] as Array<[PromotionPeriodType, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={draft.periodType === value}
                className={draft.periodType === value ? "on" : ""}
                onClick={() =>
                  patch({
                    periodType: value,
                    periodIndex:
                      value === "QUARTER"
                        ? String(
                            Math.min(
                              4,
                              Math.ceil(Number(draft.periodIndex) / 3) || 1,
                            ),
                          )
                        : draft.periodIndex,
                  })
                }
              >
                {label}
              </button>
            ))}
          </div>
          {draft.periodType === "RANGE" ? (
            <div className="promo-dates">
              <div>
                <span className="promo-lb">{copy("Từ ngày", "From")}</span>
                <UiVuexyDateField
                  aria-label={copy("Từ ngày", "From")}
                  value={draft.startsOn}
                  maxDate={draft.endsOn}
                  onChange={(v) => patch({ startsOn: v })}
                />
              </div>
              <div>
                <span className="promo-lb">{copy("Đến ngày", "To")}</span>
                <UiVuexyDateField
                  aria-label={copy("Đến ngày", "To")}
                  value={draft.endsOn}
                  minDate={draft.startsOn}
                  placeholder={copy("Không giới hạn", "Open-ended")}
                  onChange={(v) => patch({ endsOn: v })}
                />
              </div>
            </div>
          ) : draft.periodType === "NONE" ? (
            <p className="promo-muted">
              {copy(
                "Áp dụng đến khi tạm dừng chương trình.",
                "Runs until the program is paused.",
              )}
            </p>
          ) : (
            <div className="promo-row">
              <UiSelect
                aria-label={
                  draft.periodType === "QUARTER"
                    ? copy("Quý", "Quarter")
                    : copy("Tháng", "Month")
                }
                value={draft.periodIndex}
                minWidth={150}
                // 12 tháng vượt ngưỡng tự bật ô gõ-để-tìm: ô đó hẹp, cắt chữ và
                // có nút × xóa tháng dù tháng là bắt buộc.
                searchable={false}
                onChange={(v) => patch({ periodIndex: v })}
                options={indexOptions}
              />
              <UiSelect
                aria-label={copy("Năm", "Year")}
                value={draft.periodYear}
                minWidth={110}
                onChange={(v) => patch({ periodYear: v })}
                options={yearOptions}
              />
              <label className="promo-check">
                <input
                  type="checkbox"
                  checked={draft.repeat}
                  onChange={(e) => patch({ repeat: e.target.checked })}
                />
                {draft.periodType === "QUARTER"
                  ? copy("Lặp lại hằng quý", "Repeat every quarter")
                  : copy("Lặp lại hằng tháng", "Repeat every month")}
              </label>
            </div>
          )}
        </section>

        <section className="promo-step" aria-labelledby="promo-step-3">
          <h4 className="promo-step__title" id="promo-step-3">
            <span className="promo-step__n">3</span>
            {copy("Điều kiện: khách mua", "Condition: customer buys")}
            <span className="promo-step__hint">
              {copy(
                "(sản phẩm đang nhập luôn có trong điều kiện)",
                "(the current product is always included)",
              )}
            </span>
          </h4>
          <div className="promo-row">
            {draft.primarySkus.map((primary) => (
              <span key={primary.id} className="promo-skuchip">
                {primary.code}
                {primary.id === sku.id
                  ? ` · ${copy("SKU đang nhập", "current SKU")}`
                  : ""}
                {primary.id !== sku.id ? (
                  <button
                    type="button"
                    aria-label={copy(
                      `Bỏ ${primary.code}`,
                      `Remove ${primary.code}`,
                    )}
                    onClick={() =>
                      patch({
                        primarySkus: draft.primarySkus.filter(
                          (s) => s.id !== primary.id,
                        ),
                      })
                    }
                  >
                    ×
                  </button>
                ) : null}
              </span>
            ))}
            <span className="promo-lb">
              {copy("Số lượng từ", "Quantity from")}
            </span>
            <UiTextField
              size="small"
              className="promo-num"
              slotProps={{
                htmlInput: {
                  "aria-label": copy("Số lượng từ", "Quantity from"),
                },
              }}
              inputMode="decimal"
              value={draft.buyMinQty}
              onChange={(e) => patch({ buyMinQty: e.target.value })}
            />
            <span className="promo-lb">{copy("đến", "to")}</span>
            <UiTextField
              size="small"
              className="promo-num promo-num--max"
              slotProps={{
                htmlInput: {
                  "aria-label": copy("Số lượng đến", "Quantity to"),
                },
              }}
              inputMode="decimal"
              placeholder={copy("Không giới hạn", "No limit")}
              value={draft.buyMaxQty}
              onChange={(e) => patch({ buyMaxQty: e.target.value })}
            />
            <span className="promo-lb">{sku.unit ?? copy("Chiếc", "pcs")}</span>
          </div>
          {draft.withItems.map((item, index) => (
            <div className="promo-row" key={item.key}>
              <span className="promo-lb">{copy("Mua kèm", "With")}</span>
              <div className="promo-grow-2">
                <PromotionSkuPicker
                  ariaLabel={copy(
                    `Sản phẩm mua kèm ${index + 1}`,
                    `Add-on product ${index + 1}`,
                  )}
                  placeholder={copy(
                    "Tìm mã hoặc tên SKU",
                    "Search SKU code or name",
                  )}
                  value={item.sku}
                  exclude={usedSkuIds}
                  onChange={(next) =>
                    patch({
                      withItems: draft.withItems.map((w) =>
                        w.key === item.key ? { ...w, sku: next } : w,
                      ),
                    })
                  }
                />
              </div>
              <span className="promo-lb">{copy("SL từ", "Qty from")}</span>
              <UiTextField
                size="small"
                className="promo-num"
                slotProps={{
                  htmlInput: {
                    "aria-label": copy(
                      `Số lượng mua kèm ${index + 1}`,
                      `Add-on quantity ${index + 1}`,
                    ),
                  },
                }}
                inputMode="decimal"
                value={item.minQty}
                onChange={(e) =>
                  patch({
                    withItems: draft.withItems.map((w) =>
                      w.key === item.key ? { ...w, minQty: e.target.value } : w,
                    ),
                  })
                }
              />
              <ActionButton
                kind="delete"
                iconOnly
                className="promo-del"
                aria-label={copy(
                  `Xóa dòng mua kèm ${index + 1}`,
                  `Remove add-on ${index + 1}`,
                )}
                onClick={() =>
                  patch({
                    withItems: draft.withItems.filter(
                      (w) => w.key !== item.key,
                    ),
                  })
                }
              />
            </div>
          ))}
          {draft.withItems.length > 1 ? (
            <div className="promo-row">
              <span className="promo-lb">
                {copy("Điều kiện mua kèm:", "Add-on rule:")}
              </span>
              <UiSelect
                aria-label={copy("Điều kiện mua kèm", "Add-on rule")}
                value={draft.withLogic}
                minWidth={280}
                onChange={(v) => patch({ withLogic: v as Draft["withLogic"] })}
                options={[
                  {
                    value: "ALL",
                    label: copy(
                      "Mua đủ TẤT CẢ sản phẩm trên",
                      "Buy ALL listed products",
                    ),
                  },
                  {
                    value: "ANY",
                    label: copy(
                      "Mua MỘT TRONG các sản phẩm kèm",
                      "Buy ANY one of them",
                    ),
                  },
                ]}
              />
            </div>
          ) : null}
          <button
            type="button"
            className="promo-addl"
            onClick={() =>
              patch({
                withItems: [
                  ...draft.withItems,
                  { key: nextKey(), sku: null, minQty: "1" },
                ],
              })
            }
          >
            ＋ {copy("Mua kèm sản phẩm khác", "Add another product")}
          </button>
          <label className="promo-check promo-check--block">
            <input
              type="checkbox"
              checked={draft.isMultiple}
              onChange={(e) => patch({ isMultiple: e.target.checked })}
            />
            {copy(
              "Nhân theo bội số (mua 6 tặng 2, mua 9 tặng 3…)",
              "Multiply by multiples (buy 6 get 2, buy 9 get 3…)",
            )}
          </label>
        </section>

        <section className="promo-step" aria-labelledby="promo-step-4">
          <h4 className="promo-step__title" id="promo-step-4">
            <span className="promo-step__n">4</span>
            {copy("Ưu đãi: khách được", "Reward: customer gets")}
            <span className="promo-step__hint">
              {copy(
                "(có thể kết hợp nhiều ưu đãi)",
                "(rewards can be combined)",
              )}
            </span>
            {discounts.length > 1 ? (
              <DiscountModeToggle
                value={draft.discountMode}
                onChange={(discountMode) => patch({ discountMode })}
              />
            ) : null}
          </h4>
          <div className="promo-frame">
            <table
              className={`promo-grid promo-rewards${sequential ? " promo-rewards--ordered" : ""}`}
            >
              <thead>
                <tr>
                  <th>#</th>
                  <th>{copy("Loại ưu đãi", "Reward type")}</th>
                  <th>{copy("Khách được", "Customer gets")}</th>
                  <th>{copy("Số lượng", "Quantity")}</th>
                  {sequential ? (
                    <th>{copy("Thứ tự trừ", "Deduction order")}</th>
                  ) : null}
                  <th aria-label={copy("Xóa", "Remove")} />
                </tr>
              </thead>
              <tbody>
                {draft.rewards.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="promo-rewards__empty">
                      {copy("Chưa có ưu đãi nào.", "No rewards yet.")}
                    </td>
                  </tr>
                ) : null}
                {draft.rewards.map((reward, index) => {
                  const isGift =
                    reward.type === "GIFT_SKU" || reward.type === "GIFT_OTHER";
                  return (
                    <tr key={reward.key}>
                      <td>{index + 1}</td>
                      <td>
                        <UiSelect
                          aria-label={copy(
                            `Loại ưu đãi ${index + 1}`,
                            `Reward type ${index + 1}`,
                          )}
                          value={reward.type}
                          fullWidth
                          onChange={(v) =>
                            patchReward(reward.key, {
                              type: v as PromotionRewardType,
                            })
                          }
                          options={[
                            {
                              value: "GIFT_SKU",
                              label: copy("Tặng sản phẩm", "Gift product"),
                            },
                            {
                              value: "GIFT_OTHER",
                              label: copy("Tặng quà khác", "Other gift"),
                            },
                            {
                              value: "CASH",
                              label: copy("Chiết khấu tiền", "Cash discount"),
                            },
                            {
                              value: "PCT",
                              label: copy(
                                "Chiết khấu theo %",
                                "Percent discount",
                              ),
                            },
                          ]}
                        />
                      </td>
                      <td>
                        {isGift ? null : (
                          <div className="promo-row">
                            {reward.type === "CASH" ? (
                              <>
                                <UiPriceField
                                  size="small"
                                  className="promo-money"
                                  slotProps={{
                                    htmlInput: {
                                      "aria-label": copy(
                                        `Số tiền giảm ${index + 1}`,
                                        `Discount amount ${index + 1}`,
                                      ),
                                    },
                                  }}
                                  rule={MONEY_RULE}
                                  value={reward.amount}
                                  onChange={(next) =>
                                    patchReward(reward.key, { amount: next })
                                  }
                                />
                                <span className="promo-lb">đ</span>
                              </>
                            ) : null}
                            {reward.type === "PCT" ? (
                              <>
                                <UiTextField
                                  size="small"
                                  className="promo-num"
                                  slotProps={{
                                    htmlInput: {
                                      "aria-label": copy(
                                        `Phần trăm giảm ${index + 1}`,
                                        `Discount percent ${index + 1}`,
                                      ),
                                    },
                                  }}
                                  inputMode="decimal"
                                  value={reward.percent}
                                  onChange={(e) =>
                                    patchReward(reward.key, {
                                      percent: e.target.value,
                                    })
                                  }
                                />
                                <span className="promo-lb">%</span>
                                <span className="promo-lb">
                                  {copy("tối đa", "max")}
                                </span>
                                <UiPriceField
                                  size="small"
                                  className="promo-money"
                                  slotProps={{
                                    htmlInput: {
                                      "aria-label": copy(
                                        `Mức giảm tối đa ${index + 1}`,
                                        `Maximum discount ${index + 1}`,
                                      ),
                                    },
                                  }}
                                  placeholder={copy(
                                    "Không giới hạn",
                                    "No limit",
                                  )}
                                  rule={MONEY_RULE}
                                  value={reward.maxAmount}
                                  onChange={(next) =>
                                    patchReward(reward.key, { maxAmount: next })
                                  }
                                />
                              </>
                            ) : null}
                            {reward.type === "CASH" || reward.type === "PCT" ? (
                              <UiSelect
                                aria-label={copy(
                                  `Áp vào ${index + 1}`,
                                  `Applies to ${index + 1}`,
                                )}
                                value={reward.target}
                                minWidth={190}
                                onChange={(v) =>
                                  patchReward(reward.key, {
                                    target: v as PromotionRewardTarget,
                                  })
                                }
                                options={targetOptions}
                              />
                            ) : null}
                          </div>
                        )}
                        {reward.type === "GIFT_SKU" ? (
                          <div className="promo-gifts">
                            <span className="promo-lb">
                              {copy(
                                "Khách chọn một trong:",
                                "Customer picks one of:",
                              )}
                            </span>
                            <div className="promo-tags">
                              {reward.giftSkus.map((gift) => (
                                <span key={gift.id} className="promo-tag">
                                  <b>{gift.code}</b>
                                  {gift.name ? <span>{gift.name}</span> : null}
                                  <button
                                    type="button"
                                    aria-label={copy(
                                      `Bỏ ${gift.code}`,
                                      `Remove ${gift.code}`,
                                    )}
                                    onClick={() =>
                                      patchReward(reward.key, {
                                        giftSkus: reward.giftSkus.filter(
                                          (g) => g.id !== gift.id,
                                        ),
                                      })
                                    }
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                              <div className="promo-tags__picker">
                                <PromotionSkuPicker
                                  ariaLabel={copy(
                                    `Thêm sản phẩm tặng ${index + 1}`,
                                    `Add gift product ${index + 1}`,
                                  )}
                                  placeholder={copy(
                                    "＋ Thêm sản phẩm tặng",
                                    "＋ Add gift product",
                                  )}
                                  value={null}
                                  exclude={reward.giftSkus.map((g) => g.id)}
                                  onChange={(next) =>
                                    next &&
                                    patchReward(reward.key, {
                                      giftSkus: [...reward.giftSkus, next],
                                    })
                                  }
                                />
                              </div>
                            </div>
                          </div>
                        ) : null}
                        {reward.type === "GIFT_OTHER" ? (
                          <div className="promo-row">
                            <UiTextField
                              size="small"
                              className="promo-grow-2"
                              label={copy("Tên quà", "Gift name")}
                              placeholder={copy(
                                "VD: Áo mưa Hoa Nam",
                                "e.g. Raincoat",
                              )}
                              value={reward.giftName}
                              onChange={(e) =>
                                patchReward(reward.key, {
                                  giftName: e.target.value,
                                })
                              }
                            />
                            <UiTextField
                              size="small"
                              className="promo-grow-1"
                              label={copy("Đơn vị", "Unit")}
                              value={reward.giftUnit}
                              onChange={(e) =>
                                patchReward(reward.key, {
                                  giftUnit: e.target.value,
                                })
                              }
                            />
                            <UiPriceField
                              size="small"
                              className="promo-grow-1"
                              label={copy(
                                "Giá trị ước tính (đ)",
                                "Estimated value",
                              )}
                              rule={MONEY_RULE}
                              value={reward.giftValue}
                              onChange={(next) =>
                                patchReward(reward.key, { giftValue: next })
                              }
                            />
                          </div>
                        ) : null}
                      </td>
                      <td
                        data-label={copy("Số lượng", "Quantity")}
                        className={isGift ? undefined : "is-empty"}
                      >
                        {isGift ? (
                          <UiTextField
                            size="small"
                            className="promo-num"
                            slotProps={{
                              htmlInput: {
                                "aria-label": copy(
                                  `Số lượng tặng ${index + 1}`,
                                  `Gift quantity ${index + 1}`,
                                ),
                              },
                            }}
                            inputMode="decimal"
                            value={reward.qty}
                            onChange={(e) =>
                              patchReward(reward.key, { qty: e.target.value })
                            }
                          />
                        ) : (
                          "—"
                        )}
                      </td>
                      {sequential ? (
                        <td
                          data-label={copy("Thứ tự trừ", "Deduction order")}
                          className={isGift ? "is-empty" : undefined}
                        >
                          {isGift ? (
                            "—"
                          ) : (
                            <DiscountOrderCell
                              position={discounts.indexOf(reward) + 1}
                              total={discounts.length}
                              onMove={(step) =>
                                patch({
                                  rewards: moveDiscount(
                                    draft.rewards,
                                    reward.key,
                                    step,
                                  ),
                                })
                              }
                            />
                          )}
                        </td>
                      ) : null}
                      <td>
                        <ActionButton
                          kind="delete"
                          iconOnly
                          className="promo-del"
                          aria-label={copy(
                            `Xóa ưu đãi ${index + 1}`,
                            `Remove reward ${index + 1}`,
                          )}
                          onClick={() =>
                            patch({
                              rewards: draft.rewards.filter(
                                (r) => r.key !== reward.key,
                              ),
                            })
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="promo-addl"
            onClick={() =>
              patch({ rewards: [...draft.rewards, emptyReward("GIFT_OTHER")] })
            }
          >
            ＋ {copy("Thêm ưu đãi", "Add reward")}
          </button>
          {discounts.length > 1 ? (
            <DiscountExample
              steps={discounts.map((reward) => ({
                type: reward.type as "CASH" | "PCT",
                value:
                  decimal(
                    reward.type === "CASH" ? reward.amount : reward.percent,
                  ) ?? 0,
                max: decimal(reward.maxAmount),
              }))}
              mode={draft.discountMode}
              salePrice={sku.salePrice}
            />
          ) : null}
        </section>

        <section className="promo-step" aria-labelledby="promo-step-5">
          <h4 className="promo-step__title" id="promo-step-5">
            <span className="promo-step__n">5</span>
            {copy("Điều kiện thanh toán & áp dụng", "Payment & scope")}
          </h4>
          <div className="promo-row">
            <span className="promo-lb">
              {copy(
                "Chiết khấu tổng khi thanh toán ngay:",
                "Pay-now discount:",
              )}
            </span>
            <UiSelect
              aria-label={copy(
                "Chiết khấu thanh toán ngay",
                "Pay-now discount",
              )}
              value={draft.payNowType}
              minWidth={300}
              onChange={(v) => patch({ payNowType: v as PromotionPayNowType })}
              options={[
                { value: "NONE", label: copy("Không áp dụng", "None") },
                {
                  value: "PCT",
                  label: copy(
                    "Chiết khấu % tổng đơn nếu thanh toán ngay",
                    "% of order total if paid now",
                  ),
                },
                {
                  value: "AMOUNT",
                  label: copy(
                    "Chiết khấu số tiền nếu thanh toán ngay",
                    "Fixed amount if paid now",
                  ),
                },
              ]}
            />
            {draft.payNowType !== "NONE" ? (
              <>
                {draft.payNowType === "PCT" ? (
                  <UiTextField
                    size="small"
                    className="promo-num"
                    slotProps={{ htmlInput: { "aria-label": payNowLabel } }}
                    inputMode="decimal"
                    value={draft.payNowValue}
                    onChange={(e) => patch({ payNowValue: e.target.value })}
                  />
                ) : (
                  <UiPriceField
                    size="small"
                    className="promo-money"
                    slotProps={{ htmlInput: { "aria-label": payNowLabel } }}
                    rule={MONEY_RULE}
                    value={draft.payNowValue}
                    onChange={(next) => patch({ payNowValue: next })}
                  />
                )}
                <span className="promo-lb">
                  {draft.payNowType === "PCT" ? "%" : "đ"}
                </span>
              </>
            ) : null}
          </div>
          <label className="promo-check promo-check--block">
            <input
              type="checkbox"
              checked={draft.stackable}
              onChange={(e) => patch({ stackable: e.target.checked })}
            />
            {copy(
              "Cho phép cộng dồn với chương trình khác",
              "Can be combined with other programs",
            )}
          </label>
          <div className="promo-lb">
            {copy("Áp dụng cho kho", "Warehouses")}{" "}
            <b>
              ({selectedWarehouses}/{warehouseRows.length})
            </b>
          </div>
          <div className="promo-frame">
            <table className="promo-grid promo-warehouses">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label={copy(
                        "Chọn tất cả kho",
                        "Select all warehouses",
                      )}
                      ref={(node) => {
                        if (node)
                          node.indeterminate =
                            selectedWarehouses > 0 && !allWarehouses;
                      }}
                      checked={allWarehouses}
                      disabled={warehouseRows.length === 0}
                      onChange={() =>
                        patch({
                          // Giữ kho của chương trình mà người soạn không được ghi.
                          warehouseIds: [
                            ...draft.warehouseIds.filter(
                              (id) => !warehouseRows.some((w) => w.id === id),
                            ),
                            ...(allWarehouses
                              ? []
                              : warehouseRows.map((w) => w.id)),
                          ],
                        })
                      }
                    />
                  </th>
                  <th>{copy("Mã kho", "Warehouse code")}</th>
                  <th>{copy("Tên kho", "Warehouse name")}</th>
                </tr>
              </thead>
              <tbody>
                {warehouseRows.map((warehouse) => {
                  const checked = draft.warehouseIds.includes(warehouse.id);
                  const inputId = `promo-warehouse-${warehouse.id}`;
                  return (
                    <tr
                      key={warehouse.id}
                      className={checked ? "on" : undefined}
                    >
                      <td>
                        <input
                          id={inputId}
                          type="checkbox"
                          aria-label={`${warehouse.code} ${warehouse.name}`}
                          checked={checked}
                          onChange={() =>
                            patch({
                              warehouseIds: checked
                                ? draft.warehouseIds.filter(
                                    (id) => id !== warehouse.id,
                                  )
                                : [...draft.warehouseIds, warehouse.id],
                            })
                          }
                        />
                      </td>
                      <td>
                        <label htmlFor={inputId}>
                          <b>{warehouse.code}</b>
                        </label>
                      </td>
                      <td>
                        <label htmlFor={inputId}>{warehouse.name}</label>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="promo-row">
            <span className="promo-lb">
              {copy("Giới hạn số suất:", "Quota:")}
            </span>
            <UiTextField
              size="small"
              className="promo-money"
              slotProps={{
                htmlInput: { "aria-label": copy("Giới hạn số suất", "Quota") },
              }}
              placeholder={copy("Không giới hạn", "No limit")}
              inputMode="numeric"
              value={draft.quota}
              onChange={(e) => patch({ quota: e.target.value })}
            />
          </div>
        </section>

        <section className="promo-step" aria-labelledby="promo-step-summary">
          <h4 className="promo-step__title" id="promo-step-summary">
            <span className="promo-step__n">✓</span>
            {copy("Tóm tắt", "Summary")}
          </h4>
          <div className="promo-summary" aria-live="polite">
            {promotionSummary(draft, copy)}
          </div>
          {error ? (
            <p className="promo-error" role="alert">
              {error}
            </p>
          ) : null}
        </section>
      </div>
    </UiDialog>
  );
}
