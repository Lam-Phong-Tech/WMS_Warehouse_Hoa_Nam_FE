import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import { formatDateTime } from "@/shared/utils/format-date";
import { SalesProgress } from "./SalesProgress";

const event = (message: string, occurred_at: string) => ({
  message,
  actor_name: null,
  occurred_at,
});
const invoice = {
  status: "CONFIRMED",
  with_outward: true,
  created_by_name: "Kế toán A",
  created_at: "2027-01-15T01:30:00Z",
  cancel_reason: null,
  misa: {
    status: "SENT",
    error: null,
    refno: null,
    sent_at: "2027-01-15T01:40:59Z",
    created_at: null,
    pending_sync: false,
  },
  issue: {
    id: "out-1",
    doc_no: "XK00001",
    status: "WAITING",
    ordered_qty: 3,
    scanned_qty: 0,
    shortage_reason: null,
    posted_at: null,
  },
  // Mới nhất trước, như BE trả về.
  events: [
    event("Tạo phiếu xuất XK00001, kho có thể quét", "2027-01-15T01:41:01Z"),
    event("MISA nhận đề nghị chứng từ bán hàng", "2027-01-15T01:41:00Z"),
  ],
} as unknown as SalesInvoice;

const step = (title: string) =>
  screen.getByText(title, { selector: "strong" }).closest("li") as HTMLElement;
const times = (title: string) =>
  [...step(title).querySelectorAll("time")].map((node) => node.textContent);

describe("SalesProgress", () => {
  it("bước có nhật ký cùng lúc thì giờ chỉ hiện một lần, trong nhật ký", () => {
    render(<SalesProgress invoice={invoice} />);
    expect(times("MISA nhận đề nghị")).toEqual([
      formatDateTime("2027-01-15T01:41:00Z"),
    ]);
    // Bước không có nhật ký vẫn giữ giờ của nó.
    expect(times("Lập chứng từ")).toEqual([
      formatDateTime("2027-01-15T01:30:00Z"),
    ]);
    expect(
      within(step("Kho quét hàng")).getByText(/^Tạo phiếu xuất XK00001/),
    ).toBeInTheDocument();
    expect(step("Kho quét hàng")).toHaveAttribute("aria-current", "step");
  });

  it("sửa chứng từ về sau không làm mất giờ lập chứng từ", () => {
    render(
      <SalesProgress
        invoice={{
          ...invoice,
          events: [
            event("Sửa chứng từ", "2027-01-15T03:00:00Z"),
            ...invoice.events,
          ],
        }}
      />,
    );
    expect(times("Lập chứng từ")).toEqual([
      formatDateTime("2027-01-15T01:30:00Z"),
      formatDateTime("2027-01-15T03:00:00Z"),
    ]);
  });

  it("MISA lỗi: việc cũ nằm trên, tô màu lỗi và chỉ cách xử lý", () => {
    render(
      <SalesProgress
        invoice={{
          ...invoice,
          misa: { ...invoice.misa, status: "ERROR", error: "Sai mã khách" },
          events: [
            event(
              "Cập nhật MISA lỗi, cần gửi lại: Sai mã khách",
              "2027-01-15T02:10:00Z",
            ),
            event(
              "Cập nhật MISA lần 1 chưa được, sẽ tự thử lại: Hết giờ chờ",
              "2027-01-15T02:00:00Z",
            ),
            ...invoice.events,
          ],
        }}
      />,
    );
    const logs = within(
      within(step("MISA nhận đề nghị")).getByRole("list"),
    ).getAllByRole("listitem");
    expect(logs.map((log) => log.className)).toEqual([
      "",
      "is-warn",
      "is-error",
    ]);
    expect(screen.getByText(/bấm “Gửi lại MISA”/)).toBeInTheDocument();
    expect(document.querySelector("[aria-current]")).toBeNull();
  });

  it("mọi dòng nhật ký vẫn hiện khi bước của nó không còn", () => {
    render(
      <SalesProgress
        invoice={{ ...invoice, with_outward: false, issue: null }}
      />,
    );
    expect(
      within(step("Lập chứng từ")).getByText(/^Tạo phiếu xuất/),
    ).toBeInTheDocument();
  });

  it("hoàn tất: đủ dấu xong, không còn việc", () => {
    render(
      <SalesProgress
        invoice={{
          ...invoice,
          misa: {
            ...invoice.misa,
            status: "CREATED",
            refno: "BH00001",
            created_at: "2027-01-15T05:00:00Z",
          },
          issue: {
            ...invoice.issue!,
            status: "POSTED",
            scanned_qty: 3,
            // Kho lưu giờ Việt Nam, không kèm múi giờ: 11:00 = 04:00Z.
            posted_at: "2027-01-15 11:00:00",
          },
          events: [
            event("MISA đã sinh chứng từ", "2027-01-15T05:00:00Z"),
            event("Kho xác nhận xuất phiếu XK00001", "2027-01-15T04:00:02Z"),
            ...invoice.events,
          ],
        }}
      />,
    );
    expect(screen.getAllByRole("img", { name: "Đã xong" })).toHaveLength(5);
    expect(times("MISA sinh chứng từ")).toHaveLength(1);
    expect(times("Xác nhận xuất kho")).toHaveLength(1);
    expect(
      screen.getByText("Đã xong, không còn việc cần làm."),
    ).toBeInTheDocument();
  });
});
