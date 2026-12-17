/**
 * Form state của hồ sơ kế toán MISA trong form SKU (GĐ3 kế hoạch MISA ở BE):
 * giữ chuỗi người dùng gõ, đổi qua lại với API và kiểm tra trước khi gửi.
 */
import type { SkuAccountingInput } from "@/modules/master-data/types/mvp-master.types";
import type {
  MisaPrefill,
  SkuAccountingProfile,
} from "@/modules/master-data/services/sku-misa.service";
import { checkNumber, type NumberRule } from "@/shared/validation/number-rules";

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
].map((field) => `accounting.${field}`);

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

export type SkuAccountingForm = Record<
  AccountField | NumberField | TextField,
  string
> & {
  version: number | null;
  inventoryItemType: string;
  itemCategoryIds: string[];
  defaultWarehouseId: string;
  taxRate: string;
};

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

export function emptyAccountingForm(): SkuAccountingForm {
  const form = {
    version: null,
    inventoryItemType: "0",
    itemCategoryIds: [],
    defaultWarehouseId: "",
    taxRate: "",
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
export function accountingInput(form: SkuAccountingForm): {
  input: SkuAccountingInput;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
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
  };
  return { input, errors };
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
