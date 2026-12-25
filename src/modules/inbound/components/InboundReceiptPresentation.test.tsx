import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "@/test/test-utils";
import type { InboundOperationEvent, InboundScanEntry } from "../types";
import { InboundReceiptHistory } from "./InboundReceiptHistory";
import { InboundReceiptNote } from "./InboundReceiptPresentation";

describe("approved inbound receipt presentation", () => {
  it("keeps a long note collapsed and supports expanding and collapsing without losing text", () => {
    const note = "Kiểm tra số lượng và tình trạng hàng hóa. ".repeat(20);
    renderWithProviders(<InboundReceiptNote note={note} />);
    const button = screen.getByRole("button", { name: "Xem thêm" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: "Thu gọn" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByText(note.trim())).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn" }));
    expect(screen.getByRole("button", { name: "Xem thêm" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("does not offer disclosure for an empty note", () => {
    renderWithProviders(<InboundReceiptNote />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows persisted actors and timestamps and does not use receipt updatedAt as an action time", () => {
    renderWithProviders(
      <InboundReceiptHistory
        events={[
          {
            id: "event-1",
            action: "CANCEL",
            actorName: "Người hủy phiếu",
            occurredAt: "2026-11-15T09:27:00Z",
            note: "Nhập nhầm nhà cung cấp",
          },
        ]}
      />,
    );
    expect(screen.getByText("Hủy phiếu nhập")).toBeInTheDocument();
    expect(screen.getByText("Người hủy phiếu")).toBeInTheDocument();
    expect(screen.getByText("15/11/2026 16:27")).toBeInTheDocument();
    expect(screen.getByText("Nhập nhầm nhà cung cấp")).toBeInTheDocument();
  });

  it("gộp lượt quét liền nhau, mở ra bảng từng lượt có phân trang và chọn số dòng", async () => {
    const at = (second: number) =>
      new Date(Date.UTC(2026, 11, 25, 4, 53, second)).toISOString();
    const event = (id: string, action: string, second: number, note = "") =>
      ({
        id,
        action,
        actorName: "nguyễn duy",
        occurredAt: at(second),
        note,
      }) satisfies InboundOperationEvent;
    const skuOf = (index: number) => (index < 15 ? "AC405" : "AC368");
    const scans = Array.from({ length: 25 }, (_, index) =>
      event(`scan-e${index}`, "SCAN", index * 5, `${skuOf(index)} · SL 1`),
    );
    const entries = scans.map(
      (_, index) =>
        ({
          id: `e${index}`,
          lineId: "l",
          sku: skuOf(index),
          skuName: "",
          quantity: 1,
          itemCode: `MA-${index + 1}`,
          scanSource: "SCAN",
          status: "ACTIVE",
        }) satisfies InboundScanEntry,
    );
    renderWithProviders(
      <InboundReceiptHistory
        entries={entries}
        events={[
          event("c", "CREATE", 0),
          scans[0],
          // BE ghi mốc bắt đầu ngay sau lượt quét đầu tiên.
          event("s", "SCAN_START", 1),
          ...scans.slice(1),
          event("remove-e3", "REMOVE", 130, "AC405 · SL 1"),
          event("p", "POST", 200),
        ]}
      />,
    );
    const titles = [...document.querySelectorAll(".hn-inbound-history__title")];
    expect(titles.map((title) => title.textContent)).toEqual([
      "Tạo phiếu nhập25/12/2026 11:53",
      "Bắt đầu quét hàng hóa25/12/2026 11:53",
      "Quét mã hàng hóa25 lượt25/12/2026 11:53 → 11:55",
      "Gỡ mã đã quét25/12/2026 11:55",
      "Ghi nhận nhập kho25/12/2026 11:56",
    ]);
    expect(screen.getByText("AC368").parentElement).toHaveTextContent(
      "AC368 × 10",
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xem từng lượt quét" }));
    const table = screen.getByRole("table", { name: "Xem từng lượt quét" });
    const rows = () =>
      within(table.isConnected ? table : screen.getByRole("table"))
        .getAllByRole("row")
        .slice(1);
    expect(rows()).toHaveLength(10);
    expect(rows()[1]).toHaveTextContent("211:53:05AC405MA-21");
    fireEvent.click(screen.getByRole("button", { name: "Trang cuối" }));
    expect(rows()).toHaveLength(5);
    expect(rows()[4]).toHaveTextContent("MA-25");

    fireEvent.mouseDown(
      screen.getByRole("combobox", { name: "Số dòng mỗi trang" }),
    );
    fireEvent.click(await screen.findByRole("option", { name: /^50/ }));
    expect(rows()).toHaveLength(25);

    fireEvent.click(screen.getByRole("button", { name: "Thu gọn" }));
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
