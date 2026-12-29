import type { ReactNode } from "react";
import dayjs from "dayjs";
import { UiFormField, UiSelect, UiTextField } from "@/shared/ui";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { businessDateOnly } from "@/shared/utils/date-time";
import type {
  InboundDetail,
  InboundMisaAccounting,
  InboundMisaHeader,
} from "@/modules/inbound/types";
import {
  isMisaEditable,
  misaLinesTotal,
  type InboundMisaDraft,
  supplierNameOf,
} from "@/modules/inbound/utils/misaAccounting";
import {
  MisaDateField,
  MisaHistory,
  MisaLinesTable,
  MisaNotice,
  MisaVendorField,
} from "./InboundMisaAccounting";
import { InboundLinesView } from "./InboundLinesView";
import { lineViewAmount, type InboundLineView } from "./inbound-lines-view";
import "./inbound-draft.css";
import "./inbound-receipt-form.css";

export interface InboundMisaView {
  accounting: InboundMisaAccounting;
  draft: InboundMisaDraft;
  /** Người xem đã bấm Sửa phần kế toán. */
  editable: boolean;
  busy?: boolean;
  onDraftChange: (next: InboundMisaDraft) => void;
  onRequestEdit: () => void;
}

const money = new Intl.NumberFormat("vi-VN");

function dateText(value?: string): string {
  const parsed = value ? dayjs(value) : null;
  return parsed?.isValid() ? parsed.format("DD/MM/YYYY") : "";
}

/** Ô chỉ xem: cùng nhãn và khung với ô nhập của form tạo phiếu. */
export function ViewField({
  label,
  value,
  required,
  wide,
  help,
  multiline,
}: {
  label: string;
  value?: ReactNode;
  required?: boolean;
  wide?: boolean;
  help?: string;
  multiline?: boolean;
}) {
  return (
    <div className={`hn-inbound-form__field${wide ? " is-wide" : ""}`}>
      <dl>
        <dt>
          {label}
          {required ? <i aria-hidden="true"> *</i> : null}
        </dt>
        <dd className={multiline ? "is-multiline" : undefined}>
          {value || EMPTY_TEXT}
        </dd>
      </dl>
      {help ? <p>{help}</p> : null}
    </div>
  );
}

/**
 * Tab "Tổng quan (MISA)": bố cục y form "Tạo phiếu nhập kho" (InboundDraftModal) nhưng
 * chỉ xem, thêm mục Nhật ký đồng bộ MISA. Kế toán bấm Sửa thì riêng các ô gửi MISA mở ra.
 */
export function InboundReceiptForm({
  detail,
  warehouse,
  postedAt,
  attachments,
  misa,
}: {
  detail: InboundDetail;
  warehouse: { code: string; name: string };
  postedAt: string;
  attachments?: ReactNode;
  misa?: InboundMisaView;
}) {
  const t = useT();
  const { document } = detail;
  const accounting = misa?.accounting;
  const header = accounting?.header;
  const editing = Boolean(
    misa?.editable && isMisaEditable(misa.accounting.state),
  );

  const misaLines = new Map(
    accounting?.lines.map((line) => [line.lineId, line]) ?? [],
  );
  const lines: InboundLineView[] = detail.lines.map((line) => {
    const sent = misaLines.get(line.id);
    return {
      key: line.id,
      sku: line.sku,
      skuName: line.skuName,
      unit: line.productUnit,
      qty: line.qtyDocument ?? line.expected,
      scanned: line.scanned,
      debitAccount: sent?.debitAccount ?? line.debitAccount ?? "",
      creditAccount: sent?.creditAccount ?? line.creditAccount ?? "",
      priceSource: sent?.priceSource ?? line.priceSource ?? "",
      unitPrice: sent?.unitPrice ?? line.unitPrice ?? null,
    };
  });
  const total =
    editing && misa
      ? misaLinesTotal(misa.accounting, misa.draft).total
      : lines.reduce((sum, line) => sum + (lineViewAmount(line) ?? 0), 0);

  const postingDate = header?.accountingDate || document.postingDate || "";
  const postingText = [
    dateText(postingDate),
    // Giờ chỉ đúng với ngày hạch toán ghi trên phiếu WMS.
    postingDate === document.postingDate ? document.postingTime : "",
  ]
    .filter(Boolean)
    .join(" ");
  const supplierName =
    (header && supplierNameOf(header)) || detail.supplier?.name;
  const warehouseText = [warehouse.code, warehouse.name]
    .filter(Boolean)
    .join(" · ");
  const originalDocs = document.originalDocCount;
  const supplierOptional = document.purchaseType === "OTHER";
  const createdBy = document.createdBy === "-" ? "" : document.createdBy;
  const updateHeader = (patch: Partial<InboundMisaHeader>) =>
    misa?.onDraftChange({
      ...misa.draft,
      header: { ...misa.draft.header, ...patch },
    });

  return (
    <div className="hn-inbound-draft hn-inbound-form">
      {misa ? <MisaNotice {...misa} editable={editing} /> : null}

      <div className="hn-inbound-form__top">
        <div>
          <div>
            <span>{t("reverse.detail.fieldCreatedBy")}:</span>{" "}
            {createdBy || EMPTY_TEXT}
          </div>
          <div>
            <span>{t("inbound.detail.infoPostedAt")}:</span> {postedAt}
          </div>
        </div>
        <div className="hn-inbound-form__total">
          <span>{t("inbound.receiptView.total")}</span>
          <b>{money.format(total)}</b>
        </div>
      </div>

      <div className="hn-inbound-form__grid">
        {editing && misa ? (
          <>
            <MisaDateField
              id="inbound-misa-voucher-date"
              label={t("inbound.misa.header.voucherDate")}
              value={misa.draft.header.voucherDate}
              onChange={(voucherDate) => updateHeader({ voucherDate })}
            />
            <MisaDateField
              id="inbound-misa-accounting-date"
              label={t("inbound.misa.header.accountingDate")}
              required
              value={misa.draft.header.accountingDate}
              onChange={(accountingDate) => updateHeader({ accountingDate })}
            />
          </>
        ) : (
          <>
            <ViewField
              label={t("inbound.misa.header.voucherDate")}
              required
              value={dateText(
                header?.voucherDate || businessDateOnly(document.date),
              )}
            />
            <ViewField
              label={t("inbound.misa.header.accountingDate")}
              required
              value={postingText}
            />
          </>
        )}
        <ViewField
          label={t("inbound.receiptView.docNo")}
          value={document.code}
        />
        <ViewField
          label={t("inbound.draft.warehouse")}
          required
          value={warehouseText}
          help={
            !editing && header?.warehouseName
              ? t("inbound.receiptView.misaWarehouse", {
                  warehouse: header.warehouseName,
                  connection: accounting?.connection?.name || EMPTY_TEXT,
                })
              : undefined
          }
        />
        {editing && misa ? (
          <>
            <div className="hn-inbound-form__field is-wide">
              <UiFormField
                label={t("inbound.misa.header.warehouse")}
                htmlFor="inbound-misa-stock"
                required
                helperText={t("inbound.misa.header.warehouseHelp")}
              >
                <UiSelect
                  id="inbound-misa-stock"
                  fullWidth
                  aria-label={t("inbound.misa.header.warehouse")}
                  value={misa.draft.header.warehouseCode ?? ""}
                  options={(misa.accounting.stockOptions ?? []).map(
                    (stock) => ({
                      value: stock.code,
                      label: `${stock.code} · ${stock.name}`,
                    }),
                  )}
                  onChange={(value) => {
                    const stock = misa.accounting.stockOptions?.find(
                      (row) => row.code === value,
                    );
                    if (stock)
                      updateHeader({
                        warehouseCode: stock.code,
                        warehouseName: `${stock.code} · ${stock.name}`,
                      });
                  }}
                />
              </UiFormField>
            </div>
            <MisaVendorField
              warehouseId={document.warehouseId}
              optional={supplierOptional}
              header={misa.draft.header}
              onPick={updateHeader}
              t={t}
            />
          </>
        ) : (
          <>
            <ViewField
              label={t("inbound.draft.supplierCode")}
              required={!supplierOptional}
              value={header?.supplierCode || detail.supplier?.code}
            />
            <ViewField
              label={t("inbound.draft.supplierName")}
              value={supplierName}
            />
          </>
        )}
        <ViewField
          label={t("inbound.receiptView.address")}
          wide
          value={document.supplierAddress}
        />
        <ViewField
          label={t("inbound.receiptView.deliverer")}
          value={document.delivererName}
        />
        {editing && misa ? (
          <UiTextField
            label={t("inbound.misa.header.description")}
            value={misa.draft.header.description ?? ""}
            onChange={(event) =>
              updateHeader({ description: event.target.value })
            }
            fullWidth
          />
        ) : (
          <ViewField
            label={t("inbound.misa.header.description")}
            value={header?.description ?? document.journalMemo}
          />
        )}
        <div className="hn-inbound-form__docs is-wide">
          <span>{t("inbound.receiptView.attachedWith")}</span>
          <b>{originalDocs ?? EMPTY_TEXT}</b>
          {t("inbound.receiptView.originalDocs")}
        </div>
        <ViewField
          label={t("inbound.draft.sourceRef")}
          wide
          value={
            document.sourceReference ||
            (document.source === "-" ? "" : document.source)
          }
        />
        <div className="is-wide">
          <h3>{t("inbound.receiptView.goods")}</h3>
          {editing && misa ? (
            <MisaLinesTable
              accounting={misa.accounting}
              draft={misa.draft}
              onDraftChange={misa.onDraftChange}
              warehouseId={document.warehouseId}
              t={t}
            />
          ) : (
            <InboundLinesView
              lines={lines}
              notes={document.lineNotes ?? []}
              warehouseCode={warehouse.code || warehouse.name}
            />
          )}
        </div>
        <ViewField
          label={t("inbound.receiptView.note")}
          wide
          multiline
          value={document.note}
        />
        <div className="is-wide">{attachments}</div>
        <div className="is-wide">
          <MisaHistory events={accounting?.events ?? []} t={t} />
        </div>
      </div>
    </div>
  );
}
