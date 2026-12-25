/**
 * Bản in phiếu bán hàng (toa hàng) theo mẫu khách gửi "Phiếu toa hàng - 2026.xlsx", thêm thuế
 * GTGT. In được nhiều chứng từ một lần, mỗi chứng từ một trang. Chỉ hiện khi in.
 */
import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import "./sales-invoice.css";

const vnd = (value: number) => Math.round(value).toLocaleString("vi-VN");
const qty = (value: number) =>
  value.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
/** Kho đã xuất thì in số thực giao, cho khớp với thành tiền. */
const delivered = (line: SalesInvoice["lines"][number]) =>
  line.issued_qty ?? line.qty;

export function SalesInvoicePrint({
  invoices,
  onDone,
}: {
  invoices: SalesInvoice[];
  onDone: () => void;
}) {
  useEffect(() => {
    // Chờ một nhịp vẽ để bản in đã nằm trong trang trước khi mở hộp in.
    const timer = window.setTimeout(() => {
      window.print();
      onDone();
    }, 50);
    return () => window.clearTimeout(timer);
  }, [invoices, onDone]);
  return createPortal(
    <div className="si-print-root" aria-hidden="true">
      {invoices.map((invoice) => (
        <Sheet key={invoice.id} invoice={invoice} />
      ))}
    </div>,
    document.body,
  );
}

function Sheet({ invoice }: { invoice: SalesInvoice }) {
  const [year, month, day] = invoice.invoice_date.split("-");
  const t = invoice.totals;
  const pay = t.ck_tt_amount + t.promo_pay_now_amount;
  const rows: Array<[string, number]> = [
    ["Cộng tiền hàng (đã trừ KM, CK):", t.goods_amount],
    ...((t.invoice_discount_amount
      ? [["Chiết khấu hóa đơn:", -t.invoice_discount_amount]]
      : []) as Array<[string, number]>),
    ...((t.promo_order_amount
      ? [["Khuyến mại trên tổng đơn:", -t.promo_order_amount]]
      : []) as Array<[string, number]>),
    ...((t.vat_amount ? [["Thuế GTGT:", t.vat_amount]] : []) as Array<
      [string, number]
    >),
    ...((pay ? [["Chiết khấu thanh toán:", -pay]] : []) as Array<
      [string, number]
    >),
    ...((t.freight_amount
      ? [["Cước vận chuyển:", -t.freight_amount]]
      : []) as Array<[string, number]>),
  ];
  return (
    <article className="si-print">
      <h1>PHIẾU BÁN HÀNG (TOA HÀNG)</h1>
      <p className="si-print__date">
        Ngày {Number(day)} tháng {Number(month)} năm {year}
      </p>
      <p className="si-print__no">Số: {invoice.invoice_no}</p>
      <p>
        Tên khách hàng: <b>{invoice.customer.name}</b>
        {invoice.customer.address ? ` · ${invoice.customer.address}` : ""}
      </p>
      <table>
        <thead>
          <tr>
            <th rowSpan={2}>STT</th>
            <th rowSpan={2}>Tên hàng</th>
            <th rowSpan={2}>Đơn vị tính</th>
            <th colSpan={2}>Số lượng</th>
            <th rowSpan={2}>Đơn giá</th>
            <th rowSpan={2}>Tiền chiết khấu</th>
            <th rowSpan={2}>Đơn giá sau CK</th>
            <th rowSpan={2}>Thành tiền</th>
          </tr>
          <tr>
            <th>Thùng</th>
            <th>Chiếc</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((line) => (
            <tr key={line.line_no}>
              <td>{line.line_no}</td>
              <td>
                {line.sku_name}
                {line.is_gift ? " (hàng tặng)" : ""}
              </td>
              <td>{line.unit ?? ""}</td>
              <td className="n">
                {line.box_qty && delivered(line) === line.qty
                  ? qty(line.box_qty)
                  : ""}
              </td>
              <td className="n">{qty(delivered(line))}</td>
              <td className="n">{vnd(line.unit_price)}</td>
              <td className="n">{vnd(line.gross_amount - line.amount)}</td>
              <td className="n">{vnd(line.net_unit_price)}</td>
              <td className="n">{vnd(line.amount)}</td>
            </tr>
          ))}
          {invoice.other_gifts.map((gift, index) => (
            <tr key={`gift-${gift.reward_id}`}>
              <td>{invoice.lines.length + index + 1}</td>
              <td>{gift.name} (quà tặng)</td>
              <td>{gift.unit ?? ""}</td>
              <td />
              <td className="n">{qty(gift.qty)}</td>
              <td className="n">0</td>
              <td />
              <td className="n">0</td>
              <td className="n">0</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value < 0 ? `−${vnd(-value)}` : vnd(value)}</dd>
          </div>
        ))}
        <div>
          <dt>
            <b>Tổng tiền thanh toán:</b>
          </dt>
          <dd>
            <b>{vnd(t.total_payment)}</b>
          </dd>
        </div>
        {t.previous_debt ? (
          <>
            <div>
              <dt>Công nợ cũ:</dt>
              <dd>{vnd(t.previous_debt)}</dd>
            </div>
            <div>
              <dt>
                <b>Khách còn phải trả:</b>
              </dt>
              <dd>
                <b>{vnd(t.amount_due)}</b>
              </dd>
            </div>
          </>
        ) : null}
      </dl>
      <p>
        Số tiền bằng chữ:{" "}
        {t.previous_debt ? t.amount_due_in_words : t.total_payment_in_words}
      </p>
      <div className="si-print__sign">
        {["Bên mua hàng", "Người lập phiếu", "Bên bán hàng"].map((title) => (
          <div key={title}>
            <b>{title}</b>
            <br />
            (Ký, họ tên)
          </div>
        ))}
      </div>
    </article>
  );
}
