/**
 * Form state của hồ sơ kế toán MISA trong form SKU (GĐ3 kế hoạch MISA ở BE):
 * giữ chuỗi người dùng gõ, đổi qua lại với API và kiểm tra trước khi gửi.
 */
import type {
  SkuAccountingInput,
  SkuDiscountTier,
  SkuUnitConversionInput,
} from "@/modules/master-data/types/mvp-master.types";
import type {
  MisaPrefill,
  SkuAccountingProfile,
} from "@/modules/master-data/services/sku-misa.service";
import { checkNumber, type NumberRule } from "@/shared/validation/number-rules";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { localizedEnglish } from "@/shared/i18n/localized-english";

/** Lời nhắn kiểm tra ngoài component (theo ngôn ngữ đang chọn). */
const msg = (vi: string, en: string) =>
  useLanguageStore.getState().language === "vi" ? vi : localizedEnglish(en);

/** Khoá lỗi 422 của BE cho khối `accounting`, để hiện dưới đúng ô. */
export const ACCOUNTING_ERROR_FIELDS = [
  "inventory_item_type",
  "item_category_ids",
  "guaranty_period",
  "description",
  "purchase_description",
  "sale_description",
  "default_warehouse_id",
  "inventory_account",
  "sale_account",
  "discount_account",
  "sale_off_account",
  "return_account",
  "cogs_account",
  "purchase_discount_rate",
  "fixed_unit_price",
  "purchase_last_unit_price",
  "sale_price1",
  "tax_rate",
  "import_tax_rate",
  "export_tax_rate",
  "specific_item_type",
  "special_tax_group",
  "discount_type",
  "discount_tiers",
  "unit_conversions",
  // Lỗi từng dòng của hai bảng (tối đa 20 dòng như BE).
  ...Array.from({ length: 20 }, (_, i) => [
    `discount_tiers.${i}.qty_from`,
    `discount_tiers.${i}.qty_to`,
    `discount_tiers.${i}.value`,
    `unit_conversions.${i}.unit_id`,
    `unit_conversions.${i}.rate`,
    `unit_conversions.${i}.operator`,
    `unit_conversions.${i}.sale_price1`,
  ]).flat(),
].map((field) => `accounting.${field}`);

/** Số dòng tối đa của bảng chiết khấu / đơn vị chuyển đổi (khớp BE). */
export const MAX_ACCOUNTING_ROWS = 20;

export const ACCOUNT_FIELDS = [
  "inventory_account",
  "sale_account",
  "discount_account",
  "sale_off_account",
  "return_account",
  "cogs_account",
] as const;

export const PRICE_FIELDS = [
  "fixed_unit_price",
  "purchase_last_unit_price",
  "sale_price1",
  "sale_price2",
  "sale_price3",
] as const;

export const RATE_FIELDS = [
  "purchase_discount_rate",
  "import_tax_rate",
  "export_tax_rate",
] as const;

const TEXT_FIELDS = [
  "guaranty_period",
  "description",
  "purchase_description",
  "sale_description",
] as const;

type AccountField = (typeof ACCOUNT_FIELDS)[number];
type NumberField = (typeof PRICE_FIELDS)[number] | (typeof RATE_FIELDS)[number];
type TextField = (typeof TEXT_FIELDS)[number];

export interface DiscountTierRow {
  key: string;
  qtyFrom: string;
  /** Trống = "trở lên" (chỉ bậc cuối). */
  qtyTo: string;
  value: string;
}

export interface UnitConversionRow {
  key: string;
  unitId: string;
  rate: string;
  operator: "MUL" | "DIV";
  salePrice1: string;
}

export type SkuAccountingForm = Record<
  AccountField | NumberField | TextField,
  string
> & {
  version: number | null;
  inventoryItemType: string;
  itemCategoryIds: string[];
  defaultWarehouseId: string;
  taxRate: string;
  /** "" = Không có. */
  specificItemType: string;
  /** "" = Không chịu. */
  specialTaxGroup: string;
  discountType: string;
  discountTiers: DiscountTierRow[];
  unitConversions: UnitConversionRow[];
};

let rowSeq = 0;
/** Khóa React cho một dòng bảng (không gửi BE). */
export const newRowKey = () => `row-${(rowSeq += 1)}`;

export const emptyDiscountTier = (qtyFrom = ""): DiscountTierRow => ({
  key: newRowKey(),
  qtyFrom,
  qtyTo: "",
  value: "",
});

export const emptyUnitConversion = (): UnitConversionRow => ({
  key: newRowKey(),
  unitId: "",
  rate: "",
  operator: "MUL",
  salePrice1: "",
});

/** Khớp luật BE: giá 0…999.999.999.999, tối đa 4 số lẻ; tỷ lệ 0…100. */
export const PRICE_RULE: NumberRule = {
  min: 0,
  max: 999_999_999_999,
  decimals: 4,
};
export const RATE_RULE: NumberRule = { min: 0, max: 100, decimals: 4 };

export const ITEM_TYPE_OPTIONS: Array<{
  value: string;
  vi: string;
  en: string;
}> = [
  { value: "0", vi: "Hàng hóa", en: "Goods" },
  { value: "1", vi: "Thành phẩm", en: "Finished goods" },
  { value: "2", vi: "Dịch vụ", en: "Service" },
  { value: "3", vi: "Nguyên vật liệu", en: "Raw material" },
];

export const TAX_RATE_OPTIONS: Array<{
  value: string;
  vi: string;
  en: string;
}> = [
  { value: "0", vi: "0%", en: "0%" },
  { value: "5", vi: "5%", en: "5%" },
  { value: "8", vi: "8%", en: "8%" },
  { value: "10", vi: "10%", en: "10%" },
  { value: "-1", vi: "Không chịu thuế (KCT)", en: "Not taxable" },
];

/** Thời hạn bảo hành theo mockup; lưu đúng chữ tiếng Việt vì MISA nhận chuỗi. */
export const WARRANTY_OPTIONS: Array<{ value: string; en: string }> = [
  { value: "Không bảo hành", en: "No warranty" },
  { value: "6 tháng", en: "6 months" },
  { value: "12 tháng", en: "12 months" },
  { value: "18 tháng", en: "18 months" },
  { value: "24 tháng", en: "24 months" },
  { value: "36 tháng", en: "36 months" },
];

export const SPECIFIC_ITEM_TYPE_OPTIONS: Array<{
  value: string;
  vi: string;
  en: string;
}> = [
  { value: "", vi: "Không có", en: "None" },
  { value: "1", vi: "Theo dõi số lô, hạn dùng", en: "Track lot and expiry" },
  {
    value: "2",
    vi: "Theo dõi mã quy cách (serial)",
    en: "Track spec code (serial)",
  },
];

export const DISCOUNT_TYPE_OPTIONS: Array<{
  value: string;
  vi: string;
  en: string;
  /** Tiêu đề cột giá trị của bảng bậc. */
  columnVi: string;
  columnEn: string;
}> = [
  {
    value: "1",
    vi: "% chiết khấu",
    en: "Discount %",
    columnVi: "% chiết khấu",
    columnEn: "Discount %",
  },
  {
    value: "2",
    vi: "Số tiền chiết khấu",
    en: "Discount amount",
    columnVi: "Số tiền chiết khấu",
    columnEn: "Discount amount",
  },
  {
    value: "3",
    vi: "Số tiền CK/1 đơn vị SL",
    en: "Discount per unit",
    columnVi: "Số tiền CK/1 đơn vị",
    columnEn: "Discount per unit",
  },
  {
    value: "0",
    vi: "Không chiết khấu",
    en: "No discount",
    columnVi: "Giá trị",
    columnEn: "Value",
  },
];

/** Số lượng 0…999.999.999.999, tối đa 4 số lẻ (khớp BE). */
export const QTY_RULE: NumberRule = {
  min: 0,
  max: 999_999_999_999,
  decimals: 4,
};
/** Tỷ lệ chuyển đổi > 0, tối đa 6 số lẻ. */
export const CONVERSION_RATE_RULE: NumberRule = {
  min: 0,
  max: 999_999_999,
  decimals: 6,
};

/** "6" / "2,5": bỏ đuôi ",00" như mô tả trong mockup. */
export function formatQuantity(value: number): string {
  return String(Number(value.toFixed(6))).replace(".", ",");
}

/** "1 Thùng = 6 Cái" (phép nhân) hoặc "6 Thùng = 1 Cái" (phép chia). */
export function conversionText(
  unitName: string,
  rate: string,
  operator: "MUL" | "DIV",
  baseUnit: string,
): string {
  const number = Number(rate.replace(",", "."));
  if (!unitName || !rate.trim() || !Number.isFinite(number) || number <= 0)
    return "";
  const base = baseUnit.trim() || "đơn vị tính";
  return operator === "DIV"
    ? `${formatQuantity(number)} ${unitName} = 1 ${base}`
    : `1 ${unitName} = ${formatQuantity(number)} ${base}`;
}

export function emptyAccountingForm(): SkuAccountingForm {
  const form = {
    version: null,
    inventoryItemType: "0",
    itemCategoryIds: [],
    defaultWarehouseId: "",
    taxRate: "",
    specificItemType: "",
    specialTaxGroup: "",
    discountType: "1",
    discountTiers: [],
    unitConversions: [],
  } as unknown as SkuAccountingForm;
  for (const field of [
    ...ACCOUNT_FIELDS,
    ...PRICE_FIELDS,
    ...RATE_FIELDS,
    ...TEXT_FIELDS,
  ]) {
    form[field] = "";
  }
  return form;
}

const text = (value: unknown) =>
  value === null || value === undefined ? "" : String(value);

function fill(
  form: SkuAccountingForm,
  source: Partial<Omit<SkuAccountingInput, "version">>,
): SkuAccountingForm {
  const next = { ...form };
  if (
    source.inventory_item_type !== undefined &&
    source.inventory_item_type !== null
  ) {
    next.inventoryItemType = String(source.inventory_item_type);
  }
  if (source.item_category_ids !== undefined) {
    next.itemCategoryIds = [...(source.item_category_ids ?? [])];
  }
  if (source.default_warehouse_id !== undefined) {
    next.defaultWarehouseId = text(source.default_warehouse_id);
  }
  if (source.tax_rate !== undefined) next.taxRate = text(source.tax_rate);
  if (source.specific_item_type !== undefined) {
    next.specificItemType = source.specific_item_type
      ? String(source.specific_item_type)
      : "";
  }
  if (source.special_tax_group !== undefined) {
    next.specialTaxGroup = text(source.special_tax_group);
  }
  if (source.discount_type !== undefined) {
    next.discountType =
      source.discount_type === null ? "1" : String(source.discount_type);
  }
  if (source.discount_tiers !== undefined) {
    next.discountTiers = (source.discount_tiers ?? []).map((tier) => ({
      key: newRowKey(),
      qtyFrom: text(tier.qty_from),
      qtyTo: text(tier.qty_to),
      value: text(tier.value),
    }));
  }
  if (source.unit_conversions !== undefined) {
    next.unitConversions = (source.unit_conversions ?? []).map((row) => ({
      key: newRowKey(),
      unitId: row.unit_id,
      rate: text(row.rate),
      operator: row.operator === "DIV" ? "DIV" : "MUL",
      salePrice1: text(row.sale_price1),
    }));
  }
  for (const field of [
    ...ACCOUNT_FIELDS,
    ...PRICE_FIELDS,
    ...RATE_FIELDS,
    ...TEXT_FIELDS,
  ]) {
    if (source[field] !== undefined) next[field] = text(source[field]);
  }
  return next;
}

export function accountingFormFromProfile(
  profile: SkuAccountingProfile,
): SkuAccountingForm {
  return {
    ...fill(emptyAccountingForm(), profile),
    version: profile.version ?? null,
  };
}

/** Chỉ ghi đè ô MISA có giá trị; các ô khác giữ nguyên như người dùng đã nhập. */
export function accountingFormWithPrefill(
  form: SkuAccountingForm,
  prefill: MisaPrefill["accounting"],
): SkuAccountingForm {
  const { category_names: _categoryNames, ...values } = prefill;
  void _categoryNames;
  return fill(form, values);
}

/**
 * Kiểm tra và đổi sang payload. Lỗi đặt theo khoá `accounting.<trường>` giống
 * lỗi 422 của BE, để hiện cùng một chỗ dưới ô nhập.
 */
export function accountingInput(
  form: SkuAccountingForm,
  context: { baseUnitId?: string | null } = {},
): {
  input: SkuAccountingInput;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const tiers = discountTiersInput(form, errors);
  const conversions = unitConversionsInput(form, context, errors);
  const numbers = {} as Record<NumberField, number | null>;
  for (const field of [...PRICE_FIELDS, ...RATE_FIELDS]) {
    const rule = (PRICE_FIELDS as readonly string[]).includes(field)
      ? PRICE_RULE
      : RATE_RULE;
    const result = checkNumber(form[field], rule);
    if (result.ok) numbers[field] = result.value;
    else {
      numbers[field] = null;
      errors[`accounting.${field}`] = result.message;
    }
  }
  const nullable = (value: string) =>
    value.trim() === "" ? null : value.trim();
  const input: SkuAccountingInput = {
    ...(form.version ? { version: form.version } : {}),
    inventory_item_type: Number(form.inventoryItemType || 0),
    item_category_ids: form.itemCategoryIds,
    default_warehouse_id: nullable(form.defaultWarehouseId),
    tax_rate: form.taxRate === "" ? null : Number(form.taxRate),
    guaranty_period: nullable(form.guaranty_period),
    description: nullable(form.description),
    purchase_description: nullable(form.purchase_description),
    sale_description: nullable(form.sale_description),
    inventory_account: nullable(form.inventory_account),
    sale_account: nullable(form.sale_account),
    discount_account: nullable(form.discount_account),
    sale_off_account: nullable(form.sale_off_account),
    return_account: nullable(form.return_account),
    cogs_account: nullable(form.cogs_account),
    ...numbers,
    specific_item_type: form.specificItemType
      ? Number(form.specificItemType)
      : null,
    special_tax_group: nullable(form.specialTaxGroup),
    discount_type: form.discountType === "" ? null : Number(form.discountType),
    discount_tiers: tiers,
    unit_conversions: conversions,
  };
  return { input, errors };
}

/** Cùng ràng buộc với BE: bậc tăng dần, không chồng nhau, chỉ bậc cuối được để trống "đến". */
function discountTiersInput(
  form: SkuAccountingForm,
  errors: Record<string, string>,
): SkuDiscountTier[] {
  const percent = form.discountType === "1";
  const tiers: SkuDiscountTier[] = [];
  const last = form.discountTiers.length - 1;
  if (form.discountType === "0" && form.discountTiers.length) {
    errors["accounting.discount_type"] = msg(
      'Đã chọn "Không chiết khấu" thì xóa các bậc chiết khấu.',
      'Remove the discount tiers when "No discount" is selected.',
    );
  }
  form.discountTiers.forEach((row, i) => {
    const key = `accounting.discount_tiers.${i}`;
    const from = checkNumber(row.qtyFrom, QTY_RULE);
    const to = checkNumber(row.qtyTo, QTY_RULE);
    const value = checkNumber(
      row.value,
      percent ? { ...PRICE_RULE, max: 100 } : PRICE_RULE,
    );
    if (!from.ok) errors[`${key}.qty_from`] = from.message;
    else if (from.value === null)
      errors[`${key}.qty_from`] = msg(
        'Nhập "Số lượng từ".',
        'Enter "Quantity from".',
      );
    if (!to.ok) errors[`${key}.qty_to`] = to.message;
    if (!value.ok) errors[`${key}.value`] = value.message;
    else if (value.value === null)
      errors[`${key}.value`] = msg("Nhập giá trị.", "Enter a value.");
    const qtyFrom = from.ok ? from.value : null;
    const qtyTo = to.ok ? to.value : null;
    if (to.ok && qtyTo === null && i !== last) {
      errors[`${key}.qty_to`] = msg(
        'Chỉ bậc cuối được để trống "Số lượng đến" (trở lên).',
        'Only the last tier may leave "Quantity to" empty (and above).',
      );
    } else if (qtyFrom !== null && qtyTo !== null && qtyTo < qtyFrom) {
      errors[`${key}.qty_to`] = msg(
        '"Số lượng đến" phải lớn hơn hoặc bằng "Số lượng từ".',
        '"Quantity to" must be at least "Quantity from".',
      );
    }
    const previous = tiers[i - 1];
    if (previous && qtyFrom !== null) {
      const floor = previous.qty_to ?? previous.qty_from;
      if (qtyFrom <= floor && !errors[`${key}.qty_from`]) {
        errors[`${key}.qty_from`] = msg(
          'Bậc sau phải bắt đầu lớn hơn "Số lượng đến" của bậc trước.',
          'Each tier must start above the previous tier\'s "Quantity to".',
        );
      }
    }
    tiers.push({
      qty_from: qtyFrom ?? 0,
      qty_to: qtyTo,
      value: value.ok ? (value.value ?? 0) : 0,
    });
  });
  return tiers;
}

function unitConversionsInput(
  form: SkuAccountingForm,
  context: { baseUnitId?: string | null },
  errors: Record<string, string>,
): SkuUnitConversionInput[] {
  const seen = new Set<string>();
  return form.unitConversions.map((row, i) => {
    const key = `accounting.unit_conversions.${i}`;
    const unitId = row.unitId.toLowerCase();
    if (!unitId)
      errors[`${key}.unit_id`] = msg(
        "Chọn đơn vị chuyển đổi.",
        "Choose a conversion unit.",
      );
    else if (
      context.baseUnitId &&
      unitId === context.baseUnitId.toLowerCase()
    ) {
      errors[`${key}.unit_id`] = msg(
        "Đơn vị chuyển đổi phải khác đơn vị tính của SKU.",
        "The conversion unit must differ from the SKU unit.",
      );
    } else if (seen.has(unitId)) {
      errors[`${key}.unit_id`] = msg(
        "Đơn vị này đã có ở dòng trên.",
        "This unit is already used above.",
      );
    }
    seen.add(unitId);
    const rate = checkNumber(row.rate, CONVERSION_RATE_RULE);
    if (!rate.ok) errors[`${key}.rate`] = rate.message;
    else if (rate.value === null || rate.value <= 0)
      errors[`${key}.rate`] = msg(
        "Tỷ lệ phải lớn hơn 0.",
        "The rate must be greater than 0.",
      );
    const price = checkNumber(row.salePrice1, PRICE_RULE);
    if (!price.ok) errors[`${key}.sale_price1`] = price.message;
    return {
      unit_id: unitId,
      rate: rate.ok ? (rate.value ?? 0) : 0,
      operator: row.operator,
      sale_price1: price.ok ? price.value : null,
    };
  });
}

/**
 * Ô giá/thuế đã đổi so với hồ sơ lúc mở form (quyết định #5 kế hoạch MISA:
 * SKU đã liên kết thì cảnh báo vì MISA không đổi theo). Trả nhãn để hiện.
 */
export function pricingChanges(
  before: SkuAccountingForm,
  after: SkuAccountingForm,
): Array<{ vi: string; en: string }> {
  const num = (value: string) => {
    const result = checkNumber(value, { ...PRICE_RULE, min: -1 });
    return result.ok ? result.value : value.trim();
  };
  const fields: Array<{
    vi: string;
    en: string;
    pick: (form: SkuAccountingForm) => string;
  }> = [
    { vi: "thuế suất GTGT", en: "VAT rate", pick: (f) => f.taxRate },
    { vi: "đơn giá bán", en: "sale price", pick: (f) => f.sale_price1 },
    {
      vi: "đơn giá mua cố định",
      en: "fixed purchase price",
      pick: (f) => f.fixed_unit_price,
    },
    {
      vi: "đơn giá mua gần nhất",
      en: "last purchase price",
      pick: (f) => f.purchase_last_unit_price,
    },
    {
      vi: "tỷ lệ CKMH",
      en: "purchase discount rate",
      pick: (f) => f.purchase_discount_rate,
    },
    { vi: "thuế NK", en: "import tax", pick: (f) => f.import_tax_rate },
    { vi: "thuế XK", en: "export tax", pick: (f) => f.export_tax_rate },
  ];
  return fields
    .filter((field) => num(field.pick(before)) !== num(field.pick(after)))
    .map(({ vi, en }) => ({ vi, en }));
}

/** Số ô đã nhập của mục "Thông tin ngầm định", cho dòng tóm tắt trên tiêu đề. */
export function defaultsFilledCount(form: SkuAccountingForm): number {
  return [
    form.defaultWarehouseId,
    form.taxRate,
    ...ACCOUNT_FIELDS.map((field) => form[field]),
    ...PRICE_FIELDS.filter(
      (field) => field !== "sale_price2" && field !== "sale_price3",
    ).map((field) => form[field]),
    ...RATE_FIELDS.map((field) => form[field]),
  ].filter((value) => value.trim() !== "").length;
}
