import { useState } from "react";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/test-utils";
import type {
  InboundMisaAccounting as InboundMisaAccountingData,
  InboundMisaState,
} from "@/modules/inbound/types";
import { resolveMisaDraft } from "@/modules/inbound/utils/misaAccounting";
import { InboundMisaAccounting } from "./InboundMisaAccounting";

function fixture(
  state: InboundMisaState = "MISSING",
  overrides: Partial<InboundMisaAccountingData> = {},
): InboundMisaAccountingData {
  return {
    state,
    availableActions: [
      "SAVE_DRAFT",
      "SAVE_AND_SCAN",
      "EDIT_HEADER",
      "SAVE_AND_RESUBMIT",
      "MARK_DIFF_RESOLVED",
      "RETRY_SYNC",
    ],
    connection: { id: "conn-1", name: "MISA HN - Hoa Nam" },
    header: {
      supplierId: "sup-1",
      supplierName: "Kubota Việt Nam",
      warehouseCode: "KM",
      warehouseName: "Kho máy - Hoa Nam",
      voucherDate: "2026-12-18",
      accountingDate: "2026-12-18",
      voucherNo: "PN00012",
      description: "Mua hàng theo HĐ 164",
      debitAccount: "1561 (theo SKU)",
      creditAccount: "3311",
      vatAccount: "1331",
      purchaseGroupLabel: "1 · Dùng riêng cho SXKD chịu thuế",
    },
    lines: [
      {
        lineId: "line-1",
        sku: "KP 90A6",
        skuName: "Khoan búa KP 90A6",
        lotNo: "L0000251906",
        warehouseId: "wh-1",
        warehouseName: "Kho máy - Hoa Nam",
        debitAccount: "1561",
        creditAccount: "3311",
        qty: 60,
        unit: "Chiếc",
        priceSource: "FIXED",
        priceOptions: { fixed: 1000, last: 950 },
        unitPrice: 1000,
        amount: 60000,
      },
    ],
    events: [
      {
        id: "ev-1",
        occurredAt: "2026-12-18T03:20:00Z",
        message: "Tạo phiếu – MISA nhận đề nghị",
        actorName: "Hệ thống",
      },
      {
        id: "ev-2",
        occurredAt: "2026-12-18T03:21:00Z",
        message: "MISA nhận đề nghị (callback)",
        actorName: "Hệ thống",
      },
    ],
    sentAt: "2026-12-18T03:20:00Z",
    voucherCreatedAt: "2026-12-18T07:20:00Z",
    ...overrides,
  };
}

function renderAccounting(
  data: InboundMisaAccountingData,
  options: { editable?: boolean; busy?: boolean } = {},
) {
  const initialDraft = resolveMisaDraft(data, null);
  const onDraftChange = vi.fn();
  const onRequestEdit = vi.fn();
  function Host() {
    const [draft, setDraft] = useState(initialDraft);
    return (
      <InboundMisaAccounting
        accounting={data}
        draft={draft}
        editable={options.editable ?? false}
        busy={options.busy}
        onDraftChange={(next) => {
          onDraftChange(next);
          setDraft(next);
        }}
        onRequestEdit={onRequestEdit}
      />
    );
  }
  const result = renderWithProviders(<Host />);
  return {
    ...result,
    draft: initialDraft,
    onDraftChange,
    onRequestEdit,
  };
}

const BADGES: Record<InboundMisaState, string> = {
  MISSING: "Nháp – chưa gửi MISA",
  READY: "Nháp – chưa gửi MISA",
  SENT: "Đã gửi – chờ sinh chứng từ",
  CREATED: "Đã sinh chứng từ",
  DIFF: "Lệch số lượng với chứng từ MISA",
  ERROR: "Cập nhật lỗi – cần gửi lại",
  IMPORT: "Không gửi – nhập khẩu",
  REMOVED: "Không còn đề nghị trên MISA",
};

const BANNER_TEXT: Record<InboundMisaState, string> = {
  MISSING: "Phiếu nháp – chưa gửi MISA",
  READY: "Phiếu nháp – đã đủ dữ liệu, chưa gửi MISA",
  SENT: "Đã tự gửi đề nghị lúc",
  CREATED: "MISA đã sinh chứng từ lúc",
  DIFF: "Lệch số lượng",
  ERROR: "Cập nhật số thực nhận sang MISA lỗi — cần gửi lại",
  IMPORT: "Phiếu nhập khẩu — không gửi sang MISA",
  REMOVED: "Đề nghị trên MISA đã xóa",
};

describe("InboundMisaAccounting", () => {
  it.each(Object.entries(BADGES))(
    "hiển thị đúng badge và banner cho trạng thái %s",
    (state, badge) => {
      const data = fixture(state as InboundMisaState, {
        retry:
          state === "ERROR"
            ? {
                attempts: 3,
                maxAttempts: 3,
                lastAttemptAt: "2026-12-18T08:12:00Z",
                misaMessage:
                  "InvalidPostedDate: Ngày hạch toán thuộc kỳ đã khóa sổ.",
              }
            : undefined,
      });
      renderAccounting(data);
      expect(
        screen.getByRole("heading", { name: /Kế toán \(MISA\)/ }),
      ).toBeInTheDocument();
      expect(screen.getAllByText(badge).length).toBeGreaterThan(0);
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(BANNER_TEXT[state as InboundMisaState]);
      if (state === "ERROR") {
        expect(alert).toHaveTextContent(
          "InvalidPostedDate: Ngày hạch toán thuộc kỳ đã khóa sổ.",
        );
        expect(alert).toHaveTextContent("3/3");
      }
    },
  );

  it("SENT chưa sửa có nút Sửa; CREATED/DIFF/IMPORT/REMOVED không mở ô nhập kể cả editable", () => {
    const sent = fixture("SENT");
    const { onRequestEdit, unmount } = renderAccounting(sent, {
      editable: false,
    });
    const editButton = screen.getByRole("button", { name: "Sửa" });
    fireEvent.click(editButton);
    expect(onRequestEdit).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    unmount();

    const sentEditing = renderAccounting(sent, { editable: true });
    expect(screen.queryByRole("button", { name: "Sửa" })).toBeNull();
    expect(screen.getByLabelText("Diễn giải")).toBeInTheDocument();
    sentEditing.unmount();

    for (const state of ["CREATED", "DIFF", "IMPORT", "REMOVED"] as const) {
      const view = renderAccounting(fixture(state), { editable: true });
      expect(screen.queryAllByRole("textbox"), state).toHaveLength(0);
      expect(screen.queryByRole("button", { name: "Sửa" }), state).toBeNull();
      screen.getByRole("heading", { name: /Kế toán \(MISA\)/ });
      view.unmount();
    }
  });

  it("header Chứng từ MISA khóa là text, MISSING editable sửa được và gọi onDraftChange", () => {
    const missing = fixture("MISSING");
    const { onDraftChange, unmount } = renderAccounting(missing, {
      editable: true,
    });
    const description = screen.getByLabelText("Diễn giải");
    fireEvent.change(description, { target: { value: "Nội dung mới" } });
    expect(onDraftChange).toHaveBeenCalledTimes(1);
    const nextDraft = onDraftChange.mock.calls[0][0];
    expect(nextDraft.header.description).toBe("Nội dung mới");
    expect(nextDraft.header.supplierName).toBe("Kubota Việt Nam");
    expect(nextDraft.lines).toEqual({
      "line-1": { priceSource: "FIXED", unitPrice: 1000 },
    });
    unmount();

    renderAccounting(fixture("MISSING"), { editable: false });
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(screen.getByText("Kubota Việt Nam")).toBeInTheDocument();
    expect(
      screen.getByText("Mua hàng trong nước nhập kho chưa thanh toán"),
    ).toBeInTheDocument();
    expect(screen.getByText("MISA HN - Hoa Nam")).toBeInTheDocument();
    expect(screen.getAllByText("18/12/2026").length).toBeGreaterThan(0);
    expect(screen.getByText("PN00012")).toBeInTheDocument();
    expect(screen.getByText("1561 (theo SKU)")).toBeInTheDocument();
    expect(screen.getAllByText("3311").length).toBeGreaterThan(0);
    expect(screen.getAllByText("1331").length).toBeGreaterThan(0);
  });

  it("Nhật ký đồng bộ MISA thu gọn mặc định, mở/đóng được; ERROR mở sẵn", () => {
    const sent = renderAccounting(fixture("SENT"));
    const toggle = screen.getByRole("button", {
      name: /Nhật ký đồng bộ MISA/,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("2");
    expect(
      screen.getByText(/MISA nhận đề nghị \(callback\)/),
    ).toBeInTheDocument();
    expect(
      within(toggle.closest("section")!).queryAllByRole("row"),
    ).toHaveLength(0);
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const logSection = toggle.closest("section");
    expect(logSection).not.toBeNull();
    expect(within(logSection!).getAllByRole("row")).toHaveLength(2);
    expect(
      screen.getByText("Tạo phiếu – MISA nhận đề nghị"),
    ).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    sent.unmount();

    renderAccounting(fixture("ERROR"));
    const errorToggle = screen.getByRole("button", {
      name: /Nhật ký đồng bộ MISA/,
    });
    expect(errorToggle).toHaveAttribute("aria-expanded", "true");
    expect(
      within(errorToggle.closest("section")!).getAllByRole("row"),
    ).toHaveLength(2);
  });
});

describe("InboundMisaAccounting · bảng Dòng hàng gửi sang MISA", () => {
  const missingPriceLine = {
    lineId: "line-2",
    sku: "CTAC6351",
    skuName: "Công tắc AC6351",
    warehouseId: "wh-2",
    warehouseName: "Kho không hóa đơn",
    qty: 20,
    unit: "Chiếc",
    priceOptions: {},
  };

  it("bảng dòng hàng hiển thị đủ cột, SKU + lô + SL + ĐVT + thành tiền", () => {
    const base = fixture("MISSING");
    renderAccounting(
      fixture("MISSING", { lines: [base.lines[0], missingPriceLine] }),
      { editable: false },
    );
    expect(
      screen.getByRole("heading", { name: /Dòng hàng gửi sang MISA/ }),
    ).toBeInTheDocument();
    for (const column of [
      "#",
      "Mã hàng (MISA)",
      "Số lô",
      "Kho",
      "TK Nợ",
      "TK Có",
      "SL",
      "Nguồn đơn giá",
      "Đơn giá",
      "Thành tiền",
    ]) {
      expect(
        screen.getByRole("columnheader", { name: column }),
        column,
      ).toBeInTheDocument();
    }
    const row = screen.getByRole("row", { name: /KP 90A6/ });
    expect(within(row).getByText("KP 90A6")).toBeInTheDocument();
    expect(within(row).getByText("Khoan búa KP 90A6")).toBeInTheDocument();
    expect(within(row).getByText("L0000251906")).toBeInTheDocument();
    expect(within(row).getByText("Kho máy - Hoa Nam")).toBeInTheDocument();
    expect(within(row).getByText("1561")).toBeInTheDocument();
    expect(within(row).getByText("3311")).toBeInTheDocument();
    expect(within(row).getByText("60 Chiếc")).toBeInTheDocument();
    expect(within(row).getByText("Giá mua cố định")).toBeInTheDocument();
    expect(within(row).getByText("1.000")).toBeInTheDocument();
    expect(within(row).getByText("60.000")).toBeInTheDocument();
    expect(screen.getByText("Tổng tiền hàng")).toBeInTheDocument();
    expect(screen.getByText("60.000 đ")).toBeInTheDocument();
    expect(
      screen.getByText(/Đơn giá lấy từ dòng hàng lúc lập phiếu/),
    ).toBeInTheDocument();
    const missingRow = screen.getByRole("row", { name: /CTAC6351/ });
    expect(
      within(missingRow).getByText("SKU chưa có giá mua"),
    ).toBeInTheDocument();
  });

  it("đổi nguồn đơn giá/đơn giá gọi onDraftChange", async () => {
    const base = fixture("MISSING");
    const { onDraftChange } = renderAccounting(
      fixture("MISSING", { lines: [base.lines[0], missingPriceLine] }),
      { editable: true },
    );

    const source2 = screen.getByRole("combobox", {
      name: "Nguồn đơn giá 2",
    });
    fireEvent.mouseDown(source2);
    const fixed2 = await screen.findByRole("option", {
      name: /Giá mua cố định/,
    });
    expect(fixed2).toHaveAttribute("aria-disabled", "true");
    const last2 = screen.getByRole("option", { name: /Giá mua gần nhất/ });
    expect(last2).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByRole("option", { name: "Nhập giá khác" }));

    const priceInput = await screen.findByRole("textbox", {
      name: "Đơn giá 2",
    });
    fireEvent.change(priceInput, { target: { value: "1234" } });
    let draft = onDraftChange.mock.calls.at(-1)?.[0];
    expect(draft.lines["line-2"]).toMatchObject({
      priceSource: "MANUAL",
      unitPrice: 1234,
    });
    expect(draft.lines["line-1"]).toMatchObject({
      priceSource: "FIXED",
      unitPrice: 1000,
    });

    fireEvent.mouseDown(
      screen.getByRole("combobox", { name: "Nguồn đơn giá 1" }),
    );
    fireEvent.click(
      await screen.findByRole("option", { name: /Giá mua gần nhất/ }),
    );
    draft = onDraftChange.mock.calls.at(-1)?.[0];
    expect(draft.lines["line-1"]).toMatchObject({
      priceSource: "LAST",
      unitPrice: 950,
    });
  });

  it("thiếu giá hiện (chưa đủ đơn giá)", () => {
    const base = fixture("MISSING");
    renderAccounting(
      fixture("MISSING", { lines: [base.lines[0], missingPriceLine] }),
      { editable: false },
    );
    expect(screen.getByText("(chưa đủ đơn giá)")).toBeInTheDocument();
    expect(screen.getByText("60.000 đ")).toBeInTheDocument();
  });

  it("khóa thì không có ô nhập nguồn đơn giá", () => {
    renderAccounting(fixture("CREATED"), { editable: false });
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(screen.getByText("Giá mua cố định")).toBeInTheDocument();
    expect(screen.getByText("1.000")).toBeInTheDocument();
  });

  it("IMPORT vẫn render bảng nhưng không cột TK/giá", () => {
    renderAccounting(fixture("IMPORT"), { editable: false });
    expect(
      screen.getByRole("columnheader", { name: "Mã hàng (MISA)" }),
    ).toBeInTheDocument();
    for (const column of [
      "TK Nợ",
      "TK Có",
      "Nguồn đơn giá",
      "Đơn giá",
      "Thành tiền",
    ]) {
      expect(
        screen.queryByRole("columnheader", { name: column }),
        column,
      ).toBeNull();
    }
    expect(screen.queryByText("Tổng tiền hàng")).toBeNull();
    const row = screen.getByRole("row", { name: /KP 90A6/ });
    expect(within(row).getByText("60 Chiếc")).toBeInTheDocument();
    expect(within(row).getByText("L0000251906")).toBeInTheDocument();
  });
});
