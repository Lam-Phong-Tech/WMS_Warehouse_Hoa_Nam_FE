/**
 * Bản in toa hàng, bốn mẫu chọn ở SalesPrintDialog: ba mẫu đầu theo sheet "Toa hàng - mới" của
 * file "Mẫu cần làm.xlsx", mẫu bốn theo "Phiếu toa hàng - 2026.xlsx" thêm thuế GTGT. In được
 * nhiều chứng từ một lần, mỗi chứng từ một trang. Chỉ hiện khi in.
 */
import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import type { SalesPrintTemplate } from "./sales-print-templates";
import "./sales-invoice.css";

const COMPANY_NAME = "CÔNG TY CỔ PHẦN THƯƠNG MẠI ĐIỆN MÁY HOA NAM";

const vnd = (value: number) => Math.round(value).toLocaleString("vi-VN");
const qty = (value: number) =>
  value.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
/** Kho đã xuất thì in số thực giao, cho khớp với thành tiền. */
const delivered = (line: SalesInvoice["lines"][number]) =>
  line.issued_qty ?? line.qty;
/** Số thùng chỉ đúng khi giao đủ số đặt. */
const boxes = (line: SalesInvoice["lines"][number]) =>
  line.box_qty && delivered(line) === line.qty ? qty(line.box_qty) : "";

export function SalesInvoicePrint({
  invoices,
  template,
  onDone,
}: {
  invoices: SalesInvoice[];
  template: SalesPrintTemplate;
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
      {invoices.map((invoice) =>
        template === "BASIC" ? (
          <Sheet key={invoice.id} invoice={invoice} />
        ) : (
          <DetailSheet key={invoice.id} invoice={invoice} template={template} />
        ),
      )}
    </div>,
    document.body,
  );
}

/** Tên công ty, tiêu đề, ngày, số phiếu, khách hàng và địa chỉ. */
function SheetHead({
  invoice,
  title,
}: {
  invoice: SalesInvoice;
  title: string;
}) {
  const [year, month, day] = invoice.invoice_date.split("-");
  return (
    <>
      <p className="si-print__company">{COMPANY_NAME}</p>
      <h1>{title}</h1>
      <p className="si-print__date">
        Ngày {Number(day)} tháng {Number(month)} năm {year}
      </p>
      <p className="si-print__no">Số: {invoice.invoice_no}</p>
      <p className="si-print__field">
        <span>Tên khách hàng:</span>
        <b>{invoice.customer.name}</b>
      </p>
      {invoice.customer.address ? (
        <p className="si-print__field">
          <span>Địa chỉ:</span>
          <span>{invoice.customer.address}</span>
        </p>
      ) : null}
    </>
  );
}

function Signatures({ titles }: { titles: string[] }) {
  return (
    <div className="si-print__sign">
      {titles.map((title) => (
        <div key={title}>
          <b>{title}</b>
          <br />
          (Ký, họ tên)
        </div>
      ))}
    </div>
  );
}

function Sheet({ invoice }: { invoice: SalesInvoice }) {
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
      <SheetHead invoice={invoice} title="PHIẾU BÁN HÀNG (TOA HÀNG)" />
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
              <td className="n">{boxes(line)}</td>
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
      <Signatures
        titles={["Bên mua hàng", "Người lập phiếu", "Bên bán hàng"]}
      />
    </article>
  );
}

/** Số tiền giảm trên một chiếc, tách khuyến mại và chiết khấu bán hàng. */
function perUnit(line: SalesInvoice["lines"][number]) {
  const off = line.unit_price - line.net_unit_price;
  const promo = Math.min(line.promo_per_unit, off);
  // Kiểu chiết khấu theo mặt hàng không có ck_bh_per_unit: phần giảm còn lại là chiết khấu.
  return { promo, discount: off - promo };
}

/** Mẫu 1, 2, 3: cột KM và CK bán hàng riêng, phần cộng tiền nằm liền trong bảng. */
function DetailSheet({
  invoice,
  template,
}: {
  invoice: SalesInvoice;
  template: SalesPrintTemplate;
}) {
  const t = invoice.totals;
  const pay = t.ck_tt_amount + t.promo_pay_now_amount;
  const blank = (value: number) => (value ? vnd(value) : "");
  // Mỗi dòng cộng: nhãn, các ô giữa (tỷ lệ, số thùng, tiền mỗi thùng), số tiền.
  const sums: Array<[label: string, middle: string[], amount: number]> = [
    ["Cộng tiền hàng (Đã trừ KM/CKBH):", [], t.goods_amount],
  ];
  if (t.invoice_discount_amount)
    sums.push(["Chiết khấu hóa đơn:", [], t.invoice_discount_amount]);
  if (t.promo_order_amount)
    sums.push(["Khuyến mại trên tổng đơn:", [], t.promo_order_amount]);
  if (t.vat_amount) sums.push(["Thuế GTGT:", [], t.vat_amount]);
  if (template === "TWO_CK" || pay)
    sums.push([
      "Chiết khấu thanh toán:",
      // Có thêm khuyến mại thanh toán ngay thì tỷ lệ không còn khớp số tiền.
      [t.promo_pay_now_amount ? "" : `${qty(invoice.ck_tt_rate)}%`],
      pay,
    ]);
  if (template === "FREIGHT" || t.freight_amount)
    sums.push([
      "Hỗ trợ cước V/C:",
      [qty(invoice.freight_boxes), vnd(invoice.freight_per_box)],
      t.freight_amount,
    ]);
  sums.push(
    ["Công nợ cũ:", [], t.previous_debt],
    ["Tổng tiền thanh toán:", [], t.amount_due],
  );
  return (
    <article className="si-print si-print--detail">
      <SheetHead invoice={invoice} title="TOA HÀNG" />
      <table>
        <thead>
          <tr>
            <th rowSpan={2}>STT</th>
            <th rowSpan={2}>Tên hàng</th>
            <th rowSpan={2}>Đơn vị tính</th>
            <th colSpan={2}>Số lượng</th>
            <th rowSpan={2}>Đơn giá</th>
            <th rowSpan={2}>Số tiền KM</th>
            <th rowSpan={2}>Số tiền CK bán hàng</th>
            <th rowSpan={2}>Đơn giá thanh toán</th>
            <th rowSpan={2}>Thành tiền</th>
          </tr>
          <tr>
            <th>Thùng</th>
            <th>Chiếc</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((line) => {
            const off = perUnit(line);
            return (
              <tr key={line.line_no}>
                <td className="c">{line.line_no}</td>
                <td>
                  {line.sku_name}
                  {line.is_gift ? " (Hàng khuyến mại không thu tiền)" : ""}
                </td>
                <td className="c">{line.unit ?? ""}</td>
                <td className="n">{boxes(line)}</td>
                <td className="n">{qty(delivered(line))}</td>
                <td className="n">{blank(line.unit_price)}</td>
                <td className="n">{blank(off.promo)}</td>
                <td className="n">{blank(off.discount)}</td>
                <td className="n">{blank(line.net_unit_price)}</td>
                <td className="n">{blank(line.amount)}</td>
              </tr>
            );
          })}
          {invoice.other_gifts.map((gift, index) => (
            <tr key={`gift-${gift.reward_id}`}>
              <td className="c">{invoice.lines.length + index + 1}</td>
              <td>{gift.name} (Quà tặng)</td>
              <td className="c">{gift.unit ?? ""}</td>
              <td />
              <td className="n">{qty(gift.qty)}</td>
              <td />
              <td />
              <td />
              <td />
              <td />
            </tr>
          ))}
        </tbody>
        <tbody className="si-print__sums">
          {sums.map(([label, middle, amount], index) => (
            <tr key={label}>
              {index === 0 ? (
                <td colSpan={5} rowSpan={sums.length}>
                  Cộng thành tiền (Bằng chữ): {t.amount_due_in_words}
                </td>
              ) : null}
              <td colSpan={4 - middle.length}>{label}</td>
              {middle.map((value, cell) => (
                <td key={cell} className="n">
                  {value}
                </td>
              ))}
              <td className="n">{vnd(amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Signatures titles={["Bên mua hàng", "Bên bán hàng"]} />
    </article>
  );
}
