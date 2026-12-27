/**
 * Chi tiết yêu cầu tư vấn App PV, một trang: tiến trình, lời khách nhắn, khách và
 * người xử lý, sản phẩm quan tâm, ghi chú xử lý. Nút ở chân drawer chuyển trạng
 * thái và lưu luôn ghi chú đang gõ trong cùng một lần ghi.
 */
import { useState } from "react";
import { toast } from "sonner";
import { UiButton } from "@/shared/ui";
import { ActionIconButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { ScanNotice } from "@/modules/inbound/components/InboundScanParts";
import {
  usePvQuoteRequest,
  useUpdatePvQuoteRequest,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import type {
  PvQuoteRequest,
  PvQuoteStatus,
} from "@/modules/pv-orders/types/pv-orders.types";
import { PvDetailDrawer } from "./PvDetailDrawer";
import { Field, SectionHeading, StepBar } from "./PvOrderDrawerSections";
import { QuoteStatusChip } from "./pv-orders-ui";
import {
  isQuoteOpen,
  isStale,
  key,
  useFormatters,
  usePvOrderPermissions,
} from "./pv-orders-utils";

/** Yêu cầu bị đóng (CLOSED) rời khỏi tiến trình, không đánh dấu bước nào. */
const QUOTE_STEPS: PvQuoteStatus[] = ["RECEIVED", "CONTACTED", "CONVERTED"];
const NOTE_MAX_LENGTH = 2000;

export function PvQuoteDrawer({
  quoteId,
  onClose,
}: {
  quoteId: string | null;
  onClose: () => void;
}) {
  return (
    <PvDetailDrawer openId={quoteId} onClose={onClose}>
      {(shownId, titleId) => (
        <QuoteDetail
          key={shownId}
          quoteId={shownId}
          titleId={titleId}
          onClose={onClose}
        />
      )}
    </PvDetailDrawer>
  );
}

function QuoteDetail({
  quoteId,
  titleId,
  onClose,
}: {
  quoteId: string;
  titleId: string;
  onClose: () => void;
}) {
  const t = useT();
  const fmt = useFormatters();
  const perms = usePvOrderPermissions();
  const query = usePvQuoteRequest(quoteId);
  const update = useUpdatePvQuoteRequest();
  // null = chưa sửa, đang hiện ghi chú đã lưu.
  const [draft, setDraft] = useState<string | null>(null);
  const quote = query.data;
  const savedNote = quote?.internal_note ?? "";
  const note = draft ?? savedNote;
  const noteChanged = note.trim() !== savedNote;

  const save = (changes: {
    status?: PvQuoteStatus;
    assign_to_me?: boolean;
  }) => {
    if (!quote) return;
    update.mutate(
      {
        id: quote.id,
        version: quote.version,
        payload: {
          ...changes,
          ...(noteChanged ? { internal_note: note.trim() || null } : {}),
        },
      },
      {
        onSuccess: () => {
          setDraft(null);
          toast.success(t("pvOrders.quotes.updated"));
        },
        onError: (error) => {
          // Giữ ghi chú đang gõ; chỉ tải lại bản mới để người dùng xem rồi thử lại.
          if (isStale(error)) {
            toast.error(t("pvOrders.common.stale"));
            void query.refetch();
            return;
          }
          toast.error(getMutationErrorMessage(error));
        },
      },
    );
  };

  return (
    <div className="hn-inbound-scan-shell">
      <header className="hn-inbound-scan-header">
        <h2>
          <span id={titleId}>
            {quote
              ? t("pvOrders.quotes.drawerTitle", { code: quote.code })
              : t("pvOrders.quotes.title")}
          </span>
          {quote ? (
            <small>
              {t("pvOrders.quotes.sentAt", {
                time: fmt.dateTime(quote.created_at),
              })}
            </small>
          ) : null}
        </h2>
        <div className="hn-inbound-scan-header-actions">
          {quote ? <QuoteStatusChip status={quote.status} /> : null}
          <ActionIconButton
            kind="close"
            label={t("pvOrders.common.close")}
            onClick={onClose}
          />
        </div>
      </header>
      {quote ? (
        <StepBar
          ariaLabel={t("pvOrders.quotes.stepsAria")}
          steps={QUOTE_STEPS.map((step) => ({
            key: step,
            label: t(key(`pvOrders.quotes.${step}`)),
          }))}
          current={QUOTE_STEPS.indexOf(quote.status)}
        />
      ) : null}
      <div className="hn-inbound-scan-body">
        <div className="hn-inbound-tab-panel">
          {quote ? (
            <>
              {quote.pii_masked ? (
                <ScanNotice tone="warning">
                  {t("pvOrders.common.piiMasked")}
                </ScanNotice>
              ) : null}
              <section className="hn-inbound-section hn-pvo-message">
                <h2>{t("pvOrders.quotes.customerNote")}</h2>
                <p data-empty={quote.note ? undefined : "true"}>
                  {quote.note || t("pvOrders.quotes.noMessage")}
                </p>
              </section>
              <QuotePeople quote={quote} />
              <QuoteItems quote={quote} />
              <section className="hn-inbound-section">
                <SectionHeading>
                  {t("pvOrders.quotes.internalNote")}
                </SectionHeading>
                {perms.canProcessQuote ? (
                  <div className="hn-pvo-note-form">
                    <textarea
                      value={note}
                      maxLength={NOTE_MAX_LENGTH}
                      placeholder={t("pvOrders.quotes.internalNotePlaceholder")}
                      aria-label={t("pvOrders.quotes.internalNote")}
                      onChange={(event) => setDraft(event.target.value)}
                    />
                    <UiButton
                      appearance="outlined"
                      disabled={!noteChanged || update.isPending}
                      onClick={() => save({})}
                    >
                      {t("pvOrders.quotes.saveNote")}
                    </UiButton>
                  </div>
                ) : (
                  <p className="hn-pvo-customer-note hn-pvo-note-text">
                    {savedNote || EMPTY_TEXT}
                  </p>
                )}
              </section>
            </>
          ) : query.isError ? (
            <ApiErrorAlert
              error={query.error}
              title={t("pvOrders.common.loadError")}
              hideDetails
              onRetry={() => query.refetch()}
            />
          ) : (
            <div role="status">{t("pvOrders.quotes.loadingDetail")}</div>
          )}
        </div>
      </div>
      {quote && perms.canProcessQuote ? (
        <footer className="hn-inbound-scan-footer">
          {isQuoteOpen(quote.status) ? (
            <>
              {!quote.assignee_name ? (
                <UiButton
                  className="hn-pvo-footer-lead"
                  appearance="outlined"
                  disabled={update.isPending}
                  onClick={() => save({ assign_to_me: true })}
                >
                  {t("pvOrders.quotes.takeOver")}
                </UiButton>
              ) : null}
              <UiButton
                appearance="outlined"
                disabled={update.isPending}
                onClick={() => save({ status: "CLOSED" })}
              >
                {t("pvOrders.quotes.markClosed")}
              </UiButton>
              {quote.status === "RECEIVED" ? (
                <UiButton
                  appearance="filled"
                  disabled={update.isPending}
                  onClick={() =>
                    save({
                      status: "CONTACTED",
                      assign_to_me: !quote.assignee_name,
                    })
                  }
                >
                  {t("pvOrders.quotes.markContacted")}
                </UiButton>
              ) : (
                <UiButton
                  appearance="filled"
                  disabled={update.isPending}
                  onClick={() => save({ status: "CONVERTED" })}
                >
                  {t("pvOrders.quotes.markConverted")}
                </UiButton>
              )}
            </>
          ) : (
            <UiButton
              appearance="outlined"
              disabled={update.isPending}
              onClick={() => save({ status: "RECEIVED" })}
            >
              {t("pvOrders.quotes.reopen")}
            </UiButton>
          )}
        </footer>
      ) : null}
    </div>
  );
}

function QuotePeople({ quote }: { quote: PvQuoteRequest }) {
  const t = useT();
  const fmt = useFormatters();
  return (
    <section className="hn-inbound-section">
      <SectionHeading>{t("pvOrders.quotes.people")}</SectionHeading>
      <div className="hn-inbound-info-panel">
        <dl className="hn-inbound-info-grid hn-pvo-customer-grid">
          <Field label={t("pvOrders.quotes.colCustomer")}>
            <strong>{quote.full_name || EMPTY_TEXT}</strong>
          </Field>
          <Field label={t("pvOrders.quotes.colPhone")}>
            <strong>{quote.phone || EMPTY_TEXT}</strong>
          </Field>
          <Field label={t("pvOrders.quotes.colAssignee")}>
            {quote.assignee_name || t("pvOrders.quotes.unassigned")}
          </Field>
          <Field label={t("pvOrders.quotes.handledAt")}>
            {fmt.dateTime(quote.handled_at)}
          </Field>
        </dl>
      </div>
    </section>
  );
}

function QuoteItems({ quote }: { quote: PvQuoteRequest }) {
  const t = useT();
  const fmt = useFormatters();
  return (
    <section className="hn-inbound-section">
      <SectionHeading count={quote.items.length}>
        {t("pvOrders.quotes.colProducts")}
      </SectionHeading>
      <div className="hn-pvo-lines hn-pvo-quote-items">
        <table data-testid="pvo-quote-items">
          <thead>
            <tr>
              <th className="hn-pvo-lines__no">#</th>
              <th>{t("pvOrders.drawer.colProduct")}</th>
              <th>{t("pvOrders.quotes.colSku")}</th>
              <th className="is-num">{t("pvOrders.drawer.colQty")}</th>
            </tr>
          </thead>
          <tbody>
            {quote.items.map((item) => (
              <tr key={item.line_no}>
                <td className="hn-pvo-lines__no">{item.line_no}</td>
                <td className="hn-pvo-quote-items__name">
                  {item.product_name ?? EMPTY_TEXT}
                </td>
                <td className="hn-pvo-quote-items__sku">
                  {item.sku_code ?? EMPTY_TEXT}
                </td>
                <td
                  className="is-num hn-pvo-quote-items__qty"
                  data-label={t("pvOrders.drawer.colQty")}
                >
                  {item.quantity === null
                    ? EMPTY_TEXT
                    : fmt.number(item.quantity)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
