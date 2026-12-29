import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import dayjs from "dayjs";
import { renderWithProviders } from "@/test/test-utils";
import { cleanupTestState } from "@/test/setup";
import { uploadDocumentAttachment } from "@/shared/api/documentAttachmentService";
import { useAuthStore } from "@/shared/store/auth.store";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";

vi.mock("@/shared/api/documentAttachmentService", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/shared/api/documentAttachmentService")
  >()),
  uploadDocumentAttachment: vi.fn(),
}));
const { submitMisa } = vi.hoisted(() => ({ submitMisa: vi.fn() }));
vi.mock("@/modules/inbound/hooks/use-inbound-misa", () => ({
  useInboundMisaSummary: vi.fn(() => ({ data: undefined })),
  useInboundMisaAccounts: vi.fn(() => ({ data: undefined })),
  useSubmitInboundMisa: vi.fn(() => ({
    isPending: false,
    mutateAsync: submitMisa,
  })),
}));
vi.mock("@/modules/inbound/hooks/use-inbound", () => ({
  useCreateInbound: vi.fn(),
  useInboundDetail: vi.fn(),
  useUpdateInbound: vi.fn(),
}));
vi.mock("@/shared/data/reference-queries", () => ({
  useActiveWarehouses: vi.fn(),
}));
vi.mock("@/modules/inbound/hooks/use-inbound-supplier-search", () => ({
  useInboundSupplierSearch: vi.fn(),
}));
vi.mock("@/shared/components/DocumentAttachmentsPanel", () => ({
  DocumentAttachmentsPanel: () => null,
}));
vi.mock("@/modules/inbound/services/inboundSkuLookupService", () => ({
  lookupInboundSkus: vi.fn(),
  peekInboundNumbers: vi.fn(async (ids: string[]) =>
    ids.map((id) => ({
      warehouseId: id,
      docNo: id === "WH-2" ? "NK00001" : "NK00007",
    })),
  ),
}));

import {
  useCreateInbound,
  useInboundDetail,
  useUpdateInbound,
} from "@/modules/inbound/hooks/use-inbound";
import { useInboundSupplierSearch } from "@/modules/inbound/hooks/use-inbound-supplier-search";
import { useActiveWarehouses } from "@/shared/data/reference-queries";
import { lookupInboundSkus } from "@/modules/inbound/services/inboundSkuLookupService";
import { useInboundMisaSummary } from "@/modules/inbound/hooks/use-inbound-misa";
import { InboundDraftModal } from "./InboundDraftModal";

const sku = {
  skuId: "SKU-1",
  skuCode: "HN-001",
  skuName: "Lốp xe Honda",
  unit: "Cái",
  skuType: "SERIAL",
  stockQty: 4,
  fixedUnitPrice: 120000,
  lastUnitPrice: 115000,
  saleUnitPrice: 150000,
};
const planned = [
  { product_id: "SKU-1", qty_document: 1, warehouse_id: "WH-1" },
];
const headerExtra = {
  posting_date: expect.any(String),
  posting_time: expect.stringMatching(/^\d{2}:\d{2}:\d{2}$/),
  deliverer_name: null,
  journal_memo: "Nhập kho khác",
  original_doc_count: null,
  purchase_type: "OTHER",
  supplier_address: null,
};

/** Mở ô chọn chung (UiSelect) rồi bấm một lựa chọn. */
async function pick(name: string, option: string | RegExp) {
  fireEvent.mouseDown(screen.getByRole("combobox", { name }));
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

const warehouses = [
  { id: "WH-1", code: "HN", name: "Kho Hoa Nam" },
  { id: "WH-2", code: "HCM", name: "Kho Hồ Chí Minh" },
];
const create = vi.fn();
const update = vi.fn();

const supplier = {
  id: "SUP-1",
  code: "NCC-001",
  name: "Honda",
  displayName: "NCC-001 - Honda",
  status: "ACTIVE" as const,
  version: 1,
};

const supplierOption = {
  value: supplier.id,
  code: supplier.code,
  name: supplier.name,
  taxCode: "0101234567",
  address: "Số 1 Trần Phú",
  phone: "0901234567",
  isCustomer: true,
};

function mockDetail(date: string, status = "DRAFT") {
  vi.mocked(useInboundDetail).mockReturnValue({
    data: {
      document: {
        id: "IN-1",
        date,
        warehouseId: "WH-1",
        source: "Nguồn A",
        note: "Ghi chú A",
        status,
        version: 7,
        supplierId: supplier.id,
      },
      supplier,
    },
    isError: false,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useInboundDetail>);
}

beforeEach(() => {
  vi.mocked(uploadDocumentAttachment)
    .mockReset()
    .mockResolvedValue({} as never);
  useAuthStore.setState({
    isSuperAdmin: false,
    permissionCodes: [P.INBOUND_CREATE],
  });
  create.mockResolvedValue({ id: "IN-NEW" });
  vi.mocked(lookupInboundSkus).mockResolvedValue([sku]);
  update.mockResolvedValue({ id: "IN-1" });
  vi.mocked(useCreateInbound).mockReturnValue({
    isPending: false,
    mutateAsync: create,
  } as unknown as ReturnType<typeof useCreateInbound>);
  vi.mocked(useUpdateInbound).mockReturnValue({
    isPending: false,
    mutateAsync: update,
  } as unknown as ReturnType<typeof useUpdateInbound>);
  vi.mocked(useInboundDetail).mockReturnValue({
    data: undefined,
    isError: false,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useInboundDetail>);
  vi.mocked(useActiveWarehouses).mockReturnValue({
    data: warehouses,
    isLoading: false,
  } as unknown as ReturnType<typeof useActiveWarehouses>);
  vi.mocked(useInboundSupplierSearch).mockReturnValue({
    options: [supplierOption],
    loading: false,
    error: null,
    retry: vi.fn(),
    onSearch: vi.fn(),
  });
});

/** Chọn mã hàng cho dòng đầu tiên qua ô gõ mã (bảng gợi ý). */
async function selectSku() {
  const input = (await screen.findAllByRole("textbox", { name: "Mã hàng" }))[0];
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "HN" } });
  fireEvent.click(await screen.findByRole("option", { name: /HN-001/ }));
  await waitFor(() => expect(input).toHaveValue("HN-001"));
}

async function selectSupplier() {
  fireEvent.mouseDown(
    await screen.findByRole("combobox", { name: /Nhà cung cấp/ }),
  );
  fireEvent.click(
    await screen.findByRole("option", { name: /NCC-001.*Honda/ }),
  );
}

afterEach(() => {
  cleanupTestState();
  vi.clearAllMocks();
});

describe("IN-01 · ngày chứng từ trong hộp tạo/sửa", () => {
  it("hiện trạng thái tải trước khi nhận chi tiết, không mô tả phiếu nháp là đã kết thúc", async () => {
    vi.mocked(useInboundDetail).mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useInboundDetail>);
    const modal = (
      <InboundDraftModal
        documentId="IN-1"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );
    const { rerender } = renderWithProviders(modal);

    expect(screen.getByRole("status")).toHaveTextContent("Đang tải dữ liệu…");
    expect(screen.queryByText("Phiếu đã kết thúc và chỉ được xem")).toBeNull();
    expect(document.getElementById("inbound-doc-date")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Lưu thông tin" })).toBeNull();

    mockDetail(dayjs().format("YYYY-MM-DD"));
    rerender(
      <InboundDraftModal
        documentId="IN-1"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(screen.queryByRole("status")).toBeNull();
      expect(
        screen.getByRole("button", { name: "Ngày chứng từ" }),
      ).toBeEnabled();
      expect(
        screen.getByRole("button", { name: "Lưu thông tin" }),
      ).toBeEnabled();
    });
    // Theo mockup luong_nhap_kho_misa.html (18/12): nút lưu ở chân drawer, đầu drawer
    // chỉ còn tiêu đề, tổng tiền và nút đóng.
    expect(
      screen
        .getByRole("button", { name: "Lưu thông tin" })
        .closest("[data-ui-drawer-actions]"),
    ).not.toBeNull();
    expect(
      screen
        .getByRole("button", { name: "Lưu thông tin" })
        .closest(".hn-inbound-draft__header"),
    ).toBeNull();
    expect(screen.queryByText("Phiếu đã kết thúc và chỉ được xem")).toBeNull();
    expect(
      screen.getByRole("textbox", { name: "Mã chứng từ bên ngoài" }),
    ).toHaveValue("Nguồn A");
    expect(update).not.toHaveBeenCalled();
  });

  it("lỗi tải chi tiết không bị mô tả thành phiếu đã kết thúc", async () => {
    vi.mocked(useInboundDetail).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("Không tải được phiếu nhập."),
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useInboundDetail>);
    renderWithProviders(
      <InboundDraftModal
        documentId="IN-1"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không tải được phiếu nhập.",
    );
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText("Phiếu đã kết thúc và chỉ được xem")).toBeNull();
    expect(screen.queryByRole("button", { name: "Lưu thông tin" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Ngày chứng từ" }),
    ).toBeDisabled();
    expect(update).not.toHaveBeenCalled();
  });

  it("chọn ngày bằng lịch vẫn gửi ISO và tiếp tục vào luồng quét", async () => {
    const onSaved = vi.fn();
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    const reference = await screen.findByRole("textbox", {
      name: "Mã chứng từ bên ngoài",
    });
    expect(reference).not.toBeRequired();
    expect(reference).toHaveValue("");
    fireEvent.click(
      await screen.findByRole("button", { name: "Ngày chứng từ" }),
    );
    const yesterday = dayjs().subtract(1, "day");
    fireEvent.click(
      screen.getByRole("button", { name: yesterday.format("DD/MM/YYYY") }),
    );
    await selectSupplier();
    await selectSku();
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));

    await waitFor(() => {
      expect(create).toHaveBeenCalledWith({
        misa_action: "SUBMIT",
        doc_date: yesterday.format("YYYY-MM-DD"),
        dst_warehouse_id: "WH-1",
        source_reference: null,
        supplier_id: "SUP-1",
        note: null,
        ...headerExtra,
        supplier_address: "Số 1 Trần Phú",
        lines: planned,
        line_notes: [],
      });
      expect(onSaved).toHaveBeenCalledWith("IN-NEW");
    });
  });

  it("giữ thao tác xóa ngày và chặn lưu khi thiếu ngày", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: /: Ngày chứng từ$/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));

    expect(await screen.findByText("Chọn ngày chứng từ.")).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
    expect(
      screen.getByRole("group", { name: "Ngày chứng từ" }),
    ).toHaveAttribute("aria-invalid", "true");
  });

  it("lịch không cho chọn ngày tương lai", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Ngày chứng từ" }),
    );
    expect(
      screen.getByRole("button", {
        name: dayjs().add(1, "day").format("DD/MM/YYYY"),
      }),
    ).toBeDisabled();
  });

  it.each(["2026-22-01", "1999-12-31", "9999-12-31"])(
    "không làm mất kiểm tra ngày từ API không hợp lệ (%s)",
    async (date) => {
      mockDetail(date);
      renderWithProviders(
        <InboundDraftModal
          documentId="IN-1"
          onClose={vi.fn()}
          onSaved={vi.fn()}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Lưu thông tin" }));
      await waitFor(() => {
        expect(
          screen.getByRole("group", { name: "Ngày chứng từ" }),
        ).toHaveAttribute("aria-invalid", "true");
      });
      expect(update).not.toHaveBeenCalled();
    },
  );

  it("sửa ngày vẫn giữ phiên bản và payload cập nhật, không đổi kho", async () => {
    const date = dayjs().subtract(1, "day").format("YYYY-MM-DD");
    mockDetail(date, "SCANNING");
    renderWithProviders(
      <InboundDraftModal
        documentId="IN-1"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(
      await screen.findByRole("combobox", { name: /Kho nhận/ }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Lưu thông tin" }));
    await waitFor(() => {
      expect(update).toHaveBeenCalledWith({
        id: "IN-1",
        ifMatch: 7,
        payload: {
          doc_date: date,
          source_reference: "Nguồn A",
          supplier_id: "SUP-1",
          note: "Ghi chú A",
          posting_date: null,
          posting_time: null,
          deliverer_name: null,
          journal_memo: null,
          original_doc_count: null,
          purchase_type: null,
          supplier_address: null,
        },
      });
    });
  });

  it("phiếu kết thúc vẫn chỉ xem và không có thao tác xóa hoặc lưu", async () => {
    mockDetail(dayjs().format("YYYY-MM-DD"), "COMPLETED");
    renderWithProviders(
      <InboundDraftModal
        documentId="IN-1"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(
      await screen.findByRole("button", { name: "Ngày chứng từ" }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: /: Ngày chứng từ$/ }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Lưu thông tin" })).toBeNull();
  });
});

describe("IN-01 · nhà cung cấp", () => {
  it("không chọn nhà cung cấp vẫn tạo được phiếu", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(
      await screen.findByRole("combobox", {
        name: "Nhà cung cấp (Mã đối tượng)",
      }),
    ).not.toBeRequired();
    await selectSku();
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          supplier_id: null,
          purchase_type: "OTHER",
          journal_memo: "Nhập kho khác",
        }),
      ),
    );
  });

  it("hiện nhà cung cấp đã chọn khi sửa phiếu", async () => {
    mockDetail(dayjs().subtract(1, "day").format("YYYY-MM-DD"));
    renderWithProviders(
      <InboundDraftModal
        documentId="IN-1"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(
      await screen.findByRole("combobox", { name: /Nhà cung cấp/ }),
    ).toHaveValue("NCC-001");
    expect(screen.getByRole("textbox", { name: "Tên đối tượng" })).toHaveValue(
      "Honda",
    );
    fireEvent.click(screen.getByRole("button", { name: "Lưu thông tin" }));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        id: "IN-1",
        ifMatch: 7,
        payload: {
          doc_date: dayjs().subtract(1, "day").format("YYYY-MM-DD"),
          source_reference: "Nguồn A",
          supplier_id: "SUP-1",
          note: "Ghi chú A",
          posting_date: null,
          posting_time: null,
          deliverer_name: null,
          journal_memo: null,
          original_doc_count: null,
          purchase_type: null,
          supplier_address: null,
        },
      }),
    );
  });

  it("phiếu cũ chưa có nhà cung cấp vẫn lưu được", async () => {
    const date = dayjs().subtract(1, "day").format("YYYY-MM-DD");
    vi.mocked(useInboundDetail).mockReturnValue({
      data: {
        document: {
          id: "IN-1",
          date,
          warehouseId: "WH-1",
          source: "Nguồn A",
          note: "",
          status: "DRAFT",
          version: 7,
        },
        supplier: null,
      },
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useInboundDetail>);
    renderWithProviders(
      <InboundDraftModal
        documentId="IN-1"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "Lưu thông tin" }),
    );

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({ supplier_id: null }),
        }),
      ),
    );
  });

  it("sửa nháp mua hàng cũ thì chuyển sang nhập kho khác, phiếu đã gửi MISA giữ loại cũ", async () => {
    for (const [misaDraft, type] of [
      [true, "OTHER"],
      [false, "DOMESTIC"],
    ] as const) {
      update.mockClear();
      vi.mocked(useInboundDetail).mockReturnValue({
        data: {
          document: {
            id: "IN-1",
            date: dayjs().format("YYYY-MM-DD"),
            warehouseId: "WH-1",
            source: "-",
            status: "DRAFT",
            version: 7,
            purchaseType: "DOMESTIC",
            misaDraft,
          },
          misa: { state: misaDraft ? "READY" : "SENT" },
          supplier,
        },
        isError: false,
        refetch: vi.fn(),
      } as unknown as ReturnType<typeof useInboundDetail>);
      const view = renderWithProviders(
        <InboundDraftModal
          documentId="IN-1"
          onClose={vi.fn()}
          onSaved={vi.fn()}
          onDraftSaved={vi.fn()}
        />,
      );
      fireEvent.click(
        await screen.findByRole("button", {
          name: misaDraft ? "Lưu nháp" : "Lưu thông tin",
        }),
      );
      await waitFor(() =>
        expect(update).toHaveBeenCalledWith(
          expect.objectContaining({
            payload: expect.objectContaining({
              purchase_type: type,
              supplier_id: "SUP-1",
            }),
          }),
        ),
      );
      view.unmount();
    }
  });

  it("chọn nhà cung cấp từ bảng sáu cột: điền tên, địa chỉ; địa chỉ tự gõ thì giữ nguyên", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    const code = await screen.findByRole("combobox", { name: /Nhà cung cấp/ });
    const address = screen.getByRole("textbox", { name: "Địa chỉ" });
    fireEvent.mouseDown(code);
    for (const column of [
      "Mã đối tượng",
      "Mã số thuế",
      "Điện thoại",
      "Loại đối tượng",
    ])
      expect(screen.getByText(column)).toBeInTheDocument();
    const option = screen.getByRole("option", { name: /NCC-001.*Honda/ });
    expect([...option.children].map((cell) => cell.textContent)).toEqual([
      "NCC-001",
      "Honda",
      "0101234567",
      "Số 1 Trần Phú",
      "0901234567",
      "Khách hàng, Nhà cung cấp",
    ]);
    fireEvent.click(option);
    expect(address).toHaveValue("Số 1 Trần Phú");

    fireEvent.click(screen.getByTitle("Bỏ chọn"));
    expect(screen.getByRole("textbox", { name: "Tên đối tượng" })).toHaveValue(
      "",
    );
    expect(address).toHaveValue("");

    fireEvent.change(address, { target: { value: "Kho Gia Lâm" } });
    await selectSupplier();
    expect(address).toHaveValue("Kho Gia Lâm");
  });

  it("giữ nhà cung cấp đã chọn khi kết quả tìm kiếm thay đổi", async () => {
    const { rerender } = renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await selectSupplier();
    expect(screen.getByRole("combobox", { name: /Nhà cung cấp/ })).toHaveValue(
      "NCC-001",
    );
    expect(screen.getByRole("textbox", { name: "Tên đối tượng" })).toHaveValue(
      "Honda",
    );

    vi.mocked(useInboundSupplierSearch).mockReturnValue({
      options: [
        { ...supplierOption, value: "SUP-2", code: "NCC-002", name: "Yanmar" },
      ],
      loading: false,
      error: null,
      retry: vi.fn(),
      onSearch: vi.fn(),
    });
    rerender(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(screen.getByRole("combobox", { name: /Nhà cung cấp/ })).toHaveValue(
      "NCC-001",
    );
    expect(screen.getByRole("textbox", { name: "Tên đối tượng" })).toHaveValue(
      "Honda",
    );
  });

  it("hiện lỗi quyền tải nhà cung cấp và cho thử lại", async () => {
    const retry = vi.fn();
    const forbidden = Object.assign(new Error("Forbidden"), {
      isAxiosError: true,
      response: {
        status: 403,
        data: {
          success: false,
          message: "Bạn không có quyền xem nhà cung cấp.",
          error_code: "ACCESS_DENIED",
        },
      },
    });
    vi.mocked(useInboundSupplierSearch).mockReturnValue({
      options: [],
      loading: false,
      error: forbidden,
      retry,
      onSearch: vi.fn(),
    });
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Bạn không có quyền xem nhà cung cấp.",
    );
    fireEvent.click(screen.getByRole("button", { name: /Thử lại/ }));
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe("IN-01 · attachments during creation", () => {
  async function setup(files: File[]) {
    const onSaved = vi.fn();
    const onClose = vi.fn();
    const onBusyChange = vi.fn();
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onSaved={onSaved}
        onClose={onClose}
        onBusyChange={onBusyChange}
      />,
    );
    await selectSupplier();
    await selectSku();
    const input = await screen.findByLabelText("Chọn chứng từ đính kèm");
    fireEvent.change(input, { target: { files } });
    return { onSaved, onClose, onBusyChange };
  }

  it("keeps selected files local and discards them when closed before creation", async () => {
    const { onClose } = await setup([
      new File(["image"], "delivery.png", { type: "image/png" }),
    ]);
    expect(screen.getByText("delivery.png")).toBeInTheDocument();
    expect(screen.getByText("Đã chọn · Chưa tải lên")).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
    expect(uploadDocumentAttachment).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("uploads only after create resolves and locks duplicate submissions while uploading", async () => {
    const file = new File(["image"], "delivery.png", { type: "image/png" });
    let finishCreate!: (value: { id: string; code: string }) => void;
    let finishUpload!: () => void;
    create.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishCreate = resolve;
        }),
    );
    vi.mocked(uploadDocumentAttachment).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishUpload = () => resolve({} as never);
        }),
    );
    const { onSaved, onBusyChange } = await setup([file]);
    const submit = screen.getByRole("button", {
      name: "Lưu & quét hàng",
    });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(uploadDocumentAttachment).not.toHaveBeenCalled();
    finishCreate({ id: "IN-NEW", code: "PN-20261107-0001" });
    await waitFor(() =>
      expect(uploadDocumentAttachment).toHaveBeenCalledWith({
        documentType: "INBOUND",
        documentId: "IN-NEW",
        file,
      }),
    );
    expect(create).toHaveBeenCalledOnce();
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Đóng" })).toBeDisabled();
    finishUpload();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("IN-NEW"));
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });

  it("retries failed files on the same receipt without uploading successful files again", async () => {
    const first = new File(["one"], "one.png", { type: "image/png" });
    const second = new File(["two"], "two.pdf", { type: "application/pdf" });
    vi.mocked(uploadDocumentAttachment)
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(new Error("Upload failed"))
      .mockResolvedValueOnce({} as never);
    const { onSaved } = await setup([first, second]);
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    const retry = await screen.findByRole("button", {
      name: "Thử tải lại & quét hàng",
    });
    expect(onSaved).not.toHaveBeenCalled();
    await waitFor(() => expect(retry).toBeEnabled());
    fireEvent.click(retry);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("IN-NEW"));
    expect(create).toHaveBeenCalledOnce();
    expect(
      vi
        .mocked(uploadDocumentAttachment)
        .mock.calls.map(([input]) => input.file.name),
    ).toEqual(["one.png", "two.pdf", "two.pdf"]);
  });

  it("does not upload files when receipt creation fails", async () => {
    create.mockRejectedValueOnce(new Error("Create failed"));
    const { onSaved } = await setup([
      new File(["one"], "one.png", { type: "image/png" }),
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    await waitFor(() => expect(create).toHaveBeenCalledOnce());
    expect(uploadDocumentAttachment).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByText("one.png")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Lưu & quét hàng" }),
      ).toBeEnabled(),
    );
  });

  it("rejects invalid types and oversized files before creating a receipt", async () => {
    const oversized = new File(["image"], "large.png", { type: "image/png" });
    Object.defineProperty(oversized, "size", { value: 16 * 1024 * 1024 });
    await setup([new File(["script"], "bad.exe"), oversized]);
    expect(screen.queryByText("bad.exe")).not.toBeInTheDocument();
    expect(screen.queryByText("large.png")).not.toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
    expect(uploadDocumentAttachment).not.toHaveBeenCalled();
  });

  it("allows removing a local file before creating the receipt", async () => {
    const { onSaved } = await setup([
      new File(["image"], "remove.png", { type: "image/png" }),
    ]);
    fireEvent.click(
      await screen.findByRole("button", { name: "Bỏ tệp remove.png" }),
    );
    expect(screen.queryByText("remove.png")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("IN-NEW"));
    expect(uploadDocumentAttachment).not.toHaveBeenCalled();
  });
});

describe("Danh sách hàng trên phiếu nhập (lập trước, kiểu MISA)", () => {
  it("bảng có sẵn một dòng trống; lưu khi chưa có mã hàng nào thì bị chặn", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(
      await screen.findAllByRole("textbox", { name: "Mã hàng" }),
    ).toHaveLength(1);
    await selectSupplier();
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    expect(
      await screen.findByText("Phiếu nhập phải có ít nhất một dòng hàng."),
    ).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it("không cho tạo phiếu khi dòng gõ mã không có trong danh mục", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await selectSupplier();
    const input = (
      await screen.findAllByRole("textbox", { name: "Mã hàng" })
    )[0];
    fireEvent.change(input, { target: { value: "KHONG-CO" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    expect(
      await screen.findByText("Mã hàng không tồn tại trong danh mục."),
    ).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it("dòng ghi chú gửi theo vị trí, không tính vào số dòng hàng", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await selectSupplier();
    await selectSku();
    fireEvent.click(screen.getByRole("button", { name: "Thêm ghi chú" }));
    fireEvent.change(
      screen.getByRole("textbox", { name: "Nội dung ghi chú" }),
      {
        target: { value: "Hàng về đợt 1" },
      },
    );
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === "SPAN" && el.textContent === "Tổng số: 1 (1 ghi chú)",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          lines: planned,
          line_notes: [{ position: 1, text: "Hàng về đợt 1" }],
        }),
      ),
    );
  });

  it("nhân viên kho không thấy cột giá và không gửi giá", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await selectSku();
    expect(screen.queryByText("Nguồn đơn giá")).toBeNull();
    expect(screen.queryByText(/Tổng tiền hàng/)).toBeNull();
  });

  it("kế toán thấy giá mặc định theo SKU và gửi giá nhập tay", async () => {
    useAuthStore.setState({
      isSuperAdmin: false,
      permissionCodes: [P.INBOUND_CREATE, "inbound.price.manage"],
    });
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await selectSupplier();
    await selectSku();
    const source = screen.getByRole("combobox", {
      name: "Nguồn đơn giá dòng 1",
    });
    expect(source).toHaveTextContent("Giá mua cố định · 120.000");
    const unitPrice = screen.getByRole("textbox", { name: "Đơn giá dòng 1" });
    expect(unitPrice).toBeDisabled();
    await pick("Nguồn đơn giá dòng 1", "Đơn giá bán · 150.000");
    expect(unitPrice).toHaveValue("150.000");
    await pick("Nguồn đơn giá dòng 1", "Nhập giá khác");
    const price = screen.getByRole("textbox", { name: "Đơn giá dòng 1" });
    fireEvent.change(price, { target: { value: "99000" } });
    expect(price).toHaveValue("99.000");
    fireEvent.change(screen.getByRole("textbox", { name: "Số lượng dòng 1" }), {
      target: { value: "3" },
    });
    expect(screen.getByText("Tổng tiền hàng 297.000 đ")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          lines: [
            {
              product_id: "SKU-1",
              qty_document: 3,
              warehouse_id: "WH-1",
              debit_account: null,
              credit_account: null,
              price_source: "MANUAL",
              unit_price: 99000,
            },
          ],
        }),
      ),
    );
  });

  it("ô Số chứng từ hiện số NK dự kiến theo kho, nhiều kho thì mỗi kho một số", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    const docNo = await screen.findByRole("textbox", { name: "Số chứng từ" });
    await waitFor(() => expect(docNo).toHaveValue("NK00007"));
    await pick("Kho dòng 1", "HCM Kho Hồ Chí Minh");
    await waitFor(() => expect(docNo).toHaveValue("NK00001"));
    fireEvent.click(screen.getByRole("button", { name: "Thêm dòng" }));
    await waitFor(() =>
      expect(docNo).toHaveValue("HCM: NK00001 · HN: NK00007"),
    );
  });

  it("bảng Hàng tiền phân trang 20 dòng, thêm dòng thứ 21 thì chuyển sang trang 2", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(
      await screen.findByRole("heading", { name: "Hàng tiền" }),
    ).toBeInTheDocument();
    const add = screen.getByRole("button", { name: "Thêm dòng" });
    for (let i = 0; i < 20; i += 1) fireEvent.click(add);
    expect(screen.getAllByRole("textbox", { name: "Mã hàng" })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Trang trước" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Trang đầu" }));
    expect(screen.getAllByRole("textbox", { name: "Mã hàng" })).toHaveLength(
      20,
    );
    fireEvent.mouseDown(
      screen.getByRole("combobox", { name: "Số dòng mỗi trang" }),
    );
    fireEvent.click(await screen.findByRole("option", { name: "50 / trang" }));
    expect(screen.getAllByRole("textbox", { name: "Mã hàng" })).toHaveLength(
      21,
    );
    // 21 dòng = nhiều lần dựng lại cả drawer; chạy song song trên CI có thể quá 20s mặc định.
  }, 60_000);

  it("dòng chọn kho khác: cảnh báo nhiều kho và gửi kho theo từng dòng", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await selectSupplier();
    await selectSku();
    fireEvent.click(screen.getByRole("button", { name: "Thêm dòng" }));
    const second = (
      await screen.findAllByRole("textbox", { name: "Mã hàng" })
    )[1];
    fireEvent.focus(second);
    fireEvent.change(second, { target: { value: "HN" } });
    fireEvent.click(await screen.findByRole("option", { name: /HN-001/ }));
    await pick("Kho dòng 2", "HCM Kho Hồ Chí Minh");
    expect(
      screen.getByText("Phiếu nhận vào 2 kho: HN, HCM"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          dst_warehouse_id: "WH-1",
          lines: [
            { product_id: "SKU-1", qty_document: 1, warehouse_id: "WH-1" },
            { product_id: "SKU-1", qty_document: 1, warehouse_id: "WH-2" },
          ],
        }),
      ),
    );
  });

  it("kế toán tắt công tắc Hiển thị tài khoản thì ẩn cột TK Nợ / TK Có", async () => {
    useAuthStore.setState({
      isSuperAdmin: false,
      permissionCodes: [P.INBOUND_CREATE, "inbound.price.manage"],
    });
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(
      await screen.findByRole("combobox", { name: "TK Nợ dòng 1" }),
    ).toHaveValue("1561");
    expect(screen.getByRole("combobox", { name: "TK Có dòng 1" })).toHaveValue(
      "3311",
    );
    fireEvent.click(screen.getByRole("switch", { name: "Hiển thị tài khoản" }));
    expect(screen.queryByRole("combobox", { name: "TK Nợ dòng 1" })).toBeNull();
  });

  it("phiếu nhập không có thẻ Hóa đơn và không gửi thông tin hóa đơn", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await selectSupplier();
    expect(screen.queryByRole("region", { name: "Hóa đơn" })).toBeNull();
    expect(
      screen.queryByRole("combobox", { name: /Tình trạng hóa đơn/ }),
    ).toBeNull();
    await selectSku();
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(Object.keys(vi.mocked(create).mock.calls[0][0])).not.toContain(
      "invoice_status",
    );
  });

  it("không còn ô Loại nhập, phiếu mới là nhập kho khác", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await selectSupplier();
    expect(screen.queryByRole("combobox", { name: /Loại nhập/ })).toBeNull();
    await selectSku();
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          supplier_id: "SUP-1",
          purchase_type: "OTHER",
        }),
      ),
    );
    // Không sửa ô số: để hệ thống cấp số.
    expect(Object.keys(vi.mocked(create).mock.calls[0][0])).not.toContain(
      "doc_no",
    );
  });

  it("số chứng từ hiện cạnh tiêu đề, sửa được và báo lỗi trùng ngay tại ô", async () => {
    vi.mocked(create).mockRejectedValueOnce({
      isAxiosError: true,
      response: {
        status: 422,
        data: {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Dữ liệu không hợp lệ.",
            details: { doc_no: ["Số chứng từ NK00020 đã được dùng."] },
          },
        },
      },
    });
    const onSaved = vi.fn();
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    await selectSupplier();
    await selectSku();
    const docNo = screen.getByRole("textbox", { name: "Số chứng từ" });
    await waitFor(() => expect(docNo).toHaveValue("NK00007"));
    expect(screen.getByText("NK00007")).toBeInTheDocument();
    fireEvent.change(docNo, { target: { value: "số 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    expect(await screen.findByText(/chỉ gồm chữ không dấu/)).toBeVisible();
    expect(create).not.toHaveBeenCalled();
    fireEvent.change(docNo, { target: { value: "nk00020" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    expect(await screen.findByText(/NK00020 đã được dùng/)).toBeVisible();
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ doc_no: "NK00020" }),
    );
    expect(onSaved).not.toHaveBeenCalled();
    // Xóa trống rồi rời ô: quay về số hệ thống cấp.
    fireEvent.change(docNo, { target: { value: "" } });
    fireEvent.blur(docNo);
    expect(docNo).toHaveValue("NK00007");
  });

  it("ngày hạch toán sửa được giờ phút giây, cả hai ô ngày có nút Hôm nay", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await selectSupplier();
    await selectSku();
    // Tìm trong đúng hộp lịch: quét vai trò trên cả form rất chậm trong jsdom.
    const posting = document.getElementById("inbound-posting-date")!;
    expect(posting).toHaveTextContent(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}/);
    fireEvent.click(posting);
    for (const [name, value] of [
      ["Giờ", "8"],
      ["Phút", "05"],
      ["Giây", "99"],
    ])
      fireEvent.change(screen.getByLabelText(name), { target: { value } });
    expect(posting).toHaveTextContent("08:05:59");
    fireEvent.keyDown(screen.getByLabelText("Giờ"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByLabelText("Giờ")).toBeNull());
    fireEvent.click(
      document.querySelector('[data-date-field="inbound-document-date"]')!,
    );
    fireEvent.click(await screen.findByText("Hôm nay"));
    await waitFor(() => expect(screen.queryByText("Hôm nay")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ posting_time: "08:05:59" }),
      ),
    );
  });

  it("dòng chưa chọn mã hàng vẫn có hai ô giá riêng, khóa lại", async () => {
    useAuthStore.setState({
      isSuperAdmin: false,
      permissionCodes: [P.INBOUND_CREATE, "inbound.price.manage"],
    });
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    const source = await screen.findByRole("combobox", {
      name: "Nguồn đơn giá dòng 1",
    });
    const price = screen.getByRole("textbox", { name: "Đơn giá dòng 1" });
    expect(source).toHaveAttribute("aria-disabled", "true");
    expect(price).toBeDisabled();
    expect(source.closest("td")).not.toBe(price.closest("td"));
  });

  it("kéo thả chứng từ vào khung đính kèm, tệp sai loại bị bỏ qua", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    const zone = await screen.findByTestId("pending-attachments-dropzone");
    fireEvent.drop(zone, {
      dataTransfer: {
        files: [
          new File(["pdf"], "phieu-giao.pdf", { type: "application/pdf" }),
          new File(["x"], "virus.exe", { type: "application/x-msdownload" }),
        ],
      },
    });
    expect(await screen.findByText("phieu-giao.pdf")).toBeInTheDocument();
    expect(screen.queryByText("virus.exe")).toBeNull();
  });

  it("không còn Tìm nhanh (F3) trong bảng dòng hàng", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole("button", { name: "Nhập dòng từ Excel" });
    expect(screen.queryByText(/tìm nhanh/i)).toBeNull();
  });

  it("Lưu nháp: tạo phiếu rồi đóng form, không mở màn quét", async () => {
    const onSaved = vi.fn();
    const onDraftSaved = vi.fn();
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={onSaved}
        onDraftSaved={onDraftSaved}
      />,
    );
    await selectSupplier();
    await selectSku();
    const draft = screen.getByRole("button", { name: "Lưu nháp" });
    expect(draft.closest("[data-ui-drawer-actions]")).not.toBeNull();
    fireEvent.click(draft);
    await waitFor(() => expect(onDraftSaved).toHaveBeenCalled());
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0]).toMatchObject({ misa_action: "DRAFT" });
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("Lưu & quét hàng: MISA từ chối thì không tạo phiếu, giữ dữ liệu và cho thử lại", async () => {
    create
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: {
          status: 422,
          data: {
            success: false,
            error: {
              code: "INBOUND_MISA_REJECTED",
              message: "MISA từ chối đề nghị nên phiếu chưa được tạo.",
              details: { misa_message: "InvalidPostedDate: Kỳ đã khóa sổ." },
            },
          },
        },
      })
      .mockResolvedValueOnce({
        id: "IN-NEW",
        code: "NK00125",
        misaResult: { sent: true, draft: false },
      });
    const onSaved = vi.fn();
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={onSaved}
        onDraftSaved={vi.fn()}
      />,
    );
    await selectSupplier();
    await selectSku();
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));

    expect(
      await screen.findByText("Chưa tạo được phiếu nhập"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("InvalidPostedDate: Kỳ đã khóa sổ."),
    ).toBeInTheDocument();
    expect(create.mock.calls[0][0]).toMatchObject({ misa_action: "SUBMIT" });
    expect(onSaved).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Đã tạo phiếu NK00125")).toBeInTheDocument();
    expect(create.mock.calls[1][0]).toEqual(create.mock.calls[0][0]);
    expect(onSaved).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu quét hàng" }));
    expect(onSaved).toHaveBeenCalledWith("IN-NEW");
  });

  it("thiếu đơn giá: nhân viên kho được chỉ sang Lưu nháp", async () => {
    create
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: {
          status: 422,
          data: {
            success: false,
            error: {
              code: "INBOUND_MISA_MISSING_DATA",
              message: "Chưa đủ dữ liệu.",
              details: {
                missing: [
                  { code: "MISSING_PRICE", message: "Dòng 1 thiếu đơn giá." },
                ],
              },
            },
          },
        },
      })
      .mockResolvedValueOnce({ id: "IN-NEW", code: "NK00125" });
    const onDraftSaved = vi.fn();
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
        onDraftSaved={onDraftSaved}
      />,
    );
    await selectSupplier();
    await selectSku();
    fireEvent.click(screen.getByRole("button", { name: "Lưu & quét hàng" }));
    expect(
      await screen.findByText("Dòng 1 thiếu đơn giá."),
    ).toBeInTheDocument();
    expect(screen.getByText(/Bạn không xem được giá/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" }));
    await waitFor(() => expect(onDraftSaved).toHaveBeenCalled());
    expect(create.mock.calls[1][0]).toMatchObject({ misa_action: "DRAFT" });
  });

  it("kho đã bật gửi MISA: nhà cung cấp vẫn lấy từ danh sách của WMS", async () => {
    vi.mocked(useInboundMisaSummary).mockReturnValue({
      data: { warehouseIds: ["WH-1"], errorCount: null },
    } as unknown as ReturnType<typeof useInboundMisaSummary>);
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await selectSupplier();
    expect(
      screen.queryByRole("option", { name: "NCC00012 · Kubota Việt Nam" }),
    ).toBeNull();
    vi.mocked(useInboundMisaSummary).mockReturnValue({
      data: undefined,
    } as unknown as ReturnType<typeof useInboundMisaSummary>);
  });

  it("nút Lưu nháp có đệm ngang đủ xa viền để icon không dính border", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
        onDraftSaved={vi.fn()}
      />,
    );
    const draft = await screen.findByRole("button", { name: "Lưu nháp" });
    const style = getComputedStyle(draft);
    expect(style.paddingLeft).toBe("16px");
    expect(style.paddingRight).toBe("16px");
  });

  it("thanh kéo ngang và bảng chạy theo nhau, không ghi ngược vào bên đang kéo", async () => {
    const width = vi
      .spyOn(HTMLElement.prototype, "scrollWidth", "get")
      .mockReturnValue(1500);
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole("button", { name: "Lưu & quét hàng" });
    const bar = await waitFor(() => {
      const node = document.querySelector<HTMLElement>(
        ".hn-inbound-lines__hbar",
      );
      expect(node).not.toBeNull();
      return node!;
    });
    const table = document.querySelector<HTMLElement>(
      ".hn-inbound-lines__frame > .hn-inbound-lines__scroll",
    )!;
    bar.scrollLeft = 100;
    fireEvent.scroll(bar);
    expect(table.scrollLeft).toBe(100);
    // Người dùng đã kéo tiếp trước khi bảng báo cuộn xong.
    bar.scrollLeft = 140;
    fireEvent.scroll(table);
    expect(bar.scrollLeft).toBe(140);
    // Cuộn thẳng trên bảng thì thanh chạy theo.
    table.scrollLeft = 60;
    fireEvent.scroll(table);
    expect(bar.scrollLeft).toBe(60);
    width.mockRestore();
  });

  it("tab Mở rộng / Thu nhỏ bám mép trái đổi bề rộng drawer", async () => {
    renderWithProviders(
      <InboundDraftModal
        documentId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    const tab = await screen.findByRole("button", { name: "Thu nhỏ" });
    expect(tab).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(tab);
    expect(screen.getByRole("button", { name: "Mở rộng" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });
});
