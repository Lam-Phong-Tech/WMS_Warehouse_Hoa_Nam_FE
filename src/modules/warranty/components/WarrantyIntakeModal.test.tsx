import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { renderWithProviders } from "@/test/test-utils";
import { createMockAxiosError } from "@/shared/api/api-error";
import { WarrantyIntakeModal } from "./WarrantyIntakeModal";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  refetch: vi.fn(),
  warehouses: vi.fn(),
  check: vi.fn(),
  customers: vi.fn(),
  numbers: vi.fn(),
}));

vi.mock("@/shared/data/reference-queries", () => ({
  useActiveWarehouses: mocks.warehouses,
}));
vi.mock("@/modules/warranty/hooks/use-warranty", () => ({
  useCreateWarrantyCase: () => ({
    mutateAsync: mocks.create,
    isPending: false,
  }),
  useUploadWarrantyAttachment: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));
vi.mock("@/modules/master-data/hooks/use-mvp-master", () => ({
  useMvpDefects: () => ({ data: { data: [] } }),
  useCreateMvpDefect: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock(
  "@/modules/warranty/services/warranty-intake.service",
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import("@/modules/warranty/services/warranty-intake.service")
    >()),
    checkIntakeCodes: mocks.check,
    searchIntakeCustomers: mocks.customers,
    getIntakeNumbers: mocks.numbers,
  }),
);

const WAREHOUSE_A = "11111111-1111-4111-8111-111111111111";
const WAREHOUSE_B = "22222222-2222-4222-8222-222222222222";
const rows = [
  { id: WAREHOUSE_A, code: "KHO-TONG-HN", name: "Kho tổng", status: "ACTIVE" },
  { id: WAREHOUSE_B, code: "KHO-B", name: "Kho B", status: "ACTIVE" },
];

async function renderIntake() {
  const onCreated = vi.fn();
  const onBatchCreated = vi.fn();
  renderWithProviders(
    <WarrantyIntakeModal
      open
      onClose={vi.fn()}
      onCreated={onCreated}
      onBatchCreated={onBatchCreated}
    />,
  );
  await screen.findByRole("combobox", { name: /Kho tiếp nhận/ });
  return { onCreated, onBatchCreated };
}

async function selectWarehouse(name = /KHO-TONG-HN · Kho tổng/) {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: /Kho tiếp nhận/ }));
  fireEvent.click(await screen.findByRole("option", { name }));
}

function fillCommonFields() {
  fireEvent.change(screen.getByLabelText(/Tên khách gửi/), {
    target: { value: "Nguyễn Văn A" },
  });
  fireEvent.change(screen.getByLabelText(/Số điện thoại/), {
    target: { value: "0901234567" },
  });
  fireEvent.change(screen.getByLabelText(/^Khách phản ánh/), {
    target: { value: "Không lên nguồn" },
  });
}

function fillIdentified() {
  fireEvent.change(screen.getByPlaceholderText(/Quét hoặc nhập mã máy/), {
    target: { value: "SER-001" },
  });
}

function fillTempOnly() {
  fireEvent.click(screen.getByRole("radio", { name: "Mất mã" }));
  fireEvent.change(screen.getByLabelText(/Lý do mất \/ không có mã/), {
    target: { value: "Mất tem máy" },
  });
  fireEvent.change(screen.getByLabelText(/Mô tả nhận diện máy/), {
    target: { value: "Máy khoan màu xanh" },
  });
}

const ok = (code: string) => ({
  code,
  status: "OK",
  item: {
    item_id: `id-${code}`,
    item_code: code,
    item_status: "ISSUED",
    sku_code: "MB-750",
    sku_name: "Máy bơm nước",
    image_url: null,
  },
  issue: {
    document_id: "xk-2",
    document_no: "XK00002",
    issued_at: "2026-12-20T03:00:00Z",
    warehouse_code: "KHO-TONG-HN",
    warehouse_name: "Kho tổng",
    sales: { id: "bh-2", no: "BH00002", date: "2026-12-19" },
    customer: { code: "KH00001", name: "Cửa hàng Minh Phát" },
  },
});

function importExcel(cells: string[][]) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet(cells),
    "Sheet1",
  );
  const bytes = XLSX.write(workbook, {
    type: "array",
    bookType: "xlsx",
  }) as ArrayBuffer;
  const file = new File([bytes], "may.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  file.arrayBuffer = () => Promise.resolve(bytes);
  fireEvent.change(screen.getByTestId("warranty-intake-file"), {
    target: { files: [file] },
  });
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: /Lưu tiếp nhận/ }));
}

/** Máy chủ giả: dãy bắt đầu từ HSBH00001, `used` là các mã đã có hồ sơ. */
function numberServer(...used: string[]) {
  return (count: number, from = "HSBH00001") => {
    const codes: string[] = [];
    for (let value = Number(from.slice(4)); codes.length < count; value++) {
      const code = `HSBH${String(value).padStart(5, "0")}`;
      if (!used.includes(code)) codes.push(code);
    }
    return Promise.resolve({ from_used: used.includes(from), codes });
  };
}

const caseNo = (name = "Mã phiếu bảo hành") =>
  screen.getByRole("textbox", { name });

// Exercise the full dialog, including coordinated loading, on slower Windows runners.
describe("WarrantyIntakeModal warehouse selection", { timeout: 60_000 }, () => {
  beforeEach(() => {
    mocks.create.mockReset();
    mocks.create.mockResolvedValue({
      id: "case-1",
      case_code: "WC-1",
      identification_type: "IDENTIFIED",
    });
    mocks.check.mockReset();
    mocks.customers.mockReset();
    mocks.customers.mockResolvedValue([]);
    mocks.numbers.mockReset();
    mocks.numbers.mockImplementation(numberServer());
    mocks.refetch.mockReset();
    mocks.warehouses.mockReturnValue({
      data: rows,
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: mocks.refetch,
    });
  });

  it.each(["IDENTIFIED", "TEMP_ONLY"])(
    "%s áp dụng kho ngay sau khi chọn",
    async (type) => {
      const { onCreated } = await renderIntake();
      fillCommonFields();
      if (type === "IDENTIFIED") fillIdentified();
      else fillTempOnly();
      save();
      expect(mocks.create).not.toHaveBeenCalled();
      expect(
        screen.getAllByText(/Vui lòng chọn kho tiếp nhận bảo hành/).length,
      ).toBeGreaterThan(0);
      await selectWarehouse();
      expect(
        screen.queryByRole("button", { name: /Xác nhận kho/ }),
      ).not.toBeInTheDocument();
      save();
      await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          warehouse_id: WAREHOUSE_A,
          identification_type: type,
        }),
      );
    },
  );

  it("quét mã hiện đúng máy, bấm vào thẻ máy xem phiếu bán hàng và ngày xuất kho", async () => {
    mocks.check.mockResolvedValue([ok("SER-900")]);
    await renderIntake();
    const input = screen.getByPlaceholderText(/Quét hoặc nhập mã máy/);
    fireEvent.change(input, { target: { value: "ser-900" } });
    fireEvent.keyDown(input, { key: "Enter" });

    const card = await screen.findByRole("button", {
      name: /MB-750 · Máy bơm nước/,
    });
    expect(mocks.check).toHaveBeenCalledWith(["SER-900"]);
    expect(input).toHaveValue("SER-900");
    fireEvent.click(card);
    expect(await screen.findByText("Máy SER-900")).toBeInTheDocument();
    expect(screen.getByText("BH00002")).toBeInTheDocument();
    expect(screen.getByText("XK00002")).toBeInTheDocument();
  });

  it("mã không nhận ra thì báo dưới ô quét, giữ nguyên mã và loại tiếp nhận", async () => {
    mocks.check.mockResolvedValue([
      { code: "LA-1", status: "NOT_FOUND", item: null, issue: null },
    ]);
    await renderIntake();
    const input = screen.getByPlaceholderText(/Quét hoặc nhập mã máy/);
    fireEvent.change(input, { target: { value: "LA-1" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(
      await screen.findByText(/Không tìm thấy máy theo mã đã nhập/),
    ).toBeInTheDocument();
    expect(input).toHaveValue("LA-1");
    expect(screen.getByRole("radio", { name: "Có mã máy" })).toBeChecked();
  });

  it("chọn khách trong danh mục thì điền số điện thoại và lưu khách theo hồ sơ", async () => {
    mocks.customers.mockResolvedValue([
      {
        id: "kh-1",
        code: "KH00001",
        name: "Cửa hàng Minh Phát",
        phone: "+84 900 000 001",
        address: "Số 12 đường Mẫu",
        address_value: "Số 12 đường Mẫu",
      },
    ]);
    const { onCreated } = await renderIntake();
    await selectWarehouse();
    fillIdentified();
    const name = screen.getByLabelText(/Tên khách gửi/);
    fireEvent.mouseDown(name);
    fireEvent.click(await screen.findByRole("option", { name: /Minh Phát/ }));
    expect(name).toHaveValue("Cửa hàng Minh Phát");
    expect(screen.getByLabelText(/Số điện thoại/)).toHaveValue("0900000001");
    fireEvent.change(screen.getByLabelText(/^Khách phản ánh/), {
      target: { value: "Không lên nguồn" },
    });
    save();
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    const [request] = mocks.create.mock.calls[0] as [Record<string, unknown>];
    expect(request).toMatchObject({
      customer_id: "kh-1",
      customer_name: "Cửa hàng Minh Phát",
      customer_phone: "0900000001",
    });
    // Máy chủ từ chối mảng rỗng khi chưa chọn bệnh/lỗi.
    expect(request.defect_ids).toBeUndefined();
  });

  it("sửa tên sau khi chọn khách thì lưu như khách lẻ", async () => {
    mocks.customers.mockResolvedValue([
      {
        id: "kh-1",
        code: "KH00001",
        name: "Cửa hàng Minh Phát",
        phone: null,
        address: null,
        address_value: null,
      },
    ]);
    await renderIntake();
    await selectWarehouse();
    fillIdentified();
    const name = screen.getByLabelText(/Tên khách gửi/);
    fireEvent.mouseDown(name);
    fireEvent.click(await screen.findByRole("option", { name: /Minh Phát/ }));
    fillCommonFields();
    save();
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        customer_name: "Nguyễn Văn A",
        customer_id: undefined,
      }),
    );
  });

  it("nhập Excel: chỉ lưu dòng hợp lệ, mỗi máy một hồ sơ", async () => {
    mocks.check.mockImplementation((codes: string[]) =>
      Promise.resolve(
        codes.map((code) =>
          code === "SAI-1"
            ? { code, status: "NOT_FOUND", item: null, issue: null }
            : ok(code),
        ),
      ),
    );
    const { onBatchCreated, onCreated } = await renderIntake();
    await selectWarehouse();
    fillCommonFields();
    importExcel([
      ["Mã máy", "Khách phản ánh"],
      ["SER-1", "Không chạy"],
      ["SAI-1", "Rò nước"],
      ["ser-2", ""],
      ["SER-1", "Lặp"],
    ]);
    expect(
      await screen.findByText("2 máy hợp lệ, 2 dòng lỗi"),
    ).toBeInTheDocument();
    expect(screen.getByText("Không tìm thấy mã này")).toBeInTheDocument();
    expect(screen.getByText("Trùng máy trong danh sách")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Lưu 2 hồ sơ" }));
    expect(mocks.create).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Khách phản ánh SER-2"), {
      target: { value: "Kêu to" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu 2 hồ sơ" }));
    await waitFor(() => expect(onBatchCreated).toHaveBeenCalledTimes(1));
    expect(
      mocks.create.mock.calls.map(([row]) => [
        (row as Record<string, unknown>).item_code,
        (row as Record<string, unknown>).reported_defect,
      ]),
    ).toEqual([
      ["SER-1", "Không chạy"],
      ["SER-2", "Kêu to"],
    ]);
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("máy bị từ chối ở lại danh sách kèm lý do và lưu lại được", async () => {
    mocks.check.mockImplementation((codes: string[]) =>
      Promise.resolve(codes.map(ok)),
    );
    mocks.create.mockRejectedValueOnce(
      createMockAxiosError({
        status: 422,
        data: { error: { code: "ACTIVE_WARRANTY_EXISTS" }, message: "x" },
      }),
    );
    const { onBatchCreated } = await renderIntake();
    await selectWarehouse();
    fillCommonFields();
    importExcel([
      ["Mã máy", "Khách phản ánh"],
      ["SER-1", "Không chạy"],
      ["SER-2", "Kêu to"],
    ]);
    fireEvent.click(await screen.findByRole("button", { name: "Lưu 2 hồ sơ" }));
    expect(
      await screen.findByText(/Máy đang có hồ sơ bảo hành/),
    ).toBeInTheDocument();
    expect(screen.queryByText("SER-2")).not.toBeInTheDocument();
    expect(onBatchCreated).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Lưu 1 hồ sơ" }));
    await waitFor(() => expect(onBatchCreated).toHaveBeenCalledTimes(1));
    expect(mocks.create).toHaveBeenCalledTimes(3);
  });

  it("đổi kho áp dụng kho mới khi lưu", async () => {
    await renderIntake();
    fillCommonFields();
    fillIdentified();
    await selectWarehouse();
    await selectWarehouse(/KHO-B · Kho B/);
    expect(
      screen.queryByText(/Đã xác nhận kho tiếp nhận/),
    ).not.toBeInTheDocument();
    save();
    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({ warehouse_id: WAREHOUSE_B }),
      ),
    );
  });

  it("đổi loại tiếp nhận xóa banner, lỗi ô mã và thông báo nổi cũ", async () => {
    const dismiss = vi.spyOn(toast, "dismiss");
    mocks.create.mockRejectedValue(
      createMockAxiosError({
        status: 409,
        data: {
          error_code: "WAREHOUSE_CONTEXT_REQUIRED",
          message: "Gửi warehouse_id đã được xác nhận.",
        },
      }),
    );
    await renderIntake();
    fillCommonFields();
    fillIdentified();
    await selectWarehouse();
    save();
    await screen.findByText(/Vui lòng chọn kho tiếp nhận bảo hành/);
    expect(screen.queryByText(/Gửi warehouse_id/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Đã xác nhận kho tiếp nhận/),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Mất mã" }));
    expect(
      screen.queryByText(/Vui lòng chọn kho tiếp nhận bảo hành/),
    ).not.toBeInTheDocument();
    expect(dismiss).toHaveBeenCalledWith("warranty-intake-error");
  });

  it.each([
    ["WARRANTY_ITEM_NOT_FOUND", /Không tìm thấy máy theo mã đã nhập/],
    ["WARRANTY_ITEM_NOT_ELIGIBLE", /Máy chưa ở trạng thái đã xuất/],
    ["ACTIVE_WARRANTY_EXISTS", /Máy đang có hồ sơ bảo hành/],
  ])("giữ chặn nghiệp vụ và giải thích rõ lỗi %s", async (code, message) => {
    mocks.create.mockRejectedValue(
      createMockAxiosError({
        status: 422,
        data: { error: { code }, message: "Technical item error" },
      }),
    );
    const { onCreated } = await renderIntake();
    fillCommonFields();
    fillIdentified();
    await selectWarehouse();
    save();
    await screen.findByText(message);
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Có mã máy" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Mất mã" }));
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Có mã máy" }));
    expect(screen.getByPlaceholderText(/Quét hoặc nhập mã máy/)).toHaveValue(
      "SER-001",
    );
  });

  it("không gửi khi danh sách kho tải lỗi và có nút thử lại", async () => {
    mocks.warehouses.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      isFetching: false,
      refetch: mocks.refetch,
    });
    await renderIntake();
    expect(
      screen.getByRole("combobox", { name: /Kho tiếp nhận/ }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByText(/Không tải được danh sách kho tiếp nhận/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Thử lại/ }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
    save();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("hiện mã phiếu kế tiếp ở tiêu đề và ở ô, không gửi mã khi không sửa", async () => {
    await renderIntake();
    await waitFor(() => expect(caseNo()).toHaveValue("HSBH00001"));
    expect(
      screen.getByRole("dialog", { name: "Tiếp nhận bảo hành HSBH00001" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Mã tự động, sửa được.")).toBeInTheDocument();
    fillCommonFields();
    fillIdentified();
    await selectWarehouse();
    save();
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    // Máy chủ cấp mã lúc lưu để hai người cùng mở form không trùng nhau.
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ warranty_case_code: undefined }),
    );
  });

  it("sửa mã phiếu: chuẩn hóa, báo sai dạng, báo trùng, trở lại mã tự động", async () => {
    mocks.numbers.mockImplementation(numberServer("HSBH00009"));
    await renderIntake();
    await waitFor(() => expect(caseNo()).toHaveValue("HSBH00001"));
    fillCommonFields();
    fillIdentified();
    await selectWarehouse();

    fireEvent.change(caseNo(), { target: { value: "hsbh 12" } });
    expect(caseNo()).toHaveValue("HSBH12");
    expect(caseNo()).toBeInvalid();
    expect(screen.getByText(/Mã phải có dạng HSBH/)).toBeInTheDocument();
    save();
    expect(mocks.create).not.toHaveBeenCalled();

    fireEvent.change(caseNo(), { target: { value: "HSBH00009" } });
    expect(
      await screen.findByText(/Mã HSBH00009 đã được dùng/),
    ).toBeInTheDocument();
    save();
    expect(mocks.create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Dùng mã tự động" }));
    expect(caseNo()).toHaveValue("HSBH00001");
    fireEvent.change(caseNo(), { target: { value: "" } });
    fireEvent.blur(caseNo());
    expect(caseNo()).toHaveValue("HSBH00001");

    fireEvent.change(caseNo(), { target: { value: "HSBH00020" } });
    expect(await screen.findByText(/Mã tự nhập/)).toBeInTheDocument();
    save();
    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({ warranty_case_code: "HSBH00020" }),
      ),
    );
  });

  it("mã vừa bị người khác lấy thì báo dưới ô mã phiếu", async () => {
    mocks.create.mockRejectedValueOnce(
      createMockAxiosError({
        status: 422,
        data: { error: { code: "WARRANTY_CASE_CODE_EXISTS" }, message: "x" },
      }),
    );
    const { onCreated } = await renderIntake();
    fillCommonFields();
    fillIdentified();
    await selectWarehouse();
    fireEvent.change(caseNo(), { target: { value: "HSBH00020" } });
    save();
    expect(
      await screen.findByText(/Mã HSBH00020 đã được dùng/),
    ).toBeInTheDocument();
    expect(caseNo()).toBeInvalid();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("không lấy được mã dự kiến vẫn lưu được", async () => {
    mocks.numbers.mockRejectedValue(new Error("offline"));
    await renderIntake();
    expect(
      await screen.findByText("Để trống, mã được cấp khi lưu."),
    ).toBeInTheDocument();
    fillCommonFields();
    fillIdentified();
    await selectWarehouse();
    save();
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
  });

  it("nhập nhiều máy: mã tăng dần từ mã đầu tiên và bỏ qua mã đã dùng", async () => {
    mocks.numbers.mockImplementation(numberServer("HSBH00009"));
    mocks.check.mockImplementation((codes: string[]) =>
      Promise.resolve(
        codes.map((code) =>
          code === "SAI-1"
            ? { code, status: "NOT_FOUND", item: null, issue: null }
            : ok(code),
        ),
      ),
    );
    mocks.create.mockImplementation((body: { warranty_case_code?: string }) =>
      body.warranty_case_code === "HSBH00008"
        ? Promise.reject(
            createMockAxiosError({
              status: 422,
              data: { error: { code: "ACTIVE_WARRANTY_EXISTS" }, message: "x" },
            }),
          )
        : Promise.resolve({ case_code: body.warranty_case_code }),
    );
    await renderIntake();
    await selectWarehouse();
    fillCommonFields();
    importExcel([
      ["Mã máy", "Khách phản ánh"],
      ["SER-1", "Không chạy"],
      ["SAI-1", "Rò nước"],
      ["SER-2", "Kêu to"],
      ["SER-3", "Rung"],
    ]);
    expect(
      await screen.findByRole("dialog", {
        name: "Tiếp nhận bảo hành HSBH00001 đến HSBH00003",
      }),
    ).toBeInTheDocument();
    fireEvent.change(caseNo("Mã phiếu đầu tiên"), {
      target: { value: "HSBH00008" },
    });
    expect(
      await screen.findByRole("dialog", {
        name: "Tiếp nhận bảo hành HSBH00008 đến HSBH00011",
      }),
    ).toBeInTheDocument();
    const cells = screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[1].textContent);
    expect(cells).toEqual(["–", "HSBH00008", "HSBH00010", "HSBH00011"]);

    fireEvent.click(screen.getByRole("button", { name: "Lưu 3 hồ sơ" }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(3));
    expect(
      mocks.create.mock.calls.map(
        ([body]) => (body as Record<string, unknown>).warranty_case_code,
      ),
    ).toEqual(["HSBH00008", "HSBH00010", "HSBH00011"]);
    // Máy chưa lưu được giữ mã của nó cho lần lưu sau.
    await screen.findByRole("button", { name: "Lưu 1 hồ sơ" });
    expect(caseNo("Mã phiếu đầu tiên")).toHaveValue("HSBH00008");
  });
});
