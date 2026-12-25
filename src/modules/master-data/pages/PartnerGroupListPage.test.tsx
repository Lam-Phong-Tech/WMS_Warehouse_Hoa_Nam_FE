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
import { useAuthStore } from "@/shared/store/auth.store";
import * as api from "../services/partner-group.service";
import PartnerGroupListPage from "./PartnerGroupListPage";

vi.mock("../services/partner-group.service");

const group = (
  id: string,
  group_name: string,
  parent_id: string | null = null,
  more: Partial<api.PartnerGroupRecord> = {},
): api.PartnerGroupRecord => ({
  id,
  group_code: id.toUpperCase(),
  group_name,
  parent_id,
  description: null,
  status: "ACTIVE",
  version: 1,
  ...more,
});
const groups = [
  group("kh", "Khách hàng"),
  group("kh-dl", "Đại lý", "kh", { description: "Từ Huế trở ra" }),
  group("kh-dl-mb", "Miền Bắc", "kh-dl"),
  group("ncc", "Nhà cung cấp"),
  group("cu", "Nhóm cũ", null, { status: "INACTIVE" }),
];

function setup(
  permissions = ["agency.view", "agency.manage"],
  rows: api.PartnerGroupRecord[] = groups,
) {
  let stored = rows;
  vi.mocked(api.listPartnerGroups).mockImplementation(() =>
    Promise.resolve(stored),
  );
  vi.mocked(api.createPartnerGroup).mockImplementation((payload) => {
    const saved = group(payload.group_code.toLowerCase(), payload.group_name);
    Object.assign(saved, payload);
    stored = [...stored, saved];
    return Promise.resolve(saved);
  });
  vi.mocked(api.updatePartnerGroup).mockImplementation((current, payload) => {
    const saved = { ...current, ...payload, version: current.version + 1 };
    stored = stored.map((row) => (row.id === saved.id ? saved : row));
    return Promise.resolve(saved);
  });
  useAuthStore.setState({
    permissionCodes: permissions,
    isSuperAdmin: false,
    isProfileLoaded: true,
  });
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <MemoryRouter>
        <PartnerGroupListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const codes = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[1].textContent);
const type = (dialog: HTMLElement, label: RegExp, value: string) =>
  fireEvent.change(within(dialog).getByRole("textbox", { name: label }), {
    target: { value },
  });
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("trang Nhóm khách hàng, nhà cung cấp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(toast, "success").mockReturnValue("toast");
  });

  it("hiện cây, thu gọn được và lọc ra danh sách phẳng không cần gõ dấu", async () => {
    setup();
    await screen.findByText("Miền Bắc");
    expect(codes()).toEqual(["CU", "KH", "KH-DL", "KH-DL-MB", "NCC"]);
    press("Thu gọn nhóm Khách hàng");
    expect(codes()).toEqual(["CU", "KH", "NCC"]);
    press("Mở nhóm Khách hàng");

    const search = screen.getByRole("textbox", { name: "Tìm nhóm" });
    fireEvent.change(search, { target: { value: "tu hue" } });
    expect(codes()).toEqual(["KH-DL"]);
    expect(screen.getByText("Hiển thị 1 – 1 / 1 nhóm")).toBeInTheDocument();
    fireEvent.change(search, { target: { value: "không có" } });
    expect(screen.getByText("Không tìm thấy nhóm phù hợp")).toBeInTheDocument();
    press("Xóa lọc");
    expect(codes()).toHaveLength(5);

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Trạng thái" }));
    fireEvent.click(screen.getByRole("option", { name: "Ngừng hoạt động" }));
    expect(codes()).toEqual(["CU"]);
  });

  it("báo lỗi dưới ô, lưu và thêm tiếp giữ nhóm cha", async () => {
    setup();
    await screen.findByText("Miền Bắc");
    press("Thêm nhóm");
    const dialog = screen.getByRole("dialog");
    press("Lưu");
    expect(within(dialog).getByText("Nhập mã nhóm.")).toBeInTheDocument();
    expect(within(dialog).getByText("Nhập tên nhóm.")).toBeInTheDocument();
    type(dialog, /^Mã/, "kh");
    type(dialog, /^Tên/, "Đại lý miền Nam");
    press("Lưu");
    expect(
      within(dialog).getByText("Mã KH đã dùng cho nhóm Khách hàng."),
    ).toBeInTheDocument();
    expect(api.createPartnerGroup).not.toHaveBeenCalled();

    type(dialog, /^Mã/, "KH-DL-MN");
    fireEvent.mouseDown(within(dialog).getByRole("combobox"));
    expect(
      screen.queryByRole("option", { name: /Nhóm cũ/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: /KH-DL\s*Đại lý$/ }));
    press("Lưu và thêm");
    await waitFor(() =>
      expect(api.createPartnerGroup).toHaveBeenCalledWith({
        group_code: "KH-DL-MN",
        group_name: "Đại lý miền Nam",
        parent_id: "kh-dl",
        description: null,
      }),
    );
    await waitFor(() =>
      expect(within(dialog).getByRole("textbox", { name: /^Mã/ })).toHaveValue(
        "",
      ),
    );
    expect(within(dialog).getByRole("textbox", { name: /^Mã/ })).toHaveFocus();
    expect(within(dialog).getByRole("combobox")).toHaveValue("KH-DL · Đại lý");
    expect(toast.success).toHaveBeenCalledWith("Đã thêm nhóm", {
      description: "KH-DL-MN · Đại lý miền Nam",
    });
    press("Hủy");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(codes()).toContain("KH-DL-MN");
  });

  it("sửa nhóm: khóa mã, không cho chọn nhánh con, báo khi người khác vừa sửa", async () => {
    setup();
    await screen.findByText("Miền Bắc");
    press("Sửa KH-DL");
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("textbox", { name: /^Mã/ }),
    ).toHaveAttribute("readonly");
    fireEvent.mouseDown(
      within(dialog).getByRole("combobox", { name: "Thuộc" }),
    );
    expect(
      screen.getAllByRole("option").map((option) => option.textContent),
    ).toEqual(["KHKhách hàng", "NCCNhà cung cấp"]);
    fireEvent.click(screen.getByRole("option", { name: /NCC/ }));
    vi.mocked(api.updatePartnerGroup).mockRejectedValueOnce(
      Object.assign(new Error("stale"), { response: { status: 412 } }),
    );
    press("Lưu thay đổi");
    expect(
      await within(dialog).findByText(/Nhóm vừa được người khác sửa/),
    ).toBeInTheDocument();
    expect(api.updatePartnerGroup).toHaveBeenCalledWith(groups[1], {
      group_name: "Đại lý",
      parent_id: "ncc",
      description: "Từ Huế trở ra",
      status: "ACTIVE",
    });
    expect(screen.getByRole("button", { name: "Lưu thay đổi" })).toBeDisabled();
    press("Hủy");
    expect(
      await screen.findByText("Bỏ thay đổi chưa lưu?"),
    ).toBeInTheDocument();
  });

  it("mở nhánh và nhảy tới trang chứa nhóm vừa lưu", async () => {
    const many = Array.from({ length: 14 }, (_, index) =>
      group(`g${String(index).padStart(2, "0")}`, `Nhóm số ${index}`),
    );
    setup(undefined, [...many, group("g12-a", "Nhóm con", "g12")]);
    await screen.findByText("Nhóm số 0");
    press("Sửa G01");
    const dialog = screen.getByRole("dialog");
    fireEvent.mouseDown(
      within(dialog).getByRole("combobox", { name: "Thuộc" }),
    );
    fireEvent.click(screen.getByRole("option", { name: /G12\s*Nhóm số 12/ }));
    press("Lưu thay đổi");
    await waitFor(() => expect(codes()).toContain("G01"));
    await waitFor(() =>
      expect(
        screen.getByText("Hiển thị 11 – 15 / 15 nhóm"),
      ).toBeInTheDocument(),
    );
    expect(codes()).toEqual(["G11", "G12", "G01", "G12-A", "G13"]);
  });

  it("chỉ có quyền xem thì không có nút thêm, sửa", async () => {
    setup(["agency.view"]);
    await screen.findByText("Miền Bắc");
    expect(
      screen.queryByRole("button", { name: "Thêm nhóm" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Sửa/ }),
    ).not.toBeInTheDocument();
  });
});
