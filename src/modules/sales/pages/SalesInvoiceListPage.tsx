/**
 * SAL-01 · Toa hàng: danh sách theo kho đọc được, lập/sửa/chốt/hủy trong drawer phải.
 * BE: /api/v1/sales-invoices (docs/Sales_Invoice_Backend_Flow.md). Chưa đẩy MISA, chưa trừ kho.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ActionButton, RowActionButton } from "@/shared/components/actions";
import {
  UiPagination,
  UiSelect,
  UiStatusBadge,
  UiTextField,
} from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import { useCan } from "@/lib/permissions";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/shared/constants/table-pagination";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import {
  formatVnd as vnd,
  usePromotionCopy,
} from "@/modules/master-data/components/promotion-copy";
import {
  getSalesInvoice,
  listSalesInvoices,
  type SalesInvoice,
  type SalesInvoiceStatus,
} from "@/modules/sales/services/sales-invoice.service";
import { SalesInvoiceDrawer } from "@/modules/sales/components/SalesInvoiceDrawer";
import {
  STATUS_TONE,
  useStatusLabel,
} from "@/modules/sales/components/sales-invoice-status";
import "@/modules/sales/components/sales-invoice.css";

const dmy = (value: string) => value.split("-").reverse().join("/");

export function SalesInvoiceListPage() {
  const copy = usePromotionCopy();
  const t = useT();
  const statusLabel = useStatusLabel();
  const canManage = useCan(P.SALES_INVOICE_MANAGE);
  const [keyword, setKeyword] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState<SalesInvoiceStatus | "">("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(TABLE_PAGE_SIZE_OPTIONS[0]);
  const [drawer, setDrawer] = useState<{ invoice: SalesInvoice | null } | null>(
    null,
  );
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(keyword.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const list = useQuery({
    queryKey: ["sales-invoices", debounced, status, page, perPage],
    queryFn: () =>
      listSalesInvoices({
        keyword: debounced,
        status,
        page,
        per_page: perPage,
      }),
    placeholderData: (previous) => previous,
  });
  const rows = list.data?.data ?? [];
  const total = Number(list.data?.meta.total ?? 0);

  const open = async (id: string) => {
    setOpening(id);
    try {
      setDrawer({ invoice: await getSalesInvoice(id) });
    } finally {
      setOpening(null);
    }
  };

  return (
    <div className="si-screen">
      <header className="si-header">
        <div>
          <h1>{copy("Toa hàng", "Sales invoices")}</h1>
          <p>
            {copy(
              "Lập toa có giá, khuyến mại, chiết khấu, cước và công nợ. Chốt toa sẽ trừ số suất khuyến mại.",
              "Invoices with prices, promotions, discounts, freight and debt. Confirming uses promotion quota.",
            )}
          </p>
        </div>
        {canManage ? (
          <ActionButton
            kind="create"
            label={copy("Lập toa", "New invoice")}
            onClick={() => setDrawer({ invoice: null })}
          />
        ) : null}
      </header>

      <section
        className="si-filters"
        aria-label={copy("Tìm kiếm toa", "Search invoices")}
      >
        <UiTextField
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder={copy(
            "Tìm số toa, mã hoặc tên khách…",
            "Search invoice no., customer…",
          )}
          slotProps={{
            htmlInput: { "aria-label": copy("Tìm toa", "Search invoices") },
          }}
        />
        <UiSelect
          aria-label={copy("Trạng thái", "Status")}
          value={status}
          minWidth={200}
          placeholder={copy("Trạng thái: Tất cả", "Status: All")}
          onChange={(value) => {
            setStatus(value as SalesInvoiceStatus | "");
            setPage(1);
          }}
          options={[
            { value: "", label: copy("Trạng thái: Tất cả", "Status: All") },
            ...(["DRAFT", "CONFIRMED", "CANCELLED"] as const).map((code) => ({
              value: code,
              label: `${copy("Trạng thái", "Status")}: ${statusLabel(code)}`,
            })),
          ]}
        />
      </section>

      <section
        className="si-list"
        aria-label={copy("Danh sách toa", "Invoice list")}
      >
        <div
          className="si-scroll"
          role="region"
          tabIndex={0}
          aria-label={copy("Bảng toa hàng", "Invoice table")}
          aria-busy={list.isLoading}
        >
          <table className="si-table">
            <colgroup>
              <col style={{ width: "5%" }} />
              <col style={{ width: "21%" }} />
              <col style={{ width: "11%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "20%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "11%" }} />
              <col style={{ width: "7%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>#</th>
                <th>{copy("Số toa", "Invoice no.")}</th>
                <th>{copy("Ngày", "Date")}</th>
                <th>{copy("Kho", "Warehouse")}</th>
                <th>{copy("Khách hàng", "Customer")}</th>
                <th className="n">{copy("Tổng thanh toán", "Total")}</th>
                <th>{copy("Trạng thái", "Status")}</th>
                <th aria-label={copy("Thao tác", "Actions")} />
              </tr>
            </thead>
            <tbody>
              {list.isLoading ? (
                <tr>
                  <td colSpan={8} className="si-empty">
                    {copy("Đang tải…", "Loading…")}
                  </td>
                </tr>
              ) : list.isError ? (
                <tr>
                  <td colSpan={8} className="si-empty" role="alert">
                    {copy(
                      "Không tải được danh sách toa.",
                      "Could not load invoices.",
                    )}{" "}
                    <ActionButton
                      kind="refresh"
                      onClick={() => list.refetch()}
                    />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="si-empty">
                    {debounced || status
                      ? copy(
                          "Không có toa khớp điều kiện lọc.",
                          "No invoices match the filters.",
                        )
                      : copy("Chưa có toa hàng nào.", "No invoices yet.")}
                  </td>
                </tr>
              ) : (
                rows.map((row, index) => (
                  <tr key={row.id}>
                    <td>{(page - 1) * perPage + index + 1}</td>
                    <td className="si-code">{row.invoice_no}</td>
                    <td className="si-nowrap">{dmy(row.invoice_date)}</td>
                    <td className="si-nowrap">{row.warehouse.code}</td>
                    <td>
                      {row.customer_code ? `${row.customer_code} · ` : ""}
                      {row.customer_name}
                    </td>
                    <td className="n">{vnd(row.total_payment)}</td>
                    <td>
                      <UiStatusBadge
                        size="small"
                        tone={STATUS_TONE[row.status]}
                        label={statusLabel(row.status)}
                      />
                    </td>
                    <td>
                      <RowActionButton
                        kind="detail"
                        aria-label={copy(
                          `Mở toa ${row.invoice_no}`,
                          `Open ${row.invoice_no}`,
                        )}
                        loading={opening === row.id}
                        onClick={() => void open(row.id)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <footer className="si-pagination">
          <div className="si-pagination__info">
            <span>
              {total
                ? copy(
                    `Hiển thị ${(page - 1) * perPage + 1}–${Math.min(page * perPage, total)} / ${total} toa`,
                    `Showing ${(page - 1) * perPage + 1}–${Math.min(page * perPage, total)} / ${total}`,
                  )
                : ""}
            </span>
            <UiSelect
              kind="page-size"
              aria-label={t("shared.table.rowsPerPageAria")}
              value={perPage}
              onChange={(value) => {
                setPerPage(Number(value));
                setPage(1);
              }}
              options={TABLE_PAGE_SIZE_OPTIONS.map((size) => ({
                value: size,
                label: t("shared.table.perPage", { size }),
              }))}
            />
          </div>
          <UiPagination
            page={page}
            pageSize={perPage}
            total={total}
            onPageChange={setPage}
            showTotal={false}
            disabled={list.isFetching}
          />
        </footer>
      </section>

      <SalesInvoiceDrawer
        open={drawer !== null}
        invoice={drawer?.invoice ?? null}
        canManage={canManage}
        onClose={() => setDrawer(null)}
      />
    </div>
  );
}

export default SalesInvoiceListPage;
