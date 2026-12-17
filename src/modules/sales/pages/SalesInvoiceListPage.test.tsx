/** SAL-01 · Toa hàng: danh sách, tính tiền do BE, lưu nháp, chốt (BE docs/Sales_Invoice_Backend_Flow.md). */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { SalesInvoiceListPage } from "./SalesInvoiceListPage";

const mocks = vi.hoisted(() => ({
  listSalesInvoices: vi.fn(),
  getSalesInvoice: vi.fn(),
  calculateSalesInvoice: vi.fn(),
  saveSalesInvoice: vi.fn(),
  confirmSalesInvoice: vi.fn(),
  cancelSalesInvoice: vi.fn(),
  searchInvoiceCustomers: vi.fn(),
  canManage: true,
}));

vi.mock("@/modules/sales/services/sales-invoice.service", () => ({
  listSalesInvoices: mocks.listSalesInvoices,
  getSalesInvoice: mocks.getSalesInvoice,
  calculateSalesInvoice: mocks.calculateSalesInvoice,
  saveSalesInvoice: mocks.saveSalesInvoice,
  confirmSalesInvoice: mocks.confirmSalesInvoice,
  cancelSalesInvoice: mocks.cancelSalesInvoice,
  searchInvoiceCustomers: mocks.searchInvoiceCustomers,
}));
vi.mock("@/modules/auth/utils/permission", async (orig) => ({
  ...(await orig<typeof import("@/modules/auth/utils/permission")>()),
  useCan: () => mocks.canManage,
}));
vi.mock("@/shared/data/reference-queries", async (orig) => ({
  ...(await orig<typeof import("@/shared/data/reference-queries")>()),
  useActiveWarehouses: () => ({
    data: [{ id: "wh-hn", code: "KHO-TONG-HN", name: "Kho HN" }],
  }),
}));
vi.mock("@/modules/master-data/services/mvp-master.service", async (orig) => ({
  ...(await orig<
    typeof import("@/modules/master-data/services/mvp-master.service")
  >()),
  getMvpSkus: vi.fn().mockResolvedValue({ data: [], meta: {} }),
}));

const totals = {
  goods_amount: 64375600,
  promo_line_amount: 0,
  ck_bh_amount: 0,
  ck_tt_amount: 1287512,
  freight_amount: 91000,
  promo_order_amount: 0,
  promo_pay_now_amount: 0,
  previous_debt: 2889620722,
  total_payment: 2952617810,
  goods_amount_in_words:
    "Sáu mươi tư triệu ba trăm bảy mươi lăm nghìn sáu trăm đồng.",
  total_payment_in_words:
    "Hai tỷ chín trăm năm mươi hai triệu sáu trăm mười bảy nghìn tám trăm mười đồng.",
};
const line = {
  line_no: 1,
  sku_id: "sku-1",
  sku_code: "DCD800P2",
  sku_name: "Máy khoan DCD800P2",
  unit: "Chiếc",
  box_qty: null,
  qty: 20,
  unit_price: 3218780,
  promo_per_unit: 0,
  ck_bh_rate: 0,
  ck_bh_per_unit: 0,
  net_unit_price: 3218780,
  amount: 64375600,
  is_gift: false,
  promotion_id: null,
  reward_id: null,
};
const draft = {
  id: "inv-1",
  invoice_no: "TH-HN-20270115-0001",
  status: "DRAFT",
  invoice_date: "2027-01-15",
  warehouse: { id: "wh-hn", code: "KHO-TONG-HN", name: "Kho HN" },
  customer: { source: "WALK_IN", ref: null, code: null, name: "Khách hàng lẻ" },
  ck_bh_rate: 0,
  pay_now: true,
  ck_tt_rate: 2,
  freight_boxes: 7,
  freight_per_box: 13000,
  previous_debt: 2889620722,
  note: null,
  lines: [line],
  promotions: [],
  other_gifts: [],
  totals,
  cancel_reason: null,
  version: 2,
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SalesInvoiceListPage />
    </QueryClientProvider>,
  );
}

describe("SalesInvoiceListPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canManage = true;
    useLanguageStore.setState({ language: "vi" });
    mocks.listSalesInvoices.mockResolvedValue({
      data: [
        {
          id: "inv-1",
          invoice_no: "TH-HN-20270115-0001",
          invoice_date: "2027-01-15",
          status: "DRAFT",
          customer_code: null,
          customer_name: "Khách hàng lẻ",
          goods_amount: 64375600,
          total_payment: 2952617810,
          version: 2,
          warehouse: { id: "wh-hn", code: "KHO-TONG-HN", name: "Kho HN" },
        },
      ],
      meta: { total: 1 },
    });
    mocks.searchInvoiceCustomers.mockResolvedValue({
      connection: "HN",
      items: [],
    });
    mocks.calculateSalesInvoice.mockResolvedValue({
      lines: [line],
      totals,
      promotions: { applied: [], not_met: [] },
      other_gifts: [],
      pending_gift_choices: [],
      warnings: [],
    });
    mocks.getSalesInvoice.mockResolvedValue(draft);
  });

  it("lists invoices with total payment and status", async () => {
    renderPage();
    const table = await screen.findByRole("table");
    expect(
      await within(table).findByText("TH-HN-20270115-0001"),
    ).toBeInTheDocument();
    expect(within(table).getByText("2.952.617.810")).toBeInTheDocument();
    expect(within(table).getByText("Nháp")).toBeInTheDocument();
    expect(within(table).getByText("15/01/2027")).toBeInTheDocument();
  });

  it(
    "opens a draft, shows BE totals and confirms with the saved version",
    { timeout: 20000 },
    async () => {
      mocks.confirmSalesInvoice.mockResolvedValue({
        ...draft,
        status: "CONFIRMED",
      });
      renderPage();
      fireEvent.click(
        await screen.findByRole("button", {
          name: "Mở toa TH-HN-20270115-0001",
        }),
      );
      const totalsBox = await screen.findByTestId(
        "si-totals",
        {},
        { timeout: 8000 },
      );
      expect(within(totalsBox).getByText("64.375.600")).toBeInTheDocument();
      expect(within(totalsBox).getByText("−1.287.512")).toBeInTheDocument();
      expect(within(totalsBox).getByText("−91.000")).toBeInTheDocument();
      expect(within(totalsBox).getByText("2.952.617.810")).toBeInTheDocument();
      await waitFor(() =>
        expect(mocks.calculateSalesInvoice).toHaveBeenCalled(),
      );
      expect(mocks.calculateSalesInvoice.mock.calls[0][0]).toMatchObject({
        warehouse_id: "wh-hn",
        pay_now: true,
        ck_tt_rate: 2,
        freight_boxes: 7,
        freight_per_box: 13000,
        previous_debt: 2889620722,
        customer: { source: "WALK_IN", name: "Khách hàng lẻ" },
        lines: [{ sku_id: "sku-1", qty: 20, unit_price: 3218780 }],
      });

      fireEvent.click(await screen.findByRole("button", { name: "Chốt toa" }));
      await waitFor(() =>
        expect(mocks.confirmSalesInvoice).toHaveBeenCalledWith("inv-1", 2),
      );
    },
  );

  it(
    "saves a draft edit with If-Match version and blocks confirm until saved when totals change",
    { timeout: 20000 },
    async () => {
      mocks.saveSalesInvoice.mockResolvedValue(draft);
      renderPage();
      fireEvent.click(
        await screen.findByRole("button", {
          name: "Mở toa TH-HN-20270115-0001",
        }),
      );
      await screen.findByTestId("si-totals", {}, { timeout: 8000 });
      mocks.calculateSalesInvoice.mockResolvedValue({
        lines: [line],
        totals: { ...totals, total_payment: 2952000000 },
        promotions: { applied: [], not_met: [] },
        other_gifts: [],
        pending_gift_choices: [],
        warnings: [],
      });
      fireEvent.change(
        await screen.findByRole("textbox", { name: "Công nợ cũ (đ)" }),
        {
          target: { value: "2889003000" },
        },
      );
      await waitFor(
        () =>
          expect(
            screen.getByRole("button", { name: "Chốt toa" }),
          ).toBeDisabled(),
        { timeout: 8000 },
      );

      fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" }));
      await waitFor(() =>
        expect(mocks.saveSalesInvoice).toHaveBeenCalledTimes(1),
      );
      expect(mocks.saveSalesInvoice.mock.calls[0][0]).toMatchObject({
        previous_debt: 2889003000,
      });
      expect(mocks.saveSalesInvoice.mock.calls[0][1]).toEqual({
        id: "inv-1",
        version: 2,
      });
    },
  );

  it("hides create for read-only users", async () => {
    mocks.canManage = false;
    renderPage();
    await screen.findByText("TH-HN-20270115-0001");
    expect(
      screen.queryByRole("button", { name: /Lập toa/ }),
    ).not.toBeInTheDocument();
  });
});
