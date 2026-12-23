import { useState } from "react";
import dayjs from "dayjs";
import { toast } from "sonner";
import {
  UiAlert,
  UiAutocomplete,
  UiFormField,
  UiNumberField,
  UiSelect,
  UiStatusBadge,
  UiVuexyDateField,
  type UiSelectChoice,
  type UiStatusTone,
} from "@/shared/ui";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import type {
  InboundMisaAccounting as InboundMisaAccountingData,
  InboundMisaEvent,
  InboundMisaHeader,
  InboundMisaLine,
  InboundMisaPriceSource,
  InboundMisaState,
} from "@/modules/inbound/types";
import {
  isMisaEditable,
  misaBannerTone,
  misaLinesTotal,
  type InboundMisaDraft,
  type InboundMisaLineDraft,
} from "@/modules/inbound/utils/misaAccounting";
import { ActionButton } from "@/shared/components/actions/ActionButton";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { useInboundMisaVendorSearch } from "@/modules/inbound/hooks/use-inbound-misa";
import { useInboundSupplierSearch } from "@/modules/inbound/hooks/use-inbound-supplier-search";
import { pastDateBounds } from "@/shared/validation/date-rules";
import { formatQuantity } from "@/shared/utils/format-number";
import type { NumberRule } from "@/shared/validation/number-rules";
import { inboundTime } from "./inbound-receipt-history";

const BADGE_KEY = {
  MISSING: "inbound.misa.badge.missing",
  READY: "inbound.misa.badge.ready",
  SENT: "inbound.misa.badge.sent",
  CREATED: "inbound.misa.badge.created",
  DIFF: "inbound.misa.badge.diff",
  ERROR: "inbound.misa.badge.error",
  IMPORT: "inbound.misa.badge.import",
  REMOVED: "inbound.misa.badge.removed",
} as const;

function badgeTone(state: InboundMisaState): UiStatusTone {
  switch (state) {
    case "SENT":
      return "info";
    case "CREATED":
      return "success";
    case "DIFF":
    case "ERROR":
      return "error";
    default:
      return "neutral";
  }
}

function MisaBanner({
  accounting,
  missingPriceCount,
  t,
}: {
  accounting: InboundMisaAccountingData;
  missingPriceCount: number;
  t: TranslateFn;
}) {
  const state = accounting.state;
  switch (state) {
    case "MISSING": {
      // Câu thiếu đơn giá đã nằm ở tiêu đề và dòng tô đỏ; nêu thêm các thiếu sót khác.
      const others = (accounting.missing ?? []).filter(
        (row) => row.code !== "MISSING_PRICE",
      );
      return (
        <UiAlert
          tone={misaBannerTone(state)}
          title={
            missingPriceCount > 0
              ? t("inbound.misa.banner.missingTitle", {
                  count: missingPriceCount,
                })
              : t("inbound.misa.banner.missingTitleNoPrice")
          }
        >
          {others.map((row) => (
            <div key={`${row.code}-${row.message}`}>
              <strong>{row.message}</strong>
            </div>
          ))}
          <div>{t("inbound.misa.banner.missingBody")}</div>
        </UiAlert>
      );
    }
    case "READY":
      return (
        <UiAlert
          tone={misaBannerTone(state)}
          title={t("inbound.misa.banner.readyTitle")}
        >
          {t("inbound.misa.banner.readyBody")}
        </UiAlert>
      );
    case "SENT":
      return (
        <UiAlert
          tone={misaBannerTone(state)}
          title={t("inbound.misa.banner.sentTitle", {
            at: inboundTime(accounting.sentAt),
          })}
        >
          {t("inbound.misa.banner.sentBody")}
        </UiAlert>
      );
    case "CREATED":
      return (
        <UiAlert
          tone={misaBannerTone(state)}
          title={t("inbound.misa.banner.createdTitle", {
            at: inboundTime(accounting.voucherCreatedAt),
          })}
        >
          {t("inbound.misa.banner.createdBody")}
        </UiAlert>
      );
    case "DIFF":
      return (
        <UiAlert
          tone={misaBannerTone(state)}
          title={
            accounting.diff
              ? t("inbound.misa.banner.diffTitleQty", {
                  wms: accounting.diff.wmsQuantity,
                  misa: accounting.diff.misaQuantity,
                })
              : t("inbound.misa.banner.diffTitle")
          }
        >
          {t(
            accounting.diff?.reason === "REVERSAL"
              ? "inbound.misa.banner.diffReversalBody"
              : "inbound.misa.banner.diffBody",
            { at: inboundTime(accounting.voucherCreatedAt) },
          )}
        </UiAlert>
      );
    case "ERROR": {
      const retry = accounting.retry;
      return (
        <UiAlert
          tone={misaBannerTone(state)}
          title={t("inbound.misa.banner.errorTitle")}
        >
          {retry ? (
            <div className="hn-inbound-misa-error-meta">
              {t("inbound.misa.banner.errorMeta", {
                attempts: retry.attempts,
                max: retry.maxAttempts,
                at: inboundTime(retry.lastAttemptAt),
              })}
            </div>
          ) : null}
          {retry?.misaMessage ? (
            <div className="hn-inbound-misa-mono">{retry.misaMessage}</div>
          ) : null}
          <div>{t("inbound.misa.banner.errorBody")}</div>
        </UiAlert>
      );
    }
    case "IMPORT":
      return (
        <UiAlert
          tone={misaBannerTone(state)}
          title={t("inbound.misa.banner.importTitle")}
        >
          {t("inbound.misa.banner.importBody")}
        </UiAlert>
      );
    case "REMOVED":
      return (
        <UiAlert
          tone={misaBannerTone(state)}
          title={t("inbound.misa.banner.removedTitle")}
        >
          {t("inbound.misa.banner.removedBody")}
        </UiAlert>
      );
  }
}

/** Ô ngày của khối kế toán: cùng lịch với form phiếu nhập, chỉ nhận ngày đã qua. */
export function MisaDateField({
  id,
  label,
  value,
  required,
  error,
  helperText,
  onChange,
}: {
  id: string;
  label: string;
  value?: string;
  required?: boolean;
  error?: boolean;
  helperText?: string;
  onChange: (value: string) => void;
}) {
  const bounds = pastDateBounds();
  return (
    <UiFormField
      label={label}
      htmlFor={id}
      required={required}
      error={error}
      helperText={helperText}
    >
      <UiVuexyDateField
        id={id}
        field={id}
        aria-label={label}
        value={value ? dayjs(value) : null}
        onChange={(next) => {
          if (next) onChange(next.format("YYYY-MM-DD"));
        }}
        minDate={bounds.minDate}
        maxDate={bounds.maxDate}
        showToday
      />
    </UiFormField>
  );
}

/**
 * Phiếu nhập kho khác (optional): chọn từ Danh sách NCC của WMS, bỏ trống được. Phiếu Mua
 * hàng nhập kho đã gửi: chọn từ danh mục MISA, BE trả nhà cung cấp WMS đã liên kết.
 */
export function MisaVendorField({
  warehouseId,
  optional,
  header,
  onPick,
  t,
}: {
  warehouseId: string;
  optional: boolean;
  header: InboundMisaHeader;
  onPick: (patch: Partial<InboundMisaHeader>) => void;
  t: TranslateFn;
}) {
  const misaLookup = useInboundMisaVendorSearch(warehouseId, !optional);
  const wmsLookup = useInboundSupplierSearch(optional);
  const lookup = optional ? wmsLookup : misaLookup;
  const [linking, setLinking] = useState(false);
  const current = header.supplierId
    ? { value: header.supplierId, label: header.supplierName }
    : null;
  return (
    <UiAutocomplete
      label={t(
        optional
          ? "inbound.draft.supplierOptional"
          : "inbound.misa.header.supplier",
      )}
      required={!optional}
      value={current?.value ?? null}
      options={
        current && !lookup.options.some((row) => row.value === current.value)
          ? [current, ...lookup.options]
          : lookup.options
      }
      filterMode="server"
      disableClearable={!optional}
      disabled={linking}
      loading={lookup.loading || linking}
      onInputChange={lookup.onSearch}
      placeholder={t("inbound.misa.vendor.placeholder")}
      noOptionsText={t(
        optional ? "inbound.draft.supplierEmpty" : "inbound.misa.vendor.empty",
      )}
      error={Boolean(lookup.error)}
      helperText={
        lookup.error
          ? getApiErrorMessage(
              lookup.error,
              t(
                optional
                  ? "inbound.draft.supplierLoadError"
                  : "inbound.misa.vendor.error",
              ),
            )
          : undefined
      }
      onChange={(next) => {
        const value = next == null ? "" : String(next);
        if (value === (current?.value ?? "")) return;
        if (optional) {
          const supplier = lookup.options.find((row) => row.value === value);
          onPick({
            supplierId: supplier?.value,
            supplierName: supplier?.label ?? "",
          });
          return;
        }
        if (!value) return;
        setLinking(true);
        misaLookup
          .select(value)
          .then((supplier) => {
            if (supplier)
              onPick({ supplierId: supplier.id, supplierName: supplier.label });
          })
          .catch((error: unknown) =>
            toast.error(
              getApiErrorMessage(error, t("inbound.misa.vendor.error")),
            ),
          )
          .finally(() => setLinking(false));
      }}
    />
  );
}

const MONEY_FORMATTER = new Intl.NumberFormat("vi-VN");
const MISA_PRICE_RULE: NumberRule = { min: 0, integer: true };

function formatMoneyText(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return EMPTY_TEXT;
  }
  return MONEY_FORMATTER.format(Math.round(value));
}

function formatPriceText(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return EMPTY_TEXT;
  }
  return MONEY_FORMATTER.format(value);
}

function withCurrentChoice(
  choices: UiSelectChoice[],
  current: string,
): UiSelectChoice[] {
  if (choices.some((choice) => String(choice.value) === current)) {
    return choices;
  }
  return [{ value: current, label: current || EMPTY_TEXT }, ...choices];
}

export function MisaLinesTable({
  accounting,
  draft,
  onDraftChange,
  t,
}: {
  accounting: InboundMisaAccountingData;
  draft: InboundMisaDraft;
  onDraftChange: (next: InboundMisaDraft) => void;
  t: TranslateFn;
}) {
  const showAccounts =
    accounting.state !== "IMPORT" &&
    accounting.lines.some((line) =>
      Boolean(line.debitAccount || line.creditAccount),
    );
  const showPrice = accounting.state !== "IMPORT";
  const { total, missingPriceCount, allPriced } = misaLinesTotal(
    accounting,
    draft,
  );
  const columnCount = 5 + (showAccounts ? 2 : 0) + (showPrice ? 3 : 0);

  const debitChoices: UiSelectChoice[] = [];
  const creditChoices: UiSelectChoice[] = [];
  for (const line of accounting.lines) {
    if (
      line.debitAccount &&
      !debitChoices.some((choice) => String(choice.value) === line.debitAccount)
    ) {
      debitChoices.push({
        value: line.debitAccount,
        label: line.debitAccount,
      });
    }
    if (
      line.creditAccount &&
      !creditChoices.some(
        (choice) => String(choice.value) === line.creditAccount,
      )
    ) {
      creditChoices.push({
        value: line.creditAccount,
        label: line.creditAccount,
      });
    }
  }

  const updateLine = (
    line: InboundMisaLine,
    patch: Partial<InboundMisaLineDraft>,
  ) => {
    const existing = draft.lines[line.lineId] ?? {
      priceSource: line.priceSource ?? "",
      unitPrice: line.unitPrice ?? null,
    };
    onDraftChange({
      ...draft,
      lines: {
        ...draft.lines,
        [line.lineId]: { ...existing, ...patch },
      },
    });
  };

  return (
    <section
      className="hn-inbound-misa-card"
      aria-label={t("inbound.misa.table.title")}
    >
      <div className="hn-inbound-misa-table-wrap">
        <table className="hn-inbound-misa-table">
          <thead>
            <tr>
              <th scope="col">{t("inbound.misa.table.colIndex")}</th>
              <th scope="col">{t("inbound.misa.table.colSku")}</th>
              <th scope="col">{t("inbound.misa.table.colLot")}</th>
              <th scope="col">{t("inbound.misa.table.colWarehouse")}</th>
              {showAccounts ? (
                <>
                  <th scope="col">{t("inbound.misa.table.colDebitAccount")}</th>
                  <th scope="col">
                    {t("inbound.misa.table.colCreditAccount")}
                  </th>
                </>
              ) : null}
              <th scope="col">{t("inbound.misa.table.colQty")}</th>
              {showPrice ? (
                <>
                  <th scope="col">{t("inbound.misa.table.colPriceSource")}</th>
                  <th scope="col" className="is-num">
                    {t("inbound.misa.table.colUnitPrice")}
                  </th>
                  <th scope="col" className="is-num">
                    {t("inbound.misa.table.colAmount")}
                  </th>
                </>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {accounting.lines.map((line, index) => {
              const lineNo = index + 1;
              const draftLine = draft.lines[line.lineId];
              const priceSource =
                draftLine?.priceSource ?? line.priceSource ?? "";
              const unitPrice =
                draftLine?.unitPrice !== undefined
                  ? draftLine.unitPrice
                  : (line.unitPrice ?? null);
              const hasPrice = unitPrice !== null && Number.isFinite(unitPrice);
              const amount =
                hasPrice && unitPrice !== null
                  ? Math.round(line.qty * unitPrice)
                  : null;
              const missingPrice = showPrice && !hasPrice;
              const warehouseLabel =
                line.warehouseName ?? line.warehouseId ?? EMPTY_TEXT;
              const debitValue =
                draftLine?.debitAccount ?? line.debitAccount ?? "";
              const creditValue =
                draftLine?.creditAccount ?? line.creditAccount ?? "";
              const fixedPrice = line.priceOptions?.fixed;
              const lastPrice = line.priceOptions?.last;
              const priceOptions: UiSelectChoice[] = [
                {
                  value: "",
                  label: t("inbound.misa.table.priceSourceNone"),
                },
                {
                  value: "FIXED",
                  label: `${t("inbound.misa.table.priceSourceFixed")} · ${
                    fixedPrice != null && Number.isFinite(fixedPrice)
                      ? formatPriceText(fixedPrice)
                      : t("inbound.misa.table.priceEmpty")
                  }`,
                  disabled: fixedPrice == null || !Number.isFinite(fixedPrice),
                },
                {
                  value: "LAST",
                  label: `${t("inbound.misa.table.priceSourceLast")} · ${
                    lastPrice != null && Number.isFinite(lastPrice)
                      ? formatPriceText(lastPrice)
                      : t("inbound.misa.table.priceEmpty")
                  }`,
                  disabled: lastPrice == null || !Number.isFinite(lastPrice),
                },
                {
                  value: "MANUAL",
                  label: t("inbound.misa.table.priceSourceManual"),
                },
              ];

              return (
                <tr
                  key={line.lineId}
                  className={missingPrice ? "is-error-row" : undefined}
                >
                  <td>{lineNo}</td>
                  <td>
                    <div className="hn-inbound-misa-sku">
                      {line.sku || EMPTY_TEXT}
                    </div>
                    {line.skuName ? (
                      <div
                        className="hn-inbound-misa-sku-name"
                        title={line.skuName}
                      >
                        {line.skuName}
                      </div>
                    ) : null}
                  </td>
                  <td className="hn-inbound-misa-lot">
                    {line.lotNo || EMPTY_TEXT}
                  </td>
                  <td>
                    {/* Mỗi phiếu một kho MISA (chọn ở đầu chứng từ). */}
                    {warehouseLabel}
                  </td>
                  {showAccounts ? (
                    <>
                      <td>
                        <UiSelect
                          aria-label={`${t("inbound.misa.table.colDebitAccount")} ${lineNo}`}
                          value={debitValue}
                          options={withCurrentChoice(debitChoices, debitValue)}
                          onChange={(value) =>
                            updateLine(line, { debitAccount: value })
                          }
                          minWidth={78}
                        />
                      </td>
                      <td>
                        <UiSelect
                          aria-label={`${t("inbound.misa.table.colCreditAccount")} ${lineNo}`}
                          value={creditValue}
                          options={withCurrentChoice(
                            creditChoices,
                            creditValue,
                          )}
                          onChange={(value) =>
                            updateLine(line, { creditAccount: value })
                          }
                          minWidth={78}
                        />
                      </td>
                    </>
                  ) : null}
                  <td className="hn-inbound-misa-qty">
                    {formatQuantity(line.qty)}
                    {line.unit ? ` ${line.unit}` : ""}
                  </td>
                  {showPrice ? (
                    <>
                      <td>
                        <UiSelect
                          aria-label={`${t("inbound.misa.table.colPriceSource")} ${lineNo}`}
                          value={priceSource}
                          options={priceOptions}
                          placeholder={t("inbound.misa.table.priceSourceNone")}
                          error={missingPrice}
                          onChange={(value) => {
                            const source = value as InboundMisaPriceSource | "";
                            let nextPrice: number | null = null;
                            if (source === "FIXED") {
                              nextPrice = fixedPrice ?? null;
                            } else if (source === "LAST") {
                              nextPrice = lastPrice ?? null;
                            } else if (source === "MANUAL") {
                              nextPrice = hasPrice ? unitPrice : null;
                            }
                            updateLine(line, {
                              priceSource: source,
                              unitPrice: nextPrice,
                            });
                          }}
                          minWidth={195}
                        />
                        {missingPrice ? (
                          <div className="hn-inbound-misa-help is-error">
                            {t("inbound.misa.table.priceMissingHelp")}
                          </div>
                        ) : null}
                      </td>
                      <td className="is-num">
                        {priceSource === "MANUAL" ? (
                          <UiNumberField
                            value={
                              unitPrice === null || !Number.isFinite(unitPrice)
                                ? ""
                                : String(unitPrice)
                            }
                            rule={MISA_PRICE_RULE}
                            onChange={(next) => {
                              const parsed =
                                next.trim() === "" ? null : Number(next);
                              updateLine(line, {
                                priceSource: "MANUAL",
                                unitPrice:
                                  parsed !== null && Number.isFinite(parsed)
                                    ? parsed
                                    : null,
                              });
                            }}
                            slotProps={{
                              htmlInput: {
                                "aria-label": `${t("inbound.misa.table.colUnitPrice")} ${lineNo}`,
                              },
                            }}
                            sx={{ width: 110 }}
                          />
                        ) : (
                          formatPriceText(unitPrice)
                        )}
                      </td>
                      <td className="is-num">
                        {hasPrice && amount !== null
                          ? MONEY_FORMATTER.format(amount)
                          : EMPTY_TEXT}
                      </td>
                    </>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
          {showPrice ? (
            <tfoot>
              <tr>
                <td colSpan={columnCount - 1}>
                  {t("inbound.misa.table.total")}
                  {missingPriceCount > 0 || !allPriced ? (
                    <>
                      {" "}
                      <span className="hn-inbound-misa-total-incomplete">
                        {t("inbound.misa.table.totalIncomplete")}
                      </span>
                    </>
                  ) : null}
                </td>
                <td className="is-num">{`${formatMoneyText(total)} đ`}</td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {showPrice ? (
        <div className="hn-inbound-misa-help">
          {t("inbound.misa.table.totalHelp")}
        </div>
      ) : null}
    </section>
  );
}

export function MisaHistory({
  events,
  t,
}: {
  events: InboundMisaEvent[];
  t: TranslateFn;
}) {
  const [open, setOpen] = useState(true);
  const latest = events[events.length - 1];
  return (
    <section className="hn-inbound-misa-card hn-inbound-misa-log">
      <button
        type="button"
        className="hn-inbound-misa-log__head"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="hn-inbound-misa-log__title">
          {t("inbound.misa.history.title")}
          <span className="hn-inbound-misa-count">{events.length}</span>
        </span>
        {!open && latest ? (
          <span className="hn-inbound-misa-log__latest">
            <span>{inboundTime(latest.occurredAt)}</span> · {latest.message}
          </span>
        ) : null}
        <span
          className={`hn-inbound-misa-log__caret${open ? " is-open" : ""}`}
          aria-hidden="true"
        >
          ▾
        </span>
      </button>
      {open ? (
        events.length === 0 ? (
          <p className="hn-inbound-misa-help">
            {t("inbound.misa.history.empty")}
          </p>
        ) : (
          <table className="hn-inbound-misa-log__table">
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td className="hn-inbound-misa-log__time">
                    {inboundTime(event.occurredAt)}
                  </td>
                  <td>{event.message}</td>
                  <td className="hn-inbound-misa-log__actor">
                    {event.actorName || EMPTY_TEXT}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      ) : null}
    </section>
  );
}

/** Trạng thái MISA của phiếu: nhãn, thông báo và nút Sửa phần kế toán. */
export function MisaNotice({
  accounting,
  draft,
  editable,
  busy,
  onRequestEdit,
}: {
  accounting: InboundMisaAccountingData;
  draft: InboundMisaDraft;
  editable: boolean;
  busy?: boolean;
  onRequestEdit: () => void;
}) {
  const t = useT();
  const { missingPriceCount } = misaLinesTotal(accounting, draft);
  const canEdit =
    !editable &&
    isMisaEditable(accounting.state) &&
    accounting.availableActions.length > 0;
  return (
    <section className="hn-inbound-misa">
      <div className="hn-inbound-misa-heading-row">
        <h2 className="hn-inbound-misa-heading">{t("inbound.misa.heading")}</h2>
        <UiStatusBadge
          tone={badgeTone(accounting.state)}
          label={t(BADGE_KEY[accounting.state])}
        />
        {canEdit ? (
          <span className="hn-inbound-misa-heading-row__action">
            <ActionButton
              kind="edit"
              label={t("inbound.misa.edit")}
              loading={busy}
              disabled={busy}
              onClick={onRequestEdit}
            />
          </span>
        ) : null}
      </div>
      <MisaBanner
        accounting={accounting}
        missingPriceCount={missingPriceCount}
        t={t}
      />
    </section>
  );
}
