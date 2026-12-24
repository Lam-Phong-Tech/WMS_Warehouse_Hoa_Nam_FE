/**
 * Các mục thu gọn của form SKU theo phương án C (kế hoạch MISA ở BE, mockup
 * them_sku_misa_phuong_an.html): "Thông tin kế toán (MISA)" mở sẵn, "Thông tin
 * ngầm định", "Chiết khấu bán hàng", "Đơn vị chuyển đổi". Chỉ lưu ở WMS; ô để
 * trống thì khi đẩy sang MISA sẽ dùng mặc định của công ty.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  UiAutocomplete,
  UiNumberField,
  UiPriceField,
  UiSelect,
  UiTextField,
} from "@/shared/ui";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { localizedEnglish } from "@/shared/i18n/localized-english";
import { getCatalogMasters } from "@/modules/master-data/services/catalog-master.service";
import { useWarehouseDirectory } from "@/shared/data/reference-queries";
import type { CatalogRefRecord } from "@/modules/master-data/types/mvp-master.types";
import {
  CONVERSION_RATE_RULE,
  DISCOUNT_TYPE_OPTIONS,
  ITEM_TYPE_OPTIONS,
  MAX_ACCOUNTING_ROWS,
  PRICE_RULE,
  QTY_RULE,
  RATE_RULE,
  SPECIFIC_ITEM_TYPE_OPTIONS,
  TAX_RATE_OPTIONS,
  WARRANTY_OPTIONS,
  conversionText,
  defaultsFilledCount,
  emptyDiscountTier,
  emptyUnitConversion,
  formatQuantity,
  type DiscountTierRow,
  type SkuAccountingForm,
  type UnitConversionRow,
} from "./sku-accounting-form";
import { SkuFormSection } from "./SkuFormSection";
import "./sku-misa.css";

type Copy = (vi: string, en: string) => string;

function useCopy(): Copy {
  const language = useLanguageStore((state) => state.language);
  return (vi, en) => (language === "vi" ? vi : localizedEnglish(en));
}

interface Props {
  form: SkuAccountingForm;
  onChange: (patch: Partial<SkuAccountingForm>) => void;
  errors: Record<string, string>;
  disabled?: boolean;
  accountOptions: string[];
  /** Nhóm đã chọn nhưng không còn ACTIVE (SKU cũ): vẫn hiện đúng tên. */
  knownCategories?: Array<{ id: string; code: string; name: string }>;
  /** Danh mục đơn vị tính (có id) cho mục "Đơn vị chuyển đổi". */
  unitRefs?: CatalogRefRecord[];
  /** Đơn vị tính đang chọn của SKU, để ghép mô tả "1 Thùng = 6 Cái". */
  baseUnit?: string;
  /** Nhóm HHDV chịu thuế TTĐB (GET /products/misa). */
  specialTaxGroups?: Array<{ code: string; name: string }>;
  /** Đơn vị đã lưu nhưng không còn trong danh mục ACTIVE: vẫn hiện tên. */
  knownUnits?: Array<{ unit_id: string; unit_name?: string | null }>;
}

export function SkuAccountingSection({
  form,
  onChange,
  errors,
  disabled = false,
  accountOptions,
  knownCategories = [],
  unitRefs = [],
  baseUnit = "",
  specialTaxGroups = [],
  knownUnits = [],
}: Props) {
  const copy = useCopy();
  const categoriesQuery = useQuery({
    queryKey: ["catalog-master", "ITEM_CATEGORY", "active-options"],
    queryFn: () =>
      getCatalogMasters("ITEM_CATEGORY", { status: "ACTIVE", per_page: 100 }),
    staleTime: 5 * 60_000,
  });
  const warehousesQuery = useWarehouseDirectory();

  const categoryOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const item of knownCategories) {
      byId.set(item.id, `${item.code} · ${item.name}`);
    }
    for (const item of categoriesQuery.data?.data ?? []) {
      byId.set(item.id, `${item.code} · ${item.name}`);
    }
    return [...byId].map(([value, label]) => ({ value, label }));
  }, [categoriesQuery.data, knownCategories]);

  const warehouseOptions = useMemo(
    () =>
      (warehousesQuery.data ?? []).map((row) => ({
        value: String(row.id ?? row.warehouse_id ?? "").toLowerCase(),
        label: `${String(row.code ?? "")} · ${String(row.name ?? "")}`,
      })),
    [warehousesQuery.data],
  );

  const accountChoices = useMemo(() => {
    const values = new Set(accountOptions);
    // Giá trị đã lưu nhưng không còn trong cấu hình vẫn phải hiện ra.
    for (const field of [
      form.inventory_account,
      form.sale_account,
      form.discount_account,
      form.sale_off_account,
      form.return_account,
      form.cogs_account,
    ]) {
      if (field) values.add(field);
    }
    return [...values].map((value) => ({ value, label: value }));
  }, [accountOptions, form]);

  const unitOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const unit of knownUnits) {
      if (unit.unit_name) byId.set(unit.unit_id.toLowerCase(), unit.unit_name);
    }
    for (const unit of unitRefs) byId.set(unit.id.toLowerCase(), unit.name);
    return [...byId].map(([value, label]) => ({ value, label }));
  }, [knownUnits, unitRefs]);
  const unitName = (id: string) =>
    unitOptions.find((option) => option.value === id.toLowerCase())?.label ??
    "";

  const warrantyChoices = useMemo(() => {
    const choices = WARRANTY_OPTIONS.map((option) => ({
      value: option.value,
      label: copy(option.value, option.en),
    }));
    const current = form.guaranty_period.trim();
    // Giá trị lấy từ MISA hoặc nhập trước đây không nằm trong danh sách vẫn phải hiện.
    if (current && !choices.some((option) => option.value === current)) {
      choices.push({ value: current, label: current });
    }
    return choices;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- copy đổi theo ngôn ngữ, đã theo dõi qua form.
  }, [form.guaranty_period]);

  const taxGroupChoices = useMemo(() => {
    const choices = specialTaxGroups.map((group) => ({
      value: group.code,
      label: group.name,
    }));
    if (
      form.specialTaxGroup &&
      !choices.some((option) => option.value === form.specialTaxGroup)
    ) {
      choices.push({
        value: form.specialTaxGroup,
        label: form.specialTaxGroup,
      });
    }
    return choices;
  }, [specialTaxGroups, form.specialTaxGroup]);

  const error = (field: string) => errors[`accounting.${field}`] || undefined;
  const itemType =
    ITEM_TYPE_OPTIONS.find(
      (option) => option.value === form.inventoryItemType,
    ) ?? ITEM_TYPE_OPTIONS[0];
  const filled = defaultsFilledCount(form);

  const text = (
    field:
      | "guaranty_period"
      | "description"
      | "purchase_description"
      | "sale_description",
    label: string,
    {
      multiline = false,
      max = 4000,
      placeholder,
      helper,
    }: {
      multiline?: boolean;
      max?: number;
      placeholder?: string;
      helper?: string;
    } = {},
  ) => (
    <UiTextField
      id={`sku-accounting-${field}`}
      label={label}
      fullWidth
      multiline={multiline}
      minRows={multiline ? 2 : undefined}
      value={form[field]}
      onChange={(event) => onChange({ [field]: event.target.value })}
      disabled={disabled}
      placeholder={placeholder}
      error={Boolean(error(field))}
      helperText={error(field) ?? helper}
      slotProps={{ htmlInput: { maxLength: max } }}
    />
  );

  const number = (
    field:
      | "purchase_discount_rate"
      | "fixed_unit_price"
      | "purchase_last_unit_price"
      | "sale_price1"
      | "import_tax_rate"
      | "export_tax_rate",
    label: string,
  ) => {
    const isRate = field.endsWith("_rate");
    const Field = isRate ? UiNumberField : UiPriceField;
    return (
      <Field
        id={`sku-accounting-${field}`}
        label={label}
        fullWidth
        rule={isRate ? RATE_RULE : PRICE_RULE}
        value={form[field]}
        onChange={(next) => onChange({ [field]: next })}
        disabled={disabled}
        error={Boolean(error(field))}
        helperText={error(field)}
      />
    );
  };

  const account = (
    field:
      | "inventory_account"
      | "sale_account"
      | "discount_account"
      | "sale_off_account"
      | "return_account"
      | "cogs_account",
    label: string,
  ) => (
    <UiSelect
      id={`sku-accounting-${field}`}
      label={label}
      value={form[field]}
      onChange={(value) => onChange({ [field]: value })}
      placeholder={copy("Mặc định MISA", "MISA default")}
      options={accountChoices}
      fullWidth
      disabled={disabled}
    />
  );

  const hasError = (fields: string[]) =>
    fields.some((field) => Boolean(error(field)));
  const categoryCodes = form.itemCategoryIds
    .map((id) =>
      (categoryOptions.find((option) => option.value === id)?.label ?? "")
        .split(" · ")[0]
        .trim(),
    )
    .filter(Boolean);
  const accountingSummary = [
    copy(itemType.vi, itemType.en),
    categoryCodes.length
      ? categoryCodes.join(", ")
      : copy("chưa chọn nhóm VTHH", "no item group"),
    form.guaranty_period.trim()
      ? copy(
          `Bảo hành ${form.guaranty_period.trim()}`,
          `Warranty ${form.guaranty_period.trim()}`,
        )
      : "",
    form.description.trim() ||
    form.purchase_description.trim() ||
    form.sale_description.trim()
      ? copy("Mô tả, diễn giải", "Descriptions")
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const taxLabel = TAX_RATE_OPTIONS.find(
    (option) => option.value === form.taxRate,
  );
  const defaultsParts = [
    form.inventory_account
      ? copy(
          `TK kho ${form.inventory_account}`,
          `Inv. ${form.inventory_account}`,
        )
      : "",
    form.sale_account
      ? copy(`DT ${form.sale_account}`, `Rev. ${form.sale_account}`)
      : "",
    form.cogs_account
      ? copy(`CP ${form.cogs_account}`, `Cost ${form.cogs_account}`)
      : "",
    taxLabel ? `VAT ${copy(taxLabel.vi, taxLabel.en)}` : "",
  ].filter(Boolean);
  const otherDefaults = Math.max(0, filled - defaultsParts.length);
  const defaultsSummary = defaultsParts.length
    ? [
        ...defaultsParts,
        otherDefaults
          ? copy(`+${otherDefaults} ô khác`, `+${otherDefaults} more`)
          : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : filled
      ? copy(`${filled} ô đã nhập`, `${filled} fields set`)
      : copy("dùng mặc định của MISA", "MISA defaults");

  const hasErrorPrefix = (prefix: string) =>
    Object.keys(errors).some(
      (key) => key.startsWith(`accounting.${prefix}`) && Boolean(errors[key]),
    );
  const discountType =
    DISCOUNT_TYPE_OPTIONS.find(
      (option) => option.value === form.discountType,
    ) ?? DISCOUNT_TYPE_OPTIONS[0];
  const discountSummary =
    form.discountType === "0"
      ? copy("Không chiết khấu", "No discount")
      : form.discountTiers.length
        ? copy(
            `${form.discountTiers.length} bậc · ${discountType.vi}`,
            `${form.discountTiers.length} tiers · ${discountType.en}`,
          )
        : copy("chưa có bậc chiết khấu", "no discount tiers");
  const conversionLabels = form.unitConversions
    .map((row) =>
      conversionText(unitName(row.unitId), row.rate, row.operator, baseUnit),
    )
    .filter(Boolean);
  const conversionSummary = conversionLabels.length
    ? conversionLabels.slice(0, 2).join(" · ") +
      (conversionLabels.length > 2
        ? copy(
            ` · +${conversionLabels.length - 2} đơn vị`,
            ` · +${conversionLabels.length - 2} units`,
          )
        : "")
    : copy("chưa có đơn vị chuyển đổi", "no unit conversions");

  const updateConversion = (key: string, patch: Partial<UnitConversionRow>) =>
    onChange({
      unitConversions: form.unitConversions.map((row) =>
        row.key === key ? { ...row, ...patch } : row,
      ),
    });

  const tierField = (
    row: DiscountTierRow,
    index: number,
    field: "qtyFrom" | "qtyTo" | "value",
    apiField: "qty_from" | "qty_to" | "value",
  ) => {
    const message = error(`discount_tiers.${index}.${apiField}`);
    const labels = {
      qtyFrom: copy("Số lượng từ", "Quantity from"),
      qtyTo: copy("Số lượng đến", "Quantity to"),
      value: copy(discountType.columnVi, discountType.columnEn),
    };
    // Giá trị bậc là tiền, trừ khi đang chiết khấu theo %.
    const Field =
      field === "value" && form.discountType !== "1"
        ? UiPriceField
        : UiNumberField;
    return (
      <Field
        id={`sku-accounting-discount_tiers-${index}-${apiField}`}
        slotProps={{
          htmlInput: {
            "aria-label": `${labels[field]} ${copy("bậc", "tier")} ${index + 1}`,
          },
        }}
        fullWidth
        rule={
          field === "value"
            ? form.discountType === "1"
              ? { ...PRICE_RULE, max: 100 }
              : PRICE_RULE
            : QTY_RULE
        }
        value={row[field]}
        placeholder={
          field === "qtyTo" ? copy("trở lên", "and above") : undefined
        }
        onChange={(next) =>
          onChange({
            discountTiers: form.discountTiers.map((item) =>
              item.key === row.key ? { ...item, [field]: next } : item,
            ),
          })
        }
        disabled={disabled}
        error={Boolean(message)}
        helperText={message}
      />
    );
  };

  const removeButton = (label: string, onClick: () => void) => (
    <button
      type="button"
      className="hn-sku-form-table-remove"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
      </svg>
    </button>
  );

  const rowActions = (
    addLabel: string,
    count: number,
    onAdd: () => void,
    onClear: () => void,
  ) => (
    <div className="hn-sku-form-table-actions">
      <button
        type="button"
        className="hn-sku-form-table-add"
        onClick={onAdd}
        disabled={disabled || count >= MAX_ACCOUNTING_ROWS}
      >
        ＋ {copy("Thêm dòng", "Add row")}
        <span className="hn-sku-form-sr-only"> · {addLabel}</span>
      </button>
      {count ? (
        <button
          type="button"
          className="hn-sku-form-table-clear"
          onClick={onClear}
          disabled={disabled}
        >
          {copy("Xóa hết dòng", "Clear all rows")}
        </button>
      ) : null}
    </div>
  );

  return (
    <>
      <SkuFormSection
        title={copy("Thông tin kế toán (MISA)", "Accounting (MISA)")}
        summary={accountingSummary}
        defaultOpen
        forceOpen={hasError([
          "inventory_item_type",
          "item_category_ids",
          "guaranty_period",
          "description",
          "purchase_description",
          "sale_description",
        ])}
      >
        <div className="hn-sku-form-grid">
          <UiSelect
            id="sku-accounting-inventory_item_type"
            label={copy("Tính chất", "Item type")}
            value={form.inventoryItemType}
            onChange={(value) => onChange({ inventoryItemType: value })}
            options={ITEM_TYPE_OPTIONS.map((option) => ({
              value: option.value,
              label: copy(option.vi, option.en),
            }))}
            fullWidth
            disabled={disabled}
          />
          <UiAutocomplete
            multiple
            data-testid="sku-accounting-item-categories"
            label={copy("Nhóm VTHH (MISA)", "Item groups (MISA)")}
            options={categoryOptions}
            value={form.itemCategoryIds}
            onChange={(value) =>
              onChange({ itemCategoryIds: value.map(String) })
            }
            loading={categoriesQuery.isLoading}
            disabled={disabled}
            error={Boolean(error("item_category_ids"))}
            helperText={
              error("item_category_ids") ??
              (categoriesQuery.isSuccess && categoryOptions.length === 0
                ? copy(
                    "Chưa có Nhóm VTHH. Đồng bộ ở Danh mục sản phẩm › Nhóm VTHH.",
                    "No item groups yet. Sync them in Product catalog › Item groups.",
                  )
                : undefined)
            }
          />
          <UiSelect
            id="sku-accounting-guaranty_period"
            label={copy("Thời hạn bảo hành", "Warranty period")}
            value={form.guaranty_period}
            onChange={(value) => onChange({ guaranty_period: value })}
            placeholder={copy("Chưa chọn", "Not set")}
            options={warrantyChoices}
            fullWidth
            disabled={disabled}
          />
          <UiSelect
            id="sku-accounting-specific_item_type"
            label={copy("Loại hàng hóa đặc trưng", "Special goods type")}
            value={form.specificItemType}
            onChange={(value) => onChange({ specificItemType: value })}
            placeholder={copy("Không có", "None")}
            options={SPECIFIC_ITEM_TYPE_OPTIONS.filter(
              (option) => option.value !== "",
            ).map((option) => ({
              value: option.value,
              label: copy(option.vi, option.en),
            }))}
            fullWidth
            disabled={disabled}
          />
          <div className="hn-sku-form-span">
            {text("description", copy("Mô tả", "Description"), {
              multiline: true,
              helper: copy(
                'Gửi sang MISA ở trường "Mô tả" (description).',
                'Sent to MISA as "Description".',
              ),
            })}
          </div>
          <div className="hn-sku-form-span">
            {text(
              "purchase_description",
              copy("Diễn giải khi mua", "Purchase description"),
              {
                placeholder: copy(
                  "VD: Mua máy khoan pin DCD7781D2",
                  "E.g. Purchase cordless drill DCD7781D2",
                ),
              },
            )}
          </div>
          <div className="hn-sku-form-span">
            {text(
              "sale_description",
              copy("Diễn giải khi bán", "Sale description"),
              {
                placeholder: copy(
                  "VD: Bán máy khoan pin DCD7781D2",
                  "E.g. Sell cordless drill DCD7781D2",
                ),
              },
            )}
          </div>
        </div>
      </SkuFormSection>

      <SkuFormSection
        title={copy("Thông tin ngầm định", "Defaults")}
        summary={defaultsSummary}
        forceOpen={hasError([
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
        ])}
      >
        <p className="hn-sku-form-info">
          {copy(
            "Để trống thì MISA dùng giá trị mặc định của công ty. Tài khoản chọn từ hệ thống tài khoản đã cấu hình cho MISA.",
            "Leave empty to use the company defaults on MISA. Accounts come from the account list configured for MISA.",
          )}
        </p>
        <p className="hn-sku-form-subhead">
          {copy("Kho & tài khoản", "Warehouse & accounts")}
        </p>
        <div className="hn-sku-form-grid hn-sku-form-grid--4">
          <UiSelect
            id="sku-accounting-default_warehouse_id"
            label={copy("Kho ngầm định", "Default warehouse")}
            value={form.defaultWarehouseId}
            onChange={(value) => onChange({ defaultWarehouseId: value })}
            placeholder={copy("Không chọn", "None")}
            options={warehouseOptions}
            fullWidth
            disabled={disabled}
          />
          {account("inventory_account", copy("TK kho", "Inventory account"))}
          {account("sale_account", copy("TK doanh thu", "Revenue account"))}
          {account(
            "discount_account",
            copy("TK chiết khấu", "Discount account"),
          )}
          {account(
            "sale_off_account",
            copy("TK giảm giá", "Sales allowance account"),
          )}
          {account(
            "return_account",
            copy("TK trả lại", "Sales return account"),
          )}
          {account("cogs_account", copy("TK chi phí", "Cost account"))}
        </div>
        <p className="hn-sku-form-subhead">{copy("Giá", "Prices")}</p>
        <div className="hn-sku-form-grid hn-sku-form-grid--4">
          {number(
            "fixed_unit_price",
            copy("Đơn giá mua cố định", "Fixed purchase price"),
          )}
          {number(
            "purchase_last_unit_price",
            copy("Đơn giá mua gần nhất", "Last purchase price"),
          )}
          {number("sale_price1", copy("Đơn giá bán", "Sale price"))}
          {number(
            "purchase_discount_rate",
            copy("Tỷ lệ CKMH (%)", "Purchase discount (%)"),
          )}
        </div>
        <p className="hn-sku-form-subhead">{copy("Thuế", "Taxes")}</p>
        <div className="hn-sku-form-grid hn-sku-form-grid--4">
          <div>
            <UiSelect
              id="sku-accounting-tax_rate"
              label={copy("Thuế suất GTGT (%)", "VAT rate (%)")}
              value={form.taxRate}
              onChange={(value) => onChange({ taxRate: value })}
              placeholder={copy("Mặc định MISA", "MISA default")}
              options={TAX_RATE_OPTIONS.map((option) => ({
                value: option.value,
                label: copy(option.vi, option.en),
              }))}
              fullWidth
              disabled={disabled}
            />
            {error("tax_rate") ? (
              <span className="hn-sku-form-section-error" role="alert">
                {error("tax_rate")}
              </span>
            ) : null}
          </div>
          {number(
            "import_tax_rate",
            copy("Thuế suất thuế NK (%)", "Import duty (%)"),
          )}
          {number(
            "export_tax_rate",
            copy("Thuế suất thuế XK (%)", "Export duty (%)"),
          )}
          <UiSelect
            id="sku-accounting-special_tax_group"
            label={copy("Nhóm HHDV chịu thuế TTĐB", "Excise tax group")}
            value={form.specialTaxGroup}
            onChange={(value) => onChange({ specialTaxGroup: value })}
            placeholder={copy("Không chịu", "Not subject")}
            options={taxGroupChoices}
            fullWidth
            disabled={disabled}
          />
        </div>
      </SkuFormSection>

      <SkuFormSection
        title={copy("Chiết khấu bán hàng", "Sales discounts")}
        summary={discountSummary}
        forceOpen={hasErrorPrefix("discount_")}
      >
        <p className="hn-sku-form-info">
          {copy(
            "Chiết khấu thương mại theo số lượng bán. VD: từ 100 – 200 cái chiết khấu 5%.",
            "Trade discount by quantity sold. E.g. 100–200 pcs get 5% off.",
          )}
        </p>
        <div className="hn-sku-form-grid">
          <div>
            <UiSelect
              id="sku-accounting-discount_type"
              label={copy("Loại chiết khấu", "Discount type")}
              value={form.discountType}
              onChange={(value) => onChange({ discountType: value })}
              options={DISCOUNT_TYPE_OPTIONS.map((option) => ({
                value: option.value,
                label: copy(option.vi, option.en),
              }))}
              fullWidth
              disabled={disabled}
            />
            {error("discount_type") ? (
              <span className="hn-sku-form-section-error" role="alert">
                {error("discount_type")}
              </span>
            ) : null}
          </div>
        </div>
        {form.discountType !== "0" ? (
          <>
            <div className="hn-sku-form-table-frame">
              <table
                className="hn-sku-form-table hn-sku-form-table--tiers"
                aria-label={copy("Bậc chiết khấu", "Discount tiers")}
              >
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">{copy("Số lượng từ", "Quantity from")}</th>
                    <th scope="col">{copy("Số lượng đến", "Quantity to")}</th>
                    <th scope="col">
                      {copy(discountType.columnVi, discountType.columnEn)}
                    </th>
                    <th scope="col">{copy("Chức năng", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {form.discountTiers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="hn-sku-form-table-empty">
                        {copy("Chưa có bậc chiết khấu.", "No discount tiers.")}
                      </td>
                    </tr>
                  ) : null}
                  {form.discountTiers.map((row, i) => (
                    <tr key={row.key}>
                      <td className="hn-sku-form-table-index">{i + 1}</td>
                      <td>{tierField(row, i, "qtyFrom", "qty_from")}</td>
                      <td>{tierField(row, i, "qtyTo", "qty_to")}</td>
                      <td>{tierField(row, i, "value", "value")}</td>
                      <td>
                        {removeButton(
                          copy(`Xóa bậc ${i + 1}`, `Remove tier ${i + 1}`),
                          () =>
                            onChange({
                              discountTiers: form.discountTiers.filter(
                                (item) => item.key !== row.key,
                              ),
                            }),
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rowActions(
              copy("Thêm bậc chiết khấu", "Add discount tier"),
              form.discountTiers.length,
              () => {
                const last = form.discountTiers.at(-1);
                const lastTo = Number(last?.qtyTo.replace(",", "."));
                onChange({
                  discountTiers: [
                    ...form.discountTiers,
                    emptyDiscountTier(
                      last?.qtyTo.trim() && Number.isFinite(lastTo)
                        ? formatQuantity(lastTo + 1)
                        : "",
                    ),
                  ],
                });
              },
              () => onChange({ discountTiers: [] }),
            )}
          </>
        ) : null}
      </SkuFormSection>

      <SkuFormSection
        title={copy("Đơn vị chuyển đổi", "Unit conversions")}
        summary={conversionSummary}
        forceOpen={hasErrorPrefix("unit_conversions")}
      >
        <p className="hn-sku-form-info">
          {copy(
            "Đơn vị khác dùng khi nhập/xuất. VD: 1 Thùng = 6 Cái.",
            "Other units used for receiving/issuing. E.g. 1 Box = 6 Pcs.",
          )}
        </p>
        <div className="hn-sku-form-table-frame">
          <table
            className="hn-sku-form-table hn-sku-form-table--conversions"
            aria-label={copy("Đơn vị chuyển đổi", "Unit conversions")}
          >
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">
                  {copy("Đơn vị chuyển đổi", "Conversion unit")}
                </th>
                <th scope="col">{copy("Tỷ lệ", "Rate")}</th>
                <th scope="col">{copy("Phép tính", "Operation")}</th>
                <th scope="col">{copy("Mô tả", "Description")}</th>
                <th scope="col">{copy("Đơn giá bán 1", "Sale price 1")}</th>
                <th scope="col">{copy("Chức năng", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {form.unitConversions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="hn-sku-form-table-empty">
                    {copy("Chưa có đơn vị chuyển đổi.", "No unit conversions.")}
                  </td>
                </tr>
              ) : null}
              {form.unitConversions.map((row, i) => {
                const rowError = (field: string) =>
                  error(`unit_conversions.${i}.${field}`);
                return (
                  <tr key={row.key}>
                    <td className="hn-sku-form-table-index">{i + 1}</td>
                    <td>
                      <UiSelect
                        id={`sku-accounting-unit_conversions-${i}-unit`}
                        aria-label={copy(
                          `Đơn vị chuyển đổi dòng ${i + 1}`,
                          `Conversion unit row ${i + 1}`,
                        )}
                        value={row.unitId}
                        onChange={(value) =>
                          updateConversion(row.key, { unitId: value })
                        }
                        placeholder={copy("Chọn đơn vị", "Choose unit")}
                        options={unitOptions}
                        fullWidth
                        disabled={disabled}
                      />
                      {rowError("unit_id") ? (
                        <span
                          className="hn-sku-form-section-error"
                          role="alert"
                        >
                          {rowError("unit_id")}
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <UiNumberField
                        id={`sku-accounting-unit_conversions-${i}-rate`}
                        slotProps={{
                          htmlInput: {
                            "aria-label": copy(
                              `Tỷ lệ dòng ${i + 1}`,
                              `Rate row ${i + 1}`,
                            ),
                          },
                        }}
                        fullWidth
                        rule={CONVERSION_RATE_RULE}
                        value={row.rate}
                        onChange={(next) =>
                          updateConversion(row.key, { rate: next })
                        }
                        disabled={disabled}
                        error={Boolean(rowError("rate"))}
                        helperText={rowError("rate")}
                      />
                    </td>
                    <td>
                      <UiSelect
                        id={`sku-accounting-unit_conversions-${i}-operator`}
                        aria-label={copy(
                          `Phép tính dòng ${i + 1}`,
                          `Operation row ${i + 1}`,
                        )}
                        value={row.operator}
                        onChange={(value) =>
                          updateConversion(row.key, {
                            operator: value === "DIV" ? "DIV" : "MUL",
                          })
                        }
                        options={[
                          {
                            value: "MUL",
                            label: copy("Phép nhân", "Multiply"),
                          },
                          { value: "DIV", label: copy("Phép chia", "Divide") },
                        ]}
                        fullWidth
                        disabled={disabled}
                      />
                    </td>
                    <td className="hn-sku-form-table-note">
                      {conversionText(
                        unitName(row.unitId),
                        row.rate,
                        row.operator,
                        baseUnit,
                      ) || "—"}
                    </td>
                    <td>
                      <UiPriceField
                        id={`sku-accounting-unit_conversions-${i}-price`}
                        slotProps={{
                          htmlInput: {
                            "aria-label": copy(
                              `Đơn giá bán 1 dòng ${i + 1}`,
                              `Sale price 1 row ${i + 1}`,
                            ),
                          },
                        }}
                        fullWidth
                        rule={PRICE_RULE}
                        value={row.salePrice1}
                        onChange={(next) =>
                          updateConversion(row.key, { salePrice1: next })
                        }
                        disabled={disabled}
                        error={Boolean(rowError("sale_price1"))}
                        helperText={rowError("sale_price1")}
                      />
                    </td>
                    <td>
                      {removeButton(
                        copy(`Xóa dòng ${i + 1}`, `Remove row ${i + 1}`),
                        () =>
                          onChange({
                            unitConversions: form.unitConversions.filter(
                              (item) => item.key !== row.key,
                            ),
                          }),
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rowActions(
          copy("Thêm đơn vị chuyển đổi", "Add unit conversion"),
          form.unitConversions.length,
          () =>
            onChange({
              unitConversions: [...form.unitConversions, emptyUnitConversion()],
            }),
          () => onChange({ unitConversions: [] }),
        )}
      </SkuFormSection>
    </>
  );
}
