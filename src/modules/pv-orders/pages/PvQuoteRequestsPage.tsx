/**
 * PV-QUO-01 — Yêu cầu tư vấn từ App PV (POST /public/quote-requests đã có;
 * màn này là nơi nhân viên nhận xử lý, ghi chú và đóng yêu cầu).
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { UiButton, UiPagination } from "@/shared/ui";
import { SearchInput } from "@/shared/components";
import { EditOutlined } from "@/shared/components/icons";
import { MVP_PAGE_SIZE_OPTIONS } from "@/shared/components/mvp/mvp-pagination";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { useT } from "@/shared/i18n/useT";
import { EMPTY_TEXT } from "@/shared/constants/display";
import {
  usePvQuoteRequests,
  usePvQuoteSummary,
  useUpdatePvQuoteRequest,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import type {
  PvQuoteRequest,
  PvQuoteStatus,
} from "@/modules/pv-orders/types/pv-orders.types";
import { Chip, PvDrawer, StatusTabs } from "./pv-orders-ui";
import {
  isStale,
  key,
  useDebounced,
  useFormatters,
  usePvOrderPermissions,
} from "./pv-orders-utils";
import "./pv-orders.css";

const QUOTE_STATUSES: PvQuoteStatus[] = [
  "RECEIVED",
  "CONTACTED",
  "CONVERTED",
  "CLOSED",
];
const QUOTE_TONE: Record<PvQuoteStatus, string> = {
  RECEIVED: "warning",
  CONTACTED: "primary",
  CONVERTED: "success",
  CLOSED: "",
};

export function PvQuoteRequestsPage() {
  const t = useT();
  const fmt = useFormatters();
  const perms = usePvOrderPermissions();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const [status, setStatus] = useState<PvQuoteStatus | "">("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(MVP_PAGE_SIZE_OPTIONS[0]);
  const [open, setOpen] = useState<PvQuoteRequest | null>(null);
  const [note, setNote] = useState("");
  const list = usePvQuoteRequests({ q, status, page, per_page: pageSize });
  const summary = usePvQuoteSummary();
  const update = useUpdatePvQuoteRequest();
  const rows = list.data?.data ?? [];
  const total = list.data?.meta.total ?? 0;

  useEffect(() => {
    setNote(open?.internal_note ?? "");
  }, [open?.id, open?.internal_note]);

  const statusLabel = (value: PvQuoteStatus) =>
    t(key(`pvOrders.quotes.${value}`));

  const save = (payload: Parameters<typeof update.mutate>[0]["payload"]) => {
    if (!open) return;
    update.mutate(
      { id: open.id, version: open.version, payload },
      {
        onSuccess: (next) => {
          setOpen(next);
          toast.success(t("pvOrders.quotes.updated"));
        },
        onError: (error) => {
          if (isStale(error)) {
            toast.error(t("pvOrders.common.stale"));
            setOpen(null);
            void list.refetch();
            return;
          }
          toast.error(getMutationErrorMessage(error));
        },
      },
    );
  };

  const productsText = (row: PvQuoteRequest) =>
    row.items.map((item) => item.product_name ?? item.sku_code).join(", ") ||
    EMPTY_TEXT;

  return (
    <div className="pvo-page" data-testid="pv-quotes-page">
      <header className="pvo-heading">
        <div>
          <h1>{t("pvOrders.quotes.title")}</h1>
          <p>{t("pvOrders.quotes.subtitle")}</p>
        </div>
      </header>

      <section className="pvo-panel">
        <div
          className="pvo-filters"
          style={{ gridTemplateColumns: "minmax(220px, 420px)" }}
        >
          <SearchInput
            width="100%"
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder={t("pvOrders.quotes.searchPlaceholder")}
          />
        </div>
        <StatusTabs
          ariaLabel={t("pvOrders.quotes.tabsAria")}
          value={status}
          onChange={(value) => {
            setStatus(value as PvQuoteStatus | "");
            setPage(1);
          }}
          tabs={[
            {
              value: "",
              label: t("pvOrders.common.all"),
              count: summary.data?.total,
            },
            ...QUOTE_STATUSES.map((value) => ({
              value,
              label: statusLabel(value),
              count: summary.data?.by_status[value],
            })),
          ]}
        />
        <div className="pvo-table-wrap" aria-busy={list.isFetching}>
          <table className="pvo-table" style={{ minWidth: 1200 }}>
            <colgroup>
              <col style={{ width: 56 }} />
              <col style={{ width: 170 }} />
              <col style={{ width: 210 }} />
              <col style={{ width: 140 }} />
              <col style={{ width: 300 }} />
              <col style={{ width: 160 }} />
              <col style={{ width: 140 }} />
              <col style={{ width: 160 }} />
              <col style={{ width: 72 }} />
            </colgroup>
            <thead>
              <tr>
                <th className="pin-l1">{t("pvOrders.common.rowNumber")}</th>
                <th className="pin-l2">{t("pvOrders.quotes.colCode")}</th>
                <th className="pin-l3">{t("pvOrders.quotes.colCustomer")}</th>
                <th>{t("pvOrders.quotes.colPhone")}</th>
                <th>{t("pvOrders.quotes.colProducts")}</th>
                <th>{t("pvOrders.quotes.colAssignee")}</th>
                <th>{t("pvOrders.quotes.colStatus")}</th>
                <th>{t("pvOrders.quotes.colCreated")}</th>
                <th className="pin-r" aria-label={t("pvOrders.common.edit")} />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id} onClick={() => setOpen(row)}>
                  <td className="pin-l1">
                    {(page - 1) * pageSize + index + 1}
                  </td>
                  <td className="pin-l2">
                    <span className="pvo-code">{row.code}</span>
                  </td>
                  <td className="pin-l3">{row.full_name ?? EMPTY_TEXT}</td>
                  <td>{row.phone ?? EMPTY_TEXT}</td>
                  <td title={productsText(row)}>{productsText(row)}</td>
                  <td>
                    {row.assignee_name ?? t("pvOrders.quotes.unassigned")}
                  </td>
                  <td>
                    <Chip tone={QUOTE_TONE[row.status]}>
                      {statusLabel(row.status)}
                    </Chip>
                  </td>
                  <td>{fmt.dateTime(row.created_at)}</td>
                  <td className="pin-r">
                    <button
                      type="button"
                      className="pvo-edit"
                      aria-label={t("pvOrders.common.edit")}
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpen(row);
                      }}
                    >
                      <EditOutlined />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.isLoading && rows.length === 0 ? (
            <p className="pvo-empty">
              {list.isError
                ? t("pvOrders.common.loadError")
                : t("pvOrders.quotes.empty")}
            </p>
          ) : null}
        </div>
        {total > 0 ? (
          <div className="pvo-pagination">
            <UiPagination
              page={page}
              pageSize={pageSize}
              total={total}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              pageSizeOptions={[...MVP_PAGE_SIZE_OPTIONS]}
            />
          </div>
        ) : null}
      </section>

      <PvDrawer
        open={open !== null}
        onClose={() => setOpen(null)}
        ariaLabel={t("pvOrders.quotes.drawerTitle", { code: open?.code ?? "" })}
        title={t("pvOrders.quotes.drawerTitle", { code: open?.code ?? "" })}
        meta={
          open ? (
            <>
              <Chip tone={QUOTE_TONE[open.status]}>
                {statusLabel(open.status)}
              </Chip>
              <span>{fmt.dateTime(open.created_at)}</span>
            </>
          ) : null
        }
        footer={
          open && perms.canProcessQuote ? (
            <>
              {!open.assignee_id ? (
                <UiButton
                  appearance="outlined"
                  onClick={() => save({ assign_to_me: true })}
                  disabled={update.isPending}
                >
                  {t("pvOrders.quotes.takeOver")}
                </UiButton>
              ) : null}
              <span className="pvo-spacer" />
              {open.status === "CLOSED" || open.status === "CONVERTED" ? (
                <UiButton
                  appearance="outlined"
                  onClick={() => save({ status: "RECEIVED" })}
                  disabled={update.isPending}
                >
                  {t("pvOrders.quotes.reopen")}
                </UiButton>
              ) : (
                <>
                  <UiButton
                    appearance="outlined"
                    onClick={() => save({ status: "CLOSED" })}
                    disabled={update.isPending}
                  >
                    {t("pvOrders.quotes.markClosed")}
                  </UiButton>
                  {open.status === "RECEIVED" ? (
                    <UiButton
                      appearance="filled"
                      onClick={() =>
                        save({
                          status: "CONTACTED",
                          assign_to_me: !open.assignee_id,
                        })
                      }
                      disabled={update.isPending}
                    >
                      {t("pvOrders.quotes.markContacted")}
                    </UiButton>
                  ) : (
                    <UiButton
                      appearance="filled"
                      onClick={() => save({ status: "CONVERTED" })}
                      disabled={update.isPending}
                    >
                      {t("pvOrders.quotes.markConverted")}
                    </UiButton>
                  )}
                </>
              )}
            </>
          ) : null
        }
      >
        {open ? (
          <>
            {open.pii_masked ? (
              <p className="pvo-note">{t("pvOrders.common.piiMasked")}</p>
            ) : null}
            <dl className="pvo-kv" style={{ marginBottom: 16 }}>
              <div>
                <dt>{t("pvOrders.quotes.colCustomer")}</dt>
                <dd>{open.full_name ?? EMPTY_TEXT}</dd>
              </div>
              <div>
                <dt>{t("pvOrders.quotes.colPhone")}</dt>
                <dd>{open.phone ?? EMPTY_TEXT}</dd>
              </div>
              <div>
                <dt>{t("pvOrders.quotes.colAssignee")}</dt>
                <dd>{open.assignee_name ?? t("pvOrders.quotes.unassigned")}</dd>
              </div>
              <div>
                <dt>{t("pvOrders.quotes.customerNote")}</dt>
                <dd>{open.note ?? EMPTY_TEXT}</dd>
              </div>
            </dl>
            <h3 className="pvo-section-title">
              {t("pvOrders.quotes.colProducts")}
            </h3>
            <table className="pvo-lines" style={{ marginBottom: 16 }}>
              <tbody>
                {open.items.map((item) => (
                  <tr key={item.line_no}>
                    <td>
                      {item.product_name ?? EMPTY_TEXT}
                      <span className="pvo-sub">{item.sku_code}</span>
                    </td>
                    <td className="num">
                      {item.quantity !== null
                        ? t("pvOrders.quotes.qty", { qty: item.quantity })
                        : EMPTY_TEXT}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3 className="pvo-section-title">
              {t("pvOrders.quotes.internalNote")}
            </h3>
            <div className="pvo-note-form">
              <textarea
                value={note}
                maxLength={2000}
                disabled={!perms.canProcessQuote}
                placeholder={t("pvOrders.quotes.internalNotePlaceholder")}
                aria-label={t("pvOrders.quotes.internalNote")}
                onChange={(event) => setNote(event.target.value)}
              />
              {perms.canProcessQuote ? (
                <div>
                  <UiButton
                    appearance="outlined"
                    disabled={
                      update.isPending || note === (open.internal_note ?? "")
                    }
                    onClick={() => save({ internal_note: note.trim() || null })}
                  >
                    {t("pvOrders.quotes.saveNote")}
                  </UiButton>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </PvDrawer>
    </div>
  );
}
