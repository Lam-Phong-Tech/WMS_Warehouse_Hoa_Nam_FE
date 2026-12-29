/** SAL-01 · Bán hàng: danh sách, form lập/sửa/xem, gửi MISA (BE docs/Sales_Invoice_Backend_Flow.md). */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLanguageStore } from "@/shared/i18n/language.store";
import type {
  CustomerDebt,
  SalesInvoice,
  SalesInvoiceCalculation,
  SalesInvoiceLine,
} from "@/modules/sales/services/sales-invoice.service";
import { invoiceFromWarehouseView } from "@/modules/sales/components/sales-draft";
import { SalesInvoiceForm } from "@/modules/sales/components/SalesInvoiceForm";
import { SalesInvoiceListPage } from "./SalesInvoiceListPage";

const mocks = vi.hoisted(() => ({
  listSalesInvoices: vi.fn(),
  getSalesInvoice: vi.fn(),
  calculateSalesInvoice: vi.fn(),
  saveSalesInvoice: vi.fn(),
  cancelSalesInvoice: vi.fn(),
  resendSalesInvoice: vi.fn(),
  searchInvoiceCustomers: vi.fn(),
  getNextSalesNumbers: vi.fn(),
  getSalesMisaAccounts: vi.fn(),
  getCustomerDebt: vi.fn(),
  canManage: true,
}));

vi.mock("@/modules/sales/services/sales-invoice.service", async (orig) => {
  const { canManage: _, ...services } = mocks;
  return {
    ...(await orig<
      typeof import("@/modules/sales/services/sales-invoice.service")
    >()),
    ...services,
  };
});
vi.mock("@/modules/auth/utils/permission", async (orig) => ({
  ...(await orig<typeof import("@/modules/auth/utils/permission")>()),
  useCan: () => mocks.canManage,
}));
vi.mock("@/shared/data/reference-queries", async (orig) => ({
  ...(await orig<typeof import("@/shared/data/reference-queries")>()),
  useActiveWarehouses: () => ({ data: WAREHOUSES }),
}));
vi.mock("@/shared/components/DocumentAttachmentsPanel", () => ({
  DocumentAttachmentsPanel: () => <div>Đính kèm</div>,
}));

const WAREHOUSES = vi.hoisted(() => [
  { id: "wh-hn", code: "KHO-TONG-HN", name: "Kho HN" },
  { id: "wh-hcm", code: "KHO-HCM", name: "Kho HCM" },
]);

const line = {
  line_no: 1,
  sku_id: "sku-1",
  sku_code: "DCD800P2",
  sku_name: "Máy khoan DCD800P2",
  unit: "Chiếc",
  warehouse_id: "wh-hn",
  warehouse_code: "KHO-TONG-HN",
  box_qty: null,
  qty: 3,
  unit_price: 1000000,
  promo_per_unit: 0,
  ck_bh_rate: 0,
  ck_bh_per_unit: 0,
  net_unit_price: 1000000,
  gross_amount: 3000000,
  amount: 3000000,
  discount_rate: null,
  discount_amount: 0,
  invoice_discount_amount: 0,
  vat_rate: 10,
  vat_amount: 300000,
  is_gift: false,
  promotion_id: null,
  reward_id: null,
} as SalesInvoiceLine;
const totals = {
  gross_amount: 3000000,
  goods_amount: 3000000,
  promo_line_amount: 0,
  ck_bh_amount: 0,
  line_discount_amount: 0,
  invoice_discount_amount: 0,
  vat_amount: 300000,
  ck_tt_amount: 0,
  freight_amount: 0,
  promo_order_amount: 0,
  promo_pay_now_amount: 0,
  total_payment: 3300000,
  previous_debt: 500000,
  amount_due: 3800000,
  goods_amount_in_words: "",
  total_payment_in_words: "",
  amount_due_in_words: "",
};
const calculation: SalesInvoiceCalculation = {
  lines: [line],
  totals,
  promotions: { applied: [], alternatives: [], not_met: [] },
  other_gifts: [],
  pending_gift_choices: [],
  skipped_gifts: [],
  warnings: [],
};
const draft: SalesInvoice = {
  id: "inv-1",
  invoice_no: "BH00001",
  issue_no: "XK00001",
  status: "DRAFT",
  invoice_date: "2027-01-15",
  posting_date: "2027-01-15",
  posting_time: "08:30:00",
  warehouse: { id: "wh-hn", code: "KHO-TONG-HN", name: "Kho HN" },
  customer: {
    source: "MISA",
    ref: "kh-1",
    code: "KH00001",
    name: "Cửa hàng Minh Phát",
  },
  with_outward: true,
  with_invoice: false,
  pay_now: false,
  pay_method: null,
  discount_kind: "SLIP",
  discount_value: 0,
  ck_bh_rate: 0,
  ck_tt_rate: 0,
  freight_boxes: 0,
  freight_per_box: 0,
  previous_debt: 500000,
  note: null,
  other_ref_no: null,
  form: { journal_memo: "Bán hàng" },
  line_notes: [],
  gift_skips: [],
  lines: [line],
  promotions: [],
  other_gifts: [],
  totals,
  misa: {
    status: "DRAFT",
    error: null,
    refno: null,
    sent_at: null,
    created_at: null,
    pending_sync: false,
  },
  issue: null,
  actions: ["edit", "delete"],
  events: [],
  created_by_name: "Kế toán A",
  cancel_reason: null,
  created_at: "2027-01-15T01:30:00Z",
  version: 2,
};
const issue = {
  id: "out-1",
  doc_no: "XK00001",
  status: "WAITING" as const,
  ordered_qty: 3,
  scanned_qty: 0,
  shortage_reason: null,
  posted_at: null,
};
const sent: SalesInvoice = {
  ...draft,
  status: "CONFIRMED",
  misa: { ...draft.misa, status: "SENT", sent_at: "2027-01-15T01:31:00Z" },
  issue,
  actions: ["edit", "cancel", "print"],
  events: [
    {
      message: "MISA nhận đề nghị chứng từ bán hàng",
      actor_name: "Kế toán A",
      occurred_at: "2027-01-15T01:31:00Z",
    },
  ] as SalesInvoice["events"],
  version: 3,
};
const listRow = (invoice: SalesInvoice) => ({
  ...invoice,
  customer_code: invoice.customer.code,
  customer_name: invoice.customer.name,
  goods_amount: invoice.totals.goods_amount,
  total_payment: invoice.totals.total_payment,
});
const listOf = (...rows: SalesInvoice[]) =>
  mocks.listSalesInvoices.mockResolvedValue({
    data: rows.map(listRow),
    meta: { total: rows.length, total_payment: 3300000 * rows.length },
  });
const rejected = (status: number, body: object) => ({
  isAxiosError: true,
  response: { status, data: { success: false, ...body } },
});

const debtOf = (total: number | null, more: Partial<CustomerDebt> = {}) => ({
  reason: null,
  misa_debt: total,
  pending_amount: 0,
  pending_count: 0,
  total,
  as_of: total === null ? null : "2027-01-15T14:05:00+07:00",
  stale: false,
  error: null,
  ...more,
});

function show(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  );
}
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("Trang Bán hàng", { timeout: 20000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canManage = true;
    useLanguageStore.setState({ language: "vi" });
    listOf(draft);
    mocks.getSalesInvoice.mockResolvedValue(draft);
    mocks.calculateSalesInvoice.mockResolvedValue(calculation);
    mocks.searchInvoiceCustomers.mockResolvedValue({ items: [] });
    mocks.getCustomerDebt.mockResolvedValue(debtOf(null));
    mocks.getNextSalesNumbers.mockResolvedValue({
      invoice_no: "BH00002",
      issue_no: "XK00002",
    });
    mocks.getSalesMisaAccounts.mockResolvedValue({
      misa_enabled: true,
      defaults: {},
      accounts: [],
    });
  });

  it("mỗi trạng thái có việc chính riêng, phần còn lại nằm trong menu", async () => {
    listOf(
      draft,
      { ...sent, id: "inv-2", invoice_no: "BH00002" },
      {
        ...sent,
        id: "inv-3",
        invoice_no: "BH00003",
        misa: { ...sent.misa, status: "ERROR", error: "Sai tài khoản" },
        actions: ["edit", "cancel", "print", "resend"],
      },
      {
        ...sent,
        id: "inv-4",
        invoice_no: "BH00004",
        misa: { ...sent.misa, status: "DIFF" },
        actions: ["print", "resolve_diff"],
      },
    );
    show(<SalesInvoiceListPage />);
    const row = async (no: string) =>
      within((await screen.findByText(no)).closest("tr")!);
    (await row("BH00001")).getByRole("button", { name: "Mở nháp" });
    (await row("BH00002")).getByRole("button", { name: "Sửa" });
    (await row("BH00003")).getByRole("button", { name: "Gửi lại MISA" });
    (await row("BH00004")).getByRole("button", { name: "Đã xử lý lệch" });
    expect(screen.getByText("Tổng: 4 chứng từ")).toBeInTheDocument();
    expect(screen.getByText("13.200.000")).toBeInTheDocument();

    fireEvent.click(
      (await row("BH00002")).getByRole("button", { name: /Thao tác khác/ }),
    );
    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent),
    ).toEqual(["In phiếu", "Hủy chứng từ"]);
  });

  it("bấm in thì chọn mẫu trước, chọn xong mới mở hộp in", async () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    listOf({ ...sent, invoice_no: "BH00002" });
    mocks.getSalesInvoice.mockResolvedValue({
      ...sent,
      totals: { ...sent.totals, freight_amount: 91000 },
    });
    show(<SalesInvoiceListPage />);
    const row = (await screen.findByText("BH00002")).closest("tr")!;
    fireEvent.click(within(row).getByRole("button", { name: /Thao tác khác/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "In phiếu" }));
    const dialog = within(await screen.findByRole("dialog"));
    const templates = dialog.getByRole("radiogroup", { name: "Mẫu in" });
    expect(within(templates).getAllByRole("radio")).toHaveLength(4);
    // Chứng từ có cước nên mẫu 1 được chọn sẵn.
    expect(dialog.getByRole("radio", { name: /Mẫu 1/ })).toBeChecked();
    expect(print).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("radio", { name: /Mẫu 3/ }));
    fireEvent.click(dialog.getByRole("button", { name: "In" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("người chỉ được xem không có nút thêm", async () => {
    mocks.canManage = false;
    show(<SalesInvoiceListPage />);
    await screen.findByText("BH00001");
    expect(screen.queryByRole("button", { name: "Thêm chứng từ" })).toBeNull();
  });

  describe("Công nợ cũ từ MISA", () => {
    const customers = [
      draft.customer,
      {
        source: "MISA" as const,
        ref: "kh-2",
        code: "KH00002",
        name: "Đại lý An Khang",
      },
    ];
    const debtBox = () =>
      screen.getByRole<HTMLInputElement>("textbox", { name: "Công nợ cũ" });
    const pick = async (name: RegExp) => {
      fireEvent.mouseDown(
        screen.getByRole("combobox", { name: /Mã khách hàng/ }),
      );
      fireEvent.click(await screen.findByRole("option", { name }));
    };
    const open = (invoice: SalesInvoice | null) =>
      show(
        <SalesInvoiceForm invoice={invoice} mode="edit" onClose={vi.fn()} />,
      );
    const lastInput = () =>
      mocks.calculateSalesInvoice.mock.calls.at(-1)?.[0] as {
        previous_debt: number;
        form: Record<string, unknown>;
      };
    const plain = { ...draft, previous_debt: 0 };
    beforeEach(() =>
      mocks.searchInvoiceCustomers.mockResolvedValue({ items: customers }),
    );

    it("hiện số đã lưu ngay, số cũ thì hỏi MISA rồi thay", async () => {
      let answer: (value: unknown) => void = () => undefined;
      mocks.getCustomerDebt.mockImplementation(({ refresh }) =>
        refresh === "none"
          ? Promise.resolve(debtOf(1_000_000, { stale: true }))
          : new Promise((resolve) => (answer = resolve)),
      );
      open(plain);
      await waitFor(() => expect(debtBox()).toHaveValue("1.000.000"));
      expect(screen.getByText(/đang lấy số mới từ MISA/)).toBeInTheDocument();
      answer(
        debtOf(7_970_000, { pending_amount: 2_970_000, pending_count: 1 }),
      );
      await waitFor(() => expect(debtBox()).toHaveValue("7.970.000"));
      expect(
        screen.getByText(
          "Theo MISA lúc 14:05, 15/01/2027; đã cộng chứng từ MISA chưa ghi sổ: 2.970.000 (1)",
        ),
      ).toBeInTheDocument();
      expect(mocks.getCustomerDebt).toHaveBeenLastCalledWith({
        warehouse_id: "wh-hn",
        customer: { source: "MISA", ref: "kh-1" },
        except_id: "inv-1",
        refresh: "stale",
      });
      await waitFor(() =>
        expect(lastInput()).toMatchObject({
          previous_debt: 7_970_000,
          form: { previous_debt_at: "2027-01-15T14:05:00+07:00" },
        }),
      );
    });

    it("gõ tay thì giữ số gõ, bấm lấy số MISA thì theo lại", async () => {
      mocks.getCustomerDebt.mockResolvedValue(debtOf(1_000_000));
      open(plain);
      await waitFor(() => expect(debtBox()).toHaveValue("1.000.000"));
      fireEvent.change(debtBox(), { target: { value: "250000" } });
      expect(debtBox()).toHaveValue("250.000");
      expect(screen.getByText("Số nhập tay")).toBeInTheDocument();
      await waitFor(() => expect(lastInput().previous_debt).toBe(250_000));
      expect(lastInput().form.previous_debt_at).toBeUndefined();
      mocks.getCustomerDebt.mockResolvedValue(debtOf(1_200_000));
      click("Lấy số MISA");
      await waitFor(() => expect(debtBox()).toHaveValue("1.200.000"));
      expect(mocks.getCustomerDebt.mock.calls.at(-1)?.[0].refresh).toBe(
        "force",
      );
    });

    it("đổi khách thì thay công nợ, khách chưa liên kết thì để trống", async () => {
      mocks.getCustomerDebt.mockImplementation(({ customer }) =>
        Promise.resolve(
          customer.ref === "kh-1"
            ? debtOf(1_000_000)
            : debtOf(null, { reason: "NOT_LINKED" }),
        ),
      );
      open(plain);
      await waitFor(() => expect(debtBox()).toHaveValue("1.000.000"));
      await pick(/An Khang/);
      await screen.findByText("Khách chưa liên kết MISA, nhập tay", undefined, {
        timeout: 5000,
      });
      expect(debtBox()).toHaveValue("");
      expect(screen.queryByRole("button", { name: "Lấy lại" })).toBeNull();
      await pick(/Minh Phát/);
      await waitFor(() => expect(debtBox()).toHaveValue("1.000.000"));
    });

    it("chứng từ đã gửi và số nhập tay giữ nguyên khi mở lại", async () => {
      mocks.getCustomerDebt.mockResolvedValue(debtOf(9_000_000));
      open(sent);
      await waitFor(() => expect(debtBox()).toHaveValue("500.000"));
      await waitFor(() =>
        expect(mocks.calculateSalesInvoice).toHaveBeenCalled(),
      );
      expect(mocks.getCustomerDebt).not.toHaveBeenCalled();
      expect(screen.getByText("Số nhập tay")).toBeInTheDocument();
    });

    it("MISA lỗi thì báo và vẫn nhập tay được", async () => {
      mocks.getCustomerDebt.mockResolvedValue(
        debtOf(null, { error: "Chưa lấy được công nợ từ MISA (X)." }),
      );
      open(plain);
      // Chờ form trượt vào xong thì ô nhập mới bấm được.
      await waitFor(() => expect(debtBox()).toBeVisible());
      await screen.findByText("Chưa lấy được số mới từ MISA", undefined, {
        timeout: 5000,
      });
      fireEvent.change(debtBox(), { target: { value: "70000" } });
      expect(debtBox()).toHaveValue("70.000");
    });
  });

  it("MISA từ chối thì báo lý do, lần gửi sau sửa đúng nháp đã lưu", async () => {
    const error = vi.spyOn(toast, "error").mockReturnValue("loi-1");
    const { rerender: _ } = show(
      <SalesInvoiceForm invoice={draft} mode="edit" onClose={vi.fn()} />,
    );
    await waitFor(() => expect(mocks.calculateSalesInvoice).toHaveBeenCalled());
    mocks.saveSalesInvoice.mockRejectedValueOnce(
      rejected(422, {
        message: "MISA từ chối đề nghị: Kỳ kế toán đã khóa sổ",
        error: {
          code: "SALES_MISA_REJECTED",
          details: {
            misa_code: "InvalidParam",
            draft: { id: "inv-1", invoice_no: "BH00001", version: 5 },
          },
        },
      }),
    );
    click("Lưu và gửi MISA");
    // Báo ở pop up góc phải, không chiếm chỗ trong form.
    const reason =
      "MISA từ chối đề nghị: Kỳ kế toán đã khóa sổ Đã lưu nháp BH00001, kho chưa thấy phiếu xuất.";
    await waitFor(() => expect(error).toHaveBeenCalledWith(reason));
    expect(screen.queryByText(reason)).not.toBeInTheDocument();
    const [input, current, key] = mocks.saveSalesInvoice.mock.calls[0];
    expect(input).toMatchObject({
      action: "send",
      warehouse_id: "wh-hn",
      customer: { source: "MISA", ref: "kh-1" },
      lines: [{ sku_id: "sku-1", qty: 3 }],
    });
    expect(current).toEqual({ id: "inv-1", version: 2 });

    mocks.saveSalesInvoice.mockResolvedValueOnce(sent);
    click("Lưu và gửi MISA");
    expect(
      await screen.findByText("Kho đã có phiếu xuất XK00001 để quét hàng."),
    ).toBeInTheDocument();
    expect(mocks.saveSalesInvoice.mock.calls[1][1]).toEqual({
      id: "inv-1",
      version: 5,
    });
    // Cùng nội dung thì cùng khóa, để mất mạng rồi gửi lại không thành hai chứng từ.
    expect(mocks.saveSalesInvoice.mock.calls[1][2]).toBe(key);
  });

  it("chỉ hiện chương trình đang áp dụng, chưa có thì gợi ý mua thêm", async () => {
    const promo = {
      promotion_id: "km-10",
      code: "KM-2027-010",
      name: "Mua 10 giảm 5%",
      summary: "Mua từ 10 đến 20 Chiếc SALE-A",
      times: 1,
      line_amount: 100000,
      order_amount: 0,
      pay_now_amount: 0,
      value: 100000,
    };
    const promotions = {
      applied: [promo],
      alternatives: [{ ...promo, promotion_id: "km-3", code: "KM-2027-003" }],
      not_met: [
        {
          code: "KM-2027-021",
          name: "Mua 21 giảm 8%",
          reason: "BUY_QTY",
          missing_qty: 8,
        },
        {
          code: "KM-2027-001",
          name: "Mua 1 giảm 1%",
          reason: "BUY_QTY_MAX",
        },
      ],
    };
    mocks.calculateSalesInvoice.mockResolvedValue({
      ...calculation,
      promotions,
    });
    const { unmount } = show(
      <SalesInvoiceForm invoice={draft} mode="edit" onClose={vi.fn()} />,
    );
    await screen.findByText(/KM-2027-010/, undefined, { timeout: 5000 });
    for (const code of [/KM-2027-003/, /KM-2027-021/, /KM-2027-001/])
      expect(screen.queryByText(code)).toBeNull();
    unmount();

    mocks.calculateSalesInvoice.mockResolvedValue({
      ...calculation,
      promotions: { ...promotions, applied: [], alternatives: [] },
    });
    show(<SalesInvoiceForm invoice={draft} mode="edit" onClose={vi.fn()} />);
    await screen.findByText(/KM-2027-021/, undefined, { timeout: 5000 });
    expect(screen.getByText("Mua thêm 8 để được hưởng.")).toBeInTheDocument();
    expect(screen.queryByText(/KM-2027-001/)).toBeNull();
  });

  it("chưa chọn quà thì không gửi và báo tại dòng quà", async () => {
    mocks.calculateSalesInvoice.mockResolvedValue({
      ...calculation,
      promotions: {
        applied: [
          {
            promotion_id: "km-1",
            code: "KM-001",
            name: "Mua 3 tặng 1",
            summary: null,
            value: 0,
          },
        ],
        alternatives: [],
        not_met: [],
      },
      pending_gift_choices: [
        {
          reward_id: 7,
          promotion_id: "km-1",
          qty: 1,
          options: [
            { id: "pin", code: "PIN", name: "Pin 12V" },
            { id: "sac", code: "SAC", name: "Sạc 12V" },
          ],
        },
      ],
    });
    const error = vi.spyOn(toast, "error").mockReturnValue("loi-1");
    const dismiss = vi.spyOn(toast, "dismiss").mockReturnValue("loi-1");
    show(<SalesInvoiceForm invoice={draft} mode="edit" onClose={vi.fn()} />);
    expect(await screen.findByText("Chưa chọn quà")).toBeInTheDocument();
    click("Lưu và gửi MISA");
    expect(await screen.findByText(/Chọn quà tặng, hoặc bấm/)).toBeVisible();
    expect(error).toHaveBeenCalledWith("Kiểm tra lại các ô được báo đỏ.");
    // Bấm lưu lần nữa thì đóng thông báo cũ, không chồng thêm.
    expect(dismiss).not.toHaveBeenCalled();
    click("Lưu và gửi MISA");
    expect(dismiss).toHaveBeenCalledWith("loi-1");
    expect(error).toHaveBeenCalledTimes(2);
    expect(mocks.saveSalesInvoice).not.toHaveBeenCalled();
  });

  it("hàng ở hai kho: hỏi trước khi tách", async () => {
    show(
      <SalesInvoiceForm
        invoice={{
          ...draft,
          lines: [line, { ...line, line_no: 2, warehouse_id: "wh-hcm" }],
        }}
        mode="edit"
        onClose={vi.fn()}
      />,
    );
    expect(await screen.findByText(/Hàng xuất từ 2 kho/)).toBeInTheDocument();
    click("Lưu và gửi MISA");
    expect(
      await screen.findByText("Tách thành 2 chứng từ?"),
    ).toBeInTheDocument();
    expect(mocks.saveSalesInvoice).not.toHaveBeenCalled();
    mocks.saveSalesInvoice.mockResolvedValueOnce(sent);
    click("Tách và gửi");
    await waitFor(() => expect(mocks.saveSalesInvoice).toHaveBeenCalledOnce());
  });

  it("xem chi tiết: form khóa, có tiến trình và nhật ký", async () => {
    show(<SalesInvoiceForm invoice={sent} mode="view" onClose={vi.fn()} />);
    expect(screen.getByLabelText("Diễn giải")).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Lưu và gửi MISA" }),
    ).toBeNull();
    expect(mocks.calculateSalesInvoice).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByRole("tab", { name: "Tiến trình và nhật ký" }),
    );
    expect(screen.getByText("XK00001 · đã quét 0/3")).toBeInTheDocument();
    expect(
      screen.getByText("MISA nhận đề nghị chứng từ bán hàng"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Kho quét hàng theo phiếu xuất."),
    ).toBeInTheDocument();
    click("Sửa");
    expect(screen.getByLabelText("Diễn giải")).toBeEnabled();
  });

  it("KM tổng đơn: hiện phần chia về từng dòng và số giảm trước thuế", async () => {
    show(
      <SalesInvoiceForm
        invoice={{
          ...sent,
          lines: [{ ...line, invoice_discount_amount: 60000 }],
          totals: { ...totals, promo_order_amount: 60000 },
        }}
        mode="view"
        onClose={vi.fn()}
      />,
    );
    expect(
      await screen.findByRole("columnheader", { name: "KM tổng đơn" }),
    ).toBeInTheDocument();
    const labels = screen
      .getAllByRole("term")
      .map((term) => term.textContent ?? "");
    expect(labels.indexOf("KM trên tổng đơn")).toBeGreaterThan(-1);
    expect(labels.indexOf("KM trên tổng đơn")).toBeLessThan(
      labels.indexOf("Thuế GTGT"),
    );
  });

  it("khuyến mại tách tiền gốc và %, cột % CK bán hàng là % gửi MISA và không gõ được", async () => {
    const promo = {
      ...line,
      unit_price: 150000,
      promo_cash_per_unit: 50000,
      promo_percents: [2],
      promo_per_unit: 52000,
      misa_discount_rate: 34.6667,
    };
    const old = {
      ...line,
      line_no: 2,
      promo_cash_per_unit: null,
      promo_percents: null,
    };
    show(
      <SalesInvoiceForm
        invoice={{ ...sent, lines: [promo, old] }}
        mode="view"
        onClose={vi.fn()}
      />,
    );
    await screen.findByRole("columnheader", { name: "Số tiền KM" });
    const heads = screen
      .getAllByRole("columnheader")
      .map((head) => head.textContent ?? "");
    const at = heads.indexOf("Số tiền KM");
    expect(heads.slice(at, at + 4)).toEqual([
      "Số tiền KM",
      "Số tiền CK bán hàng/SP",
      "KM/chiếc",
      "% CK bán hàng",
    ]);
    const cells = (row: number) =>
      within(screen.getAllByRole("row")[row])
        .getAllByRole("cell")
        .slice(at, at + 4)
        .map((cell) => cell.textContent);
    expect(cells(1)).toEqual(["50.000", "2%", "52.000", "34,67%"]);
    // Chứng từ lưu trước khi có hai số này: để gạch, không báo là 0.
    expect(cells(2)).toEqual(["—", "—", "0", ""]);

    click("Sửa");
    expect(
      await screen.findByLabelText("% CK bán hàng dòng 1"),
    ).toHaveAttribute("readonly");
  });

  it("kho mở chứng từ gốc: chỉ xem, không có tiền và không gọi API tiền", async () => {
    const { container } = show(
      <SalesInvoiceForm
        invoice={invoiceFromWarehouseView({
          id: "inv-1",
          invoice_no: "BH00001",
          issue_no: "XK00001",
          status: "CONFIRMED",
          invoice_date: "2027-01-15",
          posting_date: "2027-01-15",
          posting_time: null,
          warehouse: draft.warehouse,
          customer: { code: "KH00001", name: "Cửa hàng Minh Phát" },
          with_outward: true,
          note: null,
          other_ref_no: null,
          form: { recipient_name: "Anh Hùng" },
          line_notes: [],
          lines: [
            {
              line_no: 1,
              sku_id: "sku-1",
              sku_code: "DCD800P2",
              sku_name: "Máy khoan",
              unit: "Chiếc",
              qty: 3,
              box_qty: null,
              is_gift: false,
            },
          ],
        } as unknown as Parameters<typeof invoiceFromWarehouseView>[0])}
        mode="warehouse"
        onClose={vi.fn()}
      />,
    );
    const text = document.body.textContent ?? container.textContent ?? "";
    expect(text).toContain("chỉ xem và không hiện giá");
    expect(text).toContain("DCD800P2");
    for (const word of ["Đơn giá", "Thành tiền", "Thuế GTGT", "phải trả"])
      expect(text).not.toContain(word);
    expect(screen.queryByRole("button", { name: "Sửa" })).toBeNull();
    expect(mocks.getSalesMisaAccounts).not.toHaveBeenCalled();
  });
});
