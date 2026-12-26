/** Phiếu xuất kho lập ở trang Xuất kho rồi gửi MISA (BE docs/Sales_Invoice_Backend_Flow.md §11). */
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
import type {
  OutwardSource,
  OutwardVoucher,
} from "@/modules/outbound/services/outward-voucher.service";
import { OutwardVoucherForm } from "./OutwardVoucherForm";

const mocks = vi.hoisted(() => ({
  getOutwardOptions: vi.fn(),
  searchOutwardCustomers: vi.fn(),
  searchOutwardSources: vi.fn(),
  getOutwardSource: vi.fn(),
  saveOutwardVoucher: vi.fn(),
  cancelOutwardVoucher: vi.fn(),
}));
const can = vi.hoisted(() => vi.fn((_code: string) => true));
vi.mock(
  "@/modules/outbound/services/outward-voucher.service",
  async (orig) => ({
    ...(await orig<
      typeof import("@/modules/outbound/services/outward-voucher.service")
    >()),
    ...mocks,
  }),
);
vi.mock("@/shared/components/permission", async (orig) => ({
  ...(await orig<typeof import("@/shared/components/permission")>()),
  useHasPermission: () => can,
}));
vi.mock("@/shared/data/reference-queries", async (orig) => ({
  ...(await orig<typeof import("@/shared/data/reference-queries")>()),
  useActiveWarehouses: () => ({ data: WAREHOUSES }),
}));
const WAREHOUSES = vi.hoisted(() => [
  { id: "wh-hn", code: "KHO-TONG-HN", name: "Kho HN" },
]);

const customer = {
  source: "MISA" as const,
  ref: "kh-1",
  connection: "HN",
  code: "KH00001",
  name: "Cửa hàng Minh Phát",
  address: "12 Láng Hạ",
  phone: null,
};
const line = {
  line_no: 1,
  sku_id: "sku-1",
  sku_code: "DCD800P2",
  sku_name: "Máy khoan DCD800P2",
  unit: "Chiếc",
  warehouse_id: "wh-hn",
  warehouse_code: "KHO-TONG-HN",
  qty: 3,
  issued_qty: null,
  is_promotion: false,
  cost_account: null,
  stock_account: null,
};
const source: OutwardSource = {
  id: "bh-1",
  invoice_no: "BH00012",
  warehouse_id: "wh-hn",
  customer,
  form: { recipient_name: "Anh Hùng", employee_name: "Lê Minh" },
  line_notes: [{ position: 1, text: "Giao trước 10 giờ" }],
  lines: [line, { ...line, line_no: 2, qty: 1, is_promotion: true }],
};
const sent: OutwardVoucher = {
  id: "xk-1",
  issue_no: "XK00005",
  type: "SALE",
  status: "CONFIRMED",
  doc_date: "2026-12-27",
  posting_date: "2026-12-27",
  posting_time: "08:00:00",
  warehouse: { id: "wh-hn", code: "KHO-TONG-HN", name: "Kho HN" },
  source_invoice: null,
  customer,
  form: { recipient_name: "Anh Hùng", issue_reason: "Xuất kho bán hàng" },
  line_notes: [],
  lines: [line],
  misa: {
    status: "SENT",
    error: null,
    refno: null,
    sent_at: null,
    created_at: null,
    pending_sync: false,
  },
  issue: {
    id: "px-1",
    doc_no: "XK00005",
    status: "WAITING",
    ordered_qty: 3,
    scanned_qty: 0,
    shortage_reason: null,
    posted_at: null,
  },
  actions: ["edit", "cancel", "print"],
  events: [],
  created_by_name: "Kế toán",
  cancel_reason: null,
  created_at: "2026-12-27T08:00:00+07:00",
  version: 3,
};
const draft: OutwardVoucher = {
  ...sent,
  status: "DRAFT",
  issue: null,
  actions: ["edit", "delete"],
};

function show(voucher: OutwardVoucher | null, mode: "edit" | "view" = "edit") {
  const onChanged = vi.fn();
  const onClose = vi.fn();
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <OutwardVoucherForm
          voucher={voucher}
          mode={mode}
          onClose={onClose}
          onChanged={onChanged}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { onChanged, onClose };
}
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const input = () => mocks.saveOutwardVoucher.mock.calls[0]?.[0];

describe("Phiếu xuất kho gửi MISA", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    can.mockImplementation(() => true);
    mocks.getOutwardOptions.mockResolvedValue({
      issue_no: "XK00005",
      misa_enabled: true,
      defaults: { cost_account: "632", stock_account: "1561" },
      accounts: [],
    });
    mocks.searchOutwardCustomers.mockResolvedValue({ items: [customer] });
    mocks.searchOutwardSources.mockResolvedValue({
      items: [
        {
          id: "bh-1",
          invoice_no: "BH00012",
          doc_date: "2026-12-27",
          customer_code: "KH00001",
          customer_name: "Cửa hàng Minh Phát",
          warehouse_code: "KHO-TONG-HN",
          outward_no: null,
        },
        {
          id: "bh-2",
          invoice_no: "BH00013",
          doc_date: "2026-12-27",
          customer_code: "KH00001",
          customer_name: "Cửa hàng Minh Phát",
          warehouse_code: "KHO-TONG-HN",
          outward_no: "XK00004",
        },
      ],
    });
    mocks.getOutwardSource.mockResolvedValue(source);
    mocks.saveOutwardVoucher.mockResolvedValue(sent);
  });

  it("lấy khách, người nhận, hàng từ chứng từ bán hàng rồi gửi MISA", async () => {
    const { onChanged } = show(null);
    fireEvent.mouseDown(screen.getByLabelText("Số chứng từ bán hàng"));
    // Chứng từ đã có phiếu xuất vẫn thấy nhưng không chọn được, để không trừ kho hai lần.
    expect(
      await screen.findByRole("option", { name: /đã có phiếu xuất XK00004/ }),
    ).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByRole("option", { name: /BH00012/ }));
    expect(await screen.findByDisplayValue("Anh Hùng")).toBeInTheDocument();
    expect(screen.getByLabelText("Nhân viên bán hàng")).toHaveValue("Lê Minh");
    expect(screen.getByDisplayValue("Giao trước 10 giờ")).toBeInTheDocument();
    expect(screen.getByLabelText("Hàng khuyến mại dòng 2")).toBeChecked();
    expect(screen.queryByText(/Đơn giá$|Thành tiền|Quà tặng/)).toBeNull();

    click("Lưu và gửi MISA");
    expect(
      await screen.findByText("MISA đã nhận phiếu xuất"),
    ).toBeInTheDocument();
    expect(input()).toMatchObject({
      action: "send",
      type: "SALE",
      source_invoice_id: "bh-1",
      warehouse_id: "wh-hn",
      customer: { source: "MISA", ref: "kh-1", address: "12 Láng Hạ" },
      form: { recipient_name: "Anh Hùng", issue_reason: "Xuất kho bán hàng" },
      line_notes: [{ position: 1, text: "Giao trước 10 giờ" }],
      lines: [
        { sku_id: "sku-1", qty: 3, is_promotion: false },
        { sku_id: "sku-1", qty: 1, is_promotion: true },
      ],
    });
    expect(mocks.saveOutwardVoucher.mock.calls[0]?.[2]).toMatch(
      /^fe:outward-send:/,
    );
    expect(onChanged).toHaveBeenCalled();
  });

  it("loại Khác: đổi lý do xuất, bỏ ô chứng từ bán hàng, chỉ cần người nhận", async () => {
    show({ ...draft, customer: { ...customer, name: "" }, form: {} });
    fireEvent.mouseDown(screen.getByLabelText("Loại phiếu xuất"));
    fireEvent.click(await screen.findByRole("option", { name: "Khác" }));
    expect(screen.queryByLabelText("Số chứng từ bán hàng")).toBeNull();
    click("Lưu và gửi MISA");
    expect(
      await screen.findByText("Nhập người nhận hoặc chọn khách hàng."),
    ).toBeInTheDocument();
    expect(mocks.saveOutwardVoucher).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Người nhận"), {
      target: { value: "Phòng Marketing" },
    });
    click("Lưu và gửi MISA");
    await waitFor(() => expect(mocks.saveOutwardVoucher).toHaveBeenCalled());
    expect(input()).toMatchObject({ type: "OTHER", source_invoice_id: null });
  });

  it("MISA từ chối thì báo lý do ở góc phải, lần gửi sau sửa đúng nháp đã lưu", async () => {
    const error = vi.spyOn(toast, "error").mockReturnValue("loi-1");
    show(draft);
    mocks.saveOutwardVoucher.mockRejectedValueOnce(
      Object.assign(new Error("422"), {
        isAxiosError: true,
        response: {
          status: 422,
          data: {
            success: false,
            message: "MISA từ chối đề nghị: Kỳ kế toán đã khóa sổ",
            error: {
              code: "SALES_MISA_REJECTED",
              details: {
                draft: { id: "xk-1", invoice_no: "XK00005", version: 9 },
              },
            },
          },
        },
      }),
    );
    click("Lưu và gửi MISA");
    await waitFor(() =>
      expect(error).toHaveBeenCalledWith(
        "MISA từ chối đề nghị: Kỳ kế toán đã khóa sổ. Đã lưu nháp XK00005, kho chưa thấy phiếu.",
      ),
    );
    click("Lưu và gửi MISA");
    await screen.findByText("MISA đã nhận phiếu xuất");
    expect(mocks.saveOutwardVoucher.mock.calls[1]?.[1]).toEqual({
      id: "xk-1",
      version: 9,
    });
  });

  it("chưa chọn khách, chưa có hàng thì chặn tại chỗ", async () => {
    const error = vi.spyOn(toast, "error").mockReturnValue("loi-1");
    show(null);
    click("Lưu và gửi MISA");
    expect(await screen.findByText("Chọn khách hàng.")).toBeInTheDocument();
    expect(error).toHaveBeenCalledWith("Phiếu phải có ít nhất một dòng hàng.");
    expect(mocks.saveOutwardVoucher).not.toHaveBeenCalled();
  });

  it("xem phiếu đã gửi: chỉ hiện việc người dùng có quyền làm, hủy phải có lý do", async () => {
    mocks.cancelOutwardVoucher.mockResolvedValue(sent);
    can.mockImplementation((code) => code === "outbound.cancel");
    show(sent, "view");
    expect(screen.getByLabelText("Người nhận")).toBeDisabled();
    expect(screen.getByText("Đã gửi, chờ sinh")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sửa" })).toBeNull();
    click("Hủy phiếu xuất");
    const dialog = within(
      screen.getByRole("dialog", { name: "Hủy phiếu xuất XK00005?" }),
    );
    const confirm = dialog.getByRole("button", { name: "Hủy phiếu xuất" });
    expect(confirm).toBeDisabled();
    fireEvent.change(dialog.getByLabelText(/Lý do hủy/), {
      target: { value: "Khách đổi ý" },
    });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(mocks.cancelOutwardVoucher).toHaveBeenCalledWith(
        "xk-1",
        3,
        "Khách đổi ý",
      ),
    );
  });
});
