import { useState } from "react";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/test-utils";
import type {
  InboundMisaAccounting as InboundMisaAccountingData,
  InboundMisaState,
} from "@/modules/inbound/types";
import { resolveMisaDraft } from "@/modules/inbound/utils/misaAccounting";
import type { InboundDetail } from "@/modules/inbound/types";
import { InboundReceiptForm } from "./InboundReceiptForm";

vi.mock("@/modules/inbound/hooks/use-inbound-supplier-search", () => ({
  useInboundSupplierSearch: () => ({
    options: [
      {
        value: "sup-2",
        code: "NCC-002",
        name: "Husqvarna Việt Nam",
        taxCode: "",
        address: "",
        phone: "",
        isCustomer: false,
      },
    ],
    loading: false,
    error: null,
    retry: vi.fn(),
    onSearch: vi.fn(),
  }),
}));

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
      supplierCode: "KUBOTA",
      supplierName: "KUBOTA · Kubota Việt Nam",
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
        priceOptions: { fixed: 1000, last: 950, sale: 1500 },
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

/** Phiếu WMS ứng với các dòng MISA của fixture. */
function receipt(
  data: InboundMisaAccountingData,
  purchaseType?: string,
): InboundDetail {
  return {
    document: {
      id: "IN-1",
      code: "PN00012",
      source: "HD-164",
      date: "2026-12-18",
      warehouseId: "wh-1",
      createdBy: "Người lập",
      status: "POSTED",
      purchaseType,
      supplierAddress: "Số 1 Trần Phú, Hà Nội",
      delivererName: "Nguyễn Văn A",
      originalDocCount: 2,
      note: "Hàng về trễ",
      lineNotes: [{ position: 1, text: "Giao đợt 1" }],
    },
    supplier: null,
    statusHistory: [],
    lines: data.lines.map((line) => ({
      id: line.lineId,
      sku: line.sku,
      skuName: line.skuName,
      productUnit: line.unit,
      qtyDocument: line.qty,
      expected: line.qty,
      scanned: line.qty,
    })),
  } as unknown as InboundDetail;
}

function renderAccounting(
  data: InboundMisaAccountingData,
  options: { editable?: boolean; busy?: boolean; purchaseType?: string } = {},
) {
  const initialDraft = resolveMisaDraft(data, null);
  const onDraftChange = vi.fn();
  const onRequestEdit = vi.fn();
  function Host() {
    const [draft, setDraft] = useState(initialDraft);
    return (
      <InboundReceiptForm
        detail={receipt(data, options.purchaseType)}
        warehouse={{ code: "KHO-MB", name: "Kho miền Bắc" }}
        postedAt="18/12/2026 10:42"
        misa={{
          accounting: data,
          draft,
          editable: options.editable ?? false,
          busy: options.busy,
          onDraftChange: (next) => {
            onDraftChange(next);
            setDraft(next);
          },
          onRequestEdit,
        }}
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

describe("InboundReceiptForm · phiếu có MISA", () => {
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

  it("Trạng thái còn sửa được có nút Sửa; CREATED/DIFF/IMPORT/REMOVED không mở ô nhập kể cả editable", () => {
    const sent = fixture("SENT");
    const { onRequestEdit, unmount } = renderAccounting(sent, {
      editable: false,
    });
    const editButton = screen.getByRole("button", { name: "Sửa" });
    fireEvent.click(editButton);
    expect(onRequestEdit).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    unmount();
    for (const state of ["MISSING", "READY", "ERROR"] as const) {
      const view = renderAccounting(fixture(state));
      expect(screen.getByRole("button", { name: "Sửa" }), state).toBeVisible();
      expect(screen.queryAllByRole("textbox"), state).toHaveLength(0);
      view.unmount();
    }
    // Không có quyền ghi (BE không trả thao tác nào) thì không có nút Sửa.
    const readOnly = renderAccounting(
      fixture("SENT", { availableActions: [] }),
    );
    expect(screen.queryByRole("button", { name: "Sửa" })).toBeNull();
    readOnly.unmount();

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

  it("bấm Sửa thì ô gửi MISA mở ra, sửa gọi onDraftChange", () => {
    const { onDraftChange } = renderAccounting(fixture("MISSING"), {
      editable: true,
    });
    fireEvent.change(screen.getByLabelText("Diễn giải"), {
      target: { value: "Nội dung mới" },
    });
    expect(onDraftChange).toHaveBeenCalledTimes(1);
    const nextDraft = onDraftChange.mock.calls[0][0];
    expect(nextDraft.header.description).toBe("Nội dung mới");
    expect(nextDraft.header.supplierName).toBe("KUBOTA · Kubota Việt Nam");
    expect(nextDraft.lines).toEqual({
      "line-1": { priceSource: "FIXED", unitPrice: 1000 },
    });
  });

  it("chỉ xem: đủ các ô của form tạo phiếu, đúng thứ tự, không có ô nhập", () => {
    const { container } = renderAccounting(fixture("CREATED"));
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
    const fields = [
      ...container.querySelectorAll(".hn-inbound-form__field"),
    ].map((field) => [
      field.querySelector("dt")?.firstChild?.textContent,
      field.querySelector("dd")?.textContent,
    ]);
    expect(fields).toEqual([
      ["Ngày chứng từ", "18/12/2026"],
      ["Ngày hạch toán", "18/12/2026"],
      ["Số chứng từ", "PN00012"],
      ["Kho nhận", "KHO-MB · Kho miền Bắc"],
      ["Nhà cung cấp (Mã đối tượng)", "KUBOTA"],
      ["Tên đối tượng", "Kubota Việt Nam"],
      ["Địa chỉ", "Số 1 Trần Phú, Hà Nội"],
      ["Người giao hàng", "Nguyễn Văn A"],
      ["Diễn giải", "Mua hàng theo HĐ 164"],
      ["Mã chứng từ bên ngoài", "HD-164"],
      ["Ghi chú nội bộ", "Hàng về trễ"],
    ]);
    expect(
      screen.getByText("Kho MISA: Kho máy - Hoa Nam (MISA HN - Hoa Nam)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Giao đợt 1")).toBeInTheDocument();
  });

  it("phiếu nhập kho khác: nhà cung cấp vẫn hiện, sửa thì lấy từ danh sách WMS", () => {
    const view = renderAccounting(fixture("SENT"), { purchaseType: "OTHER" });
    expect(screen.getByText("Kubota Việt Nam")).toBeInTheDocument();
    view.unmount();
    const { onDraftChange } = renderAccounting(fixture("SENT"), {
      purchaseType: "OTHER",
      editable: true,
    });
    const field = screen.getByRole("combobox", {
      name: "Nhà cung cấp (Mã đối tượng)",
    });
    expect(field).not.toBeRequired();
    fireEvent.mouseDown(field);
    fireEvent.click(screen.getByRole("option", { name: /NCC-002.*Husqvarna/ }));
    expect(onDraftChange.mock.lastCall?.[0].header).toMatchObject({
      supplierId: "sup-2",
      supplierCode: "NCC-002",
      supplierName: "Husqvarna Việt Nam",
    });
  });

  it("Nhật ký đồng bộ MISA mở sẵn, thu gọn/mở lại được", () => {
    renderAccounting(fixture("SENT"));
    const toggle = screen.getByRole("button", {
      name: /Nhật ký đồng bộ MISA/,
    });
    const log = toggle.closest("section")!;
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveTextContent("2");
    expect(within(log).getAllByRole("row")).toHaveLength(2);
    expect(
      within(log).getByText("Tạo phiếu – MISA nhận đề nghị"),
    ).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(within(log).queryAllByRole("row")).toHaveLength(0);
    expect(
      within(log).getByText(/MISA nhận đề nghị \(callback\)/),
    ).toBeInTheDocument();
  });
});

describe("InboundReceiptForm · bảng Hàng tiền", () => {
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

  it("chỉ xem: cùng cột với form tạo phiếu, dòng thiếu giá được tô và đếm", () => {
    const base = fixture("MISSING");
    renderAccounting(
      fixture("MISSING", { lines: [base.lines[0], missingPriceLine] }),
    );
    const table = screen.getByRole("region", { name: "Hàng tiền" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual([
      "#",
      "Mã hàng",
      "Tên hàng",
      "Kho",
      "TK Nợ",
      "TK Có",
      "ĐVT",
      "Số lượng",
      "Nguồn đơn giá",
      "Đơn giá",
      "Thành tiền",
    ]);
    const cells = within(within(table).getByRole("row", { name: /KP 90A6/ }))
      .getAllByRole("cell")
      .map((cell) => cell.textContent);
    expect(cells).toEqual([
      "1",
      "KP 90A6",
      "Khoan búa KP 90A6",
      "KHO-MB",
      "1561",
      "3311",
      "Chiếc",
      "60Đã quét 60",
      "Giá mua cố định",
      "1.000",
      "60.000",
    ]);
    expect(within(table).getByText("1 dòng chưa có giá")).toBeInTheDocument();
    expect(within(table).getByRole("row", { name: /CTAC6351/ })).toHaveClass(
      "is-error",
    );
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

    fireEvent.mouseDown(
      screen.getByRole("combobox", { name: "Nguồn đơn giá 1" }),
    );
    fireEvent.click(await screen.findByRole("option", { name: /Đơn giá bán/ }));
    draft = onDraftChange.mock.calls.at(-1)?.[0];
    expect(draft.lines["line-1"]).toMatchObject({
      priceSource: "SALE",
      unitPrice: 1500,
    });
  });

  it("đang sửa mà thiếu giá thì hiện (chưa đủ đơn giá)", () => {
    const base = fixture("MISSING");
    renderAccounting(
      fixture("MISSING", { lines: [base.lines[0], missingPriceLine] }),
      { editable: true },
    );
    expect(screen.getByText("(chưa đủ đơn giá)")).toBeInTheDocument();
    expect(screen.getByText("60.000 đ")).toBeInTheDocument();
    expect(screen.getByText("SKU chưa có giá mua")).toBeInTheDocument();
  });
});
