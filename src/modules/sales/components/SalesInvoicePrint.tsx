/**
 * Mẫu in toa theo file khách gửi "Phiếu toa hàng - 2026.xlsx": STT · Tên hàng · ĐVT ·
 * Số lượng (Thùng/Chiếc) · Đơn giá · Số tiền KM · Đơn giá sau KM · Thành tiền; cộng tiền hàng,
 * công nợ cũ, tổng thanh toán, số tiền bằng chữ. Chỉ hiện khi in (@media print).
 */
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";

const vnd = (value: number) => Math.round(value).toLocaleString("vi-VN");

export function SalesInvoicePrint({ invoice }: { invoice: SalesInvoice }) {
  const [year, month, day] = invoice.invoice_date.split("-");
  const t = invoice.totals;
  return (
    <div className="si-print" aria-hidden="true">
      <h1>TOA HÀNG</h1>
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
            <th rowSpan={2}>Số tiền KM</th>
            <th rowSpan={2}>Đơn giá sau KM</th>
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
                {line.is_gift ? " (hàng khuyến mại)" : ""}
              </td>
              <td>{line.unit ?? ""}</td>
              <td className="n">{line.box_qty ?? ""}</td>
              <td className="n">{line.qty}</td>
              <td className="n">{vnd(line.unit_price)}</td>
              <td className="n">
                {vnd(line.promo_per_unit + line.ck_bh_per_unit)}
              </td>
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
              <td className="n">{gift.qty}</td>
              <td className="n">0</td>
              <td />
              <td className="n">0</td>
              <td className="n">0</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl>
        <dt>Cộng tiền hàng (Đã trừ KM):</dt>
        <dd>{vnd(t.goods_amount)}</dd>
        {t.ck_tt_amount + t.promo_pay_now_amount + t.promo_order_amount ? (
          <>
            <dt>Chiết khấu thanh toán:</dt>
            <dd>
              −
              {vnd(
                t.ck_tt_amount + t.promo_pay_now_amount + t.promo_order_amount,
              )}
            </dd>
          </>
        ) : null}
        {t.freight_amount ? (
          <>
            <dt>Cước vận chuyển:</dt>
            <dd>−{vnd(t.freight_amount)}</dd>
          </>
        ) : null}
        <dt>Công nợ cũ:</dt>
        <dd>{vnd(t.previous_debt)}</dd>
        <dt>
          <b>Tổng tiền thanh toán:</b>
        </dt>
        <dd>
          <b>{vnd(t.total_payment)}</b>
        </dd>
      </dl>
      <p>Cộng thành tiền (Bằng chữ): {t.goods_amount_in_words}</p>
      <div className="si-print__sign">
        <div>
          <b>Bên mua hàng</b>
          <br />
          (Ký, họ tên)
        </div>
        <div>
          <b>Bên bán hàng</b>
          <br />
          (Ký, họ tên)
        </div>
      </div>
    </div>
  );
}
